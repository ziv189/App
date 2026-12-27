"""DSP toolbox: oscillators, filters, drums, impacts, reverb, soundfont rendering. Everything is generated or CC0/MIT."""
import numpy as np, soundfile as sf, subprocess, os, glob
from scipy import signal as sg
from numba import njit
from tl import *
P = '/tmp/claude-0/s/186910648072/scratchpad/'; SP = '/usr/share/sonic-pi/samples/'
if not os.path.isdir(SP):
    f = glob.glob('/usr/**/misc_cineboom.flac', recursive=True); SP = os.path.dirname(f[0]) + '/' if f else SP
rng = np.random.default_rng(7)
def n(sec_): return int(round(sec_ * SR))
def tt(d): return np.arange(n(d)) / SR
def db(x): return 10 ** (x / 20)
def mtof(m): return 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
def st(x, w=0.): return np.stack([x, x], 1) if x.ndim == 1 else x
def pan(x, p): a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.414 if x.ndim == 1 else x * np.array([np.cos(a), np.sin(a)]) * 1.414
def filt(x, kind, f, o=2): return sg.sosfilt(sg.butter(o, np.clip(np.asarray(f) / (SR / 2), 1e-5, .999), kind, output='sos'), x, axis=0)
def lp(x, f, o=2): return filt(x, 'lowpass', f, o)
def hp(x, f, o=2): return filt(x, 'highpass', f, o)
def bp(x, a, b, o=2): return filt(x, 'bandpass', [a, b], o)
def noise(d, s=None): return (np.random.default_rng(s) if s is not None else rng).standard_normal(n(d))
def fade(x, a=.002, b=.01):
    x = x.copy(); i, j = n(a), n(b)
    if i: x[:i] = (x[:i].T * np.linspace(0, 1, i)).T
    if j: x[-j:] = (x[-j:].T * np.linspace(1, 0, j)).T
    return x
def drive(x, g=2., bias=0.): return (np.tanh(x * g + bias) - np.tanh(bias)) / np.tanh(g)
def shelf(x, f, g, high=True):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / 2 * np.sqrt(2); q = 2 * np.sqrt(A) * al
    if high: b = [A * ((A + 1) + (A - 1) * c + q), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - q)]; a = [(A + 1) - (A - 1) * c + q, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - q]
    else: b = [A * ((A + 1) - (A - 1) * c + q), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - q)]; a = [(A + 1) + (A - 1) * c + q, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - q]
    return sg.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)
def peak(x, f, g, q=1.):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    return sg.lfilter(np.array([1 + al * A, -2 * c, 1 - al * A]) / (1 + al / A), np.array([1 + al / A, -2 * c, 1 - al / A]) / (1 + al / A), x, axis=0)

@njit(cache=True)
def svf(x, f, q, mode, sr):
    lo = 0.; bd = 0.; y = np.empty_like(x)
    for i in range(len(x)):
        g = np.tan(np.pi * min(f[i], sr * .45) / sr); k = 1 / q; a = 1 / (1 + g * (g + k)); v3 = x[i] - lo; v1 = a * bd + g * a * v3; v2 = lo + g * a * bd + g * g * a * v3; bd = 2 * v1 - bd; lo = 2 * v2 - lo
        y[i] = v2 if mode == 0 else (v1 if mode == 1 else x[i] - k * v1 - v2)
    return y
def sweep(x, f, q=.9, mode='lp'):
    m = dict(lp=0, bp=1, hp=2)[mode]; f = np.broadcast_to(np.asarray(f, float), (len(x),)).copy()
    return np.stack([svf(x[:, c].copy(), f, q, m, SR) for c in range(x.shape[1])], 1) if x.ndim == 2 else svf(x, f, q, m, SR)

