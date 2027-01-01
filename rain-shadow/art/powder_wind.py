# The evening wind over Pour, worked out: where a gust carries loose snow along the ground, off the lip, over the knuckle
# and round behind the side walls. The game draws the ways it finds as streams of drifting snow (src/view/real/air-drift.js).
#
#   python art/powder_wind.py <folder with place.json> <folder for what is heavy> <folder of the game>
#
# First the air (half a meter to a cube, a box 128 m long that lies along the hill): it may not go through the snow, no air
# is made or lost, and so it turns behind everything it can't follow. Then a few hundred bits of snow are let go close to the
# ground and followed for some seconds. They sink a little and hop where they touch down. Runs about six minutes, once.
# On the open slope the wind simply runs along the ground. That part needs no working out (src/view/real/air-veil.js).
import json, math, os, sys, time
import numpy as np
from scipy import fft
from scipy.ndimage import gaussian_filter, map_coordinates
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

CUBE = .5; N = (256, 96, 56); SIZE = tuple(n * CUBE for n in N)          # along, aside, up
TOP = (-297., 0.)                                                      # where the box begins: game x, and the middle of the run
WAY = (-.955, .297); FAST = 6.2                                        # a gust, as in src/view/real/wind.js
STEPS, KEEP, DT = 190, 60, .08


class Place:
    def __init__(s, folder):
        p = json.load(open(os.path.join(folder, 'place.json'))); g = s.g = p['ground']; s.h = np.fromfile(os.path.join(folder, g['file']), np.float32).reshape(g['rows'], g['cols'])
        y0, y1 = s.at(np.array([TOP[0] - 8., TOP[0] - 112.]), np.zeros(2)); s.y0 = float(y0) + 8 * math.tan(.27); s.tilt = math.atan2(y0 - y1, 104.)
    def at(s, x, z): return map_coordinates(s.h, [(z - s.g['z0']) / s.g['step'], (x - s.g['x0']) / s.g['step']], order=1, mode='nearest')
    def box(s, x, y, z):
        d, h = TOP[0] - x, y - s.y0; c, k = math.cos(s.tilt), math.sin(s.tilt); return d * c - h * k, z - TOP[1] + SIZE[1] / 2, d * k + h * c + LOW
    def game(s, a, b, c):
        h = c - LOW; k, q = math.sin(s.tilt), math.cos(s.tilt); d = a * q + h * k; return TOP[0] - d, s.y0 - a * k + h * q, b - SIZE[1] / 2 + TOP[1]


LOW = 6.  # meters of the box under the line from its one end to the other


def solid(place):
    """1 where there is snow, 0 where there is air."""
    a, b, c = np.meshgrid(*[(np.arange(n) + .5) * CUBE for n in N], indexing='ij'); x, y, z = place.game(a, b, c); d = place.at(x.ravel(), z.ravel()).reshape(x.shape) - y
    return np.clip(d / CUBE + .5, 0, 1).astype(np.float32)


def project(u, k, k2):
    """Takes out of the wind whatever would make or lose air."""
    f = [fft.rfftn(w, workers=1) for w in u]; d = sum(q * w for q, w in zip(k, f)) / k2; return [fft.irfftn(w - q * d, s=N, workers=1).astype(np.float32) for q, w in zip(k, f)]


def blow(place, folder):
    full = solid(place); free = 1 - full; rng = np.random.default_rng(2); t0 = time.time()
    # From the game's sides to the box: along the hill, and across it.
    want = (FAST * -WAY[0], FAST * WAY[1], 0.); k = np.meshgrid(*[fft.fftfreq(n, 1 / n).astype(np.float32) / n for n in N[:2]], fft.rfftfreq(N[2], 1 / N[2]).astype(np.float32) / N[2], indexing='ij'); k2 = k[0] ** 2 + k[1] ** 2 + k[2] ** 2; k2[0, 0, 0] = 1
    ground = full.sum(2, keepdims=True) * CUBE; up = ((np.arange(N[2]) + .5) * CUBE)[None, None] - ground; near = np.clip(np.log(np.maximum(up, .05) / .01) / math.log(5 / .01), 0, 1.15).astype(np.float32)
    a = (np.arange(N[0]) + .5) / N[0]; b = (np.arange(N[1]) + .5) / N[1]; c = (np.arange(N[2]) + .5) / N[2]
    hold = np.maximum(np.maximum(np.clip(1 - a / .05, 0, 1)[:, None, None], np.clip((a - .95) / .05, 0, 1)[:, None, None]), np.maximum(np.clip((c - .9) / .1, 0, 1)[None, None], np.maximum(np.clip(1 - b / .06, 0, 1), np.clip((b - .94) / .06, 0, 1))[None, :, None])).astype(np.float32) * .5
    u = [(w * near * free).astype(np.float32) for w in want]; grid = np.stack(np.meshgrid(*[np.arange(n, dtype=np.float32) for n in N], indexing='ij')); out = []
    for step in range(STEPS):
        back = [g - w * DT / CUBE for g, w in zip(grid, u)]; u = [map_coordinates(w, back, order=1, mode='grid-wrap', output=np.float32) for w in u]
        if step % 6 == 0: gusty = [gaussian_filter(rng.normal(size=N).astype(np.float32), 3, mode='wrap') * 22 for _ in range(3)]
        u = [w + (v * near + g * .5 - w) * hold for w, v, g in zip(u, want, gusty)]
        for _ in range(2): u = project([w * free for w in u], k, k2)
        u = [w * (1 - full) for w in u]
        if step >= STEPS - KEEP and step % 2 == 0: out.append(np.stack(u, -1).astype(np.float16))
        if step % 20 == 0: print(step, 'fastest', round(float(np.abs(u[0]).max()), 1), 'against the wind', round(float(u[0].min()), 2), round(time.time() - t0), 's', flush=True)
    np.savez(os.path.join(folder, 'wind.npz'), u=np.stack(out), full=full); print('blown', round(time.time() - t0), 's')


