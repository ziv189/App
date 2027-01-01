# What a whole day of skiing has done to Pour's run, as one picture of the run from above.
#
#   python art/snow_run.py <folder for the game> [folder for previews]
#
# First the groomer comes down seven times and leaves a ridge wherever two of its ways meet. Then some two hundred people
# ski it, one after the other: most of them in turns, some straight at the kicker, some in short swings, a few across, and
# late in the day a few beside the run through the powder. Every one leaves two grooves with a bank on the outside of each turn, and
# irons out a little of what was there before. In the middle hardly any corduroy is left, at the sides most of it.
#
# The picture is 2048 by 1024: 28 cm along the run and 7 cm across it, which is as fine as a ski line needs to be. It
# travels like the others (art/snow.py): four gray ones below each other. Slope along x, slope along z, how high the sun has
# to stand, and how worn the corduroy is.

import os, sys
import numpy as np
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from snow import SUN, smooth

X0, X1, Z0, Z1 = -548.0, 32.0, -36.0, 36.0   # in src/view/real/snowtiles.js as well
W, H = 2048, 1024
FINE = 2                                      # drawn twice as fine across, and made smaller at the end
PX, PZ = (X1 - X0) / W, (Z1 - Z0) / (H * FINE)
STEEP, HIGH = 0.5, 0.5
LIP, KNUCKLE, FOOT = 337.9, 360.0, 305.0      # meters down the run: src/sim/pour.js

x = X0 + (np.arange(W) + 0.5) * PX; s = -x
z = Z0 + (np.arange(H * FINE) + 0.5) * PZ
rng = np.random.default_rng(1951)


def center(s):
    """The run wanders (pour.js). Right, seen downhill, is north, and that is -z."""
    u = (s - 20) / 230
    return -np.where((s <= 20) | (s >= 250), 0, 9 * np.sin(u * np.pi * 2) * np.sin(u * np.pi))


def wander(scale, size, seed=None):
    """A number for every column that drifts slowly, `scale` meters at a time."""
    r = rng if seed is None else np.random.default_rng(seed)
    n = int((X1 - X0) / scale) + 6; k = r.standard_normal(n)
    return nd.gaussian_filter1d(np.interp(s, np.linspace(-40, 560, n), k), scale / PX * 0.35) * size


h = np.zeros((H * FINE, W), np.float32); worn = np.zeros_like(h)
run = smooth(-np.abs(z[:, None] - center(s)[None, :]), -16.2, -14.2)     # 1 on the run, 0 in the powder beside it

# The groomer: a ridge every 5 m, with a few crumbs rolled off it.
for k in range(-3, 4):
    way = center(s) + k * 5.0 + 2.5 + wander(30, 0.16)
    off = z[:, None] - way[None, :]; tall = 0.022 + wander(4, 0.009)
    h += run * np.maximum(tall, 0.004)[None, :] * np.exp(-(off / 0.07) ** 2)
    h -= run * 0.007 * np.exp(-((np.abs(off) - 0.16) / 0.06) ** 2)
h += run * nd.gaussian_filter(rng.standard_normal(h.shape), (9, 5)) * 0.03
# At both edges the blade has left what it pushed aside: a low, loose ridge, higher where it was full.
side_rng = np.random.default_rng(77)
for side in (-1, 1):
    full = np.maximum(0, np.sin(s * 0.9 + side) + 0.8 * np.sin(s * 0.37 + 2 * side) + 0.25)                 # as in snowlumps.js
    way = center(s) * 1 + side * (15.85 + 0.10 * np.sin(s * 0.7)); off = (z[:, None] - way[None, :]) * side
    tall = 0.035 + 0.045 * np.minimum(full, 1.3); broken = nd.gaussian_filter(side_rng.standard_normal(h.shape), (2.2, 0.55)); broken /= broken.std()
    ridge = np.where(off > 0, np.exp(-(off / 0.34) ** 2), np.exp(-(off / 0.16) ** 2)); h += tall[None, :] * ridge * (1 + 0.35 * broken) + 0.012 * np.exp(-(off / 0.7) ** 2) * broken


