# Hard things out of bent sheets. Every part of the gear is one or more sheets, rows by columns of points. A sheet knows its
# bones, its place on the picture that all gear shares, and how to paint itself: color, how rough, how much like metal, and
# how high each spot stands out. Left things are the right ones seen in a mirror, and share their pictures.
import numpy as np
import cv2

def noise(shape, cells, seed, octaves=4, stretch=(1, 1)):
    """Clouds from 0 to 1. `cells`: lumps across the picture."""
    r = np.random.default_rng(seed); out = np.zeros(shape, np.float32); total = 0
    for o in range(octaves):
        k = .55 ** o; n = [max(2, int(round(cells * 2 ** o * s)) + 1) for s in stretch]; a = r.random((n[1], n[0]), np.float32); out += k * cv2.resize(a, (shape[1], shape[0]), interpolation=cv2.INTER_CUBIC); total += k
    out /= total; lo, hi = np.percentile(out, [1, 99]); return np.clip((out - lo) / (hi - lo + 1e-9), 0, 1)

def step(x, a, b):
    k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)

def scratches(shape, n, seed, long=(20, 160), lean=.15, wide=1):
    """Fine lines, mostly along the picture from side to side."""
    r = np.random.default_rng(seed); a = np.zeros(shape, np.uint8)
    for _ in range(n):
        x, y, l, t = r.integers(0, shape[1]), r.integers(0, shape[0]), r.uniform(*long), r.normal(0, lean); cv2.line(a, (int(x), int(y)), (int(x + l * np.cos(t)), int(y + l * np.sin(t))), int(r.integers(60, 255)), wide, cv2.LINE_AA)
    return a.astype(np.float32) / 255

class Sheet:
    def __init__(self, name, p, hold, px, paint, mirror=False, smooth=None, flip=False, across=False):
        """`hold`: [(bone, share)], where a share is a number or one for each point. `px`: size in the picture, wide and high."""
        self.name, self.p, self.px, self.paint, self.mirror, self.group, self.flip, self.across = name, np.asarray(p, float), px, paint, mirror, smooth or name, flip, across
        self.hold = [(n, np.broadcast_to(np.asarray(w, float), self.p.shape[:2])) for n, w in hold]

def put(sheets, size, gap=3):
    """Finds every sheet a place on the picture: the very long ones side by side at the left, the others in rows beside them.
    Sheets with the same name share one."""
    all_ = sorted({s.name: s for s in sheets}.values(), key=lambda s: -s.px[1]); where, left = {}, gap
    for s in [s for s in all_ if s.px[1] > size * .6]: where[s.name] = (left, gap); left += s.px[0] + gap
    x, y, high = left, gap, 0
    for s in [s for s in all_ if s.name not in where]:
        w, h = s.px
        if x + w + gap > size: x = left; y += high + gap; high = 0
        where[s.name] = (x, y); x += w + gap; high = max(high, h)
    if y + high + gap > size: raise ValueError(f'the picture of the gear is too small: {y + high + gap}')
    return where, y + high + gap

