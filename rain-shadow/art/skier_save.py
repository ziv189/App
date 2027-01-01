# Writes the skier for the game: one JSON file with its numbers packed inside (src/view/real/skier.js reads it).
import base64, json, os
import numpy as np

def pack(a, kind): return base64.b64encode(np.ascontiguousarray(a).astype(kind).tobytes()).decode()

def places(p):
    lo = p.min(0); size = float((p.max(0) - lo).max()); return dict(low=lo.tolist(), size=size, place=pack(np.round((p - lo) / size * 65535), '<u2'))

def shares(s):
    """Shares of four bones as bytes that add up to 255."""
    q = np.floor(s * 255).astype(int); q[np.arange(len(q)), s.argmax(1)] += 255 - q.sum(1); return q

def pieces(d, px, wide, gap=8, order=None):
    """Lays the pieces of cloth side by side in a square picture, like a tailor on a table. `px` is the size of one square of
    the coarse net in pixels. Answers the corner of every piece in pixels."""
    spot, x, y, high = {}, gap, gap, 0
    for k in order or sorted(range(len(d['names'])), key=lambda k: -d['sizes'][k][0]):
        r, c = d['sizes'][k]; w, h = c * px, r * px
        if x + w + gap > wide: x = gap; y += high + gap; high = 0
        spot[k] = (x, y); x += w + gap; high = max(high, h)
    return spot, y + high + gap

def around(d):
    """For every point four others, right, left, above and below, as seen from outside: what its normal is worked out from."""
    after = [{} for _ in range(d['n'])]
    for f in d['faces']:
        for k in range(4): after[f[k]][f[(k + 1) % 4]] = f[k - 1]      # next to this square, the neighbor before and after it
    out = np.zeros((d['n'], 4), int)
    for i, a in enumerate(after):
        first = [x for x in a if x not in a.values()]; x = first[0] if first else next(iter(a)); ring = [x]
        while ring[-1] in a and a[ring[-1]] != x: ring.append(a[ring[-1]])
        n = len(ring)
        if first: e, w, u, s = (ring[0], ring[-1], ring[n // 2] if n > 2 else i, i) if n > 2 else (ring[0], i, ring[1], i)
        elif n == 3: e, u, w, s = ring[1], ring[2], ring[0], ring[0]
        else: e, u, w, s = ring[0], ring[n // 4 if n < 8 else 2], ring[n // 2], ring[-1]
        out[i] = e, w, u, s
    return out

def picture(path, a, quality):
    """Gray values from 0 to 1. Gray, because a picture with colors would keep half of them only."""
    from PIL import Image
    im = Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8), 'L'); im.save(path, quality=quality, method=5); print(path, im.size, os.path.getsize(path) // 1024, 'kB')

def colors(path, a, quality):
    from PIL import Image
    Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8), 'RGB').save(path, quality=quality, method=5); print(path, os.path.getsize(path) // 1024, 'kB')

def save(path, parts):
    os.makedirs(os.path.dirname(path), exist_ok=True); json.dump(parts, open(path, 'w'), separators=(',', ':')); print(path, os.path.getsize(path) // 1024, 'kB')
