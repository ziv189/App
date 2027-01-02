# Everything that is sewn or printed: star, numbers, stripes, collar and laces of the jersey, and the seams, pockets and the
# washed-out blue of the jeans. It is drawn on the same flat pieces as the folds. Every pixel knows where on the garment it
# lies, in millimeters, so a number is as wide as it should be although the squares of the net are not all the same. And it
# knows where it hangs on the owner's sheet (skier_sew_place.py), so everything ends up exactly where the sheet shows it,
# whatever the patterns are.
#
# What is kept is not a colored picture but, for each spot, how it is tilted, and how far inside of white and of navy it is
# (on denim and fleece: how light it is, and how much thread). The game puts the colors in, with edges that stay sharp.
import os
import cv2
import numpy as np
import skier_bake as bake, skier_save as out, skier_sew_place as place, skier_sew_signs as signs, skier_sew_weave as weave
from skier_parts import step

JERSEY, REST = 42, 28   # pixels for a square of the coarse net, on the jersey and on everything else
REACH = 4.              # millimeters from full white to none, each way
HEM = (37, 50, 48, 50)  # millimeters from the hem of the jersey up: blue, white, navy, white
ARM = (49, 46, 48)      # down the sleeve: white, navy, white
CUFF = 31

def dashes(along, long=6.4, gap=2.9): k = np.mod(along, long + gap); return step(k, 0, .8) * (1 - step(k, long - .8, long))
def bump(x, wide): return np.exp(-(x / wide) ** 2)

