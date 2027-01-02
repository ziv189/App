# What a whole day of skiing has done to the lanes of jumps on the south side, as strips seen from above.
#
#   node art/snow_south.mjs <work folder>                       where the jumps are, and where people came down
#   python art/snow_south.py <work folder> <folder for the game> [preview.png]
#
# Everybody who jumps looks for the same line: down the run-in, up the kicker, off the middle of the lip. So that line is
# ironed out and has ruts. Between the lip and the landing nobody has touched the snow. Where they come down it is beaten full
# of holes, each a little beside the last one, and from there their lines go on. A few stay beside the jumps.
#
# The last number says how worn the corduroy is, up to 0.82. Above that it is a hole, and the more, the deeper.
#
# One point is 55 cm along a lane and 7.5 cm across it. It travels like the run at Pour (art/snow_run.py): four gray pictures
# below each other. Slope along x, slope along z, how high the sun has to stand, and how worn the corduroy is.

import json, os, sys
import numpy as np
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from snow import SUN, smooth

work, out = sys.argv[1], sys.argv[2]
data = json.load(open(f'{work}/south.json')); STRIP = data['strip']
W, H = STRIP['picture']; ROWS = STRIP['rows']; PX = STRIP['long']; FINE = 2; PZ = STRIP['wide'] / FINE
MORE = 3; LONG = PX; PX = PX / MORE          # drawn three times as fine along the lane, so that a line that goes across stays one line
STEEP, HIGH = 0.5, 0.5                       # as in src/view/real/snowtiles.js
planes = np.zeros((4, H, W)); planes[:2] = 0.5
rng = np.random.default_rng(1951)


