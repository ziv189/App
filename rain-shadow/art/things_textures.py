# The surfaces of everything that people built: wood, steel, paint, plastic, tin, cloth, stone and the snow on top of it.
#
#   python art/things_textures.py <folder with the downloaded pictures> <folder for the game>
#
# All of them have the same size and lie on top of each other like a stack of paper (src/view/real/things-look.js), so one
# material is enough for everything and the graphics chip has few things to draw. For each sheet there are two pictures:
#   things_color   red, green, blue, and in alpha how well the paint holds there: where it is low, paint goes first
#   things_shape   which way the surface tips to the right and down the picture, and how rough it is
# Some sheets come from Poly Haven and ambientCG (art/SOURCES-things.md), the others are made here. Long things run along U.

import sys, os, math, subprocess, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, cv2
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from export import save_picture

N = 1024
# Their numbers in the stack. The same list is in things-look.js.
SHEETS = ['wood', 'boards', 'bark', 'zinc', 'paint', 'slide', 'plastic', 'tin', 'weave', 'stone', 'snow', 'bits']


def read(path):
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if a is None: raise SystemExit(f'{path} is missing. See art/SOURCES-things.md')
    top = 65535 if a.dtype == np.uint16 else 255
    a = a.astype(np.float32) / top
    a = a[..., None] if a.ndim == 2 else a[..., 2::-1]
    return a if a.shape[0] == N else cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA).reshape(N, N, -1)


gray = lambda a: a[..., :3].mean(-1) if a.shape[-1] >= 3 else a[..., 0]
mix = lambda a, b, k: a + (b - a) * k
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def tips(nor):
    """A picture of normals with green up becomes: right, and down the picture."""
    return np.stack([nor[..., 0] * 2 - 1, -(nor[..., 1] * 2 - 1)], -1)


