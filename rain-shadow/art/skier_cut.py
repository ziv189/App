# The pattern of the clothes: which point is sewn to which. Jersey and jeans are nets of squares three to four centimeters
# wide. The same net is used three times: as it is for the cloth the graphics chip moves, cut in half for what you see, and
# cut twice more for the folds that Blender works out. So a fold is always found again at the same place.
#
# Every square knows the piece of cloth (`piece`) it was cut from and where on that piece it lies. Pieces lie flat in the
# picture with all the folds and seams, as they would on a table.

import numpy as np

class Net:
    def __init__(self):
        self.n = 0; self.faces = []; self.spots = []; self.piece = []; self.names = []; self.sizes = []

    def points(self, *shape):
        """New points, as a block of numbers."""
        a = np.arange(self.n, self.n + int(np.prod(shape))).reshape(shape); self.n += a.size; return a

    def sheet(self, name, ids):
        """A rectangle of points, rows from the top down and columns from left to right as seen from outside."""
        ids = np.asarray(ids); k = len(self.names); self.names.append(name); r, c = ids.shape; self.sizes.append((r - 1, c - 1))
        for j in range(r - 1):
            for i in range(c - 1):
                self.faces.append([ids[j, i], ids[j + 1, i], ids[j + 1, i + 1], ids[j, i + 1]])
                self.spots.append([[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]]); self.piece.append(k)

    def done(self):
        """Points nobody uses go, and the rest move up."""
        f = np.array(self.faces); used, f = np.unique(f, return_inverse=True); self.old = used
        return dict(n=len(used), faces=f.reshape(-1, 4), spots=np.array(self.spots, float), piece=np.array(self.piece), names=self.names, sizes=self.sizes, new={int(o): i for i, o in enumerate(used)})

FRONT, SIDE, HOLE, NECK, COLLAR = 20, 16, 7, 6, 2    # jersey: squares across the front, up to the armpit, from there to the shoulder, neck
GAP = 2                                   # squares from front and back each that the armhole takes at the armpit
SLEEVE = 19                               # squares from the shoulder to the wrist
WAIST, RISE, STEP, LEG = 40, 8, 6, 34     # jeans: squares round the waist, down to the step, through it, and down the leg

def jacket(net):
    """Front and back with sleeves set in, and a collar. Left and right are the wearer's. Answers the rows of every part."""
    f, gap = FRONT, GAP
    low = net.points(SIDE + 1, 2 * f)                         # round the body, from the right side over the front to the left, and the back
    wide = f - 2 * gap; up = net.points(2, HOLE, wide + 1)    # above the armpits: front, back. Row 0 is the shoulder
    front = np.vstack([up[0], low[:1, gap:gap + wide + 1]]); back = np.vstack([up[1], low[:1, f + gap:f + gap + wide + 1]])
    s = (wide - NECK) // 2                                    # the shoulder seam. Between the two is the neck
    for i in range(s + 1): back[0, wide - i] = front[0, i]; back[0, i] = front[0, wide - i]
    net.sheet('front', low[:, :f + 1]); net.sheet('back', np.hstack([low[:, f:], low[:, :1]]))
    net.sheet('chest', front); net.sheet('shoulders', back)
    # The armholes: from under the arm up the front, over the shoulder and down the back.
    under = lambda c: low[0, c % (2 * f)]
    R = [under(c) for c in range(0, gap + 1)] + list(front[1:HOLE, 0][::-1]) + [front[0, 0]] + list(back[1:HOLE, wide]) + [under(-c) for c in range(gap, 0, -1)]
    L = [under(f - c) for c in range(0, gap + 1)] + list(front[1:HOLE, wide][::-1]) + [front[0, wide]] + list(back[1:HOLE, 0]) + [under(f + c) for c in range(gap, 0, -1)]
    R = R[:1] + R[:0:-1]                                      # seen from outside, the right one runs the other way round
    out = dict(low=low, front=front, back=back)
    for name, hole in (('sleeveR', R), ('sleeveL', L)):
        rows = np.vstack([np.array(hole)[None], net.points(SLEEVE, len(hole))])
        net.sheet(name, np.hstack([rows, rows[:, :1]])); out[name] = rows
    neck = np.concatenate([front[0, s:s + NECK + 1], back[0, s + 1:s + NECK]])
    rows = np.vstack([net.points(COLLAR, len(neck)), neck[None]])
    net.sheet('collar', np.hstack([rows, rows[:, :1]])); out['collar'] = rows
    return out

def pants(net):
    """Hips and two legs. The legs share the seam through the step."""
    top = net.points(RISE + 1, WAIST)                         # from the middle of the back over the right side to the front, and back on the left
    half = WAIST // 2; step = net.points(STEP - 1)            # from the middle of the front to the middle of the back
    net.sheet('seatR', top[:, :half + 1]); net.sheet('seatL', np.hstack([top[:, half:], top[:, :1]]))
    last = top[-1]; out = dict(waist=top, step=step)
    for name, ring in (('legR', np.concatenate([last[:half + 1], step])), ('legL', np.concatenate([last[half:], last[:1], step[::-1]]))):
        rows = np.vstack([ring[None], net.points(LEG, len(ring))])
        net.sheet(name, np.hstack([rows, rows[:, :1]])); out[name] = rows
    return out

def halve(d, p=None):
    """Cut every square into four. Old points keep their numbers, then come the middles of edges, then of squares.
    Answers the finer net and a table: for each new point the (up to four) old ones it lies between."""
    f = d['faces']; n = d['n']
    e = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1); u, back = np.unique(e, axis=0, return_inverse=True); back = back.reshape(-1, 4)
    mid = n + back; c = n + len(u) + np.arange(len(f))
    faces = np.stack([np.stack([f[:, k], mid[:, k], c, mid[:, k - 1]], -1) for k in range(4)], 1).reshape(-1, 4)
    s = d['spots']; sm = (s + np.roll(s, -1, 1)) / 2; sc = s.mean(1)
    spots = np.stack([np.stack([s[:, k], sm[:, k], sc, sm[:, k - 1]], 1) for k in range(4)], 1).reshape(-1, 4, 2)
    total = n + len(u) + len(f)
    table = np.concatenate([np.repeat(np.arange(n)[:, None], 4, 1), np.stack([u[:, 0], u[:, 1], u[:, 0], u[:, 1]], 1), f])
    return dict(d, n=total, faces=faces, spots=spots, piece=np.repeat(d['piece'], 4)), table
