# Cloth from very near, as four square tiles that repeat all over the clothes: the knitted mesh of the jersey with its holes,
# the felt of star and numbers, the twill of the jeans, and the fleece of the hood. Every tile holds four numbers: how the
# thread is tilted to the right and up, a mask (the holes of the mesh, the pits of the felt) and how light it is.
import numpy as np
import cv2

N = 512
MM = dict(mesh=116., felt=90., denim=120., fleece=64.)       # how wide a tile is on the cloth. skierlook.js has the same numbers
ORDER = ('mesh', 'felt', 'denim', 'fleece')

def soft(a, x, y=None):
    """Blurred over the edges of the tile, since it goes on there."""
    y = x if y is None else y; m = int(3 * max(x, y)) + 2; b = np.pad(a.astype(np.float32), m, mode='wrap'); return cv2.GaussianBlur(b, (0, 0), x, sigmaY=y)[m:-m, m:-m]

def grain(seed, x, y=None):
    """Noise with lumps of this size, in pixels, from about -2 to 2."""
    a = soft(np.random.default_rng(seed).normal(0, 1, (N, N)), x, y); return a / a.std()

def worms(seed, fine, wide=1.6, stretch=1.):
    """Curls, all about equally thick."""
    a = np.random.default_rng(seed).normal(0, 1, (N, N)); b = soft(a, fine, fine * stretch) - soft(a, fine * wide, fine * wide * stretch); return b / b.std()

def bent(a, dx, dy):
    """Pulled about a little. The tile still repeats."""
    y, x = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32), indexing='ij'); return cv2.remap(np.pad(a.astype(np.float32), 64, mode='wrap'), (x + 64 + dx).astype(np.float32), (y + 64 + dy).astype(np.float32), cv2.INTER_LINEAR)

def tilt(high, mm, most=.85):
    """`high` in millimeters."""
    b = np.pad(high, 1, mode='wrap'); k = N / mm / 2; x, y = -(b[1:-1, 2:] - b[1:-1, :-2]) * k, (b[2:, 1:-1] - b[:-2, 1:-1]) * k; l = np.sqrt(1 + x * x + y * y); s = np.minimum(1, most / np.maximum(np.hypot(x, y) / l, 1e-6)); return x / l * s, y / l * s

step = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))

def mesh():
    """Holes two or three millimeters wide and twice as high. Each row sits half a step beside the one above, and no two are the same. Between them rough loops."""
    mm = MM['mesh']; k = N / mm; r = np.random.default_rng(4); across, down = 11, 14; y, x = np.meshgrid((np.arange(N) + .5) / k, (np.arange(N) + .5) / k, indexing='ij'); wob = grain(31, 3, 5) * .12, grain(32, 3, 5) * .2; hole = np.zeros((N, N)); near = np.full((N, N), 9.)
    for j in range(down):
        for i in range(across):
            cx = (i + .5 * (j % 2)) * mm / across + r.normal(0, .75); cy = (j + .5) * mm / down + r.normal(0, .7); a, b = 1.28 * r.uniform(.72, 1.25), 2.75 * r.uniform(.66, 1.2); t = np.radians(r.normal(8, 9)); dx = (x - cx + mm / 2) % mm - mm / 2; dy = (y - cy + mm / 2) % mm - mm / 2
            u, v = dx * np.cos(t) + dy * np.sin(t) + wob[0], dy * np.cos(t) - dx * np.sin(t) + wob[1]; d = np.hypot(u / a, v / b); hole = np.maximum(hole, 1 - step(d, .72, 1.12)); near = np.minimum(near, d)
    # the loops: columns of small slanted stitches, pulled about by the holes
    pull = grain(5, 14, 20) * 5; cols = 62; u = (x / mm * cols + bent(grain(6, 9, 26), 0, 0) * .22); arm = np.abs(u - np.floor(u) - .5) * 2; stitch = np.sin(2 * np.pi * (y / mm * 58 + arm * .55) + pull * .25); rib = np.cos(2 * np.pi * u)
    loops = .55 * stitch * (.55 + .45 * arm) + .35 * rib; fuzz = worms(7, 1.5, 1.7, 1.9); lumps = grain(8, 4, 8); edge = np.exp(-((near - 1.25) / .25) ** 2)
    high = .16 * loops + .13 * fuzz + .13 * lumps + .22 * edge - 1.0 * hole; light = .5 + .10 * loops + .12 * fuzz + .10 * lumps + .05 * worms(10, 3.2, 1.6, 2.2) + .05 * grain(9, .8) + .09 * edge; return tilt(soft(high, .7), mm), hole, light