class Cloth:
    """One piece on the table. `p`: where the points of its net (two for a square) are on the garment as it was cut, in meters.
    `flat`: millimeters of every point on the cloth, round the garment and along it."""
    def __init__(self, name, p, flat, unit, seed):
        self.name, self.p, self.seed = name, p, seed; self.rows, self.cols = (p.shape[0] - 1) // 2, (p.shape[1] - 1) // 2; self.h, self.w = self.rows * unit, self.cols * unit; empty = lambda v=0.: np.full((self.h, self.w), v, np.float32)
        self.high, self.white, self.navy, self.tone, self.thread, self.felt, self.ground = empty(), empty(-99), empty(-99), empty(.5), empty(), empty(), empty()
        self.col, self.row = np.meshgrid((np.arange(self.w) + .5) / unit, (np.arange(self.h) + .5) / unit); mm = lambda a: 1000 * np.linalg.norm(a, axis=-1); self.pic = lambda a: bake.stretch(a, self.h, self.w)
        self.px = self.pic(mm(np.diff(p, axis=1)) * 2 / unit), self.pic(mm(np.diff(p, axis=0)) * 2 / unit); self.mm = [float(np.median(a)) * unit for a in self.px]       # millimeters from pixel to pixel, and for a square
        self.x, self.y = self.pic(flat[..., 0]), self.pic(flat[..., 1])

    def rough(self, seed, size=12.):
        """A line of chance along a seam, for puckers. `size` in mm."""
        r = cv2.GaussianBlur(np.random.default_rng(self.seed * 31 + seed).normal(0, 1, 9000).astype(np.float32)[None], (0, 0), size / 2)[0]; r /= r.std(); return lambda along: np.interp(np.mod(along, 8990), np.arange(9000), r)

    def cloud(self, seed, mm, down=None):
        """Soft chance from about -2 to 2, with lumps of this size."""
        a = np.random.default_rng(self.seed * 17 + seed).normal(0, 1, (self.h, self.w)).astype(np.float32); u = self.w / self.cols; a = cv2.GaussianBlur(a, (0, 0), mm * u / self.mm[0], sigmaY=(down or mm) * u / self.mm[1]); return a / a.std()

    def line(self, points):
        """Millimeters from every pixel to a line, to its left side above 0, and along it. The line is given in squares, and every pixel knows how wide a square is where it lies."""
        u = self.w / self.cols; sx, sy = self.px[0] * u, self.px[1] * u; p = np.array(points, float); best = np.full_like(self.high, 1e9); along = np.zeros_like(best); side = np.ones_like(best); past = np.zeros_like(best); done = 0; n = len(p) - 1
        for q, (a, b) in enumerate(zip(p[:-1], p[1:])):
            d = b - a; m = (a + b) / 2; j, i = (int(np.clip(m[1] * u, 0, self.h - 1)), int(np.clip(m[0] * u, 0, self.w - 1))); l = np.hypot(d[0] * sx[j, i], d[1] * sy[j, i]) + 1e-6; near = self.near(m, max(abs(d[0]), abs(d[1])) / 2 + 3.)
            x, y, kx, ky = (q[near] for q in (self.col - a[0], self.row - a[1], sx, sy)); dx, dy = d[0] * kx, d[1] * ky; x, y = x * kx, y * ky; t = (x * dx + y * dy) / (dx * dx + dy * dy + 1e-9); over = np.maximum(-t if q == 0 else 0 * t, t - 1 if q == n - 1 else 0 * t) * l; t = np.clip(t, 0, 1); far = np.hypot(x - t * dx, y - t * dy); k = far < best[near]
            for to, v in ((best, far), (along, done + t * l), (side, np.sign(x * dy - y * dx)), (past, over)): w = to[near]; w[k] = v[k]; to[near] = w
            done += l
        self.past = past; return best * np.where(side == 0, 1, side), along, done       # `past`: millimeters beyond its ends, where nothing is sewn

    def near(self, middle, reach):
        """The pixels around a place, as far as `reach` squares. Nothing that is sewn reaches further."""
        u = self.w / self.cols; lo = [int(max(0, (q - reach) * u)) for q in middle]; hi = [int(max(0, (q + reach) * u)) for q in middle]; return slice(lo[1], hi[1]), slice(lo[0], hi[0])

    def paint(self, color, inside): setattr(self, color, np.maximum(getattr(self, color), inside))

    # ------------------------------------------------------------------------------------------------ jersey

    def stitches(self, s, along, rows, on=1., light=1.):
        """Rows of white stitches, each in a little furrow of its own."""
        for k in rows:
            st = dashes(along + 3.1 * k) * on; self.white = np.maximum(self.white, np.where((st > .5) & (np.abs(s - k) < 2), .40 * light - np.abs(s - k) * .9, -99)); self.high += .55 * st * bump(s - k, .8) - .45 * on * bump(s - k, 2.3)

    def seam(self, s, along, rows=(4., 11.), ridge=14.5, on=1., light=1.):
        """Two pieces of the jersey meet: a flat band with its stitches, and below it the edge with a dark line under it. `s`: millimeters across it."""
        w = self.rough(int(rows[0]) if rows else 1); wave = w(along) * .7 * bump(s - ridge, 14); up = step(s, ridge + .4, ridge - 1.2) * step(s, -6, 2); self.high += on * (1.0 * up + .5 * bump(s - ridge + 2.2, 1.6) - 1.1 * bump(s - ridge - 1.2, 1.3) + wave); self.navy = np.maximum(self.navy, np.where(on > .5, .85 - np.abs(s - ridge - 1.2), -99)); self.stitches(s, along, rows, on, light)

    def bands(self, v, edges, colors):
        """Stripes round the garment between the lines `v` = edges. They are sewn onto each other, and the thread pulls the cloth in."""
        for a, b, color in zip(edges[:-1], edges[1:], colors): self.paint(color, np.minimum(v - a, b - v))
        for e in edges: self.high += -.7 * bump(v - e, 1.2) + .35 * bump(np.abs(v - e) - 3.2, 1.6)
        self.high += .35 * step(np.minimum(v - edges[0], edges[-1] - v), -.6, .8)

    def add(self, sign, x, y, on):
        """Something of skier_sew_signs.py, sewn on. `x`, `y`: millimeters of every pixel on the sign. `on`: where it may be."""
        w, n, f, g, h = (np.where(on, a, o) for a, o in zip(sign.at(x, y), (-99, -99, -99, 0, 0))); near = np.maximum(w, n) > -REACH; self.white = np.where(near, np.maximum(w, np.minimum(self.white, -n)), self.white); self.navy = np.where(near, np.maximum(n, np.minimum(self.navy, -w)), self.navy)
        self.high = self.high * (1 - .7 * g) + h; self.felt = np.maximum(self.felt, f); self.ground = np.maximum(self.ground, g)

    # ------------------------------------------------------------------------------------------------- denim

    def welt(self, points, second=True, light=1., deep=1., fade=0.):
        """A seam of the jeans: a flat band on top of the cloth, worn white along both edges, two rows of stitches in it, and a dark groove on its right side."""
        if points is None: return
        s, along, long = self.line(points); s = s + 1; w = self.rough(len(points) + int(abs(points[0][0]) * 7)); wave = w(along); knots = np.clip(.55 + .45 * np.sin(along * .62 + 2.2 * wave), 0, 1); wide = 14.
        light = light * step(self.past, 1.6, .2) * (step(along, 0, fade) * step(along, long, long - fade) if fade else 1); on = step(s, -.8, 1.2) * step(s, wide + .8, wide - 1.2); edge = bump(s - 1.8, 1.7) + .85 * bump(s - wide + 1.8, 1.7); mid = bump(s - wide / 2, 3.2)
        self.high += light * (1.35 * on + .7 * edge * (.6 + .5 * knots) - 1.5 * bump(s + 1.6, 1.5) - .5 * bump(s - wide - 1.4, 1.3) + 1.3 * wave * bump(s - 5, 20) * (1 - .6 * on))
        self.tone = self.tone * (1 - .85 * on * light) + .85 * on * light * (.56 - .22 * mid) + light * (.56 * edge * (.6 + .5 * knots) - .85 * deep * bump(s + 1.9, 1.7) - .42 * bump(s - wide - 1.7, 1.5) + .10 * wave * bump(s + 8, 8))
        for k in ((4.2, 10.4) if second else (4.2,)): st = dashes(along + 2.3 * k, 4.6, 2.3) * bump(s - k, .95) * light; self.high += .6 * st - .35 * light * bump(s - k, 2.); self.thread = np.maximum(self.thread, st); self.tone -= .10 * light * bump(s - k, 2.2)

    def tilt(self):
        h = cv2.GaussianBlur(self.high, (0, 0), .55); t = np.stack([-np.gradient(h, axis=1) / self.px[0], np.gradient(h, axis=0) / self.px[1]], -1); return t / np.sqrt(1 + (t * t).sum(-1, keepdims=True))

    def done(self, kind):
        if kind == 'jersey':        # what is white all through is 1 on felt, less on a stripe, so the game knows one from the other. And around a sign there are no holes
            felt = step(self.felt, 1, 3); w = np.clip(self.white / REACH, -1, 1); w = np.where(w > .72, .72 + (w - .72) * felt, w); last = np.stack([np.maximum(w, -1 + .36 * self.ground), np.clip(self.navy / REACH, -1, 1)], -1)
        else: last = np.stack([np.clip(self.tone, 0, 1) * 2 - 1, np.clip(self.thread, 0, 1) * 2 - 1], -1)
        return np.concatenate([self.tilt(), last], -1).astype(np.float32)

