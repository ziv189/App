# Puffs of powder snow for the spray: little films of 36 moments, lit from six sides, so that in the game every puff can be
# lit by the real sun and the real sky around it (src/view/spray/puffs.js).
#
#   burst     what a landing throws up: a hundred clods in all directions
#   sheet     what a ski throws: clods flying to the right, each with a tail of dust
#   drift     what is left of both: a veil that the air pulls apart
#   curtain   what slides off a branch: clods on their way down and the long threads they leave behind
#
#   python art/powder.py burst <folder of the game> [folder for what is heavy]     about three minutes each
#
# How it works: clods fly like things that weigh something and are slowed by the air. On their way they shed dust. Dust is so
# light that it goes wherever the air goes, and the air turns in eddies of three sizes that die down. Half a million bits of
# dust are followed that way, 72 steps a second, and counted in little cubes. (Blender's own smoke was tried first. It gives
# cotton wool: the threads and feathers that make powder look like powder are finer than its cubes.)
#
# Two pages of 6 by 6 moments for each film, 1024 and 512 wide. 1 is what white paper sends back that faces the light:
#   puff_<name>_a      the light comes from the right, from the left, from above. And how much it hides of what is behind it
#   puff_<name>_b      from the front, from below, from behind
#   puff_<name>.json   for each moment: where the middle of its picture lies, half its width, how far the puff reaches about,
#                      and how far to eight sides, so that the game never has to paint where there is nothing. In meters
import os, sys, time
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

FRAMES, SIDE, PAGE, CELL, DEEP = 36, 6, 1024, 170, 112
BOX = 64  # cubes in a box of turning air


# ------------------------------------------------------------------------------------------------ the air

def eddies(rng):
    """A box of turning air that fits onto itself, as strong on every scale as real air is. Nothing is made or lost in it."""
    f = np.fft.fftfreq(BOX, 1 / BOX); kx, ky, kz = np.meshgrid(f, f, np.fft.rfftfreq(BOX, 1 / BOX), indexing='ij')
    k = np.sqrt(kx ** 2 + ky ** 2 + kz ** 2); k[0, 0, 0] = 1; strong = k ** (-17 / 6) * (k >= 1.8) * (k < BOX / 3)
    a = [np.fft.rfftn(rng.normal(size=(BOX,) * 3)) * strong for _ in range(3)]
    v = [1j * (ky * a[2] - kz * a[1]), 1j * (kz * a[0] - kx * a[2]), 1j * (kx * a[1] - ky * a[0])]
    v = np.stack([np.fft.irfftn(w, s=(BOX,) * 3, axes=(0, 1, 2)) for w in v]).astype(np.float32); return v / np.sqrt((v ** 2).sum(0).mean())


class Air:
    """Eddies of several sizes (meters), each lasting so many seconds."""
    def __init__(s, rng, sizes, last): s.sizes, s.last, s.boxes = sizes, last, [[eddies(rng) for _ in range(3)] for _ in sizes]

    def at(s, p, t, strong):
        out = np.zeros_like(p)
        for size, last, box, m in zip(s.sizes, s.last, s.boxes, strong):
            q = ((p / size * BOX) % BOX).T; i = int(t / last); w = t / last - i; w = w * w * (3 - 2 * w) * np.pi / 2
            for b, a in ((box[i % 3], np.cos(w)), (box[(i + 1) % 3], np.sin(w))):
                if a < .02: continue
                for k in range(3): out[:, k] += m * a * map_coordinates(b[k], q, order=1, mode='grid-wrap', output=np.float32)
        return out


# ----------------------------------------------------------------------------------------------- the snow

