# Pour's kicker, as it looks after Wen pushed it up with the cat and cut its sides by hand.
#
#   node art/snow_kicker.mjs <work folder>                                        the outline, out of the game
#   python art/snow_kicker.py <work folder> <folder for the game> [preview.png]
#
# Every stroke of the shovel takes a slab off the wall and leaves a flat, slightly hollow face. Where two of them meet
# stands a sharp ridge. Under that you see how the cat piled it up, one layer on the other, and holes where a block broke
# out. What came down lies at the foot: a slope of loose snow, and on it blocks that Blender let fall (rigid bodies).
#
# Out comes
#   snow_kicker.json   the walls, the slope at their foot and the edge of the lip as a net of triangles
#   snow_kicker.webp   their surface, finer than a centimeter, as four pictures like those of art/snow.py
#   snow_lumps.json    twelve broken pieces of snow, and where they came to rest

import json, math, os, sys
import numpy as np
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from snow import smooth

work, out = sys.argv[1], sys.argv[2]
shape = json.load(open(f'{work}/kicker_shape.json')); G = shape['ground']
ground = np.fromfile(f'{work}/kicker_ground.f32', np.float32).reshape(G['lines'], G['cols'])
rows = np.array(shape['rows']); LIP = shape['lip']
TO_SUN = np.array([-0.9607, 0.0332, 0.2755])

LONG, TALL = 2048, 1024       # the picture
CELL = 0.0092                 # meters for each of its points
NET = 5                       # the net takes every fifth of them
GAP = 8                       # points between two walls in the picture


def height(s, t):
    """The ground as it is skied, s meters down the run and t to the right."""
    return nd.map_coordinates(ground, [(np.asarray(t) - G['t0']) / G['step'], (np.asarray(s) - G['s0']) / G['step']], order=1, mode='nearest')


def noise(seed, shape_, size, stretch=(1.0, 1.0)):
    """Smooth random hills about `size` meters wide, with a spread of 1. `stretch`: how much longer along the wall, and up it."""
    a = np.random.default_rng(seed).standard_normal(shape_)
    a = nd.gaussian_filter(a, (size / CELL * 0.35 * stretch[1], size / CELL * 0.35 * stretch[0]), mode='reflect')
    return a / (a.std() + 1e-9)


# ------------------------------------------------------------------------------------------------ the two walls of a side

def wall(path, count):
    """`path(u)` gives for a way along the wall: foot and top as (s, t, y), and how far the curve between them bulges. Answers
    the wall as it is skied past, without any marks: points (rows from the foot up, columns along it, 3) and its slopes."""
    foot, top, curve = path
    d = np.linspace(0, 1, count)[:, None, None]
    flat = foot[None] + (top - foot)[None] * d
    if curve is not None:
        # The deck runs out into its landing as a soft slope: a smooth step from the foot up (pour.js). Here its points lie evenly.
        fine = np.linspace(0, 1, 200); y = fine * fine * (3 - 2 * fine)
        for k in range(foot.shape[0]):
            a = (top[k] - foot[k]); run = np.hypot(a[0], a[1]); way = np.concatenate([[0], np.cumsum(np.hypot(np.diff(fine) * run, np.diff(y) * a[2]))]); way /= way[-1]
            e = np.interp(d[:, 0, 0], way, fine); flat[:, k, 0] = foot[k, 0] + a[0] * e; flat[:, k, 1] = foot[k, 1] + a[1] * e; flat[:, k, 2] = foot[k, 2] + a[2] * (e * e * (3 - 2 * e))
    return flat


def at(s, k):
    return np.interp(s, rows[:, 0], rows[:, k])


def kicker(side):
    """From where the kicker is knee high to its lip, and a hand further, into the deck."""
    s = np.arange(LIP - 8.4, LIP + 0.02, CELL); inside = np.minimum(s, LIP - 0.01)
    half, edge = at(inside, 1), at(inside, 2)
    foot = np.stack([s, side * edge, at(inside, 5 if side > 0 else 6)], -1); top = np.stack([s, side * half, at(inside, 3)], -1)
    return foot, top, None


