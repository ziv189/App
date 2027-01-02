# The body inside the clothes: trunk with a warm layer on, arms, legs and boots, out of bars with round ends. All it has to
# do is to push cloth outward, and to ask how far away a point is from a bar is quick and exact.
import numpy as np

class Body:
    """`grow` makes all of it thicker, `legs` only hips and legs: for the jacket, which hangs over the pants. `low`: only what
    the pants touch, or they would be squeezed between belly and thighs in a crouch. `full`: how much stiff, heavy denim stands away from the legs, 0 to 1."""
    def __init__(self, b, grow=0., legs=0., boots=True, low=False, full=0.):
        self.b = b; self.bar = []; at = b.at; hip, back = at('pelvis')[1], at('chest')[1]; g = grow; l = grow + legs
        def add(bone, a, c, ra, rc): self.bar.append((b.id[bone], np.array(a, float), np.array(c, float), ra, rc))
        # Level bars across the trunk: height, half the length, middle from front to back, thickness. Close enough to each
        # other that cloth doesn't feel the gaps.
        rows = np.array([(hip - .06, .075, .020, .117 + legs), (hip + .01, .072, .016, .117 + legs), (hip + .07, .062, .006, .107 + legs), (back + .01, .053, .0, .102), (back + .09, .055, .0, .105), (back + .18, .062, .002, .114), (back + .26, .064, .006, .118), (back + .33, .062, .010, .108), (back + .39, .05, .012, .086)])
        for y in np.arange(rows[0, 0], rows[-1, 0] + .001, .0225):
            wide, z, r = (np.interp(y, rows[:, 0], rows[:, k]) for k in (1, 2, 3)); add('pelvis' if y < back - .02 else 'belly' if y < back + .05 else 'chest', (-wide, y, z), (wide, y, z), r + g, r + g)
        nape = at('neck'); add('neck', nape + [0, -.03, 0], nape + [0, .09, -.01], .064 + g, .062 + g)
        for side, k in (('L', -1), ('R', 1)):
            a, e, h, f = (at(x + side) for x in ('upperArm', 'elbow', 'hand', 'pole')); S = lambda n: n + side
            add('chest', nape + [k * .035, -.075, .01], a + [-k * .02, .0, .004], .056 + g, .06 + g)
            add(S('upperArm'), a, e, .06 + g, .048 + g); add(S('forearm'), e, h, .048 + g, .035 + g); add(S('hand'), h + [0, .03, 0], f + [0, -.02, 0], .042, .046)
            u, q = at(S('thigh')), at(S('knee')); x = u[0]
            add(S('thigh'), u + [0, -.02, .0], q, .092 + l + .020 * full, .062 + l + .062 * full); add(S('shin'), q + [0, 0, .01 * full], [x, .44, .012], .062 + l + .062 * full, .060 + l + .066 * full)
            if boots:
                # As large as the real boots (skier_gear.py), or those would look out of the pants.
                for z in (-.014, .018): add(S('shin'), [x, .405, z], [x, .215, z], .060 + legs + .062 * full, .058 + legs + .050 * full)
                add(S('boot'), [x, .165, .020], [x, .120, -.115], .056, .049); add(S('boot'), [x, .170, .024], [x, .115, .054], .056, .052); add(S('boot'), [x, .080, .060], [x, .072, -.165], .050, .043)
                # The ski and its bindings, so cloth lies on top of them.
                for d in (-.036, 0, .036): add(S('ski'), [x + d, .012, .55], [x + d, .012, -.55], .014, .014)
                add(S('ski'), [x, .045, -.225], [x, .040, -.285], .030, .026); add(S('ski'), [x, .050, .125], [x, .045, .190], .032, .024)

        if low:
            keep = {b.id[n + s] for n in ('thigh', 'shin', 'boot', 'ski') for s in 'LR'} | {b.id['pelvis']}; self.bar = [x for x in self.bar if x[0] in keep]

    @property
    def kinds(self):
        """What each bar is: 0 leg, boot or ski, 1 trunk, 2 arm, 3 hand, 4 hips."""
        names = {i: n for n, i in self.b.id.items()}; of = lambda n: 4 if n == 'pelvis' else 1 if n in ('belly', 'chest', 'neck') else 3 if n[:4] == 'hand' else 2 if n[:5] in ('upper', 'forea') else 0; return np.array([of(names[x[0]]) for x in self.bar])

    def legs(self):
        """The numbers of the bars of each leg, left and right."""
        return [[i for i, x in enumerate(self.bar) if x[0] in {self.b.id[n + s] for n in ('thigh', 'shin', 'boot')}] for s in 'LR']

    def put(self, m):
        """The bars in the pose `m`: both ends and both thicknesses."""
        i = np.array([x[0] for x in self.bar]); a, c = (np.stack([x[k] for x in self.bar]) for k in (1, 2)); ra, rc = (np.array([x[k] for x in self.bar]) for k in (3, 4))
        t = lambda p: np.einsum('bij,bj->bi', m[i, :3, :3], p) + m[i, :3, 3]; return t(a), t(c), ra, rc

    def mesh(self, m, n=28):
        """The same as closed shapes, for Blender: points and squares."""
        P, F, k0 = [], [], 0; t = np.arange(n) * 2 * np.pi / n
        for a, c, ra, rc in zip(*self.put(m)):
            d = c - a; l = np.linalg.norm(d); d = d / l; x = np.cross(d, [.3, .2, 1.]); x /= np.linalg.norm(x); z = np.cross(d, x)
            s = [(a + d * np.sin(k) * ra, ra * np.cos(k)) for k in np.linspace(-np.pi / 2 + .15, 0, 7)] + [(a + d * l * k, ra + (rc - ra) * k) for k in np.linspace(0, 1, 10)[1:-1]] + [(c + d * np.sin(k) * rc, rc * np.cos(k)) for k in np.linspace(0, np.pi / 2 - .15, 7)]
            for o, r in s: P.append(o + r * (np.cos(t)[:, None] * x + np.sin(t)[:, None] * z))
            for j in range(len(s) - 1): F += [[k0 + j * n + i, k0 + j * n + (i + 1) % n, k0 + (j + 1) * n + (i + 1) % n, k0 + (j + 1) * n + i] for i in range(n)]
            F += [[k0 + i for i in range(n)][::-1], [k0 + (len(s) - 1) * n + i for i in range(n)]]; k0 += len(s) * n
        return np.concatenate(P), F