def fly(rng, n, clods, fps, air, strong, at_once, sheds, keeps, slows, sinks, wait=0, steps=2):
    """
    clods: where, how fast, how soon the air stops them, how much is in them. `at_once` of the dust comes off within a blink,
    the rest within about `sheds` seconds, with `keeps` of the clod's speed. The air has it after `slows` seconds, and it
    sinks at `sinks` m/s. The film begins after `wait` seconds. Answers where all the dust is, moment by moment.
    """
    p, v, drag, much = clods; c = rng.choice(len(p), n, p=much / much.sum()); d = drag[c]
    born = np.where(rng.random(n) < at_once, rng.random(n) * .03, rng.exponential(sheds, n)).astype(np.float32)
    left = np.exp(-d * born); far = (1 - left) / d
    P = p[c] + v[c] * far[:, None] + np.array([0, 0, -9.81]) * ((born - far) / d)[:, None] + rng.normal(size=(n, 3)) * (.008 + .022 * rng.random((n, 1)))
    V = v[c] * left[:, None] * keeps * rng.random((n, 1)) ** .7 + rng.normal(size=(n, 3)) * .3
    P, V = P.astype(np.float32), V.astype(np.float32); out = []; t = 0; dt = 1 / fps / steps; first = max(1, round(wait * fps))
    for f in range(first + FRAMES):
        if f >= first: out.append(P[born <= t].copy())
        for _ in range(steps):
            on = born <= t; q = P[on]; u = air.at(q, t, strong(t)); u[:, 2] -= sinks; w = np.exp(-dt / slows)
            V[on] = V[on] * w + u * (1 - w); P[on] = q + V[on] * dt; t += dt
    return out


def burst(rng, n):
    # Snow never breaks evenly: it goes out in a dozen spurts, each with its own strength.
    k = 200; spurts = rng.normal(size=(13, 3)); spurts /= np.linalg.norm(spurts, axis=1, keepdims=True); spurts[:, 2] = spurts[:, 2] * .85 + .25; hard = .35 + .9 * rng.random(13)
    c = rng.integers(0, 13, k); way = spurts[c] + rng.normal(size=(k, 3)) * .24; fast = (1 + 7.5 * rng.random(k) ** 1.2) * hard[c]
    clods = (way * .05 + rng.normal(size=(k, 3)) * .05, way * fast[:, None], 2.6 + 3 * rng.random(k), (.25 + rng.random(k) ** 2) * (1.5 - fast / 10))
    strong = lambda t: (.46 + 1.1 * np.exp(-t * 3), .3 + .9 * np.exp(-t * 4), .12 + .4 * np.exp(-t * 4))
    return fly(rng, n, clods, 30, Air(rng, (1.5, .6, .24), (.6, .3, .15)), strong, .26, .11, .9, .17, .2, .067)


def sheet(rng, n):
    k = 150; a = rng.normal(0, .25, k); fast = 1 + 7.5 * rng.random(k) ** 1.1
    v = np.stack([fast * np.cos(a), fast * rng.normal(0, .1, k), fast * np.sin(a)], 1)
    p = np.stack([rng.normal(0, .05, k), rng.normal(0, .04, k), rng.normal(0, .11, k)], 1)
    strong = lambda t: (.36 + .7 * np.exp(-t * 4), .28 + .6 * np.exp(-t * 4), .12 + .3 * np.exp(-t * 4))
    return fly(rng, n, (p, v, 2.6 + 2.6 * rng.random(k), .3 + rng.random(k) ** 2), 30, Air(rng, (1.4, .55, .22), (.6, .3, .15)), strong, .12, .17, .75, .13, .15, .067)


def drift(rng, n):
    k = 60; p = rng.normal(size=(k, 3)) * (.5, .22, .2); v = rng.normal(size=(k, 3)) * (1.7, .8, .8)
    strong = lambda t: (.42, .32, .14)
    return fly(rng, n, (p, v, 3 + 2 * rng.random(k), .2 + rng.random(k) ** 2), 14, Air(rng, (1.9, .8, .32), (1.8, .9, .45)), strong, 1, .5, .9, .3, .04, .45, 3)


def curtain(rng, n):
    k = 64; p = rng.normal(size=(k, 3)) * (.34, .16, .1); v = rng.normal(size=(k, 3)) * (.5, .4, .5)
    strong = lambda t: (.3, .25, .13)
    return fly(rng, n, (p, v, 2.2 + 2.5 * rng.random(k), .15 + rng.random(k) ** 2), 16, Air(rng, (1.9, .8, .32), (1.8, .9, .45)), strong, .08, .55, .8, .25, .05, .25, 3)


# how, which one of many, and how much snow most of it lies behind, early on
FILMS = {'burst': (burst, 7, 2.4), 'sheet': (sheet, 3, 3.2), 'drift': (drift, 12, 2), 'curtain': (curtain, 12, 3.6)}


# ----------------------------------------------------------------------------------------------- the picture

