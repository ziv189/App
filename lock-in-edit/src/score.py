"""LOCK IN - original score + sound design. 150 BPM, F minor -> F major. Writes stems; mix.py balances them."""
import sys
from dsp import *
X = P + 'assets/sfx/'
def sfx(i, t0=0., d=None, a=.003, b=.06):
    f = X + f'{i}.wav'; f = f if os.path.exists(f) else X + f'{i}.mp3'; x = load(f)[n(t0):]; x = x[:n(d)] if d else x; return fade(x, a, min(b, len(x) / SR * .5))
def pk(i, d=None, pre=.02, **k):
    """sample trimmed so its loudest moment sits `pre` s after the start"""
    f = X + f'{i}.wav'; f = f if os.path.exists(f) else X + f'{i}.mp3'; x = load(f); m = np.abs(x).max(1).argmax(); s = max(0, m - n(pre)); x = x[s:]; return fade(x[:n(d)] if d else x, .002, k.get('b', .1))
def save(name, b): np.save(P + f'audio/stems/{name}.npy', b.x.astype(np.float32)); print(name, 'peak %.2f' % np.abs(b.x).max(), 'rms %.3f' % np.sqrt((b.x ** 2).mean()), flush=True)
F1, Db2, Bb1, C2, Ab1, Eb2 = 29, 37, 34, 36, 32, 39
T_CUT = sec(TURN)                      # everything dies here
CH1 = [(F1, [53, 56, 60, 65]), (F1, [53, 56, 60, 65]), (C2, [52, 55, 60, 67]), (Db2, [53, 56, 61, 65]), (Bb1, [53, 58, 61, 65]), (Db2, [53, 56, 61, 68]), (Ab1, [56, 60, 63, 68]), (C2, [52, 58, 60, 67])]
CH2 = [(F1, [53, 60, 65, 68]), (Db2, [53, 61, 65, 68]), (Ab1, [56, 60, 63, 68]), (Eb2, [55, 58, 63, 67]), (Db2, [53, 61, 65, 73]), (C2, [52, 60, 64, 72])]