def deck(side):
    """Around the corner beside the lip and along the deck, until its wall has become a slope."""
    wide = np.arange(3.3, 5.35, CELL); s = np.arange(LIP, LIP + 16.7, CELL)
    f = np.array(shape['face']); low = np.interp(wide, f[:, 0], f[:, 3 if side > 0 else 4]); high = np.interp(np.minimum(wide, 4.98), f[:, 0], f[:, 1 if side > 0 else 2])
    low = np.minimum.accumulate(np.where(wide < 3.6, np.interp(3.62, f[:, 0], f[:, 3]), low))
    foot = np.concatenate([np.stack([np.full_like(wide, LIP), side * wide, low], -1), np.stack([s, side * at(np.maximum(s, LIP + 0.06), 2), at(np.maximum(s, LIP + 0.06), 5 if side > 0 else 6)], -1)])
    top = np.concatenate([np.stack([np.full_like(wide, LIP + 0.02), side * np.minimum(wide, 5.0), high], -1), np.stack([s + 0.02, side * at(np.maximum(s, LIP + 0.06), 1), at(np.maximum(s, LIP + 0.06), 3)], -1)])
    # The corner is not sharper than a shovel leaves it.
    for a in (foot, top): a[:] = nd.gaussian_filter1d(a, 0.05 / CELL, axis=0, mode='nearest')
    return foot, top, True