def saw(f, d, ph=0.):
    f = np.broadcast_to(np.asarray(f, float), (n(d),)); p = (ph + np.cumsum(f) / SR) % 1; dt = f / SR; y = 2 * p - 1
    a = p < dt; b = p > 1 - dt; u = p[a] / dt[a]; y[a] -= u + u - u * u - 1; u = (p[b] - 1) / dt[b]; y[b] -= u * u + u + u + 1; return y
def supersaw(f, d, v=7, det=.012, seed=0):
    r = np.random.default_rng(seed); L = np.zeros(n(d)); R = np.zeros(n(d))
    for i in range(v):
        k = (i / (v - 1) - .5) * 2 if v > 1 else 0; s = saw(np.asarray(f, float) * (1 + det * k), d, r.random()); p = .5 + .45 * k * (1 if i % 2 else -1); L += s * np.sqrt(1 - p); R += s * np.sqrt(p)
    return np.stack([L, R], 1) / np.sqrt(v)

# ---------- space
_ir = {}
def ir(t60=2.5, bright=6000, pre=.02, seed=1, size=1.):
    k = (t60, bright, pre, seed)
    if k in _ir: return _ir[k]
    r = np.random.default_rng(seed); N = n(t60 * 1.15); t = np.arange(N) / SR; out = np.zeros((N + n(pre), 2))
    for c in range(2):
        w = r.standard_normal(N); y = np.zeros(N)
        for lo_, hi_, m in ((40, 250, 1.12), (250, 1200, 1.), (1200, 4000, .72), (4000, min(bright * 1.6, 16000), .42)):
            y += bp(w, lo_, hi_, 2) * 10 ** (-3 * t / (t60 * m)) * (1 if lo_ < 4000 else .7)
        y *= 1 - np.exp(-t / .012);
        for i in range(9): j = n(.004 + .07 * r.random() ** 1.5); y[j] += r.choice([-1, 1]) * 3.2 * (1 - j / N) * .8
        out[n(pre):, c] = y
    out /= np.sqrt((out ** 2).sum(0)).mean(); _ir[k] = out; return out
def verb(x, t60=2.5, bright=6000, pre=.02, seed=1, lowcut=160, tail=True):
    x = st(x); h = ir(t60, bright, pre, seed); y = np.stack([sg.fftconvolve(x[:, c], h[:, c]) for c in range(2)], 1); y = hp(y, lowcut); return y if tail else y[:len(x)]

# ---------- samples & soundfont
def load(path, sr=SR):
    x, s = sf.read(path, always_2d=True); x = x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, 1)
    if s != sr: x = sg.resample_poly(x, sr, s, axis=0)
    return x