# ------------------------------------------------------------------------------------------------------- millimeters on the cloth

def lengths(p, axis):
    """From the first row or column on, along the cloth."""
    d = 1000 * np.linalg.norm(np.diff(p, axis=axis), axis=-1); return np.concatenate([np.zeros_like(np.take(d, [0], axis)), np.cumsum(d, axis)], axis)

def even(p, axis, over=5.):
    """The same, but rows that lie beside each other hardly differ, so nothing drawn with it is slanted or wavy where the cloth has folds. `over`: squares."""
    d = 1000 * np.linalg.norm(np.diff(p, axis=axis), axis=-1).astype(np.float32); s = (.01, over * 2) if axis == 1 else (over * 2, .01); d = cv2.GaussianBlur(d, (0, 0), s[0], sigmaY=s[1], borderType=cv2.BORDER_REPLICATE); return np.concatenate([np.zeros_like(np.take(d, [0], axis)), np.cumsum(d, axis)], axis).astype(float)

def lengths_from(c, side):
    """Millimeters from the left edge of a piece, or from the right one."""
    a = lengths(c.p, 1); return c.pic(a[:, -1:] - a if side else a)

def flat_jersey(grid, p):
    """For each piece where its points lie when the jersey lies flat: millimeters to the left and right of the middle, and up from the hem. Sleeves: up from the cuff."""
    out, high, aside = {}, {}, {}
    for name in sorted(grid, key=lambda n: n not in ('front', 'back')):
        g = grid[name]; q = p[g]; a = even(q, 1); m = a.shape[1] // 2; down = even(q, 0); up = down[-1:] - down; up = up + np.array([high.get(int(i), 0.) for i in g[-1]])[None]; a = a - a[:, m:m + 1]; below = aside if name in ('chest', 'shoulders') else {}; a = a + np.array([below.get((dict(chest='front', shoulders='back').get(name), int(i)), a[-1, j]) - a[-1, j] for j, i in enumerate(g[-1])])[None]; out[name] = np.stack([a, up], -1)       # where two pieces meet they agree
        if name in ('front', 'back'): high.update({int(i): float(v) for i, v in zip(g[0], up[0])}); aside.update({(name, int(i)): float(v) for i, v in zip(g[0], a[0])})
    return out