def intro():
    d = T_CUT; t = tt(d); u = t / d
    # --- drone: low F stack breathing open
    b = Bus(); x = supersaw(mtof(29), d, 5, .006, 1) * .8 + supersaw(mtof(36), d, 5, .007, 2) * .45 + supersaw(mtof(41), d, 7, .009, 3) * .35
    f = 95 + 55 * np.sin(2 * np.pi * .11 * t) + 420 * u ** 3; x = sweep(x, f, .8); x += (np.sin(2 * np.pi * mtof(29) * t) * .22)[:, None]; x = drive(x, 1.4) * np.minimum(1, t / .5)[:, None] * (.55 + .45 * u[:, None]); b.add(x, 0, .5)
    y = supersaw(mtof(60), d - 9.6, 7, .02, 5); uu = np.linspace(0, 1, len(y)); y = sweep(y, 200 + 3000 * uu ** 2.5, 1.2) * (uu ** 1.8)[:, None]; b.add(y, 9.6, .20)   # C pedal rising under the swipes
    save('in_drone', b)
    # --- piano motif: F Ab G C, unresolved
    b = Bus(); N = [(0.8, 65, 58), (1.6, 68, 54), (2.4, 67, 58), (3.2, 60, 70), (3.2, 41, 66), (3.2, 29, 60), (6.4, 65, 56), (7.2, 68, 52), (8.0, 72, 60), (8.0, 37, 58), (9.6, 70, 54), (10.4, 68, 54), (11.2, 67, 58), (11.2, 34, 56), (12.8, 65, 50), (14.4, 64, 62), (14.4, 36, 62), (16.0, 67, 56), (17.6, 70, 60)]
    p = orch('piano', 0, [(s, 2.6, m, v) for s, m, v in N], bank=8, gain=.9, dur=20); p = lp(hp(p, 45), 2300); p = p * .8 + verb(p, 3.8, 3600, .03, seed=4)[:len(p)] * .035; p = p[:n(T_CUT)]; b.add(p, 0, 1.5); save('in_piano', b)
    # --- choir + low strings
    b = Bus(); q = [(3.2, 3.3, [41, 48, 56, 60], 74), (6.4, 1.7, [41, 48, 53, 60], 62), (8.0, 3.2, [37, 49, 53, 56, 61], 78), (11.2, 1.6, [34, 46, 53, 58, 61], 70), (12.8, 1.7, [34, 46, 53, 58, 62], 74), (14.4, 4.9, [36, 48, 52, 55, 60], 92)]
    c = orch('choir_in', 53, [(s, l, m, v) for s, l, ms, v in q for m in ms], gain=.7, dur=22); c2 = orch('choir_aa', 52, [(s, l, m, v) for s, l, ms, v in q for m in ms[:3]], gain=.6, dur=22); c = c + c2 * .6
    c = c * .5 + verb(lp(c, 5200), 4.2, 5000, .03, seed=5)[:len(c)] * .06; b.add(c[:n(T_CUT)], 0, 1.25)
    root = lambda s: 41 if s < 8 else (37 if s < 11.2 else (34 if s < 14.4 else 36)); nn = []
    s = 6.4
    while s < T_CUT - .01:
        k = (s - 6.4) / (T_CUT - 6.4); st_ = .2 if s < 14.4 else (.2 if s < 17.6 else .1); nn += [(s, st_ * .8, root(s) + 12, 34 + 70 * k), (s, st_ * .8, root(s), 34 + 66 * k)];
        if s >= 14.4: nn.append((s, st_ * .8, [60, 64, 67, 70, 72][int((s - 14.4) / .4) % 5] + (12 if s > 17.6 else 0), 30 + 78 * k))
        s = round(s + st_, 3)
    o = orch('cello_in', 48, nn, bank=0, gain=.7, dur=20); o = hp(o, 60); o = o * .75 + verb(o, 2.2, 5200, .015, seed=6)[:len(o)] * .03; b.add(o[:n(T_CUT)], 0, .95)
    tr = orch('trem', 44, [(14.4 + i * .8, .85, m, 50 + 9 * i) for i, m in enumerate((72, 73, 76, 79, 82, 84))] + [(14.4 + i * .8, .85, m - 12, 46 + 9 * i) for i, m in enumerate((72, 73, 76, 79, 82, 84))], gain=.6, dur=20); tr = hp(tr, 250); tr = tr * .7 + verb(tr, 2.8, 7000, .02, seed=8)[:len(tr)] * .04; b.add(tr[:n(T_CUT)], 0, 1.0); save('in_orch', b)
    # --- clock, heart
    b = Bus();
    for i in range(int(T_CUT / .4)):
        s = i * .4; g = .10 + .16 * (s / T_CUT); k = tick(.06, 2250 if i % 2 else 1650, 81); b.add(pan(k, .35 if i % 2 else -.35), s, g * (1 if i % 2 == 0 else .7)); b.add(verb(k, 1.1, 7000, .01, seed=12), s, g * .035)
    hb = heartbeat(); s = 3.2
    while s < T_CUT - .05: b.add(st(hb), s, .42 + .38 * (s / T_CUT)); s += 1.6 if s < 14.4 else (.8 if s < 17.6 else .4)
    save('in_pulse', b)
    # --- design
    b = Bus(); b.add(sfx(2858, 0, 1.1), .0, .28); b.add(st(boom(2.4, 58, 29)), .0, .5); r = np.random.default_rng(3)
    for i in range(70):                                      # the phone's little digital glitter
        s = r.random() ** .8 * 6.2; f = 2100 * 2 ** (r.integers(0, 13) / 12 + r.integers(0, 2)); q = np.sin(2 * np.pi * f * tt(.09)) * np.exp(-tt(.09) * 60); b.add(pan(q, r.random() * 1.6 - .8), s, .016 + .012 * r.random())
    sw = lp(noise(.22, 44), 5200) * np.sin(np.pi * np.linspace(0, 1, n(.22))) ** 2
    for s in (.55, 1.2, 1.95, 2.6): b.add(pan(sw, .2), s, .045)
    w = sfx(784); m = np.abs(w).max(1).argmax(); rv = verb(impact(1.2), 2.2, 5000)[::-1][-n(1.3):]; rv = rv / np.abs(rv).max(); b.add(fade(rv, .3, .004), 3.2 - 1.3, .34)
    b.add(impact(3.2, 33, .5), 3.2, .62); b.add(pk(498, 3.2), 3.2, .35); b.add(pk(3057, 2.6), 6.4, .22)
    for s, g in ((6.42, .55), (7.1, .3), (7.55, .42)): b.add(verb(chain(.9, int(s * 100)), 1.6, 7000, .01, seed=13), s, g * .05); b.add(chain(.9, int(s * 100)), s, g)
    b.add(fade(sfx(1330, 2, 8.4), 1.2, 1.4), 5.4, .55); b.add(fade(lp(sfx(1177, 30, 8.5), 700), 1.5, 1.5), 5.6, .10); b.add(st(boom(2.6, 62, 27)), 8.0, .62)
    v = np.sign(np.sin(2 * np.pi * 156 * tt(.34))) * .4 + np.sin(2 * np.pi * 312 * tt(.34)) * .3; v = lp(bp(v, 120, 1800), 1500) * np.minimum(1, np.minimum(tt(.34) / .02, (.34 - tt(.34)) / .03))    # buzz buzz
    for s in (11.24, 11.49): b.add(st(v[:n(.2)] * np.linspace(1, 1, n(.2))), s, .24)
    b.add(sfx(2356), 11.24, .35); b.add(st(boom(1.8, 66, 30)), 12.0, .5); s = 12.2; r = np.random.default_rng(9)
    while s < 14.35: b.add(pan(lp(pitch(sfx([2354, 2356, 2358][r.integers(0, 3)]), r.integers(-3, 8)), 9000), r.random() * 1.5 - .75), s, .10 + .10 * (s - 12.2) / 2.2); s += .33 * (1 - .75 * (s - 12.2) / 2.2) + .02
    b.add(sfx(1393, .3, 2.0), 12.2, .10); save('in_fx', b)
    # --- swipes + the climb
    b = Bus(); N_ = len(SWIPES)
    for i, f in enumerate(SWIPES):
        s = f / FPS; nx = (SWIPES[i + 1] / FPS if i < N_ - 1 else T_CUT); L = np.clip((nx - s) * 1.35, .10, .5); y = whoosh(L, 380 * 1.05 ** i, 3000 * 1.05 ** i, 50 + i, .32); b.add(pan(y, .5 * (-1) ** i), s - .02, .46 + .02 * i)
        k = tick(.07, 900 * 2 ** (i / 12), 30 + i); b.add(st(k), s, .42); g = np.sin(2 * np.pi * mtof(60 + i) * tt(.16)) * np.exp(-tt(.16) * 26); b.add(st(g), s, .13)
    rr = riser(4.8, 180, 9500); b.add(rr, 14.4, .55); s = 16.0
    while s < T_CUT - .005:
        q = (s - 16.0) / 3.2; b.add(st(snare(.16, 210)), s, .05 + .33 * q ** 1.6); s += .2 if s < 17.6 else (.1 if s < 18.4 else .05)
    b.add(fade(sfx(794, 6.2, 4.95), .8, .01), T_CUT - 4.95, .30); save('in_rise', b)