FREE = .38   # snow dust sends most light on nearly the way it came. Only this share of it gets lost for whoever looks through
THIN = .035  # so little snow is left out, or there would be a round haze about every puff
WAYS = np.stack([np.cos(np.arange(8) * np.pi / 4), np.sin(np.arange(8) * np.pi / 4)], 1)
SIDES = ((2, True), (2, False), (0, True), (1, False), (0, False), (1, True))  # right, left, above, front, below, behind. The eye is at small y
step3 = lambda v: (lambda q: q * q * (3 - 2 * q))(np.clip(v, 0, 1))


def frame(dust, thick):
    """
    The middle of every moment, as a smooth way, and how far the puff can be seen from there to eight sides. And how much
    snow a bit of dust stands for.
    """
    u = np.arange(FRAMES) / (FRAMES - 1); c = np.array([np.median(d[::9], 0) * .5 + d[::9].mean(0) * .5 for d in dust])
    c = np.stack([np.polyval(np.polyfit(u, c[:, k], 4), u) for k in range(3)], 1); many = 240; flat = []
    for f in range(FRAMES):
        d = (dust[f] - c[f])[:, [0, 2]]; R = np.quantile(np.abs(d).max(1), .9995); px = 2 * R / many
        h = gaussian_filter(np.histogram2d(d[:, 0], d[:, 1], many, ((-R, R),) * 2)[0] / px ** 2 / len(dust[-1]), 1.2); flat.append((h, R, px))
    h = flat[4][0]; k = thick / ((h * h).sum() / h.sum()); reach = []
    for h, R, px in flat:
        hides = 1 - np.exp(-np.maximum(h * k - THIN, 0) * FREE); i = np.argwhere(hides > .015); w = hides[i[:, 0], i[:, 1]]; on = ((i + .5) * px - R) @ WAYS.T; s = []
        for m in range(8):
            o = np.argsort(on[:, m]); s.append(on[o[np.searchsorted(np.cumsum(w[o]), w.sum() * .997)], m] + px)
        reach.append(s + [float(np.sqrt((hides > .1).sum() / np.pi) * px)])
    return c, np.array(reach), k


def count(d, cell, k):
    """The dust in little cubes (z, y, x), as how much snow there is in each layer. What is too far in front or behind is put into the outer ones."""
    n = np.array([CELL, DEEP, CELL]); i = d / cell + n / 2 - .5; i[:, 1] = np.clip(i[:, 1], 0, DEEP - 1.01); q = np.floor(i).astype(np.int32); ok = ((q >= 0) & (q < n - 1)).all(1)
    w = (i[ok] - q[ok]).astype(np.float32); q = q[ok]; g = np.zeros(CELL * CELL * DEEP, np.float32)
    for b in range(8):
        e = np.array([b & 1, b >> 1 & 1, b >> 2 & 1]); m = np.prod(np.where(e, w, 1 - w), 1); z = q + e; g += np.bincount((z[:, 2] * DEEP + z[:, 1]) * CELL + z[:, 0], m, g.size).astype(np.float32)
    return g.reshape(CELL, DEEP, CELL) * k / cell ** 2


def past(t, axis, back):
    """How much snow the light has come by when it gets here, coming along this axis."""
    return np.flip(np.cumsum(np.flip(t, axis), axis), axis) - t * .5 if back else np.cumsum(t, axis) - t * .5


def wander(t, rounds=10):
    """
    Light that has met snow more than once, for a light of strength 1 from each of the six sides. It wanders along six ways.
    In every cube some of it is sent on to all sides alike, and none is ever lost, because snow is white.
    """
    first = np.stack([np.exp(-past(t, a, b)) for a, b in SIDES]).astype(np.float32); pass_ = np.exp(-t).astype(np.float32); often = np.zeros_like(first)
    for _ in range(rounds):
        gives = first + often; sum_ = np.zeros_like(first)
        for axis, back in SIDES:
            s, o, p = np.moveaxis(gives, axis + 1, 0), np.moveaxis(sum_, axis + 1, 0), np.moveaxis(pass_, axis, 0); ray = np.zeros(s.shape[1:], np.float32)
            for i in range(len(s))[::-1 if back else 1]: on = ray * p[i] + s[i] * (1 - p[i]); o[i] += (ray + on) * .5; ray = on
        often = sum_ / 6
    return often


