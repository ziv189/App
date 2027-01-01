# The surface of the snow, close up: seven pieces of it as real height fields that repeat without a seam.
#
#   python art/snow.py <folder for the game> [folder for previews] [only these names]
#
#   corduroy  2.5 m   what the groomer leaves: ribs 2.5 cm apart running along x, half worn away by skis
#   skied     5 m     hard snow after a whole day: old ski lines crossing, scrapes, chatter, crumbs
#   powder    5 m     wind-packed powder: soft ripples, edges of crust, pockmarks
#   cut       2.5 m   the side of a kicker: shovel cuts, blocks, layers. x runs along the wall, y up
#   crumbs    2.5 m   loose snow that was broken and thrown aside: clods, crumbs and dust
#   worn      10 m    the larger shapes on a run: troughs, piles between turns, dents
#   drift     20 m    the larger shapes in powder: low drifts and sags
#
# The sun stands still at compass 254 and nearly lies on the ground, so every millimeter throws a shadow. A height field
# is therefore turned into four pictures: how steep it is along x and along z, how high the sun would have to stand to
# get down to each point (as a tangent, looking toward the sun), and how much of the sky each point sees. One WebP holds
# the four in gray below each other, because WebP keeps full detail only in brightness. src/view/real/snowtiles.js reads it.

import os, sys
import numpy as np
from scipy import ndimage as nd

N = 1024
SUN = np.array([-0.9607, 0.2755]); SUN = SUN / np.linalg.norm(SUN)  # where the sun is, along x and z
STEEP = 1.0    # slopes from -STEEP to STEEP fit into a picture
HIGH = 0.75    # and horizons from 0 to HIGH