def silence_():
    b = Bus(); t0 = T_CUT; t = tt(1.7); b.add(st(np.sin(2 * np.pi * 6150 * t) * np.exp(-t * 2.4)), t0, .020); b.add(st(boom(1.6, 48, 24, 1.1)), t0, .30)       # ears ringing
    br = sfx(2232, .95, 1.15, .15, .25); b.add(hp(br, 300), t0 + .02, .55)
    # light finds the gap: glass F major shimmer
    d = 2.36; t = tt(d); u = t / d; x = np.zeros((len(t), 2));
    for i, m in enumerate((65, 72, 77, 81, 84, 89)): y = np.sin(2 * np.pi * mtof(m) * (1 + .0008 * np.sin(2 * np.pi * (3 + i * .37) * t)) * t + i); x += pan(y * np.clip((u - i * .07) / .5, 0, 1) ** 2, (-1) ** i * .6) * .11 / (1 + i * .25)
    b.add(verb(x, 2.4, 8000, .01, seed=15)[:n(d)] * .035 + x * .5, t0 + .0, .60)
    for i, (s, g) in enumerate(((20.80, .55), (21.22, .4), (21.52, .5), (21.78, .55), (21.94, .55), (22.06, .6), (22.15, .7), (22.23, .8), (22.29, .9))): b.add(pan(stonecrack(.6, 70 + i, 14 + i * 2, .5 + .06 * i), .4 * (-1) ** i), s, g * .62); b.add(verb(stonecrack(.4, 70 + i, 12), 1.8, 6000, .01, seed=16), s, g * .035)
    b.add(pk(2937, .8), 20.80, .35); rv = verb(impact(1.4), 2.4, 7000)[::-1][-n(1.35):]; rv = fade(rv / np.abs(rv).max(), .4, .003); b.add(rv, 22.33 - 1.35, .50); b.add(riser(1.5, 500, 11000, False, 47), 20.83, .34)
    x = b.x; g = np.ones(len(x)); a, c = n(22.335), n(22.40); g[a:c] = 0; g[a - 240:a] = np.linspace(1, 0, 240); b.x = x * g[:, None]; save('silence', b)