def outside(bars, p, legs=None, own=None):
    """For each point how far it is out of the body (below 0: inside) and which way is out. `legs` and `own`: the bars of both legs
    and which of the two a point belongs to, or -1. Then also how each point has to move to stay on its own side: two trouser legs
    this wide would otherwise hang inside of each other."""
    a, c, ra, rc = bars; d = c - a; l2 = (d * d).sum(1); q = p[:, None] - a[None]; t = np.clip(np.einsum('pbi,bi->pb', q, d) / l2, 0, 1); v = q - t[..., None] * d[None]
    far = np.sqrt((v * v).sum(-1)) + 1e-9; s = far - (ra + (rc - ra) * t); k = s.argmin(1); i = np.arange(len(p)); out = s[i, k], v[i, k] / far[i, k][:, None]
    if legs is None: return out
    move = np.zeros_like(p)
    for a_, b_ in ((0, 1), (1, 0)):
        on = np.flatnonzero(own == a_); mine, other = s[np.ix_(on, legs[a_])], s[np.ix_(on, legs[b_])]; i, j = mine.argmin(1), other.argmin(1); r = np.arange(len(on)); by = (mine[r, i] - other[r, j]) / 2 + .002
        i, j = np.array(legs[a_])[i], np.array(legs[b_])[j]; d = v[on, j] / far[on, j][:, None] - v[on, i] / far[on, i][:, None]; l = np.linalg.norm(d, axis=1, keepdims=True); move[on] = d / np.maximum(l, .6) * np.clip(by, 0, .02)[:, None]
    return (*out, move)