def table_mm(nets, cut):
    """Millimeters on the cloth for every point of every piece, so that thread is equally thick everywhere. Legs go on where the seat ends."""
    out = []
    for garment, d in nets.items():
        g = dict(zip(d['names'], bake.grids(d, 2))); p = cut[garment]
        for name, ids in g.items():
            q = p[ids]; a, down = even(q, 1), even(q, 0); m = (g['seat' + name[-1]].shape[1] if name[:3] == 'leg' and 'seat' + name[-1] in g else ids.shape[1]) // 2; out.append(np.stack([a - a[:, m:m + 1], down - down[-1:] if name[:4] == 'seat' else down], -1))
    return out

class Tailor:
    def __init__(self, work, clothes, hood, nets):
        self.stand = place.Standing(work, nets); self.grid = self.stand.grid; self.cut = dict(jacket=clothes.all['jacket'][1]['cut'], pants=clothes.all['pants'][1]['cut'], hood=hood.all[1]['p']); self.flat = dict(jacket=flat_jersey(self.grid['jacket'], self.cut['jacket']))
        self.near = {k: bake.normals(nets[k], self.stand.p[k]) for k in nets}; self.fits = {}

    def piece(self, garment, name, unit):
        p = self.cut[garment][self.grid[garment][name]]; f = self.flat.get(garment, {}).get(name); f = np.stack([lengths(p, 1), lengths(p, 0)[-1:] - lengths(p, 0)], -1) if f is None else f; return Cloth(name, p, f, unit, sum(map(ord, name)))

    def fit(self, names, view, box, middle, deg=2, garment='jacket'):
        """How the cloth of these pieces lies in the picture around a sign. Left and right are not the same, so each sleeve has its own."""
        key = names, view, tuple(middle)
        if key not in self.fits:
            flats = self.flat[garment]; garment = 'pants' if garment == 'behind' else garment; g, s = self.grid[garment], self.stand; ids = np.concatenate([g[n].ravel() for n in names]); q = place.seen(view, s.p[garment][ids]); n = self.near[garment][ids]; facing = dict(front=-n[:, 2], back=n[:, 2], left=-n[:, 0], right=n[:, 0])[view] > .15
            f = self.fits[key] = place.Fit(np.concatenate([flats[n].reshape(-1, 2) for n in names]), q, facing, box, middle, deg); print(f'  {names[0]} {view}: {f.many} points, {f.off:.1f} mm off its folds')
        return self.fits[key]

    def sign(self, c, names, view, box, shape, sign, deg=2, turn=0.):
        """Sews a sign onto a piece, so that it hangs at its place on the sheet. `turn`: degrees to the right."""
        o = place.origin(shape, 'left' if view == 'right' else view) * ([-1, 1] if view == 'right' else [1, 1]); x, y, on = self.fit(names, view, box, o, deg)(c.x, c.y); a = np.radians(turn); y = -y; c.add(sign, x * np.cos(a) + y * np.sin(a), y * np.cos(a) - x * np.sin(a), on)

    # -------------------------------------------------------------------------------------------------- jersey

    def sleeve_edges(self):
        """Where the stripes begin and end, in millimeters up from the cuff: looked up on the arm of the sheet, but as wide as they are."""
        if not hasattr(self, 'edges'):
            found = []
            for part, off in (('white_1', 0), ('navy', ARM[0]), ('white_2', ARM[0] + ARM[1])):
                p = place.traced('sleeve_seams', part, 'left'); n = len(p) // 2; top = p[:n][np.argsort(p[:n, 0])]; x = np.linspace(np.quantile(top[:, 0], .2), np.quantile(top[:, 0], .8), 9); y = np.interp(x, top[:, 0], top[:, 1]); hits = self.stand.rays('jacket', 'left', np.stack([x, y - .002], 1), {'sleeveL'}); f = self.flat['jacket']['sleeveL'][..., 1]
                for h in hits:
                    if h: found.append(float(bake.cv2.remap(f.astype(np.float32), np.float32([[h[1] * 2]]), np.float32([[h[2] * 2]]), cv2.INTER_LINEAR)[0, 0]) + off)
            top = float(np.median(found)) if len(found) > 3 else float(self.flat['jacket']['sleeveL'][0, :, 1].max()) - 300; self.edges = np.cumsum([top - sum(ARM), ARM[2], ARM[1], ARM[0]]); print(f'  stripes of the sleeve {self.edges.round()} mm above the cuff, {np.std(found):.0f} mm of doubt')
        return self.edges

    def sleeve(self, c):
        left = c.name[-1] == 'L'; view = 'left' if left else 'right'; c.bands(c.y, self.sleeve_edges(), ('white', 'navy', 'white')); down = c.pic(lengths(c.p, 0)); c.seam(down, c.x + 999)
        # A second seam like it lies under the number, 11 cm further down. It runs round the arm, highest on the outside.
        top = float(c.y[0, c.w // 2]); low = top - 110 - 48 * (1 - np.cos(np.clip(c.x / 108, -np.pi, np.pi))) - c.y; c.seam(low, c.x + 999, on=step(down, 24, 30))
        self.sign(c, (c.name,), view, (-.10, .10, -.10, .09), 'arm_number', signs.arm_number(), 2, 6.5)
        c.seam(lengths_from(c, 0), c.y, (), 1.5); e = c.y; c.high += .9 * step(e, CUFF + .6, CUFF - .8) - 1.0 * bump(e - CUFF - .8, 1.2) + .8 * c.rough(3, 9)(c.x + 999) * bump(e - CUFF - 6, 12); c.navy = np.maximum(c.navy, .8 - np.abs(e - CUFF - .8)); c.stitches(e, c.x + 999, (CUFF - 4.,), light=.8)

    def body(self, c):
        front = c.name in ('front', 'chest'); e = np.cumsum(HEM); c.bands(c.y, e, ('white', 'navy', 'white')); c.high += .8 * step(c.y, 24, 22) - .6 * bump(c.y - 24.6, 1.1) + .6 * c.rough(5, 10)(c.x + 999) * bump(c.y - 20, 12); c.stitches(c.y, c.x + 999, (21.,), light=.35)
        if c.name in ('front', 'back'):
            for s in (lengths_from(c, 0), lengths_from(c, 1)): c.seam(s, c.y, (), 1.5)
        if front: names = ('chest', 'front'); self.sign(c, names, 'front', (-.20, .17, -.37, -.03), 'chest_star', signs.star(), 2); self.neck(c)
        else: self.sign(c, ('shoulders', 'back'), 'back', (-.17, .17, -.17, .16), 'back_number', signs.back_number())

    def neck(self, c):
        """Collar and lacing. Above the V the cloth lies down over the shoulders, so what the sheet shows is looked up along the middle of the front and along the edge of the neck."""
        g, f, p = self.grid['jacket']['chest'], self.flat['jacket']['chest'], self.stand.p['jacket']; low = self.grid['jacket']['front']; ids = np.r_[g[:, g.shape[1] // 2], low[1:low.shape[0] // 2, low.shape[1] // 2]]; flat = np.r_[f[:, g.shape[1] // 2, 1], self.flat['jacket']['front'][1:low.shape[0] // 2, low.shape[1] // 2, 1]]
        high = place.seen('front', p[ids])[:, 1]; o = place.origin('collar_and_lacing', 'front'); order = np.argsort(flat); tall = lambda y: np.interp(y, flat[order], high[order]); start = float(np.interp(o[1], high[order], flat[order])); top = float(flat.max()); edge = place.seen('front', p[g[0]]); near = np.abs(f[0, :, 0]) < 135; bend = np.polyfit((f[0, near, 0] / 100) ** 2, (edge[near, 1] - high.max()) * 1000, 1)[0]
        x = c.x - o[0] * 1000; y = (o[1] - tall(c.y)) * 1000 - bend * (x / 100) ** 2 * np.clip((c.y - start) / (top - start), 0, 1); c.add(signs.collar(), x, y, np.abs(x) < 225)

    # --------------------------------------------------------------------------------------------------- jeans

    def legs(self):
        """All seams of the jeans as lines in squares, for the left and the right leg. Rows count from where the legs begin, so above that they are below 0."""
        if hasattr(self, 'lines'): return self.lines
        s = self.stand; sizes = dict(zip(s.net['pants']['names'], s.net['pants']['sizes'])); out = {}
        for k in 'LR':
            up, round_ = sizes['seat' + k][0], sizes['leg' + k][1]
            def find(view, parts, more=.05, bends=4, flip=False, then=None):
                """`then`: the same seam from another side. Of that only what goes on beyond the first counts."""
                def look(view, parts): return np.array([(c, r - (up if n[0] == 's' else 0)) for shape, name in parts for g in s.rays('pants', view, place.traced(shape, name, view) * ([-1, 1] if flip else [1, 1]), {'seat' + k, 'leg' + k}) if g for n, c, r in [g]]).reshape(-1, 2)
                h = look(view, parts)
                if len(h) < 6: print('  no seam', k, parts[0]); return None
                h[:, 0] = np.unwrap(h[:, 0], period=round_)
                if then:
                    q = look(*then); q[:, 0] += round_ * np.round((h[:, 0].mean() - q[:, 0]) / round_); way = h[-max(3, len(h) // 4):].mean(0) - h[:max(3, len(h) // 4)].mean(0); way /= np.hypot(*way); a, b_ = h @ way, q @ way; before, after = q[b_ < a[:5].min() - .4], q[b_ > a[-5:].max() + .4]; h = np.concatenate([before, h, after])
                return place.soft(h, bends, more)
            f = lambda *names: [('jeans_front', n) for n in names]; aside = lambda *names: [('jeans_side', n) for n in names]; view, flip = ('left', False) if k == 'L' else ('right', True); g = {'outside': find(view, aside('outside'), .06, 3, flip)}
            if k == 'R': g['inside'] = find('back', [('jeans_back', 'inside_right')], .1, 2); g['long'] = find('front', f('right_long', 'right_long_goes_on', 'right_long_ends'), .05, 5); g['diagonal'] = find('front', f('right_diagonal', 'right_diagonal_goes_on'), .05, 3); g['short'] = find('front', f('right_outside'), .05, 2); g['back'] = find('back', [('jeans_back', 'right_long')], .05, 3)
            else:       # two seams begin at the outside, where only the side shows them, and go on in front
                g['long'] = find('left', aside('lower_curve', 'lower_curve_goes_on'), .03, 4, then=('front', f('left_outside'))); g['diagonal'] = find('front', f('left_diagonal', 'left_diagonal_goes_on'), .0, 3, then=('left', aside('upper_curve'))); g['short'] = find('front', f('left_short'), .16, 2); g['back'] = find('back', [('jeans_back', 'left_long')], .05, 3)
            out[k] = g, up, round_
        self.lines = out; return out

    def leg(self, c):
        k = c.name[-1]; lines, up, round_ = self.legs()[k]; seat = c.name[0] == 's'; wash(c, not seat); shift = np.array([0, up if seat else 0]); inner = c.cols if k == 'R' else 0
        for name, p in lines.items():
            if p is None: continue
            p = p + shift; q = p[::-1] if (p[0, 1] > p[-1, 1]) else p       # from the top down, so the groove is always on the same side
            for turn in ((0,) if seat else (-round_, 0, round_)):
                r = q + [turn, 0]
                if r[:, 0].max() > -1 and r[:, 0].min() < c.cols + 1 and r[:, 1].max() > -1 and r[:, 1].min() < c.rows + 1: c.welt(r if name != 'back' else r[::-1], fade=90. if name == 'inside' else 0.)
        self.pocket(c, k)
        if seat: self.seat(c, k); return
        c.welt([(0, 0), (0, c.rows)], False, .22); c.welt([(c.cols, 0), (c.cols, c.rows)], False, .22)
        e = c.y; w = c.rough(8, 7); x = c.x + 99; n = w(x); fray = .5 + .2 * c.cloud(9, .9, 4); c.high += 1.7 * step(e, 21, 19) + .7 * bump(e - 2.5, 2.5) - 1.1 * bump(e - 21.8, 1.3) + 1.1 * n * bump(e - 22, 14)
        c.tone = c.tone * (1 - .5 * step(e, 22, 19)) + .5 * .62 * step(e, 22, 19) + .30 * step(e, 7, 1) + .22 * bump(e - 18.6, 1.8) * (.6 + .4 * n) - .45 * bump(e - 22, 1.5) + .22 * (fray - .5) * step(e, 20, 12); st = dashes(x, 4.6, 2.3) * bump(e - 15.5, 1.); c.thread = np.maximum(c.thread, np.maximum(st, step(fray, .62, .8) * step(e, 4, .5))); c.high += .6 * st

    def seat(self, c, k):
        """Above the legs: the seams in the middle, the fly, the waistband and a pocket behind."""
        back, front = (0, c.cols) if k == 'R' else (c.cols, 0); q = 1 if k == 'R' else -1; c.welt([(back, 0), (back, c.rows)][::q], True); s = lengths_from(c, int(front > 0)); along = c.pic(lengths(c.p, 0))
        c.high += -1.6 * bump(s, 1.6); c.tone -= .45 * bump(s, 2.) + .09 * bump(s, 14) * step(c.rows - c.row, 0, 1.5)
        if k == 'L':
            for d in (9., 19.): st = dashes(along, 4.6, 2.3) * bump(s - d, 1.); c.thread = np.maximum(c.thread, st); c.high += .6 * st - .4 * bump(s - d, 2.); c.tone += .12 * bump(s - d + 4, 3) - .1 * bump(s - d, 2)
        c.welt([(c.cols, 1), (0, 1)], True, .8)

    def pocket(self, c, k):
        """The pocket behind, looked up like the signs of the jersey: where it lies on the sheet, seen from behind. It reaches from the seat down onto the leg."""
        if 'behind' not in self.flat: self.flat['behind'] = {}
        flats = self.flat['behind']; g = self.grid['pants']; names = 'seat' + k, 'leg' + k
        if names[0] not in flats:       # millimeters from the middle of the seat, and up from where the leg begins
            a, b = (self.cut['pants'][g[n]] for n in names); m = a.shape[1] // 2; x, y = even(a, 1), even(a, 0); x = x - x[:, m:m + 1]; flats[names[0]] = np.stack([x, y[-1:] - y], -1); u = even(b, 1); u = u - u[:, m:m + 1]; w = u[0].copy(); w[:x.shape[1]] = x[-1]; flats[names[1]] = np.stack([u + (w - u[0])[None], -even(b, 0)], -1)
        name, middle = ('pocket_left', np.array([-.116, .70])) if k == 'L' else ('pocket_right', np.array([.1155, .70])); f = flats[c.name]; x, y, on = self.fit(names, 'back', (-.11, .11, -.13, .10), middle, 2, 'behind')(c.pic(f[..., 0]), c.pic(f[..., 1])); on = on & (c.col < self.grid['pants'][names[0]].shape[1] // 2)
        p = (place.traced('jeans_back', name, 'back') - middle) * 1000; p[0, 1] = p[-1, 1] = 125.; t = signs.Flat((p[:, 0].min() - 20, -p[:, 1].max() - 20, p[:, 0].max() + 20, -p[:, 1].min() + 20)); i = np.where(on, t.at(t.inside(t.fill(p * [1, -1])), x, -y), -30); edge = bump(i - 1.9, 1.8); knots = .7 + .3 * np.sin((x + .8 * y) * .7)
        c.high += 1.6 * step(i, -.5, 1.2) + .7 * edge - 1.2 * bump(i + 1.5, 1.4); c.tone += .46 * edge * knots - .62 * bump(i + 1.8, 1.7) + .04 * step(i, 0, 3) - .16 * bump(i - 8, 3.5) + .18 * bump(i - 14.5, 2)
        for d in (4.6, 11.8): st = dashes(x + y, 4.6, 2.3) * bump(i - d, 1.); c.thread = np.maximum(c.thread, st); c.high += .55 * st - .35 * bump(i - d, 2.)

    # ---------------------------------------------------------------------------------------------------- hood

    def fleece(self, c):
        """The hood: three parts sewn together with flat double seams, and a broad doubled hem along its rim."""
        c.tone += .010 * c.cloud(1, 30) + .014 * c.cloud(2, 5); c.high += .10 * c.cloud(3, 12) + .05 * c.cloud(4, 5)
        if c.name != 'hood': return
        def flat(p, rows=(-3.2, 3.2)):
            s, along, _ = c.line(p); w = c.rough(len(p))(along); s = s + 99 * (c.past > 1); c.high += .9 * bump(s, 4.8) - 1.3 * bump(s, 1.) + .7 * w * bump(s, 14); c.tone -= .24 * bump(s, 1.3) - .05 * bump(np.abs(s) - 3, 2)
            for k in rows: st = dashes(along, 3.6, 1.8) * bump(s - k, .8); c.high += .3 * st - .6 * bump(s - k, 1.2); c.tone -= .15 * bump(s - k, 1.2) * (1 - .7 * st)
        s = self.stand
        for a, b in (('panel_left', 'panel_left_second'), ('panel_right', 'panel_right_second')):
            h = [(c_, r) for g in s.rays('hood', 'back', (place.traced('hood_back', a, 'back') + place.traced('hood_back', b, 'back')) / 2, {'hood'}) if g for _, c_, r in [g]]
            if len(h) > 5: flat(place.soft(np.array(h), 3, .25))
        h = [(c_, r) for g in s.rays('hood', 'back', (place.traced('hood_back', 'rim_seam', 'back') + place.traced('hood_back', 'rim_seam_second', 'back')) / 2, {'hood'}) if g for _, c_, r in [g]]
        if len(h) > 5: r = float(np.median(np.array(h)[:, 1])); flat([(0, r), (c.cols, r)])

def wash(c, above):
    """Where the blue has gone. The curls of the worn thread are in the tile of skier_sew_weave.py, here is what differs from place to place: patches, and a lighter thigh."""
    row = c.row + (0 if above else -c.rows); worn = bump(row - 3, 8) * .06 - .05 * step(row, 12, 20); c.tone += .014 * c.cloud(1, 9, 7) + .03 * c.cloud(2, 2.6, 2.0) + .022 * c.cloud(3, 55, 40) + worn; c.high += .06 * c.cloud(4, 3.5) + .10 * c.cloud(5, 9)

def table(d, garments, px, gap=6):
    """Lays all pieces on the sheet, those of the jersey above, the rest below: they get pictures of their own, since the jersey is looked at from nearest.
    `garments`: how many pieces belong to each one before the jersey. Answers the corner of every piece in pixels, where the rest begins, where
    it ends, and how wide the sheet is: as wide as it has to be for the least room between the pieces."""
    def lay(wide):
        spot, y, n, first = {}, gap, sum(garments), 0
        for part in (range(n, len(d['names'])), range(n)):
            shelf = None        # a shelf has columns, and low pieces lie below each other in one
            for k in sorted(part, key=lambda k: (-d['sizes'][k][0], -d['sizes'][k][1])):
                r, c = d['sizes'][k]; w, h = c * px, r * px; fit = [q for q in (shelf or {}).get('columns', []) if q[1] >= w and q[2] + h <= shelf['high']]
                if fit: q = fit[0]; spot[k] = (q[0], y + q[2]); q[2] += h + gap; continue
                if shelf and shelf['x'] + w + gap > wide: y += shelf['high'] + gap; shelf = None
                if shelf is None: shelf = dict(x=gap, high=h, columns=[])
                if w + 2 * gap > wide: return None
                spot[k] = (shelf['x'], y); shelf['columns'].append([shelf['x'], w, h + gap]); shelf['x'] += w + gap
            y += shelf['high'] + gap; first = first or y
        return spot, first, y, wide
    return min((a for a in (lay(w) for w in range(800, 2048, 16)) if a and a[2] <= a[3]), key=lambda a: a[2] * a[3])

def sew(work, clothes, hood, nets, where, first, last, px, wide):
    """Two sheets with four pictures each, all gray: the jersey, and the jeans with the hood. `where`, `first`, `last`: what table() answers."""
    t = Tailor(work, clothes, hood, nets); top, low = {}, {}; k = 0
    for garment in nets:
        for name in nets[garment]['names']:
            knit = garment == 'jacket' and name != 'collar'; unit = JERSEY if garment == 'jacket' else REST; c = t.piece(garment, name, unit)
            if garment == 'pants': t.leg(c)
            elif not knit: t.fleece(c)
            elif name[:6] == 'sleeve': t.sleeve(c)
            else: t.body(c)
            (top if garment == 'jacket' else low)[k] = c.done('jersey' if knit else 'rest'); k += 1
    out_ = []
    for all_, unit, y0, y1 in ((top, JERSEY, 0, first), (low, REST, first, last)):
        m = unit // px; keys = list(all_); a = bake.lay([all_[q] for q in keys], [(where[q][0] * m, (where[q][1] - y0) * m) for q in keys], wide * m, high=(y1 - y0) * m); g = [np.clip(a[..., i] * .5 + .5, 0, 1) for i in range(4)]; out_.append(np.vstack([np.hstack(g[:2]), np.hstack(g[2:])]))
    return out_

def save(game, *more):
    a, b = sew(*more); out.picture(os.path.join(game, 'skier_sewn.webp'), a, 90); out.picture(os.path.join(game, 'skier_worn.webp'), b, 88)

def save_weave(game):
    """The four tiles, two by two in gray for each: see loadSheet in skier.js."""
    a = weave.tiles(); out.picture(os.path.join(game, 'skier_weave.webp'), np.hstack([a[..., i] for i in range(4)]), 93)
