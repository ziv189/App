# Hangs the clothes on the body in the few poses that everything else is mixed from (see POSES), and keeps the result in the
# work folder, because this takes some minutes.
#
#   python art/skier_hang.py <work> [jacket|pants] [pose]      without the last two: whatever is not there yet
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import skier_bones, skier_cut as cut, skier_fit as fit, skier_hold as hold

# Rolling along with bent knees is how the clothes look when nothing else is said. From there they go two ways. `deep`: legs
# in a crouch, elbows bent. `long`: straight legs, and arms held out. Numbers are pictures in moves.bin: legs, arms.
POSES = dict(ride=('turns', 37, 'turns', 37), deep=('spin', 68, 'turns', 60), long=('jump', 235, 'flip', 126))

class Clothes:
    """Jacket and pants as they were cut, three times finer each time, and the bones every point listens to."""
    def __init__(self, work):
        b = self.b = skier_bones.Bones(work); self.open = b.cutting(); s = fit.Shape(b, self.open); tight, loose = fit.dress(b, self.open), fit.dress(b, self.open, True); self.all = {}
        for k in ('pants', 'jacket'):
            d, rows, p, shape = tight[k]; c, cs = loose[k][2:]; w, part = getattr(hold, k)(b, s, d, rows, p); pin = np.zeros(d['n'])
            for r in ([rows['waist'][:2]] if k == 'pants' else [rows['collar'], rows['sleeveL'][-2:], rows['sleeveR'][-2:]]): pin[r.ravel()] = 1
            hem = np.zeros(d['n'])
            if k == 'pants': hem[np.r_[rows['legL'][-1], rows['legR'][-1]]] = 1
            out = [dict(net=d, p=p, cut=c, w=w, part=part, pin=pin, hem=hem, table=None, rows=rows)]
            for _ in range(2):
                d2, p, table = fit.finer(d, p, shape); c = fit.finer(d, c, cs)[1]; d = d2; w, part, pin, hem = (x[table].mean(1) for x in (w, part, pin, hem)); pin, hem = (pin > .99) * 1., (hem > .99) * 1.; out.append(dict(net=d, p=p, cut=c, w=w, part=part, pin=pin, hem=hem, table=table))
            self.all[k] = out

    def edges(self):
        """The open edges of the pants on the finest net, each in order: the waist and both hems."""
        import skier_bake as bake
        c = self.all['pants'][2]; g = dict(zip(c['net']['names'], bake.grids(c['net'], 4)))
        return [np.concatenate([g['seatR'][0][:-1], g['seatL'][0][:-1]]), g['legR'][-1][:-1], g['legL'][-1][:-1]]

    def again(self, k, name, p):
        """The cloth has slid along the body until it lay still, so the shares of the bones are given out once more. `p`: where
        the points of the coarse net are in the pose `name`. Answers the shares for all three nets."""
        m, c = self.pose(name), self.all[k][0]; still = skier_bones.unskin(m, p, *hold.four(c['w']))
        w = [getattr(hold, k)(self.b, fit.Shape(self.b, m), c['net'], c['rows'], p, still)[0]]; [w.append(w[-1][x['table']].mean(1)) for x in self.all[k][1:]]; return w

    def pose(self, name):
        a, i, c, j = POSES[name]; b = self.b; return b.mixed(b.moves[b.runs[a][0] + i], b.moves[b.runs[c][0] + j])

def boot_ring(b, start, c):
    """A band inside the pants holds their hem round the boot, higher in front where it lies on the foot. Answers the points of
    the hem, their bones, and where they belong on somebody standing straight."""
    ids = np.flatnonzero(c['hem'] > .99); p = c['p'][ids]; left = p[:, 0] < 0; bone = np.where(left, b.id['bootL'], b.id['bootR']); x0 = np.where(left, b.at('bootL')[0], b.at('bootR')[0])
    q = np.stack([np.linalg.solve(start[k, :3, :3], v - start[k, :3, 3]) for k, v in zip(bone, p)]); a = np.arctan2(q[:, 0] - x0, -q[:, 2]); s, c_ = np.sin(a), np.cos(a)
    return ids, bone, np.stack([x0 + s * .094, .122 + .034 * c_ + .010 * np.sin(3 * a + left * 2.) + .006 * np.sin(5 * a - left), -c_ * np.where(c_ > 0, .122, .104)], 1)

def hang(clothes, which, name, under=None):
    """`under`: the finished pants in this pose, for the jacket."""
    import skier_pull as pull, skier_drape as drape
    b, m = clothes.b, clothes.pose(name); first = which == 'pants'; q = None; print(which, name, flush=True)
    solid = None if first else drape.dressed(b, m, under, clothes.all['pants'][2]['net']['faces'], clothes.edges()); near = None if first else drape.Near(*solid)
    for n, c in enumerate(clothes.all[which]):
        idx, sh = hold.four(c['w']); still = c['pin'] > .99; more = dict(ring=boot_ring(b, clothes.open, c), low=True) if first else dict(legs=.01, solid=near)
        if n == 0: q = pull.pull(b, c['net'], c['p'], clothes.open, m, c['p'], c['cut'], idx, sh, c['pin'], rate=840, damp=3, **more); continue
        q = drape.soft(c['net'], q[c['table']].mean(1), still, 2); held = skier_bones.skin(m, skier_bones.unskin(clothes.open, c['p'], idx, sh), idx, sh); q[still] = held[still]
        if n == 1: q = pull.pull(b, c['net'], q, m, m, c['cut'], c['cut'], idx, sh, c['pin'], move=0, rest=.5, rate=840, damp=3, **more); continue
        q = drape.drape(b, c['net'], q, m, c['pin'], c['cut'], soft_=more['ring'][0] if first else None, solid=solid)
    return q

if __name__ == '__main__':
    work = sys.argv[1]; clothes = Clothes(work); ask = sys.argv[2:]
    for which in ('pants', 'jacket'):
        for name in POSES:
            path = os.path.join(work, f'{which}_{name}.npy')
            if (ask and which in ask and name in ask) or (not ask and not os.path.exists(path)):
                under = np.load(os.path.join(work, f'pants_{name}.npy')) if which == 'jacket' else None; np.save(path, hang(clothes, which, name, under))