def noise(seed, low, high, power=0.0, stretch=(1, 1), size=N):
    """Smooth random hills that repeat: waves between `low` and `high` per tile, weaker by `power` as they get shorter. With a
    `stretch` of (0.5, 1) they are twice as long along x as across it."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((size, size)))
    k = np.fft.fftfreq(size) * size
    kz, kx = np.meshgrid(k / stretch[1], k / stretch[0], indexing='ij')
    d = np.hypot(kx, kz)
    keep = np.exp(-(d / high) ** 4) * (1 - np.exp(-(d / low) ** 4)) * np.maximum(d, 1) ** -power
    out = np.real(np.fft.ifft2(f * keep))
    return out / out.std()


def smooth(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, s):
    return nd.gaussian_filter(a, s, mode='wrap')


Z, X = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij')


def moved(a, dx, dz):
    """The picture `a` with every point taken from a little further on, in parts of a tile."""
    return nd.map_coordinates(a, [(Z + dz) * N, (X + dx) * N], order=1, mode='grid-wrap')


def line(h, size, rng, turns, width, depth, bank, steep, chatter=0.0, fade=True):
    """One old ski line across the whole tile. It starts and ends at the same place, so the tile repeats. `turns` down the
    tile across x, `steep`: how far it swings. The ski cuts in on one side and throws a bank up on the other."""
    z0 = rng.random(); a1, a2 = rng.normal(0, steep), rng.normal(0, steep / 2); p1, p2 = rng.random(2) * 6.283
    path = z0 + turns * X[0] + a1 * np.sin(6.283 * X[0] + p1) + a2 * np.sin(12.566 * X[0] + p2)
    off = (Z - path[None, :] + 0.5) % 1 - 0.5
    off = off * size  # meters from the middle of the line
    slope = np.gradient(path, 1 / N); off = off / np.sqrt(1 + slope[None, :] ** 2)
    there = 1.0
    if fade:
        m = rng.random(); w = rng.uniform(0.15, 0.5); d = np.abs((X[0] - m + 0.5) % 1 - 0.5); there = (1 - smooth(d, w * 0.7, w))[None, :]
    lean = rng.choice([-1, 1])
    half = width / 2
    inside = 1 - smooth(np.abs(off), half - 0.006, half + 0.006)
    floor = (0.55 + 0.45 * lean * off / half) * inside
    if chatter > 0: floor = floor * (1 + chatter * np.sin(X * size / rng.uniform(0.05, 0.09) * 6.283 + off * 30))
    heap = np.exp(-((off - lean * (half + 0.014)) / 0.013) ** 2) + 0.35 * np.exp(-((off + lean * (half + 0.01)) / 0.009) ** 2)
    return h * (1 - 0.7 * inside * there) + there * (-depth * floor + bank * heap)


def lumps(seed, size, count, small, large, high, where=None):
    """Broken bits of snow: a few flat faces that meet at random, more small ones than large ones, only `where` there are any."""
    rng = np.random.default_rng(seed); out = np.zeros((N, N)); px = size / N
    for _ in range(count):
        x, z = rng.random(2)
        if where is not None and rng.random() > where[int(z * N) % N, int(x * N) % N]: continue
        r = small * (large / small) ** (rng.random() ** 2.6); n = int(np.ceil(r / px * 1.25)) + 1
        i = np.arange(-n, n + 1); gx, gz = np.meshgrid(i * px / r, i * px / r)
        sides = rng.integers(4, 7); a = rng.random() * 6.28; heap = np.full(gx.shape, rng.uniform(0.35, 0.7))
        for k in range(sides):
            way = a + (k + rng.uniform(-0.3, 0.3)) / sides * 6.283
            heap = np.minimum(heap, (rng.uniform(0.55, 1.0) - gx * np.cos(way) - gz * np.sin(way)) * rng.uniform(0.9, 2.2))
        lean = rng.normal(0, 0.18, 2); heap = np.where(heap > 0, heap * (1 + lean[0] * gx + lean[1] * gz), 0)
        heap = np.clip(nd.gaussian_filter(heap, max(0.5, 0.05 * r / px)), 0, 1) * r * high * 1.5
        iz = (int(z * N) + i) % N; ix = (int(x * N) + i) % N
        old = out[np.ix_(iz, ix)]; out[np.ix_(iz, ix)] = np.maximum(old, heap)
    return out


def corduroy():
    size = 2.5; ribs = 100
    wander_ = noise(1, 1, 4) * 0.0013 + noise(2, 4, 20) * 0.0002  # the tiller sways a little
    at = ((Z + wander_) * ribs) % 1
    rib = np.abs(at * 2 - 1)            # 0 in the gap, 1 on top
    rib = smooth(rib, 0.05, 0.8)
    strong = 0.72 + 0.28 * nd.zoom(np.random.default_rng(3).random((ribs, 1)), (N / ribs, N), order=1)[:N, :N]
    crumbled = noise(4, 14, 120, 0.4, (1, 2.0))
    rib = rib * (1 - 0.55 * smooth(crumbled, 1.0, 3.0)) * (1 - 0.22 * smooth(noise(44, 60, 300, 0), -0.5, 2))
    worn = 0.45 * smooth(noise(5, 3, 14, 0.8, (0.4, 1.3)), 0.6, 2.4)  # only a little: where it is really gone, snow.js lays another piece
    h = 0.0088 * rib * strong * (1 - 0.8 * worn) + 0.003 * worn
    rng = np.random.default_rng(7)
    for _ in range(4): h = line(h, size, rng, 0, rng.uniform(0.02, 0.07), rng.uniform(0.002, 0.005), rng.uniform(0.002, 0.004), 0.05)
    h += lumps(8, size, 420, 0.005, 0.02, 0.45, 0.2 + 0.8 * smooth(noise(45, 2, 9, 0.9), 0.3, 1.8))
    h += 0.0012 * noise(9, 2, 9, 1.0) + 0.00022 * noise(10, 40, 300, 0.3)
    return h, size


def skied():
    size = 5.0
    h = 0.004 * noise(11, 1, 7, 1.0, (0.5, 1.2)) + 0.0012 * noise(12, 8, 50, 0.9, (0.25, 1.3))
    scraped = smooth(noise(13, 1, 6, 1.0, (0.45, 1.5)), 0.0, 1.0)
    # A ski that slides across the hill hops a little: waves a hand wide, square to the way it slid.
    hop = (X * 58 + 5 * Z + 1.6 * noise(14, 1, 4)) % 1
    h += scraped * smooth(noise(19, 1, 8, 0.8), 0.2, 1.3) * 0.0028 * smooth(np.abs(hop * 2 - 1), 0.1, 0.9)
    rng = np.random.default_rng(15)
    for k in range(150):  # hundreds of fine cuts from edges, and some wide ones from flat skis
        deep = rng.random() ** 2.2; fine = rng.random() < 0.7
        h = line(h, size, rng, 0, rng.uniform(0.012, 0.035) if fine else rng.uniform(0.05, 0.1), 0.0015 + 0.008 * deep, 0.0015 + 0.008 * deep * rng.uniform(0.5, 1.3), rng.uniform(0.003, 0.02), 0.12 if rng.random() < 0.1 else 0)
    loose = smooth(noise(16, 2, 12, 0.9), 0.3, 1.9) * (1 - 0.6 * scraped)
    h += lumps(17, size, 5200, 0.006, 0.04, 0.55, 0.05 + 0.95 * loose)
    h += 0.0022 * loose * noise(20, 30, 160, 0.4) + (1 - 0.8 * scraped) * 0.00035 * noise(18, 50, 350, 0.3)
    return h, size


def ripples(seed, waves, wide, turn, spread):
    """Wind ripples: only waves of about the same length and about the same way, all others filtered out. So they run
    together, split and end by themselves, as real ones do. `waves` per tile, `wide`: how different their lengths are."""
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((N, N))); k = np.fft.fftfreq(N) * N
    kz, kx = np.meshgrid(k, k, indexing='ij'); d = np.hypot(kx, kz); a = np.arctan2(kz, kx) - turn
    a = np.abs((a + np.pi / 2) % np.pi - np.pi / 2)
    out = np.real(np.fft.ifft2(f * np.exp(-((d / waves - 1) / wide) ** 2) * np.exp(-(a / spread) ** 2))); return out / out.std()


def leaning(h, much):
    """Gentle toward the wind and steep behind: every point is taken from further on, the higher it is. West wind blows along +x."""
    return moved(h, -much * h / N, np.zeros_like(h))


def powder():
    size = 5.0
    # Snow that fell two days ago. The wind has stroked it: long soft waves, and here and there a patch of fine ripples.
    there = smooth(noise(23, 1, 5, 1.0), 0.1, 2.0)
    h = 0.010 * noise(24, 1, 5, 1.2) + 0.0032 * noise(25, 5, 26, 1.0, (0.8, 1.2))
    h += 0.0030 * there * leaning(ripples(21, 19, 0.30, 0.12, 0.20), 6) + 0.0005 * (1 - there) * ripples(31, 30, 0.45, 0.05, 0.30)
    # Its skin is flakes that settled on each other, never quite even.
    h += 0.00034 * noise(30, 90, 260, 0.1) + 0.0005 * noise(32, 34, 110, 0.4)
    # Small dents where a bit of snow fell from a branch, and the bit itself beside some of them.
    dent = smooth(noise(29, 16, 40, 0.3), 2.5, 3.9); h -= 0.0045 * blur(dent, 2)
    h += lumps(28, size, 150, 0.005, 0.018, 0.4, 0.5 * np.ones((N, N)))
    return h, size


def cut():
    """The side of a kicker, cut by hand, for all but Pour's (that one is snow_kicker.py). x runs along the wall, z up it."""
    size = 2.5; px = size / N
    rng = np.random.default_rng(41); h = np.full((N, N), 0.09)

    def stroke(w, l, face, bowl, rise):
        """Every stroke takes away what stands out over its own flat, slightly hollow face. Where two meet stands a ridge."""
        x, z = rng.random(2) * N; turn = rng.normal(0, 0.1 if l > 0.3 else 0.2); n = int(max(w, l) * 1.35 / px); i = np.arange(-n, n + 1)
        u, v = np.meshgrid(i * px, i * px); a = u * np.cos(turn) + v * np.sin(turn); b = v * np.cos(turn) - u * np.sin(turn)
        ix = np.ix_((int(z) + i) % N, (int(x) + i) % N); mid = h[int(z) % N, int(x) % N] if face is None else face
        f = mid + rng.normal(0, 0.035) * a + rng.normal(0, 0.016) * b + bowl * (a / w) ** 2 + rise * np.clip(np.abs(b) / l - 0.82, 0, 1) + rise * np.clip(np.abs(a) / w - 0.9, 0, 1)
        h[ix] = np.where((np.abs(a) < 1.35 * w) & (np.abs(b) < 1.35 * l), np.minimum(h[ix], f), h[ix])
    for _ in range(95): stroke(rng.uniform(0.17, 0.36), rng.uniform(0.34, 0.62), rng.uniform(0.018, 0.040), 0.009, 0.24)
    for _ in range(110): stroke(rng.uniform(0.09, 0.14), rng.uniform(0.14, 0.3), None, 0.010, 0.15)
    layer = noise(46, 3, 60, 0.3, (0.05, 1)); h -= 0.0022 * smooth(layer, 0.4, 2.0) * smooth(noise(47, 1, 6, 0.8), -0.6, 1.2)
    # The snow was pushed there in hard blocks. A few have broken out, with straight, rough edges.
    from scipy.spatial import cKDTree
    spots = rng.random((230, 2)); wob = [0.007 * noise(48 + k, 10, 60, 0.6) for k in (0, 5)]
    who = cKDTree(spots, boxsize=1).query(np.stack([(X + wob[0]).ravel() % 1, (Z + wob[1]).ravel() % 1], -1))[1].reshape(N, N)
    gone = smooth(blur((rng.random(230) < 0.035)[who].astype(float), 2.2), 0.3, 0.75); h -= gone * (0.020 + 0.016 * rng.random(230)[who] + 0.005 * noise(54, 20, 110, 0.4))
    h += 0.0005 * noise(52, 30, 160, 0.3, (1, 0.16)) * smooth(noise(49, 1, 6), -0.2, 1.4) + 0.00022 * noise(51, 50, 300, 0.2) + 0.0009 * noise(50, 12, 60, 0.5)
    return h, size