def marks(flat, seed, ends):
    """How far the surface stands out from the even wall, in meters, 2 to 11 cm. It is cut, never heaped: every stroke only takes away."""
    rng = np.random.default_rng(seed); H, W = flat.shape[:2]
    V, U = np.meshgrid(np.arange(H) * CELL, np.arange(W) * CELL, indexing='ij')
    tall = np.linalg.norm(flat[-1] - flat[0], axis=-1)[None, :]; y = flat[..., 2]; up = V / (H * CELL)
    high = up * tall                                       # meters over the foot
    h = np.full((H, W), 0.115) + 0.006 * noise(seed + 1, (H, W), 1.1, (1.4, 1))
    # The cat's blade and the saw first: wide, nearly flat faces, a good arm long.
    n = int(W * CELL * 3.3 / 0.30)
    for k in range(n):
        u0, v0 = rng.random() * W * CELL, rng.random() ** 0.9 * 1.05; w, l = rng.uniform(0.20, 0.42), rng.uniform(0.4, 0.85); turn = rng.normal(0, 0.09)
        du, dv = U - u0, (up - v0) * 2.8; a = du * np.cos(turn) + dv * np.sin(turn); b = dv * np.cos(turn) - du * np.sin(turn)
        near = (np.abs(a) < w * 1.3) & (np.abs(b) < l * 1.3)
        if not near.any(): continue
        face = rng.uniform(0.040, 0.066) + rng.normal(0, 0.035) * a + rng.normal(0, 0.014) * b + 0.010 * (a / w) ** 2 + 0.26 * np.clip(np.abs(b) / l - 0.85, 0, 1) + 0.26 * np.clip(np.abs(a) / w - 0.9, 0, 1)
        h = np.where(near, np.minimum(h, face), h)
    # Then the shovel, a hand and a half wide, here and there and mostly at the top.
    for k in range(int(n * 1.5)):
        u0, v0 = rng.random() * W * CELL, 1.02 - 0.9 * rng.random() ** 1.5; w, l = rng.uniform(0.10, 0.15), rng.uniform(0.16, 0.36); turn = rng.normal(0, 0.2)
        du, dv = U - u0, (up - v0) * 2.8; a = du * np.cos(turn) + dv * np.sin(turn); b = dv * np.cos(turn) - du * np.sin(turn)
        near = (np.abs(a) < w * 1.2) & (np.abs(b) < l * 1.2)
        if not near.any(): continue
        mid = h[int(np.clip(v0, 0, 0.999) * H), int(u0 / CELL) % W]
        face = mid - rng.uniform(0.002, 0.012) + rng.normal(0, 0.05) * a + rng.normal(0.012, 0.03) * b + 0.011 * (a / w) ** 2 + 0.16 * np.clip(np.abs(b) / l - 0.8, 0, 1) + 0.16 * np.clip(np.abs(a) / w - 0.9, 0, 1)
        h = np.where(near, np.minimum(h, face), h)
    h = np.maximum(h, 0.030)
    # Layers, as the cat pushed one lift over the other: the soft ones wear back.
    lifts = y + 0.03 * noise(seed + 2, (H, W), 2.2, (2.4, 1)); r = np.random.default_rng(seed + 3); bands = nd.gaussian_filter1d(r.standard_normal(4000), 1.1); bands /= bands.std()
    layer = np.interp((lifts - lifts.min()) / 0.028, np.arange(4000), bands); h -= 0.0024 * smooth(layer, 0.2, 1.6) * smooth(noise(seed + 4, (H, W), 1.3, (1.8, 1)), -0.9, 0.8)
    # Snow that was pushed is full of hard blocks. Some have broken out, mostly near the foot and the top.
    cells = np.random.default_rng(seed + 5); m = int(W * CELL * 2.8 * 26); cu, cv = cells.random(m) * W * CELL, cells.random(m) * 2.9
    from scipy.spatial import cKDTree
    wob = 0.022 * noise(seed + 6, (H, W), 0.09), 0.022 * noise(seed + 7, (H, W), 0.09)
    dist, who = cKDTree(np.stack([cu, cv * 1.15], -1)).query(np.stack([(U + wob[0]).ravel(), ((high + wob[1]) * 1.15).ravel()], -1), k=2)
    rim = (dist[:, 1] - dist[:, 0]).reshape(H, W); who = who[:, 0].reshape(H, W)
    fell = cells.random(m) < 0.020 + 0.10 * np.exp(-cv / 0.35); tips = cells.random(m)
    hole = smooth(nd.gaussian_filter(fell[who].astype(float), 1.6), 0.25, 0.75)
    h -= hole * (0.022 + 0.030 * tips[who]) * (0.75 + 0.25 * noise(seed + 8, (H, W), 0.05))
    some = smooth(noise(seed + 9, (H, W), 0.8), 0.4, 1.5); h -= some * 0.0035 * (1 - smooth(rim, 0.0, 0.016)) * (high < 2.6)
    # Scratches of the blade, and the grain of old snow.
    h += 0.0006 * noise(seed + 10, (H, W), 0.022, (0.5, 7)) * smooth(noise(seed + 14, (H, W), 0.5, (1, 1.6)), -0.2, 1.5) + 0.0006 * noise(seed + 11, (H, W), 0.02) + 0.0013 * noise(seed + 12, (H, W), 0.06)
    # The top edge is bitten here and there. Where the kicker begins and where the deck becomes a slope, the cuts run out.
    left = (1 - up) * tall; bite = smooth(noise(seed + 13, (1, W), 0.22)[0], 0.5, 2.2)[None, :]; h -= np.exp(-(left / (0.018 + 0.05 * bite)) ** 2) * (0.012 + 0.030 * bite)
    h = np.maximum(h, 0.012)
    u = U[0]; out_ = 1.0
    if ends[0]: out_ = out_ * smooth(u, 0.0, ends[0])
    if ends[1]: out_ = out_ * (1 - smooth(u, W * CELL - ends[1], W * CELL - 0.1))
    return h * out_ - 0.03 * (1 - out_)


def outward(flat):
    """Which way an even wall faces at each of its points."""
    du = np.gradient(flat, axis=1); dv = np.gradient(flat, axis=0); n = np.cross(du, dv); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    away = np.sign((n[..., 1:2] * flat[..., 1:2]).sum(-1, keepdims=True)); face = np.abs(n[..., 0:1]) > 0.8
    return n * np.where(face, -np.sign(n[..., 0:1]), away)