def light(t):
    """The six pictures of one moment, and how much it hides. The glow right around the sun is left to the game, which knows how solid the puff is."""
    t = t * FREE; z, y, x = t.shape; often = wander(t.reshape(z // 2, 2, y // 2, 2, x // 2, 2).sum((1, 3, 5)) / 4); seen = np.exp(-past(t, 1, False)) * t; rough = seen.reshape(z, y // 2, 2, x).sum(2)
    return [((np.exp(-past(t, *side)) * seen).sum(1) + (zoom(often[k], (2, 1, 2), order=1, grid_mode=True, mode='nearest') * rough).sum(1)) / 4 for k, side in enumerate(SIDES)], 1 - np.exp(-t.sum(1))


def pages(dust, thick):
    A, B, rows = np.zeros((PAGE, PAGE, 4), np.float32), np.zeros((PAGE, PAGE, 3), np.float32), []; c, reach, k = frame(dust, thick)
    for f in range(FRAMES):
        s = reach[f, :8]; x, z = (s[0] - s[4]) / 2, (s[2] - s[6]) / 2; half = max(s[0] + s[4], s[2] + s[6]) / 2 * (1 + 5 / CELL); cell = 2 * half / CELL
        t = gaussian_filter(count(dust[f] - c[f] - np.array([x, 0, z], np.float32), cell, k / len(dust[-1])), (.55, .8, .55))
        # Nothing may stick out of the eight sides, and where they are nobody may see an edge.
        g = (np.arange(CELL) + .5) * cell - half; inside = np.min([s[m] - (g[None] + x) * WAYS[m, 0] - (g[:, None] + z) * WAYS[m, 1] for m in range(8)], 0); t *= step3(inside / (.07 * half))[:, None]
        snow = t.sum(1); t *= np.clip(1 - THIN / (snow + 1e-6), 0, 1)[:, None]; six, hides = light(t)
        # The light belongs to the cloud, not to the air around it, so it is carried on outside of its edge.
        body = gaussian_filter(hides, 1) + 1e-3; near = np.clip(gaussian_filter(hides, 2) * 25, 0, 1); six = [np.minimum(gaussian_filter(v, 1) / body, 1) for v in six]
        for r in (5, 12, 30):
            w = gaussian_filter(hides, r) + 1e-5; six = [v * near + gaussian_filter(v * hides, r) / w * (1 - near) for v in six]
        r, q = divmod(f, SIDE); step = PAGE / SIDE; y0, x0, y1, x1 = (int(round(v * step)) for v in (r, q, r + 1, q + 1)); P = np.meshgrid((1 - (np.arange(y1 - y0) + .5) / (y1 - y0)) * CELL - .5, (np.arange(x1 - x0) + .5) / (x1 - x0) * CELL - .5, indexing='ij')
        cut = [map_coordinates(v, P, order=1, mode='nearest') for v in six + [hides]]; A[y0:y1, x0:x1] = np.stack([cut[0], cut[1], cut[2], cut[6]], -1); B[y0:y1, x0:x1] = np.stack(cut[3:6], -1)
        rows.append([x, z, half, reach[f, 8], *s]); m = hides > np.quantile(hides, .95)
        if f % 9 == 4: print(f, 'half', round(half, 2), 'thickest', round(float(snow.max()), 1), 'covers', round(float((hides > .02).mean()), 2), 'light in its middle', [round(float(v[m].mean()), 2) for v in six], flush=True)
    return A, B, rows


if __name__ == '__main__':
    from export import save_numbers, save_picture
    name, folder = sys.argv[1:3]; how, seed, thick = FILMS[name]; t = time.time(); kept = os.path.join(sys.argv[3], f'dust_{name}.npz') if len(sys.argv) > 3 else ''
    if os.path.exists(kept): z = np.load(kept); dust = np.split(z['all'], np.cumsum(z['n'])[:-1])
    else:
        dust = how(np.random.default_rng(seed), 500000)
        if kept: np.savez(kept, all=np.concatenate(dust), n=np.array([len(d) for d in dust]))
    print(name, 'flown in', round(time.time() - t), 's'); A, B, rows = pages(dust, thick); print('lit after', round(time.time() - t), 's')
    B = B.reshape(PAGE // 2, 2, PAGE // 2, 2, 3).mean((1, 3))  # light is soft, half the size is plenty
    save_picture(f'puff_{name}_a', A, folder, 86); save_picture(f'puff_{name}_b', B, folder, 90); save_numbers(f'puff_{name}', rows, folder)