def smp(name): return load(SP + name + '.flac')
def pitch(x, semi): r = 2 ** (semi / 12); m = int(len(x) / r); i = np.arange(m) * r; i0 = np.minimum(i.astype(int), len(x) - 2); f = (i - i0)[:, None]; return x[i0] * (1 - f) + x[i0 + 1] * f
SF = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
def orch(name, prog, notes, bank=0, gain=.5, dur=None, cc=None, bend=None):
    """notes: (start s, dur s, midi, vel). Rendered dry through fluidsynth."""
    import mido
    mid = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); mid.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo', tempo=500000)); T = lambda s: int(round(s * 1920)); ev = []
    ch = 9 if bank == 128 else 0
    ev += [(0, 0, mido.Message('control_change', channel=ch, control=0, value=bank if bank < 128 else 0)), (0, 1, mido.Message('program_change', channel=ch, program=prog))]
    for s, d, m, v in notes:
        ev.append((T(s) + 4, 3, mido.Message('note_on', channel=ch, note=int(m), velocity=int(np.clip(v, 1, 127))))); ev.append((T(s + d) + 4, 2, mido.Message('note_off', channel=ch, note=int(m), velocity=0)))
    for s, c, v in (cc or []): ev.append((T(s) + 3, 1, mido.Message('control_change', channel=ch, control=c, value=int(np.clip(v, 0, 127)))))
    ev.sort(key=lambda e: (e[0], e[1])); last = 0
    for a, _, m in ev: m.time = a - last; last = a; tr.append(m)
    end = dur or (max(s + d for s, d, _, _ in notes) + 3); tr.append(mido.MetaMessage('end_of_track', time=max(0, T(end) - last)))
    os.makedirs(P + 'audio/stems', exist_ok=True); f = P + 'audio/stems/_' + name; mid.save(f + '.mid')
    subprocess.run(['fluidsynth', '-ni', '-R', '0', '-C', '0', '-g', str(gain), '-r', str(SR), '-O', 'float', '-T', 'wav', '-F', f + '.wav', '-o', 'synth.midi-bank-select=mma' if bank > 0 else 'synth.midi-bank-select=gs', '-o', 'synth.polyphony=512', SF, f + '.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return load(f + '.wav')

class Bus:
    def __init__(s, d=None): s.x = np.zeros((n(d or (TOTAL / FPS + 2.5)), 2))
    def add(s, y, t, g=1., p=0.):
        y = pan(y, p) if (y.ndim == 1 or p) else y; i = n(t)
        if i < 0: y = y[-i:]; i = 0
        m = min(len(y), len(s.x) - i)
        if m > 0: s.x[i:i + m] += y[:m] * g
        return s

# ---------- drums & impacts
def kick(d=.42, f=46, punch=1., g=2.6):
    t = tt(d); ph = 2 * np.pi * np.cumsum(f + 170 * np.exp(-t * 42) + 900 * np.exp(-t * 260)) / SR; x = np.sin(ph) * np.exp(-t * 7.5) * np.minimum(1, (d - t) / .05)
    c = hp(noise(d, 3), 1800) * np.exp(-t * 210) * .35 * punch; return drive(x * 1.1 + c, g)
def sub808(m, d=.9, m2=None, g=2.4, slide=.08):
    t = tt(d); f = np.full(len(t), mtof(m));
    if m2 is not None: k = np.clip((t - d * .45) / slide, 0, 1); f = mtof(m + (m2 - m) * k * k * (3 - 2 * k))
    f = f * (1 + .9 * np.exp(-t * 55)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6) * np.minimum(1, t / .003) * np.minimum(1, (d - t) / .04)
    y = drive(x, g, .22); return lp(y, 2600) + .10 * bp(drive(x, 9), 300, 2400)
def snare(d=.5, body=190):
    t = tt(d); x = np.sin(2 * np.pi * np.cumsum(body + 130 * np.exp(-t * 60)) / SR) * np.exp(-t * 24) * .9; w = noise(d, 11); x = x + bp(w, 900, 9500) * np.exp(-t * 17) * .55 + hp(w, 6000) * np.exp(-t * 34) * .3
    return drive(x, 1.8)
def clap(d=.35):
    t = tt(d); e = np.zeros(len(t));
    for i, o in enumerate((0, .011, .023, .036)): k = t >= o; e[k] += np.exp(-(t[k] - o) * (95 if i < 3 else 16)) * (.7 if i < 3 else 1)
    return drive(bp(noise(d, 12), 700, 7500) * e, 1.6)
def hat(d=.05, seed=5, open_=False):
    d = .28 if open_ else d; t = tt(d); x = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (2 * 205.3, 2 * 369.6, 2 * 304.4, 2 * 522.7, 2 * 800, 2 * 540)) / 6 + .6 * noise(d, seed); return hp(x, 7500, 4) * np.exp(-t * (13 if open_ else 75))
def cowbell(m, d=.32):
    t = tt(d); f = mtof(m); x = np.sign(np.sin(2 * np.pi * f * t)) + np.sign(np.sin(2 * np.pi * f * 1.4815 * t)); x = bp(x, f * .9, f * 5) * (np.exp(-t * 26) * .7 + np.exp(-t * 7) * .45); return drive(x * .8, 2.5)
def boom(d=3., f0=70, f1=27, g=1.6):
    t = tt(d); f = f1 + (f0 - f1) * np.exp(-t * 5); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.7) * np.minimum(1, t / .004); w = lp(noise(d, 21), 220) * np.exp(-t * 5) * 1.2; return fade(drive(x + w * .5, g), .001, .3)