def drums():
    kc = Bus(); CK = drive(bp(noise(.05, 77), 1500, 6500) * np.exp(-tt(.05) * 130) * 2 + np.sin(2 * np.pi * np.cumsum(240 + 1400 * np.exp(-tt(.05) * 160)) / SR) * np.exp(-tt(.05) * 60) * .8, 2.2)
    k = Bus(); s_ = Bus(); h = Bus(); K = kick(); K2 = kick(.34, 50, 1.4, 3.2); bdt = smp('bd_tek')[:, 0]; bdt = bdt / np.abs(bdt).max(); sn = snare(); cl = clap(); sh = smp('drum_snare_hard')[:, 0]; sh /= np.abs(sh).max()
    lay = sn * .75; lay[:len(cl)] += cl * .6; m = min(len(lay), len(sh)); lay[:m] += sh[:m] * .55; lay = drive(lay, 1.5); snv = verb(lay, 1.5, 7500, .008, seed=17, lowcut=300) * .055
    acc = lambda q: 1. if q == 0 else (.86 if q % 4 == 0 else .74)
    for (B0, KP, last) in ((DROP1, KICK1, 7), (DROP2, KICK2, 4)):
        for i, kp in enumerate(KP):
            t0 = sec(B0 + i); fill = (B0 == DROP1 and i == 7) or (B0 == DROP2 and i >= 4)
            for q in kp: y = (K2 if fill else K); k.add(st(y), t0 + q * .1, acc(q) * (.8 if fill else 1)); k.add(st(bdt[:n(.3)]), t0 + q * .1, .22 * acc(q)); kc.add(st(CK), t0 + q * .1, acc(q))
            if i < last: s_.add(st(lay), t0 + .8, .95); s_.add(snv, t0 + .8, 1.); s_.add(pk(563, 1.6), t0 + .8, .30)
            for q in range(16):                       # hats: 8ths, rolling 32nds into the turn of the bar
                if B0 == DROP1 and q % 2 and not (12 <= q): continue
                g = .20 if q % 4 == 0 else (.14 if q % 2 == 0 else .10); h.add(pan(hat(.05, 5 + q), .25 * (-1) ** q), t0 + q * .1, g)
                if (B0 == DROP1 and i % 2 and q >= 12) or (B0 == DROP2 and q in (7, 15)): h.add(pan(hat(.04, 60 + q), -.3), t0 + q * .1 + .05, .11)
            if i % 2 == 1 and i < last: h.add(st(hat(open_=True)), t0 + 1.0, .20)
    cr = smp('drum_splash_hard'); cy = smp('drum_cymbal_hard'); cr = cr / np.abs(cr).max(); cy = cy / np.abs(cy).max()
    for b_, g in ((14, 1.), (16, .6), (18, .7), (20, .6), (25, 1.), (27, .7), (29, .7)): h.add(hp(cy, 260), sec(b_), .42 * g); h.add(hp(cr, 300), sec(b_), .30 * g)
    s = sec(29)                                       # snare roll into the void
    while s < sec(END) - .002: q = (s - sec(29)) / 3.2; s_.add(st(snare(.18, 205)), s, .12 + .5 * q ** 1.3); s += .2 if q < .25 else (.1 if q < .5 else .05)
    for q in range(8): s_.add(st(lay), sec(21) + .8 + q * .1, .22 + .09 * q)
    save('dr_kick', k); save('dr_click', kc); save('dr_snare', s_); save('dr_hat', h)

