# The hood, as a real one: two halves with a seam over the head, sewn to the neck of the jacket. On snow it is thrown back and
# lies behind the helmet, on sand it is pulled up over it. Both are the same cloth, so both have the right amount of it.
#
#   python art/skier_hood.py <work>      after skier_hang.py
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import skier_bones, skier_cut as cut, skier_fit as fit, skier_gear, skier_hang, skier_hold as hold, skier_parts as parts

OVER, DEEP = 26, 10         # squares from one side of the neck over the head to the other, and from the face to the back

def net_():
    net = cut.Net(); ids = net.points(OVER + 1, DEEP + 1)
    for i in range(OVER // 2): ids[OVER - i, DEEP] = ids[i, DEEP]      # the seam at the back, from the top down to the neck
    net.sheet('hood', ids); d = net.done(); return d, np.vectorize(d['new'].get)(ids)

class Hood:
    """The cut of the hood on somebody standing straight, as three nets like those of the jacket."""
    def __init__(self, b):
        self.b = b; d, ids = net_(); self.ids = ids; self.H = b.at('head')[1] + b.size['crown']; neck = b.at('neck')[1]
        u, v = np.meshgrid(np.linspace(0, 1, OVER + 1), np.linspace(0, 1, DEEP + 1), indexing='ij'); a = np.pi * u
        # An arch for every row: from the neck up the left side, over the helmet and down on the right.
        k = np.sin(a) ** .55; z = -.155 + .345 * v * (.35 + .65 * k) - .035 * (1 - k); wide = (.098 + .062 * np.sin(a) ** .5) * np.sqrt(np.clip(1 - np.clip(v - .45, 0, 1) ** 2 / .36, 0, 1)); p = np.zeros((d['n'], 3))
        q = np.stack([-np.cos(a) * np.where(np.abs(np.cos(a)) > .999, .098 * np.sqrt(1 - (2 * v - 1) ** 2 * .8), wide), neck + .035 + .365 * k * (1 - .14 * v ** 3), z], -1); p[ids] = q; seam = ids[:OVER // 2, DEEP]; p[seam, 0] = 0
        base = np.r_[ids[0], ids[OVER]]; t = np.r_[np.linspace(0, 1, DEEP + 1), np.linspace(0, 1, DEEP + 1)]; side = np.r_[-np.ones(DEEP + 1), np.ones(DEEP + 1)]; f = np.pi * (.06 + .94 * t)
        ring = np.stack([side * .099 * np.sin(f), neck + .012 + .022 * t, -.100 * np.cos(f) + .006], 1); p[base] = ring; held = np.zeros(d['n'], bool); held[base] = True
        adj, _ = fit.near(d); adj = fit.diags(1 / np.asarray(adj.sum(1)).ravel()) @ adj; face = np.zeros(d['n'], bool); face[ids[:, 0]] = True
        for _ in range(160):
            s = adj @ p; p = np.where((held | face)[:, None], p, p + .5 * (s - p)); c = np.array([0, self.H - .01, .012]); r = (p - c) / [.158, .172, .192]; l = np.linalg.norm(r, axis=1, keepdims=True); low = np.clip((p[:, 1:2] - neck - .03) / .09, 0, 1)
            p = np.where((held | face)[:, None], p, p + (c + (p - c) * np.maximum(1, 1 / l) - p) * low)     # over the helmet with some room
        along = np.zeros(d['n']); along[ids] = np.minimum(np.arange(OVER + 1), OVER - np.arange(OVER + 1))[:, None] / (OVER / 2); along[seam] = np.arange(OVER // 2) / (OVER / 2)
        across = np.zeros(d['n']); across[ids] = (np.arange(OVER + 1) / OVER)[:, None]; face = face * 1.
        self.all = [dict(net=d, p=p, along=along, pin=held * 1., face=face, across=across, table=None)]
        for _ in range(2):
            d2, table = cut.halve(d); q = p[table].mean(1); q = _soft(d2, q); pin = (along[table].mean(1) < 1e-6) * 1.; along, across, face = (x[table].mean(1) for x in (along, across, face)); face = (face > .99) * 1.; self.all.append(dict(net=d2, p=q, along=along, pin=pin, face=face, across=across, table=table)); d, p = d2, q

    def cord(self, c):
        """Pulled up, a cord holds the edge of the hood close round the goggles. Answers its points and where they are."""
        i = np.flatnonzero((c['face'] > .5) & (c['pin'] < .5)); a = np.pi * c['across'][i]; low = self.b.at('neck')[1] + .014; k = np.sin(a) ** .6
        return i, np.stack([-np.cos(a) * (.060 + .090 * np.sin(a) ** .35), low + (self.H + .104 - low) * k, -.104 - .078 * np.sin(a) ** .8 + .006 * np.sin(5 * a)], 1)

    def shares(self, bone):
        """The lower edge belongs to the jacket, the rest to a bone of its own."""
        b = self.b; out = []
        for c in self.all:
            k = hold.rise(c['along'], .02, .42); w = np.zeros((c['net']['n'], len(b.names))); w[:, b.id['chest']] = (1 - k) * .68; w[:, b.id['neck']] = (1 - k) * .32; w[:, b.id[bone]] = k; out.append(w)
        return out

def _soft(d, p, rounds=2):
    f = d['faces']; es = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1); u, n = np.unique(es, axis=0, return_counts=True); still = np.zeros(d['n'], bool); still[u[n == 1].ravel()] = True; a, _ = fit.near(d); a = fit.diags(1 / np.asarray(a.sum(1)).ravel()) @ a
    for _ in range(rounds):
        for k in (.5, -.52): p = p + k * (a @ p - p) * (~still)[:, None]
    return p

def under(b, m, jacket, faces, full=0.):
    """What the hood lies on: jacket and helmet. `full`: how large its own thick lining is, a cushion behind the neck that nobody sees.
    Without it the hood lies there like a napkin, and not as the lump in the video."""
    import skier_drape as drape
    s = [x for x in skier_gear.head(b) if x.name in ('helmet', 'warmer', 'strap')]; g = parts.mesh(b, s, parts.put(s, 1024)[0], 1024); h = skier_bones.skin(m, g['p'], g['index'], g['share'])
    p, f = [jacket, h], [list(x) for x in faces] + [list(x + len(jacket)) for x in g['tri']]
    if full:
        i, j = np.meshgrid(np.arange(13), np.arange(24), indexing='ij'); a, c = np.pi * (i + .5) / 13, 2 * np.pi * j / 24; q = b.at('neck') + [0, .062, .098] + np.stack([np.sin(a) * np.cos(c) * .122, np.cos(a) * .078, np.sin(a) * np.sin(c) * .066], -1).reshape(-1, 3) * full; k = b.id['chest']; n = len(jacket) + len(h)
        p.append(q @ m[k, :3, :3].T + m[k, :3, 3]); f += [[n + 24 * r + s, n + 24 * r + (s + 1) % 24, n + 24 * r + 24 + (s + 1) % 24, n + 24 * r + 24 + s] for r in range(12) for s in range(24)]
    return drape.Near(np.concatenate(p), f)

def lay(clothes, hood, bone, jacket):
    """Lets the hood fall in the pose `ride`. Answers every point as it would be on somebody standing straight."""
    import skier_pull as pull, skier_drape as drape
    # First it falls, then it is filled.
    b = clothes.b; m = clothes.pose('ride'); w = hood.shares(bone); near = [under(b, m, jacket, clothes.all['jacket'][2]['net']['faces'], k if bone == 'hoodDown' else 0) for k in (0, .6, 1)]; q = None; r = np.random.default_rng(4)
    for n, c in enumerate(hood.all):
        idx, sh = hold.four(w[n]); straight = c['p'].copy(); held = c['pin'] > .5
        if bone == 'hoodDown' and n == 0:     # thrown back: turned round the nape, the more the further from the neck
            k = hold.rise(c['along'], 0, .55); o = b.at('neck') + [0, .035, .085]; a = np.radians(122) * k; d = straight - o; y = d[:, 1] * np.cos(a) - d[:, 2] * np.sin(a); z = d[:, 1] * np.sin(a) + d[:, 2] * np.cos(a); straight = np.where(held[:, None], straight, o + np.stack([d[:, 0] * (1 + .12 * k), y + .03 * k, z], 1)) + r.normal(0, .0015, straight.shape) * ~held[:, None]
        q = skier_bones.skin(m, straight, idx, sh) if n == 0 else drape.soft(c['net'], q[c['table']].mean(1), held, 2); at = c['p'].copy(); pin = c['pin'].copy()
        if bone == 'hoodUp': i, edge = hood.cord(c); at[i] = edge; pin[i] = 1
        held = pin > .5; pinned = skier_bones.skin(m, at, idx, sh); q[held] = pinned[held]
        q = pull.pull(b, c['net'], q, m, m, c['p'], c['p'], idx, sh, pin, move=0, rest=(1.2, .5, .25)[n], rate=840 if n < 2 else 1200, damp=4, solid=near[n], firm=(1., .4, .45), gap=.014 if bone == 'hoodUp' else .004)
    return [skier_bones.unskin(m, q[:c['net']['n']], *hold.four(x)) for c, x in zip(hood.all, w)][2]

if __name__ == '__main__':
    work = sys.argv[1]; clothes = skier_hang.Clothes(work); hood = Hood(clothes.b); jacket = np.load(os.path.join(work, 'jacket_ride.npy'))
    for bone in ('hoodDown', 'hoodUp'):
        if len(sys.argv) > 2 and bone not in sys.argv[2:]: continue
        np.save(os.path.join(work, f'{bone}.npy'), lay(clothes, hood, bone, jacket))
