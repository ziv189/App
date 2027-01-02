# How far up the shadows reach. shade.webp (light.py) knows the ground; a skier in the air, a tree top or a cloud of snow
# asks this: for a net of spots 2 m apart, how high the ground is, how high over the sea of the game the sun begins there,
# and how soft that edge is.
#
#   python art/light_up.py <folder of place.json> <folder for the game>

import json, math, os, sys
import numpy as np
from scipy.ndimage import map_coordinates, maximum_filter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)

TO_SUN = np.array([-.9607, .0332, .2755])           # game: x east, y up, z south (src/view/real/light.js)
X0, Z0, LONG, WIDE, STEP = -1080, -560, 1400, 1216, 2.5  # the same place as the wide map of shade.webp
NEAR = 4                                             # meters: nobody stands in their own shadow
SUN = .0093                                          # the sun is this wide, in radians

def read(folder):
    p = json.load(open(os.path.join(folder, 'place.json')))
    for k in ('ground', 'wide', 'mountain'):
        g = p[k]; g['y'] = np.fromfile(os.path.join(folder, g['file']), np.float32).reshape(g['rows'], g['cols'])
    return p

def ground(p, x, z):
    """The finest height there is for a place."""
    y = None
    for k in ('mountain', 'wide', 'ground'):
        g = p[k]; i, j = (x - g['x0']) / g['step'], (z - g['z0']) / g['step']
        v = map_coordinates(g['y'], [j, i], order=1, mode='nearest'); inside = (i >= 0) & (i <= g['cols'] - 1) & (j >= 0) & (j <= g['rows'] - 1)
        y = v if y is None else np.where(inside, v, y)
    return y

def shapes():
    """For each kind of spruce, as tall as one meter: how high it reaches at every distance from its trunk, in 32 steps up to CROWN."""
    import spruce, spruce_grow as G
    out = []
    for kind in G.ORDER:
        s = G.grow(kind, None, False, slim=1); p = s.p / s.tall; r = np.hypot(p[:, 0], p[:, 1]) / CROWN * 32; high = np.array([p[r >= k, 2].max() if (r >= k).any() else -1 for k in range(32)]); out.append(high)
    return spruce.kind_of, out

CROWN = .3                                           # no branch reaches further than this part of its height

def main(src, out):
    from export import save_numbers
    kind_of, shape = shapes()
    p = read(src); flat = np.hypot(TO_SUN[0], TO_SUN[2]); a = np.array([TO_SUN[0], TO_SUN[2]]) / flat; b = np.array([-a[1], a[0]]); fall = TO_SUN[1] / flat
    # A net turned to the sun: s runs toward it, t across.
    cx, cz = X0 + LONG / 2, Z0 + WIDE / 2; res = .5; S = np.arange(-950, 1600, res); T = np.arange(-860, 860, res)
    s, t = np.meshgrid(S, T); x = cx + a[0] * s + b[0] * t; z = cz + a[1] * s + b[1] * t
    land = ground(p, x, z); top = land.copy()
    for tx, ty, tz, high, turn in p['trees']:
        i = ((tx - cx) * a[0] + (tz - cz) * a[1] - S[0]) / res; j = ((tx - cx) * b[0] + (tz - cz) * b[1] - T[0]) / res
        r = CROWN * high / res; up = shape[kind_of(tx, tz, high)[0]]; i0, i1, j0, j1 = int(i - r), int(i + r) + 2, int(j - r), int(j + r) + 2
        if i1 < 1 or j1 < 1 or i0 >= len(S) - 1 or j0 >= len(T) - 1: continue
        i0, j0, i1, j1 = max(i0, 0), max(j0, 0), min(i1, len(S)), min(j1, len(T)); J, I = np.mgrid[j0:j1, i0:i1]; d = np.hypot(I - i, J - j) / r
        top[j0:j1, i0:i1] = np.maximum(top[j0:j1, i0:i1], np.where(d < 1, ty + high * up[np.minimum(d * 32, 31).astype(int)], -1e9))
    # From far away to near: what comes over the last spot has sunk a little here, unless something here is higher.
    line = np.full_like(top, -1e9); off = np.zeros_like(top); k = int(NEAR / res)
    edge, way = top[:, -1].copy(), np.zeros(len(T))
    for i in range(len(S) - 1 - k, -1, -1):
        edge -= fall * res; way += res; new = top[:, i + k] - NEAR * fall; higher = new > edge; edge = np.where(higher, new, edge); way = np.where(higher, NEAR, way)
        line[:, i] = edge; off[:, i] = way
    gx, gz = np.meshgrid(X0 + (np.arange(int(LONG / STEP)) + .5) * STEP, Z0 + (np.arange(int(round(WIDE / STEP))) + .5) * WIDE / round(WIDE / STEP))
    i = ((gx - cx) * a[0] + (gz - cz) * a[1] - S[0]) / res; j = ((gx - cx) * b[0] + (gz - cz) * b[1] - T[0]) / res
    y = ground(p, gx, gz); l = map_coordinates(line, [j, i], order=1, mode='nearest'); w = map_coordinates(off, [j, i], order=1, mode='nearest') * SUN / 2 + .12
    print('ground', y.min().round(1), y.max().round(1), 'shadow over it', np.percentile(l - y, [5, 50, 90, 99]).round(2), 'soft', np.percentile(w, [5, 50, 95]).round(2))
    save_numbers('shade_up', np.stack([y, l, w], -1), out)

main(sys.argv[1], sys.argv[2])