def draw(way, there, half, deep, bank, lean, irons=0.75, wear=0.5):
    """One groove. `way`: where it runs, for every column. `lean`: -1 to 1, which side the bank goes up on."""
    slant = np.gradient(way, PX); cos = 1 / np.sqrt(1 + slant ** 2)
    first = np.floor((way - Z0) / PZ).astype(int); reach = int(0.75 / PZ); cols = np.arange(W)
    for r in range(-reach, reach + 1):
        row = first + r; ok = (row >= 0) & (row < H * FINE) & (there > 0.01)
        if not ok.any(): continue
        rr, cc = row[ok], cols[ok]
        off = (Z0 + (rr + 0.5) * PZ - way[ok]) * cos[ok]
        w = half[ok]; inside = 1 - smooth(np.abs(off), w - 0.02, w + 0.02)
        side = np.sign(off) * lean[ok]
        heap = np.exp(-((np.abs(off) - w - 0.035) / 0.034) ** 2) * (0.35 + 0.65 * np.maximum(side, 0))
        t = there[ok]
        h[rr, cc] = h[rr, cc] * (1 - irons * inside * t) + t * (bank[ok] * heap - deep[ok] * inside * (0.75 - 0.25 * side))
        near = np.exp(-(off / (w + 0.16)) ** 2)
        worn[rr, cc] += (1 - worn[rr, cc]) * np.minimum(1, wear * near * t)


def skier(kind):
    begin = rng.uniform(2, 14) if rng.random() < 0.8 else rng.uniform(30, 200)
    end = 560.0
    drift = wander(70, 2.6) + rng.normal(0, 2.4)
    if kind == 'long': size, long = rng.uniform(1.6, 5.0), rng.uniform(26, 48)
    elif kind == 'short': size, long = rng.uniform(0.5, 1.3), rng.uniform(9, 15)
    elif kind == 'straight': size, long = rng.uniform(0.05, 0.5), rng.uniform(30, 60)
    else: size, long = rng.uniform(5, 8), rng.uniform(80, 140)
    phase = rng.random() * 6.283 + np.cumsum(2 * np.pi / (long * (1 + np.clip(wander(40, 0.22), -0.4, 0.5)))) * PX * -1
    amp = size * np.clip(1 + wander(50, 0.35), 0.2, 1.6)
    way = drift + amp * np.sin(phase)
    # Whoever wants to jump lines up in time. Everybody else goes around the kicker and its landing.
    jumps = kind == 'straight' or rng.random() < 0.35
    if jumps:
        k = smooth(s, 235, 300); way = way * (1 - k) + k * (rng.normal(0, 0.9) + 0.12 * np.sin(phase)); k2 = smooth(s, 425, 470); way = way * (1 - k2) + k2 * (drift + amp * np.sin(phase))
        gone = smooth(s, LIP - 0.4, LIP) * (1 - smooth(s, KNUCKLE + rng.uniform(0, 14) - 0.3, KNUCKLE + 14))
    else:
        side = rng.choice([-1, 1]); k = smooth(s, 255, 300) * (1 - smooth(s, 440, 490)); way = way * (1 - k) + k * (side * (12.9 + 1.7 * rng.random() ** 0.7) + side * wander(24, 0.5) + rng.uniform(0.1, 0.5) * np.sin(phase)); gone = 0
    way = np.clip(way, -14.6 - 1.2 * (rng.random() < 0.3), 14.6 + 1.2 * (rng.random() < 0.3)) if kind != 'across' else way
    path = nd.gaussian_filter1d(way + np.where((s > 255) & (s < 490), 0, 0) + center(s), 2)
    bend = nd.gaussian_filter1d(np.gradient(np.gradient(path, PX), PX), 3); lean = np.clip(-bend * 14, -1, 1)
    there = smooth(s, begin, begin + 2) * (1 - smooth(s, end - 3, end)) * (1 - gone)
    there = there * (0.45 + 0.55 * smooth(wander(9, 1.0), -0.9, 0.4))
    hardness = rng.uniform(0.55, 1.25)
    slides = np.clip(np.abs(bend) * 6 - 0.25 + wander(12, 0.25), 0, 1) * (rng.random() < 0.55)
    for foot in (-1, 1):
        apart = 0.145 + 0.05 * np.abs(wander(25, 1)); edge = np.abs(lean)
        half = 0.048 - 0.014 * edge + 0.17 * slides
        deep = (0.0045 + 0.010 * edge) * hardness * (1 - 0.45 * slides); bank = (0.003 + 0.013 * edge) * hardness * (1 + 0.5 * slides)
        draw(path + foot * apart, there * (0.75 + 0.25 * (foot * lean > 0)), half, deep, bank, lean, 0.72, 0.15)