def impact(d=2.6, seed=31, bright=1.):
    t = tt(d); x = boom(d) * .9; w = noise(d, seed); x = x + bp(w, 90, 900) * np.exp(-t * 7) * 1.0 + bp(w, 900, 6000) * np.exp(-t * 19) * .5 * bright + hp(noise(d, seed + 1), 5000) * np.exp(-t * 30) * .25 * bright
    y = np.stack([x, x], 1); r = verb(y * .6, 2.6, 5200, .004, seed=9)[:len(y)]; return fade(drive(y + r * .55, 1.3), 0, .4)
def riser(d, f0=250, f1=9000, tone=True, seed=41):
    t = tt(d); u = t / d; w = np.stack([noise(d, seed), noise(d, seed + 1)], 1); x = sweep(w, f0 * (f1 / f0) ** (u ** 1.4), 1.6, 'bp') * (u ** 2.2)[:, None] * 1.1
    if tone:
        for k in range(5):
            o = (u * 1.0 + k / 5) % 1; f = 110 * 2 ** (o * 4); a = np.sin(np.pi * o) ** 2; s = np.sin(2 * np.pi * np.cumsum(f) / SR) * a * u ** 1.5 * .16; x += np.stack([s, s], 1)
    return x
def whoosh(d=.5, f0=400, f1=4200, seed=51, peakat=.55):
    t = tt(d); u = t / d; e = np.where(u < peakat, (u / peakat) ** 2.2, ((1 - u) / (1 - peakat)) ** 1.6); f = f0 + (f1 - f0) * np.sin(np.pi * np.clip(u / peakat / 2 if False else u, 0, 1)); w = noise(d, seed); return sweep(w, f, 1.1, 'bp') * e * 1.4
def modal(fs, ts, amps, d=1., seed=0, jit=.0):
    t = tt(d); r = np.random.default_rng(seed); x = np.zeros(len(t))
    for f, k, a in zip(fs, ts, amps): x += a * np.sin(2 * np.pi * f * (1 + jit * r.standard_normal()) * t + r.random() * 6.28) * np.exp(-t / k)
    return x
def lockclick(d=.5, size=1., seed=61):
    """heavy steel bolt: click, 45 ms later the bolt drops home"""
    t = tt(d); r = np.random.default_rng(seed); x = np.zeros(len(t))
    for o, g, s in ((0, .5, 1.5), (.046, 1., 1.)):
        i = n(o); q = modal([410 * s / size, 980 * s / size, 1730 * s, 2690 * s, 4120 * s, 6350 * s], [.05, .035, .03, .022, .014, .008], [1, .9, .7, .6, .5, .4], d, seed + int(o * 1000)) + hp(noise(d, seed + 5), 2500) * np.exp(-t * 420) * 1.6 + lp(noise(d, seed + 6), 260) * np.exp(-t * 70) * 1.5; x[i:] += q[:len(t) - i] * g
    return drive(x * .55, 1.6)
def stonecrack(d=.7, seed=71, grains=26, big=1.):
    r = np.random.default_rng(seed); x = np.zeros(n(d));
    for i in range(grains):
        o = r.random() ** 2.4 * d * .7; k = n(.02 + .05 * r.random()); t = np.arange(k) / SR; f = 500 * 2 ** (r.random() * 3.4); g = r.standard_normal(k) * np.exp(-t * (90 + 260 * r.random())); g = bp(g, f * .6, min(f * 2.2, 15000), 1) * (.3 + r.random()) * (2.2 if i < 3 else 1); j = n(o); x[j:j + k] += g[:max(0, len(x) - j)][:k]
    t = tt(d); x += lp(noise(d, seed + 1), 300) * np.exp(-t * 26) * .9 * big; return drive(x * 1.5, 1.7)