def bass():
    b = Bus(); mb = Bus()
    for (B0, KP, CH) in ((DROP1, KICK1, CH1), (DROP2, KICK2, CH2)):
        for i, kp in enumerate(KP):
            r = CH[i][0]; nxt = CH[i + 1][0] if i + 1 < len(CH) else r
            for j, q in enumerate(kp):
                e = kp[j + 1] if j + 1 < len(kp) else 16; d = (e - q) * .1;
                if d < .06: continue
                m2 = nxt if (j == len(kp) - 1 and nxt != r and d > .3) else (r + 12 if (q == 10 and i % 2 and d > .3) else None); b.add(st(sub808(r, d, m2)), sec(B0 + i) + q * .1, .85)
                g_ = supersaw(mtof(r + 12), d, 5, .011, 60 + j); g_ = drive(sweep(g_, 260 + 1900 * np.exp(-tt(d) * 6.5), 1.3), 3.4); g_ = hp(bp(g_, 170, 3800), 170) * np.minimum(1, (d - tt(d)) / .02)[:, None]; mb.add(g_, sec(B0 + i) + q * .1, .5)
    save('bass', b); save('midbass', mb)

def braam(ms, d=2.6, seed=0, open_=1900):
    t = tt(d); x = sum(supersaw(mtof(m) * (1 - .018 * np.exp(-t * 9)), d, 7, .010, seed + i) * g for i, (m, g) in enumerate(ms)); f = 140 + open_ * np.exp(-((t - .10) / .55) ** 2 * .9) * np.minimum(1, t / .05) + 300 * np.exp(-t * 1.2); x = sweep(x, f, .85); x = drive(x * 1.4, 2.4) * (np.minimum(1, t / .012) * np.exp(-t * .75))[:, None]; return fade(x + verb(x, 2.6, 4200, .01, seed=18)[:len(x)] * .05, .001, .3)

def orchestra():
    b = Bus(); s8 = Bus(); c_ = Bus(); br = Bus(); ld = Bus()
    # ostinato: relentless 16ths
    pat = [0, 7, 12, 7, 15, 12, 7, 12, 0, 7, 12, 7, 19, 15, 12, 7]; nn = []; nh = []
    for (B0, CH, up) in ((DROP1, CH1, 0), (DROP2, CH2, 12)):
        for i, (r, ch) in enumerate(CH):
            base = r + 24 if r < 36 else r + 12; third = 4 if (r in (Db2, Ab1, Eb2, C2)) else 3
            for q in range(16):
                iv = pat[q]; iv = iv if iv not in (15,) else 12 + third; v = 104 if q % 4 == 0 else 78; nn.append((sec(B0 + i) + q * .1, .085, base + iv + up, v)); nn.append((sec(B0 + i) + q * .1, .085, base + iv - 12 + up, v - 8))
                if B0 == DROP2: nh.append((sec(B0 + i) + q * .1, .085, ch[(q * 3) % len(ch)] + 24, 70 + (14 if q % 4 == 0 else 0)))
    o = orch('ostinato', 48, nn, gain=.7, dur=52); o = hp(shelf(o, 3500, 4), 130); o = o + .35 * drive(o * 3, 2.); b.add(o + verb(o, 1.6, 7000, .012, seed=19)[:len(o)] * .03, 0, .9)
    o2 = orch('arp', 48, nh, bank=20, gain=.6, dur=52); o2 = hp(o2, 400); b.add(o2 + verb(o2, 1.8, 8000, .012, seed=20)[:len(o2)] * .035, 0, .55); save('strings', b)
    # choir: held chords + stabs
    q = []
    for (B0, CH) in ((DROP1, CH1), (DROP2, CH2)):
        for i, (r, ch) in enumerate(CH): q += [(sec(B0 + i), 1.56, m, 104) for m in ch] + [(sec(B0 + i), 1.56, ch[0] - 12, 96)] + ([(sec(B0 + i), 1.56, m + 12, 100) for m in ch[1:3]] if B0 == DROP2 else [])
    ch = orch('choir', 52, q, gain=.75, dur=52); ch = hp(ch, 140); ch = ch + .25 * drive(ch * 2.5, 2); ch = ch * .8 + verb(ch, 3.0, 6500, .02, seed=21)[:len(ch)] * .05; c_.add(ch, 0, 1.); save('choir', c_)
    # brass: the motif, now a war cry
    N1 = [(15, 0, 65, 2), (15, 2, 68, 2), (16, 0, 67, 1.5), (16, 1.5, 60, 2.4), (17, 0, 65, 2), (17, 2, 68, 2), (18, 0, 70, 2), (18, 2, 68, 1), (18, 3, 67, 1), (19, 0, 65, 2), (19, 2, 73, 2), (20, 0, 72, 3.8), (21, 0, 67, 1), (21, 1, 70, 1), (21, 2, 72, 1.6)]
    N2 = [(25, 0, 72, 1.5), (25, 1.5, 75, .5), (25, 2, 77, 2), (26, 0, 77, 1.5), (26, 1.5, 75, .5), (26, 2, 73, 2), (27, 0, 72, 1.5), (27, 1.5, 75, .5), (27, 2, 80, 2), (28, 0, 79, 2), (28, 2, 75, 2), (29, 0, 77, 1), (29, 1, 80, 1), (29, 2, 82, 1), (29, 3, 84, 1), (30, 0, 84, 3.9)]
    hn = [(sec(a, c), d * .4 * .97, m - 0, 116) for a, c, m, d in N1] + [(sec(a, c), d * .4 * .97, m - 12, 112) for a, c, m, d in N1 + N2] + [(sec(a, c), d * .4 * .97, m, 118) for a, c, m, d in N2]
    y = orch('horns', 60, hn, gain=.8, dur=52) * 1. + orch('bones', 57, [(a, c, m - 12, v) for a, c, m, v in hn], gain=.7, dur=52) * .7 + orch('brs', 61, hn, gain=.6, dur=52) * .55; y = y + .4 * drive(y * 2.5, 2.2); y = hp(y, 110); br.add(y * .8 + verb(y, 2.2, 6000, .015, seed=22)[:len(y)] * .045, 0, 1.)
    for i, b0 in enumerate((14, 16, 18, 20, 25, 27, 29)):
        r = (CH1 + CH2)[b0 - 14 if b0 < 22 else 8 + b0 - 25][0]; br.add(braam([(r, 1.), (r + 7, .5), (r + 12, .7), (r + 24, .25)], 2.9, 100 + i), sec(b0), .85 if b0 in (14, 25) else .55)
    save('brass', br)
    for a, c, m, d in N2:                              # a hint of drift-phonk in the last climb
        for e in np.arange(0, d, .5): x = cowbell(m - 12); ld.add(st(x), sec(a, c + e), .5 if e == 0 else .28)
    ld.x = ld.x + verb(ld.x, 1.2, 6000, .01, seed=23)[:len(ld.x)] * .03; save('cowbell', ld)