def felt():
    """Thick and soft, with small pits where it was needled."""
    mm = MM['felt']; k = N / mm; r = np.random.default_rng(14); pts = []; high = .10 * grain(15, 2.2) + .11 * worms(16, 3.2, 1.5) + .05 * grain(17, 6); pit = np.zeros((N, N)); y, x = np.meshgrid((np.arange(N) + .5) / k, (np.arange(N) + .5) / k, indexing='ij')
    for _ in range(6000):
        p = r.uniform(0, mm, 2); d = [(np.abs((p - q + mm / 2) % mm - mm / 2) ** 2).sum() for q in pts]
        if not d or min(d) > 2.7 ** 2: pts.append(p)
    for p in pts:
        t = r.uniform(-.5, .5) + (r.random() < .5) * 1.2; a, b = r.uniform(.34, .66), r.uniform(.55, 1.3); dx = (x - p[0] + mm / 2) % mm - mm / 2; dy = (y - p[1] + mm / 2) % mm - mm / 2; pit = np.maximum(pit, r.uniform(.45, 1) * (1 - step(np.hypot((dx * np.cos(t) + dy * np.sin(t)) / b, (dy * np.cos(t) - dx * np.sin(t)) / a), .55, 1.25)))
    return tilt(soft(high, .8) - .42 * soft(pit, 1.), mm), pit, .5 + .05 * grain(18, 1.1) + .04 * grain(19, 4) + .10 * worms(16, 3.2, 1.5)

def denim():
    """Twill that was washed until the white of the weft came through: fine curls, a few millimeters long, over slanted ribs."""
    mm = MM['denim']; y, x = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij'); many = 96; line = np.sin(2 * np.pi * (many * x + many * y) + .9 * grain(21, 3, 22)); warp = grain(22, .7, 5); nap = grain(24, .8); wx, wy = grain(27, 30) * 5, grain(28, 30) * 5
    fine = bent(worms(23, 2.3, 1.6, .85), wx, wy); wide = bent(worms(29, 4.2, 1.55, .72), wy, wx); curl = np.clip(.62 * np.tanh(fine * .9) + 1.05 * np.tanh(wide * 1.1), -1.6, 1.6) * (1 + .22 * np.clip(grain(30, 16), -1.5, 1.5))
    high = .05 * line + .04 * warp + .13 * curl; light = .5 + .29 * curl + .03 * line + .035 * warp + .03 * nap; return tilt(soft(high, .6), mm), np.clip(.5 + .2 * grain(26, 2, 5), 0, 1), light

def fleece():
    """A soft nap, brushed down, with no line in it."""
    mm = MM['fleece']; a = grain(41, 2.2, 3.2); b = worms(42, 2.6, 1.8, 1.4); c = grain(43, .9, 2.0); d = grain(44, 11, 14); high = .09 * a + .07 * b + .035 * c + .10 * d
    return tilt(soft(high, .9), mm), np.clip(.5 + .2 * grain(45, 2), 0, 1), .5 + .07 * a + .06 * b + .05 * c + .05 * d

def tiles():
    """All four below each other, for stack() in files.js: four numbers for every spot, 0 to 1."""
    out = []
    for name in ORDER: (x, y), mask, light = globals()[name](); out.append(np.stack([x * .5 + .5, y * .5 + .5, mask, np.clip(light, 0, 1)], -1))
    return np.clip(np.concatenate(out), 0, 1)

if __name__ == '__main__':      # a look at them
    import sys
    a = tiles(); rows = []
    for k in range(4): t = a[k * N:(k + 1) * N]; lit = np.clip(.55 + (-(t[..., 0] - .5) + (t[..., 1] - .5)) * .8 + (t[..., 3] - .5) * .6 - .4 * t[..., 2] * (k < 2), 0, 1); rows.append(np.hstack([lit, t[..., 2], t[..., 3]]))
    cv2.imwrite(sys.argv[1], (np.vstack(rows) * 255).astype(np.uint8))