def crumbs():
    size = 2.5
    # Heaps of broken snow. Large pieces lie on top, and everything between them is filled with smaller and smaller ones.
    heap = smooth(noise(81, 3, 16, 0.8), -0.8, 1.6)
    h = 0.012 * noise(82, 2, 14, 1.0) + 0.0035 * noise(83, 14, 60, 0.7)
    h += lumps(84, size, 9000, 0.004, 0.014, 0.7, 0.35 + 0.65 * heap)
    h = np.maximum(h, 0.6 * h + lumps(85, size, 1500, 0.010, 0.034, 0.75, 0.15 + 0.85 * heap))
    h += lumps(86, size, 190, 0.028, 0.065, 0.6, 0.1 + 0.9 * smooth(heap, 0.4, 1)) * (0.9 + 0.15 * noise(87, 20, 90, 0.4))
    h += 0.0005 * noise(88, 60, 330, 0.2)
    return h, size


def worn():
    size = 10.0
    h = 0.024 * noise(61, 1, 6, 1.1, (0.4, 1.3)) + 0.006 * noise(62, 5, 22, 0.9, (0.3, 1.4))
    rng = np.random.default_rng(63)
    # Lines only very few, and nearly straight: who skied where is in the picture of the run (snow_run.py).
    for _ in range(7): h = line(h, size, rng, 0, rng.uniform(0.08, 0.3), rng.uniform(0.004, 0.010), rng.uniform(0.004, 0.008), rng.uniform(0.004, 0.018))
    there = smooth(noise(65, 1, 7, 0.9, (0.5, 1.2)), 0.7, 2.0)
    h += lumps(64, size, 5200, 0.012, 0.055, 0.5, 0.02 + 0.98 * there) + 0.004 * there * noise(66, 20, 120, 0.5)
    return h, size