def drop_fx():
    b = Bus(); t0 = sec(DROP1); b.add(pk(788, 4.5, .01), t0, .75); b.add(pk(1703, 5.0, .02), t0, .60); b.add(impact(4., 35, 1.3), t0, .85); b.add(st(boom(3.6, 92, 26, 2.)), t0, .7); b.add(stonecrack(1.4, 77, 60, 1.2), t0, .55); b.add(sfx(403, 1.6, 3.2, .05, 1.2), t0 + .15, .30)
    for b_, g in ((16, .45), (18, .5), (20, .45)): b.add(impact(2.4, 36 + b_, 1.), sec(b_), g)
    for b_, q in ((15, 0), (15, 2), (17, 0), (18, 0)): b.add(pk(2182, .4), sec(b_, q), .35); b.add(pk(1143, 1.8, .03), sec(b_, q), .22)
    b.add(st(lockclick(.6, 1.4)), sec(16), .75); b.add(pk(187, 2.4, .05), sec(16), .35); b.add(verb(lockclick(.5, 1.4), 2.2, 5000, .01, seed=24), sec(16), .06)
    PUN = [sec(19, q) for q in range(4)] + [sec(20, q * .5) for q in range(8)]
    for i, s in enumerate(PUN): b.add(pk([2053, 2155, 2145][i % 3], .5, .012), s, .42)
    b.add(pk(1300, 4., .02), sec(16), .42); b.add(pk(1279, 3., .02), sec(14, 2), .28)
    for i in range(4):                                       # they scroll: flick, flick, flick / you build: brick by brick
        b.add(pan(whoosh(.34, 700, 5200, 70 + i, .3), .3 * (-1) ** i), sec(17, i) - .01, .55); b.add(st(tick(.07, 1500 * 2 ** (i / 12), 80 + i)), sec(17, i), .5)
        b.add(pk(3057, 1.2, .01), sec(18, i), .34); b.add(pk(833, .7, .01), sec(18, i), .22); b.add(stonecrack(.4, 500 + i, 14, 1.3), sec(18, i), .42)
    ru = np.stack([lp(noise(1.6, 90 + c), 420) for c in range(2)], 1) * (np.linspace(0, 1, n(1.6))[:, None] ** .7) ; ru = drive(ru * 2.2, 2.) ; b.add(fade(ru, .05, .02), sec(21), .55); b.add(fade(sfx(1721, .8, 1.6), .02, .05), sec(21), .30)
    b.add(st(lockclick(.35, .9, 77)), sec(15) - .10, .45)
    for s in (sec(15) - .28, sec(17) - .28, sec(19) - .28, sec(25) - .5): b.add(st(whoosh(.42, 300, 5200, int(s * 10), .8)), s, .45)
    b.add(riser(1.6, 400, 9000, True, 49), sec(21), .45); save('dr_fx', b)
    # --- the break: shards coming home
    b = Bus(); t0 = sec(BREAK); b.add(pk(2901, 4.6, .01), t0, .42); b.add(st(boom(3.2, 60, 26)), t0, .75); r = np.random.default_rng(17); sc_ = [65, 68, 72, 77, 80, 84, 89, 92]
    ts = t0 + .5 + (sec(24, 2) - t0 - .5) * (1 - (1 - np.linspace(0, 1, 46)) ** 1.0) ** .62;
    for i, s in enumerate(ts):
        q = i / 46; b.add(pan(stonecrack(.22, 200 + i, 5, .5) * .6 + lockclick(.22, .55, 300 + i) * .22, r.random() * 1.7 - .85), s, .20 + .32 * q); m = sc_[r.integers(0, 8)]; g = np.sin(2 * np.pi * mtof(m) * tt(.7)) * np.exp(-tt(.7) * 7) + .4 * np.sin(2 * np.pi * mtof(m) * 2.76 * tt(.7)) * np.exp(-tt(.7) * 14); b.add(pan(g, r.random() * 1.6 - .8), s, .030 + .03 * q)
    b.add(st(lockclick(.7, 1.7)), sec(24, 2), .95); b.add(impact(2.0, 39, .8), sec(24, 2), .55); b.add(st(heartbeat()), sec(23), .8); b.add(st(heartbeat()), sec(24), .85)
    x = verb(b.x, 2.6, 6500, .015, seed=25)[:len(b.x)] * .035; b.x = b.x + x; rv = verb(impact(1.4), 2.4, 7000)[::-1][-n(.78):]; b.add(fade(rv / np.abs(rv).max(), .2, .003), sec(25) - .80, .55); a, c = n(sec(25) - .035), n(sec(25)); b.x[a:c] = 0; save('br_fx', b)
    b = Bus(); p = orch('piano2', 0, [(sec(22), 3, 65, 74), (sec(22), 4, 37, 64), (sec(22), 4, 49, 56), (sec(22, 2), 3, 68, 68), (sec(23), 3, 67, 72), (sec(23), 4, 39, 64), (sec(23), 3, 51, 54), (sec(23, 2), 3, 72, 74), (sec(24), 2, 77, 78), (sec(24), 2, 36, 70), (sec(24), 2, 48, 60), (sec(24, 1), 2, 79, 74), (sec(24, 2), 2, 84, 84)], bank=8, gain=.9, dur=46); p = lp(hp(p, 45), 3800); b.add(p + verb(p, 3.6, 4800, .025, seed=26)[:len(p)] * .04, 0, 1.5)
    c = orch('choir2', 53, [(sec(22), 1.6, m, 84) for m in (49, 56, 61, 65, 68)] + [(sec(23), 1.6, m, 92) for m in (51, 58, 63, 67, 70)] + [(sec(24), 1.52, m, 104) for m in (48, 55, 60, 64, 67, 72)], gain=.8, dur=46); b.add(c * .55 + verb(c, 3.8, 5600, .025, seed=27)[:len(c)] * .06, 0, 1.1)
    a = n(sec(25) - .035); b.x[a:] = 0; b.x[a - 240:a] *= np.linspace(1, 0, 240)[:, None]; save('br_music', b)