def strip(lane):
    n = int(round((lane['x0'] - lane['x1']) / LONG)) * MORE; x = lane['x1'] + (np.arange(n) + 0.5) * PX; s = lane['x0'] - x        # s: meters down the strip
    rows = ROWS * FINE; z = (np.arange(rows) + 0.5 - rows / 2) * PZ; Z0 = -rows / 2 * PZ
    h = np.zeros((rows, n), np.float32); worn = np.zeros_like(h); holes_ = np.zeros_like(h); long = lane['x0'] - lane['x1']; cols = np.arange(n)
    jumps = [dict(j, s=lane['x0'] - j['lip'], far=(np.array(j['lands']) * -1 + j['lip'] if j['lands'] else np.array([j['gap'] + 4.0]))) for j in lane['jumps']]
    for j in jumps:
        j['half'] = min(j['half'], 9); j['from'] = j['lip'] - j['steep']; lo, hi = min(j['far'].min(), j['from']), j['far'].max()
        j['mid'], j['spread'] = lo * 0.35 + hi * 0.65, max(2.0, (hi - lo) * 0.28)          # where most come down, and how far apart

    def wander(scale, size):
        k = rng.standard_normal(int(long / scale) + 6); return nd.gaussian_filter1d(np.interp(s, np.linspace(-20, long + 20, len(k)), k), scale / PX * 0.35) * size

    def groove(way, there, half, deep, bank, lean, irons, wear):
        slant = np.gradient(way, PX); cos = 1 / np.sqrt(1 + slant ** 2); first = np.floor((way - Z0) / PZ).astype(int)
        for r in range(-int(0.75 / PZ), int(0.75 / PZ) + 1):
            row = first + r; ok = (row >= 0) & (row < rows) & (there > 0.01)
            if not ok.any(): continue
            rr, cc = row[ok], cols[ok]; off = (Z0 + (rr + 0.5) * PZ - way[ok]) * cos[ok]; w = half[ok]; t = there[ok]
            inside = 1 - smooth(np.abs(off), w - 0.025, w + 0.025); side = np.sign(off) * lean[ok]
            heap = np.exp(-((np.abs(off) - w - 0.04) / 0.04) ** 2) * (0.35 + 0.65 * np.maximum(side, 0))
            h[rr, cc] = h[rr, cc] * (1 - irons * inside * t) + t * (bank[ok] * heap - deep[ok] * inside * (0.75 - 0.25 * side))
            worn[rr, cc] += (1 - worn[rr, cc]) * np.minimum(1, wear * np.exp(-(off / (w + 0.16)) ** 2) * t)

    def dent(at, off, lw, zw, deep):
        """A hole somebody's landing has made: short and deep in the middle, with the snow pushed up at its lower end and its sides."""
        d = np.hypot((s[None, :] - at) / lw, (z[:, None] - off) / zw); below = np.clip((s[None, :] - at) / lw, -1, 1)
        h[:] += deep * (np.exp(-((d - 1.1) / 0.3) ** 2) * (0.45 + 0.35 * below) - np.exp(-(d / 0.8) ** 2)); worn[:] = np.maximum(worn, 0.9 * np.exp(-(d / 1.15) ** 2)); holes_[:] = np.maximum(holes_ * 0.93, np.exp(-(d / 0.85) ** 2))

    def skier(jumps_, last):
        # Some roll straight in, some swing a few times to lose speed. Everybody finds the middle in the end.
        calm = rng.random() < 0.55; size, period = (rng.uniform(0.05, 0.4), rng.uniform(25, 45)) if calm else (rng.uniform(0.5, 1.9), rng.uniform(16, 30))
        way = rng.normal(0, 0.8 if calm else 1.9) + wander(45, 1.1) + size * np.clip(1 + wander(40, 0.5), 0.1, 1.8) * np.sin(rng.random() * 6.28 + 2 * np.pi * s / (period * rng.uniform(0.85, 1.15))); gone = np.zeros(n); side = rng.choice([-1, 1]); holes = []
        if jumps_:
            for j in jumps:
                k = smooth(s, j['s'] - rng.uniform(26, 44), j['s'] - rng.uniform(9, 15)) * (1 - smooth(s, j['s'] + 4, j['s'] + 10)); line = np.clip(rng.normal(0, 0.16 * j['half']), -j['half'] + 1, j['half'] - 1); way = way * (1 - k) + k * line
                land = j['s'] + max(j['from'] * 0.72, rng.normal(j['mid'], j['spread'])); k = np.exp(-((s - land) / 9) ** 2); off = line + rng.normal(0, 0.5); way = way * (1 - k) + k * off
                gone = np.maximum(gone, smooth(s, j['s'] - 0.6, j['s'] + 0.2) * (1 - smooth(s, land - 0.5, land + 0.6))); holes.append((land, off))
        else: 
            # Past the jumps on one side, close to the deck or right at the edge, and across to the other when there is room.
            way = way * 0.35 + side * (lane_side + rng.normal(0, 0.9)); hop = smooth(s, *(lambda a: (a, a + rng.uniform(25, 50)))(rng.uniform(0, long))) if rng.random() < 0.35 and not any(True for j in jumps if j['gap'] > 25) else 0
            way = np.clip(way * (1 - 2 * hop), -9.2, 9.2)
        bend = nd.gaussian_filter1d(np.gradient(np.gradient(way, PX), PX), 6); lean = np.clip(-bend * 16, -1, 1); edge = np.abs(lean); hard = rng.uniform(0.6, 1.3)
        there = (1 - gone) * (0.5 + 0.5 * smooth(wander(9, 1.0), -0.9, 0.4)); brakes = np.clip(wander(14, 0.5) - 0.35, 0, 1) * (rng.random() < 0.3) * (1 - sum(smooth(s, j['s'] - 30, j['s'] - 18) * (1 - smooth(s, j['s'], j['s'] + 4)) for j in jumps))
        for foot in (-1, 1):
            apart = 0.16 + 0.05 * np.abs(wander(20, 1)); groove(way + foot * apart, there, 0.05 + 0.13 * brakes, (0.005 + 0.010 * edge) * hard, (0.003 + 0.012 * edge) * hard * (1 + 0.6 * brakes), lean, 0.7, 0.16)
        for at, off in holes:
            if rng.random() < 0.5 + 0.5 * last: dent(at, off, rng.uniform(0.8, 1.5), rng.uniform(0.28, 0.55), rng.uniform(0.04, 0.10))

    lane_side = 7.3
    many = 110
    if lane['name'] == 'divider':
        # Up the side, over the top, down into the other lane, and back again further down.
        for k in range(46):
            wide, period = rng.uniform(6, 13), rng.uniform(75, 120); way = rng.normal(0, 1.2) + wide * np.sin(rng.random() * 6.28 + 2 * np.pi * (s + wander(40, 4)) / period)
            bend = nd.gaussian_filter1d(np.gradient(np.gradient(way, PX), PX), 6); lean = np.clip(-bend * 12, -1, 1); over = (np.abs(way + rng.normal(0, 0.7)) < rng.uniform(1.2, 3.8)) * (rng.random() < 0.6); there = 1 - nd.gaussian_filter1d(over.astype(float), 4)
            for foot in (-1, 1): groove(way + foot * 0.17, there, np.full(n, 0.055), 0.008 + 0.010 * np.abs(lean), 0.005 + 0.012 * np.abs(lean), lean, 0.7, 0.2)
            for c in np.flatnonzero(np.diff(over.astype(int)) < 0):
                if rng.random() < 0.7: dent(s[c], way[c], rng.uniform(0.7, 1.3), rng.uniform(0.3, 0.5), rng.uniform(0.015, 0.035))
        many = 0
    for k in range(many):
        skier(rng.random() < 0.72, k / many)
        if k % 20 == 19: h[:] = nd.gaussian_filter(h, (0.5, 0.45))
    for j in jumps:
        # Ruts up to the lip, two for each foot, and further down where everybody lands.
        for off, much in ((-0.19, 1.0), (0.2, 1.0), (0.66, 0.45), (-0.72, 0.5)):
            there = smooth(s, j['s'] - 26, j['s'] - 9) * (1 - smooth(s, j['s'] - 0.6, j['s'])) + 0.8 * smooth(s, j['s'] + j['mid'] + 2, j['s'] + j['mid'] + 9) * (1 - smooth(s, j['s'] + j['mid'] + 22, j['s'] + j['mid'] + 36))
            groove(off + wander(18, 0.05), there * much, np.full(n, 0.09), np.full(n, 0.017), np.full(n, 0.007), np.zeros(n), 0.6, 0.9)
        # Somebody came down in a heap now and then, and slid.
        for _ in range(2 if j['gap'] < 25 else 4):
            at, off = j['s'] + rng.normal(j['mid'] + 3, j['spread'] + 2), rng.normal(0, 2.4); slide = rng.uniform(4, 11); turn = rng.normal(0, 0.12)
            groove(off + turn * (s - at) + 0.15 * np.sin(s * 1.3), smooth(s, at, at + 1) * (1 - smooth(s, at + slide * 0.5, at + slide)), np.full(n, rng.uniform(0.2, 0.34)), np.full(n, 0.03), np.full(n, 0.03), np.full(n, rng.choice([-0.6, 0.6])), 0.9, 0.9); dent(at, off, 1.3, 0.6, 0.12)
        # And at the lip the knees of a shaper: the last meter is raked smooth across.
        rake = np.exp(-((s[None, :] - j['s'] + 0.5) / 0.9) ** 2) * (np.abs(z[:, None]) < j['half']); h[:] *= 1 - 0.6 * rake
    h = nd.gaussian_filter(h, (0.7, 0.6)); small = lambda v: v.reshape(ROWS, FINE, n // MORE, MORE).mean((1, 3)); return small(h), np.clip(0.82 * np.minimum(small(worn) / 0.9, 1) + 0.18 * small(holes_) ** 1.5, 0, 1)


for lane in data['lanes']:
    h, worn = strip(lane); pz = STRIP['wide']; sx, sz = np.gradient(h, LONG, axis=1), np.gradient(h, pz, axis=0); hor = np.zeros_like(h)
    for d in (0.15, 0.3, 0.5, 0.8, 1.2, 1.8, 2.6): hor = np.maximum(hor, (nd.shift(h, (-SUN[1] * d / pz, -SUN[0] * d / LONG), order=1, mode='nearest') - h) / d)
    for p, v in enumerate((np.clip(sx / STEEP, -1, 1) * 0.5 + 0.5, np.clip(sz / STEEP, -1, 1) * 0.5 + 0.5, np.sqrt(np.clip(hor / HIGH, 0, 1)), worn)): planes[p, lane['row']:lane['row'] + ROWS, lane['col']:lane['col'] + h.shape[1]] = v
    print(f"{lane['name']:10} {h.shape[1]} points long, slopes {sx.std():.3f} {sz.std():.3f}, horizon {hor.mean():.3f}, worn {worn.mean():.2f}, {h.min() * 100:.1f} to {h.max() * 100:.1f} cm")
from PIL import Image
path = f'{out}/snow_south.webp'; Image.fromarray(np.clip(np.concatenate(planes, 0) * 255 + 0.5, 0, 255).astype(np.uint8), 'L').convert('RGB').save(path, quality=80, method=5); print(os.path.getsize(path) // 1024, 'kB')
if len(sys.argv) > 3:
    lit = np.clip(0.5 + (-(planes[0] - 0.5) * SUN[0] - (planes[1] - 0.5) * SUN[1]) * 3, 0, 1) * (1 - 0.35 * planes[3]); Image.fromarray((lit * 255).astype(np.uint8)).save(sys.argv[3])