def heartbeat(d=.8):
    t = tt(d); x = np.zeros(len(t))
    for o, g, f in ((0, 1., 52), (.19, .7, 60)): i = n(o); u = t[:len(t) - i]; x[i:] += g * np.sin(2 * np.pi * np.cumsum(f + 38 * np.exp(-u * 48)) / SR) * np.exp(-u * 17) * np.minimum(1, u / .004)
    return lp(drive(x, 1.7), 900)
def tick(d=.06, f=2100, seed=81): t = tt(d); return modal([f, f * 1.52, f * 2.41, f * 3.3], [.008, .006, .004, .003], [1, .7, .5, .3], d, seed) + hp(noise(d, seed), 4000) * np.exp(-t * 700) * .5
def chain(d=.9, seed=91, hits=16):
    r = np.random.default_rng(seed); x = np.zeros((n(d), 2))
    for i in range(hits):
        o = r.random() ** 1.6 * d * .75; b = 1500 * 2 ** (r.random() * 1.6); q = modal([b, b * 1.47, b * 2.09, b * 2.76, b * 3.9], [.09, .07, .05, .035, .02], [1, .8, .7, .5, .4], .3, seed + i, .01) * (.25 + r.random()) ; j = n(o); m = min(len(q), len(x) - j); a = r.random() * 1.4 - .7; x[j:j + m] += pan(q[:m], a) * .35
    return x
def limiter(x, ceil=.89, look=.004, rel=.09):
    # true-peak: detect on a 4x oversampled copy, apply smooth look-ahead gain
    from scipy.ndimage import maximum_filter1d
    up = np.abs(sg.resample_poly(x, 4, 1, axis=0)).max(1)[:4 * len(x)].reshape(-1, 4).max(1); a = np.maximum(up, np.abs(x).max(1)); k = n(look)
    a = maximum_filter1d(a, 2 * k + 1); g = np.minimum(1, ceil / np.maximum(a, 1e-9)); g = _rel(g, np.exp(-1 / (rel * SR))); w = np.hanning(2 * k + 1); w /= w.sum(); g = np.convolve(np.pad(g, k, mode='edge'), w, 'valid') if len(g) < 1e5 else sg.oaconvolve(np.pad(g, k, mode='edge'), w, 'valid')
    return x * np.minimum(g, 1)[:, None]
@njit(cache=True)
def _rel(g, c):
    y = np.empty_like(g); s = 1.
    for i in range(len(g)): s = g[i] if g[i] < s else g[i] + (s - g[i]) * c; y[i] = s
    return y
@njit(cache=True)
def _env(a, at, rl):
    y = np.empty_like(a); s = 0.
    for i in range(len(a)): s = a[i] + (s - a[i]) * (at if a[i] > s else rl); y[i] = s
    return y
def comp(x, thr=-18, ratio=3., at=.008, rl=.12, make=0., key=None):
    k = np.abs(key if key is not None else x); k = k.max(1) if k.ndim == 2 else k; e = 20 * np.log10(_env(k, np.exp(-1 / (at * SR)), np.exp(-1 / (rl * SR))) + 1e-9); g = db(-np.maximum(0, e - thr) * (1 - 1 / ratio) + make); return x * (g[:, None] if x.ndim == 2 else g)
def lufs(x):
    y = shelf(x, 1500, 4.0); y = hp(y, 38, 2); b = n(.4); h = n(.1); p = np.array([(y[i:i + b] ** 2).mean(0).sum() for i in range(0, len(y) - b, h)]); l = -.691 + 10 * np.log10(p + 1e-12); g = p[l > -70]; r = -.691 + 10 * np.log10(g.mean()) - 10; return -.691 + 10 * np.log10(p[l > max(r, -70)].mean())