for k in range(210):
    skier(rng.choice(['long', 'short', 'straight', 'across'], p=[0.5, 0.2, 0.25, 0.05]))
    if k % 30 == 29: h = nd.gaussian_filter(h, (0.5, 0.25))  # the wind and the sun of the day make old lines softer
# The lanes that everybody uses are ironed out: the run-in, the kicker and the landing have ruts.
for off, much in ((-0.17, 1.0), (0.19, 1.0), (0.62, 0.45), (-0.7, 0.4)):
    way = off + wander(18, 0.05); there = smooth(s, FOOT - 22, FOOT) * (1 - smooth(s, LIP - 0.5, LIP)) + smooth(s, KNUCKLE + 4, KNUCKLE + 14) * (1 - smooth(s, 420, 440)) * 0.8
    draw(way, there * much, np.full(W, 0.085), np.full(W, 0.016), np.full(W, 0.006), np.zeros(W), 0.6, 0.9)
# Where they land the snow is beaten: dents beside each other.
for _ in range(70):
    sx, sz = KNUCKLE + abs(rng.normal(9, 6)), rng.normal(0, 1.5); d = np.hypot((s[None, :] - sx) / rng.uniform(0.5, 1.1), (z[:, None] - sz) / rng.uniform(0.25, 0.5))
    h += 0.02 * (np.exp(-((d - 1.15) / 0.28) ** 2) * 0.6 - np.exp(-d ** 2))
# A few people were in the powder beside the run. No two turns are alike there.
for k in range(8):
    side = 1 if k % 3 else -1; amp = rng.uniform(0.7, 2.2) * np.clip(1 + wander(30, 0.7), 0.1, 2); long = rng.uniform(15, 30)
    swing = np.cumsum(1 / np.clip(1 + wander(35, 0.45), 0.5, 2)) * PX
    path = center(s) + side * (rng.uniform(20, 31) + wander(50, 2.2)) + amp * np.sin(rng.random() * 6.28 + 2 * np.pi * swing / long)
    path = nd.gaussian_filter1d(path, 4)
    a = rng.uniform(5, 200); b = a + rng.uniform(90, 300); there = smooth(s, a, a + 3) * (1 - smooth(s, b - 3, b)); bend = nd.gaussian_filter1d(np.gradient(np.gradient(path, PX), PX), 3); lean = np.clip(-bend * 8, -1, 1)
    draw(path, there * (0.7 + 0.3 * smooth(wander(8, 1), -1, 1)), np.full(W, 0.17) + 0.05 * np.abs(wander(15, 1)), np.full(W, 0.075), np.full(W, 0.045), lean, 0.95, 0.3)
h = nd.gaussian_filter(h, (0.6, 0.55))

small = h.reshape(H, FINE, W).mean(1); wear = np.clip(worn.reshape(H, FINE, W).mean(1), 0, 1)
pz = PZ * FINE
sx = np.gradient(small, PX, axis=1); sz = np.gradient(small, pz, axis=0)
# How high the sun has to stand: along its own way, across both sizes of a pixel.
hor = np.zeros_like(small)
for d in (0.15, 0.3, 0.5, 0.8, 1.2, 1.8, 2.6):
    hor = np.maximum(hor, (nd.shift(small, (-SUN[1] * d / pz, -SUN[0] * d / PX), order=1, mode='nearest') - small) / d)
planes = [np.clip(sx / STEEP, -1, 1) * 0.5 + 0.5, np.clip(sz / STEEP, -1, 1) * 0.5 + 0.5, np.sqrt(np.clip(hor / HIGH, 0, 1)), wear]
from PIL import Image
out = sys.argv[1]; path = f'{out}/snow_run.webp'
Image.fromarray(np.clip(np.concatenate(planes, 0) * 255 + 0.5, 0, 255).astype(np.uint8), 'L').convert('RGB').save(path, quality=80, method=5)
print(f'slopes {sx.std():.3f} {sz.std():.3f}, horizon {hor.mean():.3f}, worn {wear.mean():.2f}, height {small.min() * 100:.1f} to {small.max() * 100:.1f} cm, {os.path.getsize(path) // 1024} kB')
if len(sys.argv) > 2: np.save(sys.argv[2] + '/run.npy', small.astype(np.float32)); np.save(sys.argv[2] + '/wear.npy', wear.astype(np.float32))
