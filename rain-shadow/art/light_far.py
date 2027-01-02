# The light of the whole mountain, 6 by 4 km, coarse: for everywhere that light.py does not look at closely. Where the sun
# gets to past the mountain and the forests, how much of the sky each place sees, and how high the sun begins over a place.
#
#   node tools/whole.mjs <scratch folder>
#   python art/light_far.py <scratch folder> <folder for the game>
#
# It writes shade_far.webp, 4 m a pixel: red is the sun, green is the sky. And shade_far.json, a point every 20 m: how high
# the ground is and how high over the sea of the game the sun begins, for tree tops and skiers in the air.
#
# The sand lies behind the mountain and gets no sun at this hour. What it gets is the glow of the whole western sky: a light
# as red as the sun, but soft, and from a little higher up. So over there only the shapes of the dunes themselves throw
# shadows, and those have wide edges. src/view/real/sand.js knows from how high that light comes.

import json, math, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)

TO_SUN = np.array([-.9607, .0332, .2755])             # game: x east, y up, z south (src/view/real/light.js)
PX, NET = 4, 20                                       # meters
FINE = 1.                                             # meters from one point of the sweep to the next
NEAR = 3                                              # meters: nothing stands in its own light
CROWN = .122                                          # how wide a spruce is, next to how tall
SAND = dict(rise=math.tan(math.radians(12)), soft=.07, shapes=110)   # how steeply the glow falls on the dunes, how wide it is, and what is larger than so many meters counts as the mountain

def read(folder):
    w = json.load(open(os.path.join(folder, 'whole.json'))); w['y'] = np.fromfile(os.path.join(folder, 'whole.f32'), np.float32).reshape(w['rows'], w['cols'])
    w['trees'] = np.fromfile(os.path.join(folder, 'whole_trees.f32'), np.float32).reshape(-1, 4); return w

def sweep(top, fall, near, step):
    """`top` holds heights, and the sun is past its right edge. Goes from there to the left and answers how high the sun begins over each point, and how far away the thing is that hides it."""
    line, off = np.empty_like(top), np.empty_like(top); k = max(1, round(near / step)); rows = len(top); edge = np.full(rows, -1e9, np.float32); way = np.zeros(rows, np.float32); line[:, -k:] = -1e9; off[:, -k:] = 0
    for i in range(top.shape[1] - 1 - k, -1, -1):
        edge -= fall * step; way += step; new = top[:, i + k] - near * fall; up = new > edge; edge = np.where(up, new, edge); way = np.where(up, near, way); line[:, i] = edge; off[:, i] = way
    return line, off