def drift():
    size = 20.0
    # What the wind leaves over many meters: low, soft drifts that lean with it, and between them swept, even snow.
    h = 0.085 * noise(71, 1, 5, 1.3, (0.9, 1.1)) + 0.017 * leaning(noise(72, 4, 16, 1.0, (1.2, 0.75)), 6)
    there = smooth(noise(75, 1, 6, 0.9, (0.8, 1.2)), 0.2, 2.0)
    h += 0.010 * there * leaning(ripples(76, 11, 0.5, 0.1, 0.4), 8)
    h += lumps(74, size, 120, 0.03, 0.08, 0.3, 0.4 * np.ones((N, N)))
    return h, size


def horizon(h, px, reach, SUN=SUN):
    """How steeply the sun has to look down to see each point: the tangent of the highest thing between them."""
    best = np.zeros_like(h); d = 1.0
    while d * px < reach:
        far = nd.shift(h, (-SUN[1] * d, -SUN[0] * d), order=1, mode='grid-wrap')
        best = np.maximum(best, (far - h) / (d * px)); d = d * 1.12 + 0.35
    return best


def open_sky(h, px, reach):
    """How much of the sky a point sees past what stands around it, 0 to 1."""
    total = np.zeros_like(h); ways = 12
    for k in range(ways):
        a = k / ways * 6.28318; best = np.zeros_like(h); d = 1.5
        while d * px < reach:
            far = nd.shift(h, (-np.sin(a) * d, -np.cos(a) * d), order=1, mode='grid-wrap')
            best = np.maximum(best, (far - h) / (d * px)); d = d * 1.35 + 0.5
        total += 1 - best / np.sqrt(1 + best * best)
    return total / ways