# ------------------------------------------------------------------------------------- snow on its way

POINTS = 14  # of each stream
LONG = 15.   # meters, about


def spread(way, dt=.05):
    """A way as it was flown, as POINTS points with the same distance between them, or None if it is too short."""
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(way[:, :3], axis=0), axis=1))])
    if d[-1] < 4: return None
    u = np.linspace(0, min(d[-1], LONG * 1.25), POINTS); return np.stack([np.interp(u, d, way[:, k]) for k in range(way.shape[1])], 1)


def over_the_jump(place, folder, many):
    """Where the air goes by the jump, with what it carries: x, y, z in the game, and how much of its snow it still has."""
    f = np.load(os.path.join(folder, 'wind.npz')); u = f['u'].astype(np.float32); rng = np.random.default_rng(5); out = []
    # Half of them start right at the edge of things, where most snow lies loose: the lip, the knuckle, the tops of the walls.
    n = many * 3; x = np.where(rng.random(n) < .5, rng.uniform(-364, -334, n), rng.uniform(-420, -303, n)); z = np.where((x > -364) & (x < -334) & (rng.random(n) < .75), rng.uniform(-7.5, 8.5, n), rng.uniform(-20, 20, n)); low = .05 + .3 * rng.random(n) ** 2
    y = place.at(x, z) + low; P = np.stack([x, y, z], 1); ways = [[] for _ in range(n)]; k = rng.integers(0, len(u), n); sinks = .25 + .35 * rng.random(n); much = np.ones(n); dt = .05
    for step in range(95):
        a, b, c = place.box(P[:, 0], P[:, 1], P[:, 2]); i = np.stack([a / CUBE - .5, b / CUBE - .5, c / CUBE - .5]); now = int(step * dt / (2 * DT)); q = (k + now) % len(u); V = np.zeros((n, 3))
        for m in np.unique(q):
            w = q == m; V[w] = np.stack([map_coordinates(u[m][..., e], i[:, w], order=1, mode='nearest') for e in range(3)], 1)
        co, si = math.cos(place.tilt), math.sin(place.tilt); g = np.stack([-(V[:, 0] * co + V[:, 2] * si), -V[:, 0] * si + V[:, 2] * co - sinks, V[:, 1]], 1)
        over = P[:, 1] - place.at(P[:, 0], P[:, 2]); lift = np.clip((low - over) * 5, 0, 2.5); g[:, 1] += lift; slow = np.linalg.norm(g, axis=1)
        for m in range(n): ways[m].append((*P[m], much[m], over[m]))
        P = P + g * dt; ground = place.at(P[:, 0], P[:, 2]); P[:, 1] = np.maximum(P[:, 1], ground + .04); much *= np.where(over > .6, .985, 1)
    for w in ways:
        s = spread(np.array(w))
        if s is not None: out.append(s)
    return out[:many]


def streaks(wide=1024, high=256):
    """What a stream looks like from the side: torn threads that run along it, on a page that fits onto its own end."""
    rng = np.random.default_rng(8); fx = np.fft.fftfreq(wide, 1 / wide)[None]; fy = np.fft.fftfreq(high, 1 / high)[:, None]; yy, xx = np.mgrid[0:high, 0:wide].astype(np.float32)
    def noise(long, thin, rough):
        """Long: how many of its waves fit along the page. Thin: how many across it."""
        k = np.sqrt((fx / long) ** 2 + (fy / thin) ** 2); a = np.fft.ifft2(np.fft.fft2(rng.normal(size=(high, wide))) / (1 + k ** 2) ** rough).real; return (a / a.std()).astype(np.float32)
    def threads(long, thin):
        n = noise(long, thin, 1.15); n = map_coordinates(n, [yy + noise(7, 2, 1.6) * 11, xx + noise(5, 3, 1.6) * 16], order=1, mode='grid-wrap'); return np.clip(n * .3 + .28, 0, 1) ** 1.35
    return np.stack([threads(5, 9), threads(11, 16), np.clip(noise(4, 2, 1.6) * .33 + .42, 0, 1)], -1)


if __name__ == '__main__':
    from export import save_numbers, save_picture
    place = Place(sys.argv[1]); print('tilt', round(math.degrees(place.tilt), 1))
    if not os.path.exists(os.path.join(sys.argv[2], 'wind.npz')): blow(place, sys.argv[2])
    ways = over_the_jump(place, sys.argv[2], 460); a = np.array(ways); x, z = a[..., 0].ravel(), a[..., 2].ravel(); e = .75
    slope = np.stack([place.at(x + e, z) - place.at(x - e, z), place.at(x, z + e) - place.at(x, z - e)], 1).reshape(len(a), -1, 2) / (2 * e); a = np.concatenate([a, np.clip(slope, -1.5, 1.5)], 2); print('streams', a.shape, 'highest over the snow', a[..., 4].max().round(1))
    # Half floats are too coarse for hundreds of meters. So each stream says in whole meters where it is, and then for each
    # point how far from there it is (x, y, z), how much of its snow is left, how high over the
    # ground it flies, and how that slopes.
    first = np.floor(a[:, 0, :3]); rows = np.concatenate([first, (a - np.pad(first, ((0, 0), (0, 4)))[:, None]).reshape(len(a), -1)], 1)
    save_numbers('drift', rows, sys.argv[3], {'points': POINTS}); save_picture('streaks', streaks(), sys.argv[3], 86)
    np.save(os.path.join(sys.argv[2], 'ways.npy'), a)