def surface(h, sunny):
    """Slopes along the wall and up it, how steeply the sun has to come in to get down to a point, and how much it sees."""
    hu, hv = np.gradient(h, CELL, axis=1), np.gradient(h, CELL, axis=0); hor = np.zeros_like(h); d = 1.0
    while d * CELL < 0.9 and sunny:
        far = nd.shift(h, (-0.035 * d, -d), order=1, mode='nearest'); hor = np.maximum(hor, (far - h) / (d * CELL)); d = d * 1.1 + 0.4
    sky = np.zeros_like(h)
    for k in range(12):
        a = k / 12 * 6.28318; best = np.zeros_like(h); d = 1.5
        while d * CELL < 0.28:
            best = np.maximum(best, (nd.shift(h, (-np.sin(a) * d, -np.cos(a) * d), order=1, mode='nearest') - h) / (d * CELL)); d = d * 1.35 + 0.5
        sky += (1 - best / np.sqrt(1 + best * best)) / 12
    return hu, hv, hor, sky


planes = np.zeros((4, TALL, LONG)); planes[0:2] = 0.5; planes[3] = 1
walls = []; row = 0
for name, make, seed, ends in (('deck', deck, 100, (0, 2.6)), ('kicker', kicker, 300, (1.6, 0))):
    col = 0
    for side in (1, -1):
        foot, top, curve = make(side); W = foot.shape[0]; H = 338 if name == 'deck' else 330
        flat = wall((foot, top, curve), H); h = marks(flat, seed + (0 if side > 0 else 50), ends); hu, hv, hor, sky = surface(h, side < 0)
        # A wall is as many points high everywhere, whether it is a meter or three. So slopes up it come from its real height.
        tall = np.linalg.norm(flat[-1] - flat[0], axis=-1); hv = hv * (H * CELL / np.maximum(tall, 0.25))[None, :]
        if name == 'deck': r0, c0 = row, 0
        else: r0, c0 = row, col
        planes[0, r0:r0 + H, c0:c0 + W] = np.clip(hu, -1, 1) * 0.5 + 0.5; planes[1, r0:r0 + H, c0:c0 + W] = np.clip(hv, -1, 1) * 0.5 + 0.5
        planes[2, r0:r0 + H, c0:c0 + W] = np.sqrt(np.clip(hor / 0.75, 0, 1)); planes[3, r0:r0 + H, c0:c0 + W] = np.clip(sky / sky.mean() * 0.75, 0, 1)
        walls.append(dict(name=name, side=side, flat=flat, h=h, r0=r0, c0=c0))
        print(f'{name} {side:+d}: {W} by {H} points, marks {h.std() * 1000:.0f} mm, slopes {hu.std():.2f} {hv.std():.2f}')
        if name == 'deck': row += H + GAP
        else: col += W + GAP
    if name == 'deck': pass
assert row + 330 <= TALL + 20, row

np.save(f'{work}/kicker_walls.npy', np.array([(w['name'], w['side'], w['flat'], w['h'], w['r0'], w['c0']) for w in walls], dtype=object), allow_pickle=True)
from PIL import Image
path = f'{out}/snow_kicker.webp'; Image.fromarray(np.clip(np.concatenate(planes, 0) * 255 + 0.5, 0, 255).astype(np.uint8), 'L').convert('RGB').save(path, quality=80, method=5)
print('picture', os.path.getsize(path) // 1024, 'kB')
if len(sys.argv) > 3:
    w = [w for w in walls if w['side'] < 0]; rows_ = []
    for q in w:
        hu, hv, hor, sky = surface(q['h'], True); nn = 1 / np.sqrt(1 + hu * hu + hv * hv); ndl = np.clip((0.2755 - 0.9607 * hu - 0.0332 * hv) * nn, 0, 1); lit = smooth(0.285 - hor, -0.02, 0.06)
        c = np.array([10.5, 2.4, 0.22]) * (ndl * lit)[..., None] + np.array([0.98, 1.51, 2.78]) * (sky / sky.mean() * 0.8)[..., None] ** np.array([1.5, 1.05, 0.6]) * 0.6
        rows_.append(np.clip(c * 0.42 * 0.85 / np.pi * 1.6, 0, 1)[::-1] ** (1 / 2.2))
    W = max(r.shape[1] for r in rows_); Image.fromarray((np.concatenate([np.pad(r, ((0, 6), (0, W - r.shape[1]), (0, 0))) for r in rows_]) * 255).astype(np.uint8)).save(sys.argv[3])