def slopes(height, much):
    """The same out of a height, in pixels. It goes on over the edges."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5 * much
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5 * much
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([-dx / l, -dy / l], -1)


def noise(seed, rough=1.8, low=1, high=N, stretch=(1, 1)):
    """Clouds that repeat, from 0 to 1. `stretch` makes them longer along x or y."""
    r = np.random.default_rng(seed)
    fy = np.fft.fftfreq(N)[:, None] * N * stretch[1]; fx = np.fft.rfftfreq(N)[None, :] * N * stretch[0]
    f = np.hypot(fx, fy); amp = np.where((f >= low) & (f <= high), 1 / np.maximum(f, 1e-6) ** rough, 0)
    a = np.fft.irfft2(np.fft.rfft2(r.standard_normal((N, N))) * amp, s=(N, N))
    lo, hi = np.percentile(a, [1, 99]); return np.clip((a - lo) / (hi - lo), 0, 1).astype(np.float32)


def scratches(seed, count, long, angle=0, spread=0.05, wide=(1, 2), dark=(0.2, 1), across=None):
    """Thin lines, 0 to 1. `angle` in radians from U, `across` limits where they begin, 0 to 1 down the picture."""
    r = np.random.default_rng(seed); a = np.zeros((N, N), np.float32)
    for _ in range(count):
        l = r.uniform(*long) * N; w = angle + r.normal(0, spread); x = r.uniform(0, N); y = (r.uniform(0, 1) if across is None else np.clip(r.normal(*across), 0.02, 0.98)) * N
        dx, dy = math.cos(w) * l, math.sin(w) * l; v = float(r.uniform(*dark)); t = int(r.integers(wide[0], wide[1] + 1)); bow = r.normal(0, 0.01) * l
        line = np.array([[x + dx * k - math.sin(w) * bow * 4 * k * (1 - k), y + dy * k + math.cos(w) * bow * 4 * k * (1 - k)] for k in np.linspace(0, 1, 9)])
        layer = np.zeros((N, N), np.float32)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                p = line + [ox, oy]
                if p[:, 0].max() < 0 or p[:, 0].min() > N or p[:, 1].max() < 0 or p[:, 1].min() > N: continue
                cv2.polylines(layer, [np.round(p * 16).astype(np.int32)], False, v, t, cv2.LINE_AA, 4)
        a = np.maximum(a, layer)
    return a


def spangle(seed, count):
    """Zinc freezes in crystals: one number for every crystal, and how close its edge is."""
    r = np.random.default_rng(seed); p = r.uniform(0, N, (count, 2)); all_ = np.concatenate([p + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = np.mgrid[0:N, 0:N]; wob = (noise(seed + 1, 1.4) - .5) * 26; q = np.stack([x + wob, y + np.roll(wob, 300, 0)], -1).reshape(-1, 2)
    d, i = cKDTree(all_).query(q, k=2); value = r.uniform(0, 1, count)[i[:, 0] % count].reshape(N, N)
    return value.astype(np.float32), (d[:, 1] - d[:, 0]).reshape(N, N).astype(np.float32)


def sheet(color, slope, rough, hold=None):
    """One sheet of the stack as it goes into the two pictures."""
    hold = np.ones((N, N)) if hold is None else hold
    color = np.broadcast_to(color if color.ndim == 3 else color[..., None], (N, N, 3))
    # Alpha stays above one half: a browser that takes pictures apart loses the color of what is nearly clear.
    return (np.concatenate([np.clip(color, 0, 1), np.clip(hold, 0, 1)[..., None] * .5 + .5], -1),
            np.concatenate([np.clip(slope * .5 + .5, 0, 1), np.clip(rough, 0.02, 1)[..., None]], -1))


def turned(a):
    """What runs down the picture now runs along it."""
    return np.swapaxes(a, 0, 1)


def make(src):
    f = lambda n, k, t='jpg': read(f'{src}/{n}_{k}.{t}')
    g = lambda n, k: read(f'{src}/{n}/{n}_1K-JPG_{k}.jpg')
    out = {}

    # Old gray wood, the grain along U. Each plank of the hut and each post takes another strip of it.
    c = turned(f('rough_wood', 'Diffuse')); s = tips(f('rough_wood', 'nor_gl', 'png')); s = np.stack([turned(s[..., 1]), turned(s[..., 0])], -1)
    c = mix(gray(c)[..., None], c, .75); out['wood'] = sheet(c * 1.12, s * .9, turned(gray(f('rough_wood', 'Rough'))) * .9 + .1)

    # A whole wall of boards, for what is far away or simple.
    c = f('brown_planks_03', 'Diffuse'); out['boards'] = sheet(c, tips(f('brown_planks_03', 'nor_gl', 'png')) * .9, gray(f('brown_planks_03', 'Rough')))

    c = turned(f('pine_bark', 'Diffuse')); s = tips(f('pine_bark', 'nor_gl', 'png')); s = np.stack([turned(s[..., 1]), turned(s[..., 0])], -1)
    c = mix(gray(c)[..., None], c, .4) * turned(f('pine_bark', 'AO')) * .85; out['bark'] = sheet(c, s, np.full((N, N), .93))

    # Zinc on steel: crystals, each a little brighter or duller than the next, and a white bloom where water stood.
    v, edge = spangle(5, 6500); fine = noise(7, .9, 20); bloom = step(.62, .95, noise(8, 1.7, 2, stretch=(1, .35))); drips = step(.7, .98, noise(9, 1.5, 6, stretch=(3.2, .25)))
    c = np.stack([.60, .625, .645], -1)[None, None] * (1 + (v - .5) * .11 + (fine - .5) * .09 + bloom * .18 - drips * .13 + (noise(11, 1.8, 2) - .5) * .12)[..., None]
    r = .42 + (v - .5) * .17 + bloom * .22 + (fine - .5) * .10 + drips * .08
    out['zinc'] = sheet(c, slopes(nd.gaussian_filter(v, 1.2, mode='wrap') * .9 + noise(10, 1.9, 2) * 5 + fine * .5, .5), r)

    # Painted steel. Red, green, blue is what lies under the paint, and alpha is how well the paint holds.
    m = gray(g('PaintedMetal004', 'Metalness')); chips = nd.gaussian_filter(m, .7, mode='wrap'); big = noise(21, 1.5, 2); small = noise(22, 1.1, 24)
    hold = np.clip(.22 + .78 * (big * .62 + small * .38), 0, 1); hold = np.minimum(hold, 1 - chips * (.55 + .4 * big)); hold = np.clip(hold, .1, 1)
    rust = f('rust_coarse_01', 'Diffuse'); rust = mix(gray(rust)[..., None], rust, .8) * .78
    bare = np.stack([.42, .41, .40], -1)[None, None] * (.8 + .4 * small)[..., None]
    under = mix(rust, bare, (step(.5, .9, chips) * step(.35, .6, big))[..., None])
    dirt = noise(23, 1.6, 2, stretch=(2.5, .5)); dents = noise(24, 2.6, 1, 14)
    out['paint'] = sheet(under, slopes(hold * 1.5 + dents * 16 + small * .5, .6), .42 + dirt * .22 + (small - .5) * .12, hold)

    # What people slide on. The top of a rail is at v = 0.5: bare there, and bright, with scratches that all run one way.
    y = (np.arange(N) + .5)[:, None] / N; top = np.abs(y - .5) * 2; wander = noise(31, 1.5, 2, stretch=(.5, 2)); fine = noise(32, 1.0, 16, stretch=(.06, 1))
    long = scratches(33, 420, (.08, .9), 0, .012, (1, 1), (.25, 1), (.5, .11)); deep = scratches(34, 60, (.03, .22), 0, .10, (1, 2), (.5, 1), (.5, .10)); nicks = scratches(35, 130, (.01, .05), math.pi / 2, .7, (1, 2), (.3, 1), (.5, .16))
    hold = np.clip(step(.10, .46, top + (wander - .5) * .34 + (fine - .5) * .22) * .86 + .10 - .5 * np.maximum(deep, nicks) * step(.75, .3, top), .06, 1)
    chips2 = nd.gaussian_filter(np.roll(m, (137, 411), (0, 1)), .7, mode='wrap'); hold = np.clip(np.minimum(hold, 1 - chips2 * .55), .06, 1)
    worn = step(.42, .05, top)[..., None] * np.ones((1, N, 1)); old = mix(rust * .8, np.stack([.33, .32, .31], -1)[None, None] * np.ones((N, N, 1)), (.35 + .5 * small)[..., None])
    c = mix(old, np.stack([.66, .66, .665], -1)[None, None] * (.86 + .22 * fine + .16 * long - .22 * deep)[..., None], worn)
    r = mix(.58, .24, worn[..., 0]) + (fine - .5) * .20 - long * .05 + deep * .18
    out['slide'] = sheet(c, slopes(fine * 1.1 - long * .9 - deep * 2.4 - nicks * 1.8 + hold * 1.2, .55), r, hold)

    # A sheet of hard plastic: dull, with a thousand scratches from steel edges. The tint makes it black or white.
    long = scratches(41, 520, (.1, 1.2), 0, .02, (1, 1), (.15, .9)); deep = scratches(42, 90, (.04, .5), 0, .12, (1, 2), (.4, 1)); cross = scratches(43, 110, (.01, .09), 1.1, .8, (1, 1), (.3, .9)); scuff = noise(44, 1.5, 3, stretch=(.25, 1.6))
    c = .80 + (scuff - .5) * .14 + long * .10 + deep * .12 + cross * .06 - .05 * noise(45, 1.3, 8)
    out['plastic'] = sheet(c, slopes(-long * .8 - deep * 2.2 - cross * 1.2 + noise(46, 2.3, 2, 30) * 3, .5), .34 + scuff * .20 + long * .10 + deep * .12)

    c = f('worn_corrugated_iron', 'Diffuse'); c = mix(gray(c)[..., None], c, .7); s = tips(f('worn_corrugated_iron', 'nor_gl', 'png'))
    out['tin'] = sheet(c * np.clip(f('worn_corrugated_iron', 'AO') * .5 + .5, 0, 1) * 1.1, s * .95, np.clip(gray(f('worn_corrugated_iron', 'Rough')) * .8 + .15, 0, 1))

    c = gray(f('hessian_380', 'Diffuse')); c = c / nd.gaussian_filter(c, 40, mode='wrap') * .78; out['weave'] = sheet(c, tips(f('hessian_380', 'nor_gl', 'png')), np.full((N, N), .9))

    c = f('rock_08', 'Diffuse'); c = mix(gray(c)[..., None], c, .25) * .95; out['stone'] = sheet(c, tips(f('rock_08', 'nor_gl', 'png')), gray(f('rock_08', 'Rough')))

    # Snow that has lain for a few days: no color of its own, soft lumps, and grains.
    grain = noise(61, .5, 90); lump = noise(62, 2.0, 2, 40)
    c = np.stack([.84, .855, .875], -1)[None, None] ** (1 / 2.2) * (.975 + .04 * lump + .02 * (grain - .5))[..., None]  # as bright as the ground (src/view/real/snow.js)
    out['snow'] = sheet(c, tips(g('Snow010A', 'NormalGL')) * .55 + slopes(grain * .9, .5) * .6, .82 + .1 * (grain - .5))

    import things_bits
    out['bits'] = things_bits.make()
    return out


if __name__ == '__main__':
    src, folder = sys.argv[1], sys.argv[2]
    out = make(src)
    save_picture('things_color', np.concatenate([out[k][0] for k in SHEETS]), folder, quality=86)
    save_picture('things_shape', np.concatenate([out[k][1] for k in SHEETS]), folder, quality=90)
    if len(sys.argv) > 3:  # a sheet to look at
        import PIL.Image as I
        rows = [np.concatenate([np.concatenate([out[k][0][::3, ::3, :3], np.repeat(out[k][0][::3, ::3, 3:] * 2 - 1, 3, 2), out[k][1][::3, ::3]], 0) for k in SHEETS[i:i + 6]], 1) for i in (0, 6)]
        I.fromarray((np.concatenate(rows) * 255).clip(0, 255).astype(np.uint8)).save(sys.argv[3])
