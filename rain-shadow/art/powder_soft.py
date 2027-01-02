# Lets the puffs of powder end softly. Every moment of a film is cut off where hardly any snow is left, along eight straight
# sides. Close to the camera those sides were seen as straight edges standing in the air. Now the snow gets thinner over the
# outer third of the way to them, and what is left ends in threads.
#
#   python art/powder_soft.py <folder for the game>          once, after art/powder.py
import base64, json, os, sys
import numpy as np
from PIL import Image

SIDE, FREE, CELL, WAS, NOW = 6, .38, 170, .07, .3  # as in powder.py, and over which part of its half width a puff ended and ends
HARD = {'sheet': (3, 4, 5), 'burst': (7, 0, 1)}  # where all of it started, the snow is thick right up to the edge. There it gets thinner from further in
WAYS = np.stack([np.cos(np.arange(8) * np.pi / 4), np.sin(np.arange(8) * np.pi / 4)], 1)
step3 = lambda v: (lambda q: q * q * (3 - 2 * q))(np.clip(v, 0, 1))

for name in ('burst', 'sheet', 'drift', 'curtain'):
    path = os.path.join(sys.argv[1], f'puff_{name}_a.webp'); note = os.path.join(sys.argv[1], f'puff_{name}.json'); d = json.load(open(note))
    if d.get('soft'): print(name, 'is soft already'); continue
    rows = np.frombuffer(base64.b64decode(d['half']), '<f2').reshape(d['shape']).astype(float); a = np.array(Image.open(path).convert('RGBA')).astype(float); page = a.shape[0]; before = a[..., 3].mean()
    for f, (x, z, half, _, *s) in enumerate(rows):
        r, q = divmod(f, SIDE); y0, x0, y1, x1 = (int(round(v * page / SIDE)) for v in (r, q, r + 1, q + 1))
        g = ((np.arange(x1 - x0) + .5) / (x1 - x0) * 2 - 1) * half; h = (1 - (np.arange(y1 - y0) + .5) / (y1 - y0) * 2) * half
        far = [s[m] - (g[None] + x) * WAYS[m, 0] - (h[:, None] + z) * WAYS[m, 1] for m in range(8)]; inside = np.min(far, 0)
        ends = np.min([v / (.7 if m in HARD.get(name, ()) else NOW) for m, v in enumerate(far)], 0)
        cut = np.s_[y0:y1, x0:x1, 3]; snow = -np.log(1 - np.minimum(a[cut] / 255, .996)) / FREE
        snow *= step3(ends / half) ** 1.2 / np.maximum(step3(inside / (WAS * half)), .02); a[cut] = (1 - np.exp(-FREE * np.minimum(snow, 30))) * 255
    Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8), 'RGBA').save(path, quality=89, method=5, exact=True); d['soft'] = NOW; json.dump(d, open(note, 'w'), separators=(',', ':'))
    print(name, f'hides {before / 255:.3f} on average, now {a[..., 3].mean() / 255:.3f}', os.path.getsize(path) // 1024, 'kB')