def circles():
    b = Bus(); C_ = circle_cuts()
    for i, f in enumerate(C_):
        s = f / FPS; nx = (C_[i + 1] if i + 1 < len(C_) else bar(END)) / FPS; d = min(.5, (nx - s) * 1.6); k = tick(.05, 1300 * 2 ** (min(i, 40) / 24), 400 + i); b.add(st(k), s, .55 if i < 20 else .34); m = 65 + i * .5; g = np.sin(2 * np.pi * mtof(m) * tt(d)) * np.exp(-tt(d) * 9) * np.minimum(1, tt(d) / .002); b.add(st(fade(g, 0, .01)), s, .15)
        if i < 12: b.add(st(whoosh(.34, 260, 3600, 500 + i, .82)), s - .28, .30); b.add(st(lockclick(.3, .8, 520 + i)), s, .34)
    b.add(pk(2901, 4., .01), sec(25), .45); b.add(impact(3.4, 41, 1.2), sec(25), .75); b.add(pk(1703, 3., .02), sec(25), .28); b.add(riser(3.2, 220, 12000, True, 43), sec(29), .75); r = tt(1.6); f = 180 * 2 ** (r / 1.6 * 4.4); b.add(st(np.sin(2 * np.pi * np.cumsum(f) / SR) * (r / 1.6) ** 2), sec(30), .20)
    a = n(sec(END)); b.x[a:] = 0; b.x[a - 200:a] *= np.linspace(1, 0, 200)[:, None]; save('circ_fx', b)