TILES = {'corduroy': corduroy, 'skied': skied, 'powder': powder, 'cut': cut, 'worn': worn, 'drift': drift, 'crumbs': crumbs}


def four(h, size, sun=SUN):
    px = size / N
    sx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px)
    sz = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)
    hor = horizon(h, px, min(0.5 * size, 1.6), sun)
    sky = open_sky(h, px, 0.12 * size ** 0.5)
    return [np.clip(sx / STEEP, -1, 1) * 0.5 + 0.5, np.clip(sz / STEEP, -1, 1) * 0.5 + 0.5, np.sqrt(np.clip(hor / HIGH, 0, 1)), np.clip(sky, 0, 1)]


if __name__ == '__main__':
    from PIL import Image
    out = sys.argv[1]; show = sys.argv[2] if len(sys.argv) > 2 else None; only = sys.argv[3].split(',') if len(sys.argv) > 3 else list(TILES)
    os.makedirs(out, exist_ok=True)
    for name in only:
        h, size = TILES[name](); planes = four(h, size, np.array([-1.0, 0.0]) if name == 'cut' else SUN)
        path = f'{out}/snow_{name}.webp'
        s = [p.std() for p in planes[:2]]
        # Every layer is as bright as the others on the whole, or the seams between them would show.
        planes[3] = np.clip(planes[3] / planes[3].mean() * 0.75, 0, 1)
        sheet = np.concatenate(planes, 0); im = Image.fromarray(np.clip(sheet * 255 + 0.5, 0, 255).astype(np.uint8), 'L'); im.convert('RGB').save(path, quality=78, method=5)
        print(f'{name}: {size} m, {(h.max() - h.min()) * 1000:.0f} mm high, slopes {s[0] * 2:.3f} {s[1] * 2:.3f}, horizon {np.mean(planes[2] ** 2) * HIGH:.3f}, sky {planes[3].mean():.3f}, {os.path.getsize(path) // 1024} kB')
        if show:
            os.makedirs(show, exist_ok=True); np.save(f'{show}/{name}.npy', h.astype(np.float32))