def smooth(a, lo, hi): t = np.clip((a - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)

def main(folder, out):
    from PIL import Image
    from export import save_numbers
    w = read(folder); long, wide = (w['cols'] - 1) * w['step'], (w['rows'] - 1) * w['step']; x0, z0 = w['x0'], w['z0']; cx, cz = x0 + long / 2, z0 + wide / 2
    flat = math.hypot(TO_SUN[0], TO_SUN[2]); a = np.array([TO_SUN[0], TO_SUN[2]]) / flat; b = np.array([-a[1], a[0]]); fall = TO_SUN[1] / flat
    half = np.array([abs(a[0]) * long + abs(a[1]) * wide, abs(b[0]) * long + abs(b[1]) * wide]) / 2
    S, T = np.arange(-half[0], half[0], FINE, np.float32), np.arange(-half[1], half[1], FINE, np.float32); cols, rows = int(long / PX), int(wide / PX)
    count = np.zeros(cols * rows); sun = np.zeros(cols * rows); ny, nx = int(wide / NET) + 1, int(long / NET) + 1
    land_at = lambda x, z: map_coordinates(w['y'], [(z - z0) / w['step'], (x - x0) / w['step']], order=1, mode='nearest')
    border = lambda z: np.interp(z, z0 + np.arange(len(w['line'])) * 10, w['line'])
    calm = gaussian_filter(w['y'][::8, ::8], SAND['shapes'] / 16)
    # In bands across the way to the sun, or it would take more memory than there is.
    band = 1000; tree = w['trees']; ti = (tree[:, 0] - cx) * a[0] + (tree[:, 2] - cz) * a[1] - S[0]; tj = (tree[:, 0] - cx) * b[0] + (tree[:, 2] - cz) * b[1] - T[0]
    keep_land, keep_bare = [], []
    for j0 in range(0, len(T), band):
        t = T[j0:j0 + band]; s, tt = np.meshgrid(S, t); x = (cx + a[0] * s + b[0] * tt).astype(np.float32); z = (cz + a[1] * s + b[1] * tt).astype(np.float32); land = land_at(x, z); inside = (x >= x0) & (x < x0 + long) & (z >= z0) & (z < z0 + wide)
        top = land.copy(); pick = np.nonzero((tj > j0 - 3) & (tj < j0 + band + 3))[0]
        for n in pick:
            high = tree[n, 3]; r = CROWN * high / FINE; i, j = ti[n] / FINE, (tj[n] - j0 * FINE) / FINE; i0, i1, jj0, jj1 = max(int(i - r), 0), int(i + r) + 2, max(int(j - r), 0), min(int(j + r) + 2, len(t))
            if jj1 <= jj0 or i1 <= i0 or i0 >= len(S): continue
            J, I = np.mgrid[jj0:jj1, i0:min(i1, len(S))]; d = np.hypot(I - i, J - j) / r; top[jj0:jj1, i0:i1] = np.maximum(top[jj0:jj1, i0:i1], np.where(d < 1, tree[n, 1] + high * (1 - d), -1e9))
        line, off = sweep(top, fall, NEAR, FINE); soft = off * .0047 + .12; lit = smooth(land - line, -soft, soft)
        # And the sand, as if there were no mountain in the west.
        sand = x - border(z); own = land - map_coordinates(calm, [(z - z0) / 16, (x - x0) / 16], order=1, mode='nearest'); dune, far = sweep(own, SAND['rise'], NEAR, FINE); soft = far * SAND['soft'] + .15; glow = smooth(own - dune, -soft, soft); lit = lit + (glow - lit) * smooth(sand, -30, 60)
        bare, _ = sweep(land, fall, 24, FINE); bare = np.where(sand > 0, land - own + dune, bare); keep_bare.append(bare[::5, ::5]); keep_land.append(land[::5, ::5])
        k = (((z - z0) / PX).astype(np.int32) * cols + ((x - x0) / PX).astype(np.int32))[inside]; count += np.bincount(k, minlength=cols * rows); sun += np.bincount(k, lit[inside], minlength=cols * rows); print('band', j0, flush=True)
    sun = (sun / np.maximum(count, 1)).reshape(rows, cols).astype(np.float32)

    # The sky: how high the land stands all around, seen from a point every 8 m, and the trees close by.
    step = 8; y = w['y'][:-1, :-1]; y = y.reshape(y.shape[0] // 4, 4, y.shape[1] // 4, 4).mean((1, 3)); sky = np.zeros_like(y); ways = 16
    for n in range(ways):
        q = 2 * math.pi * (n + .5) / ways; horizon = np.zeros_like(y); J, I = np.mgrid[0:y.shape[0], 0:y.shape[1]].astype(np.float32)
        for far in (1, 2, 3, 5, 8, 12, 18, 27, 40, 60, 90, 130): h = map_coordinates(y, [J + far * math.sin(q), I + far * math.cos(q)], order=1, mode='nearest'); horizon = np.maximum(horizon, (h - y) / (far * step))
        sky += 1 / (1 + horizon ** 2)
    sky /= ways; sky = map_coordinates(sky, np.mgrid[0:rows, 0:cols] * (PX / step) - .25, order=1, mode='nearest')
    crown = np.zeros((rows, cols), np.float32); i, j = ((tree[:, 0] - x0) / PX).astype(int), ((tree[:, 2] - z0) / PX).astype(int); ok = (i >= 0) & (j >= 0) & (i < cols) & (j < rows); np.add.at(crown, (j[ok], i[ok]), tree[ok, 3] ** 2 * CROWN ** 2 * math.pi / PX ** 2)
    crown = gaussian_filter(crown, 1.4); np.savez_compressed(os.path.join(folder, 'far.npz'), sun=sun, sky=sky, crown=crown); sky = np.minimum(sky * 1.02, 1) * np.exp(-THICK * crown)
    a8 = np.stack([np.round(np.clip(sun, 0, 1) * 48) / 48, np.round(np.clip(sky, 0, 1) * 32) / 32, np.zeros_like(sun)], -1); f = os.path.join(out, 'shade_far.webp'); Image.fromarray((a8 * 255 + .5).astype(np.uint8)).save(f, lossless=True, quality=90, method=6); print('shade_far', a8.shape, os.path.getsize(f) // 1024, 'kB')

    bare, land = np.concatenate(keep_bare), np.concatenate(keep_land); gx, gz = np.meshgrid(x0 + np.arange(nx) * NET, z0 + np.arange(ny) * NET); i = ((gx - cx) * a[0] + (gz - cz) * a[1] - S[0]) / (5 * FINE); j = ((gx - cx) * b[0] + (gz - cz) * b[1] - T[0]) / (5 * FINE)
    line = map_coordinates(bare, [j, i], order=1, mode='nearest'); ground = land_at(gx, gz); line = np.maximum(line, ground - 60); print('sun begins over the ground', np.percentile(line - ground, [5, 25, 50, 75, 95]).round(1)); save_numbers('shade_far', np.stack([ground, line], -1), out)

THICK = 1.5                                           # how much of the sky a forest takes away, fitted to what light.py found around Pour
if __name__ == '__main__': main(*sys.argv[1:3])