def ending():
    b = Bus(); t0 = sec(END); b.add(st(boom(2.2, 50, 24, 1.1)), t0, .42); t = tt(1.5); b.add(st(np.sin(2 * np.pi * 5600 * t) * np.exp(-t * 3)), t0, .014)
    p = orch('choir3', 53, [(t0 + .12, 2.3, m, 60) for m in (53, 60, 65, 69, 72)], gain=.8, dur=54); p = p * .4 + verb(p, 3.6, 5200, .02, seed=28)[:len(p)] * .055; a = n(sec(TITLE, 1.86)); p[a:] = 0; p[a - 1200:a] *= np.linspace(1, 0, 1200)[:, None]; b.add(p, 0, .55)
    for i, f in enumerate(LETTERS): b.add(pan(lockclick(.3, .75 + .06 * i, 600 + i), -.5 + .2 * i), f / FPS, .55 + .05 * i); b.add(st(tick(.05, 1500, 610 + i)), f / FPS, .3)
    s = SLAM / FPS; b.add(st(lockclick(.9, 1.9, 650)), s, 1.05); b.add(pk(2853, 1.0, .02), s, .45); b.add(impact(4., 45, 1.6), s, .8); b.add(pk(2908, 4., .01), s, .5); b.add(st(boom(3.8, 84, 21.8 * 2, 1.8)), s, .42); b.add(verb(lockclick(.6, 1.9, 651), 3.2, 5200, .01, seed=29), s, .07)
    b.add(braam([(29, 1.), (36, .5), (41, .7), (45, .35), (53, .4), (57, .3)], 3.6, 140, 2600), s, .85); q = [(s, 3.2, m, 108) for m in (41, 48, 53, 57, 60, 65, 69)]; c = orch('choir4', 52, q, gain=.8, dur=60); b.add(shelf(c * .8 + verb(c, 4., 7000, .02, seed=30)[:len(c)] * .055, 3500, 5), 0, 2.2); h = orch('horn4', 60, [(s, 3., m, 104) for m in (41, 53, 57, 60, 65)], gain=.8, dur=60); b.add(shelf(h * .8 + verb(h, 3.2, 5200, .02, seed=31)[:len(h)] * .04, 2500, 4), 0, 1.6)
    p = orch('piano3', 0, [(s, 4, 29, 90), (s, 4, 41, 84), (s, 3, 53, 70), (s + .8, 3, 65, 66), (s + 1.2, 3, 69, 64), (s + 1.6, 3, 67, 64), (s + 2.0, 3.5, 72, 72), (s + 2.0, 3.5, 77, 60)], bank=8, gain=.9, dur=60); p = lp(hp(p, 40), 4200); b.add(p + verb(p, 4., 5000, .025, seed=32)[:len(p)] * .05, 0, 3.0); b.add(pk(2849, 1.1, .02), s, .5); save('end', b)

if __name__ == '__main__':
    os.makedirs(P + 'audio/stems', exist_ok=True); F = dict(intro=intro, silence=silence_, drums=drums, bass=bass, orch=orchestra, dropfx=drop_fx, circles=circles, ending=ending)
    for a in (sys.argv[1:] or F): F[a]()