def mesh(b, sheets, where, size):
    """Everything as one net: corners with place, normal, uv, bones and shares, and triangles. Mirrored parts come twice."""
    P, U, I, W, T, G, R, n = [], [], [], [], [], [], [], 0
    other = lambda name, s: name[:-1] + ('L' if s < 0 else 'R') if name[-1] == 'R' else name
    for s in sheets:
        for side in ((1, -1) if s.mirror else (1,)):
            r, c = s.p.shape[:2]; p = s.p * [side, 1, 1]; x, y = where[s.name]; w, h = s.px; j, i = np.meshgrid(np.arange(r), np.arange(c), indexing='ij')
            uv = np.stack([x + .5 + i / (c - 1) * (w - 1), y + .5 + j / (r - 1) * (h - 1)], -1) / size
            a = n + np.arange(r * c).reshape(r, c); q = np.stack([a[:-1, :-1], a[1:, :-1], a[1:, 1:], a[:-1, 1:]], -1).reshape(-1, 4)
            if (side < 0) != s.flip: q = q[:, ::-1]
            t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); flat = p.reshape(-1, 3); v = flat[t - n]; area = np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), axis=1); t = t[area > 1e-10]
            hold = sorted([(b.id[other(k, side)], g.reshape(-1)) for k, g in s.hold], key=lambda z: -z[1].max())[:4]; ids = np.zeros((r * c, 4), int); sh = np.zeros((r * c, 4))
            for k, (bone, g) in enumerate(hold): ids[:, k] = bone; sh[:, k] = g
            P.append(flat); U.append(uv.reshape(-1, 2)); I.append(ids); W.append(sh / sh.sum(1, keepdims=True)); T.append(t); G += [f'{s.group}{side}'] * (r * c); R += [side > 0] * (r * c); n += r * c
    P, U, I, W, T, G = np.concatenate(P), np.concatenate(U), np.concatenate(I), np.concatenate(W), np.concatenate(T), np.array(G)
    # Points at the same place in the same group share one normal, so no seam shows.
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); _, same = np.unique(np.concatenate([np.round(P * 2e4).astype(int).astype(str), G[:, None]], 1), axis=0, return_inverse=True); same = same.ravel(); m = np.zeros((same.max() + 1, 3))
    for k in range(3): np.add.at(m, same[T[:, k]], f)
    N = m[same]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; return dict(p=P, n=N, uv=U, index=I, share=W, tri=T, right=np.array(R))

def pictures(sheets, where, size):
    """Lets every sheet paint itself. Answers black and white color, tilt, rough, metal."""
    out = {k: np.full((size, size, n), f, np.float32) for k, n, f in (('black', 3, .02), ('white', 3, .5), ('tilt', 2, 0.), ('rough', 1, .6), ('metal', 1, 0.))}; on = np.zeros((size, size), np.uint8)
    for s in {s.name: s for s in sheets}.values():
        w, h = s.px; x, y = where[s.name]; u, v = np.meshgrid((np.arange(w) + .0) / (w - 1), (np.arange(h) + .0) / (h - 1)); mx, my = (u * (s.p.shape[1] - 1)).astype(np.float32), (v * (s.p.shape[0] - 1)).astype(np.float32)
        p = cv2.remap(s.p.astype(np.float32), mx, my, cv2.INTER_LINEAR); got = s.paint(u, v, p); high = got.get('high', np.zeros((h, w)))
        du = np.linalg.norm(np.gradient(p, axis=1), axis=2) + 1e-5; dv = np.linalg.norm(np.gradient(p, axis=0), axis=2) + 1e-5
        t = np.stack([-np.gradient(high, axis=1) / du, np.gradient(high, axis=0) / dv], -1); t = t / np.sqrt(1 + (t * t).sum(-1, keepdims=True)); at = (slice(y, y + h), slice(x, x + w)); on[at] = 1
        full = lambda a, n: np.broadcast_to(np.asarray(a, np.float32) if np.ndim(a) in (0, 1, 3) else np.asarray(a, np.float32)[..., None], (h, w, n))
        out['black'][at] = full(got['black'], 3); out['white'][at] = full(got.get('white', got['black']), 3); out['tilt'][at] = t; out['rough'][at] = full(got.get('rough', .6), 1); out['metal'][at] = full(got.get('metal', 0.), 1)
    for k, a in out.items():
        o = on.copy()
        for _ in range(3):
            b_ = cv2.blur(a * o[..., None], (3, 3), borderType=cv2.BORDER_CONSTANT).reshape(a.shape); c = cv2.blur(o.astype(np.float32), (3, 3), borderType=cv2.BORDER_CONSTANT); new = (o == 0) & (c > 0); a[new] = b_[new] / c[new][:, None]; o[new] = 1
    return out
