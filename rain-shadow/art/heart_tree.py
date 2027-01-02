# The coronary arteries as one tree: every spot knows the one before it, how thick it is and how far it is from the aorta.

import numpy as np
from scipy.spatial import cKDTree
from heart_kit import line

unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)


class Tree:
    def __init__(self, parts, roots, ties={}, step=1.2, short=2.6):
        """`parts`: {name: (corners, triangles)}, `roots`: {name: a place near which it starts}, `ties`: {name: what it hangs on}, where the scan has a gap."""
        L = {k: line(*p, step) for k, p in parts.items()}; P, R, near = [], [], []; at = {}
        for k, (p, r, l, m) in L.items(): at[k] = sum(map(len, P)); P.append(p); R.append(r); near.append(l + at[k])
        P, R = np.concatenate(P), np.concatenate(R); links = [tuple(x) for l in near for x in l]; n = len(P); part = np.concatenate([np.full(len(L[k][0]), i) for i, k in enumerate(L)]); names = list(L)
        start = {k: at[k] + int(np.argmin(np.linalg.norm(L[k][0] - w, axis=1))) for k, w in roots.items()}
        # The pieces that hang nowhere yet are tied to the closest spot of what hangs already.
        on = np.isin(part, [names.index(k) for k in roots]); self.gaps = []
        def tie(i, j): d, q = cKDTree(P[i]).query(P[j]); b = int(np.argmin(d)); return i[q[b]], j[b], d[b]
        for c, a in ties.items():
            a, c, d = tie(np.flatnonzero(part == names.index(a)), np.flatnonzero(part == names.index(c))); links.append((a, c))
        while not on.all():
            for c, a in ties.items():
                if on[part == names.index(a)].any(): on |= part == names.index(c)
            if on.all(): break
            loose = ~on & ~np.isin(part, [names.index(c) for c in ties]); i, j = np.flatnonzero(on), np.flatnonzero(loose if loose.any() else ~on); d, q = cKDTree(P[i]).query(P[j]); b = int(np.argmin(d)); a, c = i[q[b]], j[b]; links.append((a, c)); self.gaps.append((names[part[c]], round(float(d[b]), 1))); on |= part == part[c]
        nb = [[] for _ in range(n)]
        for a, b in links: nb[a].append(b); nb[b].append(a)
        # From the aorta outward, always the spot next that is closest to it.
        import heapq
        up = np.full(n, -1); far = np.full(n, np.inf); h = [(0., s, -1) for s in start.values()]; order = []
        while h:
            d, i, u = heapq.heappop(h)
            if np.isfinite(far[i]): continue
            far[i], up[i] = d, u; order.append(i)
            for j in nb[i]:
                if not np.isfinite(far[j]): heapq.heappush(h, (d + np.linalg.norm(P[j] - P[i]), j, i))
        new = np.full(n, -1); new[order] = range(len(order)); self.p, self.r = P[order], R[order]; u = up[order]; self.up = np.where(u >= 0, new[u], -1); self.part = [names[part[i]] for i in order]
        self.tidy(short)

    def kids(self):
        k = [[] for _ in self.p]
        for i, u in enumerate(self.up):
            if u >= 0: k[u].append(i)
        return k

    def far(self):
        d = np.zeros(len(self.p))
        for i, u in enumerate(self.up):
            if u >= 0: d[i] = d[u] + np.linalg.norm(self.p[i] - self.p[u])
        return d

    def keep(self, ok):
        new = np.cumsum(ok) - 1; self.up = np.where(self.up[ok] >= 0, new[self.up[ok]], -1); self.p, self.r = self.p[ok], self.r[ok]; self.part = [a for a, b in zip(self.part, ok) if b]

    def tidy(self, short=2.6):
        """Ends shorter than `short` are only crumbs of the net. Thickness never grows on the way out."""
        for _ in range(2):
            d, k, ok = self.far(), self.kids(), np.ones(len(self.p), bool)
            for i in range(len(self.p)):
                if k[i] or self.up[i] < 0: continue
                way, j = [], i
                while self.up[j] >= 0 and len(k[j]) < 2: way.append(j); j = self.up[j]
                if d[i] - d[j] < max(short, 3.5 * self.r[j]) and len(k[j]) > 1: ok[way] = False
            self.keep(ok)
        raw, k = self.r.copy(), self.kids()
        for i, u in enumerate(self.up):
            if u >= 0 and k[i]: self.r[i] = np.median([raw[u], raw[i], raw[k[i][0]]])
        most = self.r.copy()
        for i in range(len(self.p) - 1, 0, -1):
            if self.up[i] >= 0: most[self.up[i]] = max(most[self.up[i]], most[i])
        for i, u in enumerate(self.up): self.r[i] = most[i] if u < 0 else min(self.r[i] * .4 + self.r[u] * .6, self.r[u])
        self.smooth(3)

    def smooth(self, times=1):
        k = self.kids()
        for _ in range(times):
            q = self.p.copy()
            for i, u in enumerate(self.up):
                if u >= 0 and len(k[i]) == 1: q[i] = self.p[i] * .5 + (self.p[u] + self.p[k[i][0]]) * .25
            self.p = q

    def ways(self):
        """The tree as long ways, each from where it leaves another to an end. The longest first."""
        d, k = self.far(), self.kids(); deep = d.copy()
        for i in range(len(self.p) - 1, -1, -1):
            if self.up[i] >= 0: deep[self.up[i]] = max(deep[self.up[i]], deep[i])
        out, todo = [], [(i, -1) for i, u in enumerate(self.up) if u < 0]
        while todo:
            i, u = todo.pop(); w = [u] if u >= 0 else []
            while True:
                w.append(i)
                if not k[i]: break
                best = max(k[i], key=lambda j: self.r[j] * 60 + deep[j]); todo += [(j, i) for j in k[i] if j != best]; i = best
            out.append(np.array(w))
        return sorted(out, key=lambda w: -len(w))

    def lay(self, G, a, p):
        """Onto the skin: the closest spot where the field is 0."""
        for _ in range(5): p = p - np.clip(G.at(a, p), -2, 2)[:, None] * G.slope(a, p)
        return p

    def grow(self, G, a, spots, seed=3, step=1., reach=16., near=2.4, apart=4., crumb=6., most=400):
        """More branches over the skin: every spot pulls at the closest end of the tree until something has come near it. Two
        branches leave the same artery at least about `apart` from each other."""
        rnd = np.random.default_rng(seed); p, up = list(self.p), list(self.up); r = list(self.r); way = np.zeros((len(p), 3)); kids = [len(k) for k in self.kids()]; old = len(p)
        for i, u in enumerate(up):
            if u >= 0: way[i] = unit(self.p[i] - self.p[u])
        way = list(way); aim = list(way); S = spots[cKDTree(np.array(p)).query(spots)[0] > near]; fork = [p[i] for i in range(old) if kids[i] > 1] or [p[0]]; room = lambda q: min(np.sum((q - x) ** 2) for x in fork) > (apart * rnd.uniform(.6, 1.7)) ** 2
        for turn in range(most):
            d, i = cKDTree(np.array(p)).query(S, distance_upper_bound=reach); got = np.isfinite(d)
            if not got.any(): break
            pull = {}
            for s, n in zip(np.flatnonzero(got), i[got]): pull.setdefault(n, []).append(s)
            new = []
            for n, ss in pull.items():
                if kids[n] > 1 or (kids[n] and (rnd.random() > .2 or not room(p[n]))): continue
                q = p[n]; v = unit(S[ss] - q).sum(0); v = unit(v) + way[n] * (2.4 if kids[n] == 0 else .55) + rnd.normal(0, .3, 3); nn = G.slope(a, q[None])[0]; v = unit(v - nn * (v @ nn))
                if kids[n] and way[n] @ v > .93: continue
                if not kids[n] and aim[n] @ v < .25: kids[n] = 9; continue        # no hooks
                new.append((n, q + v * step, v))
            if not new:
                if turn > 60: break
                continue
            P = self.lay(G, a, np.array([x[1] for x in new])); d = cKDTree(np.array(p)).query(P)[0]; grown = 0
            for (n, _, v), q, e in zip(new, P, d):
                if e < step * .55: kids[n] += 1; continue
                if kids[n]: fork.append(p[n])
                kids[n] += 1; kids.append(0); p.append(q); up.append(n); r.append(.3); way.append(v); aim.append(v if kids[n] > 1 or n < old and kids[n] else unit(aim[n] * .97 + v * .03)); grown += 1
            if not grown: continue
            S = S[cKDTree(np.array(p[-grown:])).query(S)[0] > near]
            if not len(S): break
        # parents first
        p, up, r = np.array(p), np.array(up), np.array(r); deep = np.zeros(len(p), int)
        for i in range(len(p)):
            if up[i] >= 0: deep[i] = deep[up[i]] + 1
        o = np.argsort(deep, kind='stable'); new = np.empty(len(p), int); new[o] = np.arange(len(p)); self.scan = o < old; u = up[o]; self.p, self.r, self.up = p[o], r[o], np.where(u >= 0, new[u], -1); self.part = None
        k = self.kids(); ok = np.ones(len(p), bool)   # crumbs
        for i in range(len(p)):
            if k[i] or self.up[i] < 0 or self.scan[i]: continue
            w, j = [], i
            while self.up[j] >= 0 and len(k[j]) < 2 and not self.scan[j]: w.append(j); j = self.up[j]
            if len(w) * step < crumb: ok[w] = False
        self.scan = self.scan[ok]; self.part = [''] * len(ok); self.keep(ok)

    def thick(self, root, end, power=.42):
        """As thick as what hangs on it: the more length it feeds, the thicker."""
        d = np.zeros(len(self.p))
        for i in range(len(self.p) - 1, -1, -1):
            if self.up[i] >= 0: d[self.up[i]] += d[i] + np.linalg.norm(self.p[i] - self.p[self.up[i]])
        top = np.array(d)
        for i, u in enumerate(self.up): top[i] = d[i] if u < 0 else top[u]
        self.r = end + (root - end) * (d / np.maximum(top, 1e-6)) ** power
