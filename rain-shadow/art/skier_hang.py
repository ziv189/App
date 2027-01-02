# Jersey and jeans in the few poses that everything else is mixed from (see POSES). The first is the one of the owner's sheet: somebody
# who stands upright, shaped after the picture (skier_fit_jeans.py, skier_fit_jersey.py). From there the same cloth, with the same folds, goes along
# into the others (skier_pull.py). What comes out is kept in the work folder.
#
#   python art/skier_hang.py <work> [pose ...]      without poses: whatever is not there yet
import os, pickle, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import skier_bones, skier_cut as cut, skier_fit as fit, skier_hold as hold

# `stand`: as on the sheet. `deep`: folded up, elbows bent. `long`: both arms held out. `ride`: rolling along with bent knees.
# Numbers are pictures in moves.bin: legs, arms. The first three have pictures of their folds, `ride` uses those of `stand`.
POSES = dict(stand=None, deep=('spin', 68, 'turns', 60), long=('jump', 235, 'flip', 126), ride=('turns', 37, 'turns', 37))
WORN = ('pants', 'jacket')          # the lower one first

class Clothes:
    """Jacket and pants as three nets, each four times as fine as the one before, and the bones every point listens to."""
    def __init__(self, work):
        b = self.b = skier_bones.Bones(work); self.open = b.standing(); self.work = work; path = os.path.join(work, 'cut.pkl'); new = max(os.path.getmtime(os.path.join(HERE, f)) for f in ('skier_cut.py', 'skier_fit.py', 'skier_fit_jeans.py', 'skier_fit_jersey.py', 'sheet_folds.webp', 'skier_hold.py', 'skier_hang.py'))
        if os.path.exists(path) and os.path.getmtime(path) > new: self.all = pickle.load(open(path, 'rb')); return
        import skier_fit_jeans, skier_fit_jersey, skier_save
        s = fit.Shape(b, self.open); self.all = {}; net = cut.Net(); rows = cut.pants(net); d = net.done(); rows = {k: np.vectorize(d['new'].get)(v) for k, v in rows.items()}; jeans = skier_fit_jeans.Jeans().fitted(); jersey = skier_fit_jersey.Jersey(); made = dict(pants=[], jacket=[])
        for n in range(3):
            if n: d, table = cut.halve(d)
            made['pants'].append((d, jeans.all(d), table if n else None))
        made['jacket'] = [x[:3] for x in jersey.made()]; rows = dict(pants=rows, jacket=jersey.rows)
        for k, nets in made.items():
            d, p, _ = nets[0]; r = rows[k]; w, part = getattr(hold, k)(b, s, d, r, p); pin = np.zeros(d['n']); hem = np.zeros(d['n'])
            for q in ([r['waist'][:2]] if k == 'pants' else [r['collar'], r['sleeveL'][-2:], r['sleeveR'][-2:]]): pin[q.ravel()] = 1
            if k == 'pants': hem[np.r_[r['legL'][-1], r['legR'][-1]]] = 1
            stiff = np.zeros(d['n']); stiff[(np.r_[r['legL'][-2:].ravel(), r['legR'][-2:].ravel()] if k == 'pants' else r['low'][-2:].ravel())] = 1; arm = np.zeros(d['n']); arm[np.r_[r['sleeveL'][1:].ravel(), r['sleeveR'][1:].ravel()] if k == 'jacket' else []] = 1; self.all[k] = []
            for n, (d, p, table) in enumerate(nets):
                if n: w, part, pin, hem, arm, stiff = (x[table].mean(1) for x in (w, part, pin, hem, arm, stiff)); pin, hem = (pin > .99) * 1., (hem > .99) * 1.
                d['around'] = skier_save.around(d); d['stiff'] = stiff > .45; self.all[k].append(dict(net=d, p=p, cut=p, w=w, part=part, pin=pin, hem=hem, arm=arm, table=table, rows=r))
        pickle.dump(self.all, open(path, 'wb'))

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
        if POSES[name] is None: return self.open
        a, i, c, j = POSES[name]; b = self.b; return b.mixed(b.moves[b.runs[a][0] + i], b.moves[b.runs[c][0] + j])

    def both(self, key, n): return np.concatenate([self.all[k][n][key] for k in WORN])

def frames(net, p):
    """For each point three arrows: along the cloth, up on it, and out of it."""
    a = net['around']; e = p[a[:, 0]] - p[a[:, 1]]; u = p[a[:, 2]] - p[a[:, 3]]; n = np.cross(e, u); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; e = e - n * (e * n).sum(1, keepdims=True); e /= np.linalg.norm(e, axis=1, keepdims=True) + 1e-12; return np.stack([e, np.cross(n, e), n], 1)

def detail(c0, c1, x):
    """The coarse points `x` of a garment cut finer, and with the small folds it was shaped with."""
    from skier_drape import soft
    up = lambda q: soft(c1['net'], q[c1['table']].mean(1), c1['hem'] + c1['pin'] > .5, 1); flat, now = up(c0['p']), up(x); own = np.einsum('pij,pj->pi', frames(c1['net'], flat), c1['p'] - flat); return now + np.einsum('pji,pj->pi', frames(c1['net'], now), own)

def hang(clothes, name):
    """Answers jeans and jersey in this pose, on the finest net."""
    import skier_pull as pull
    b, m, s0 = clothes.b, clothes.pose(name), clothes.open
    if name == 'stand': return [clothes.all[k][2]['p'] for k in WORN]
    nets = lambda n: [clothes.all[k][n]['net'] for k in WORN]; x, v = clothes.both('p', 1), None
    who = lambda n: hold.four(clothes.both('w', n)); straight = lambda n: skier_bones.unskin(s0, clothes.both('p', n), *who(n)); free = lambda n: (clothes.both('pin', n) < .5) * 1.
    touch = lambda n: np.concatenate([np.full(clothes.all['pants'][n]['net']['n'], 1 | 16), np.where(clothes.all['jacket'][n]['arm'] > .5, 2 | 4 | 8, 1 | 2 | 16)])
    firm = [[(1, .9), (.5, .4), (.16, .12)], [(1, .6), (.35, .2), (.05, .03)]]; stops = [s0] + [clothes.pose(q) for q in ('ride',) if name == 'deep'] + [m]      # into a crouch the knees would go through hanging arms, so they lift first
    way = [s0] + [b.between(p, q, k) for p, q in zip(stops[:-1], stops[1:]) for k in np.linspace(0, 1, 25)[1:-1]] + [m]; wide = b.cutting(); apart = lambda n: dict(spread=skier_bones.skin(wide, straight(n), *who(n)))
    at, idx = straight(1), who(1); goals = [skier_bones.skin(q, at, *idx) for q in way]; calm = quiet(clothes, 1); x, v = pull.pull(b, nets(1), x, clothes.both('p', 1), goals, [calm * np.interp(k, [0, .6, 1], [14, 5, 1]) for k in np.linspace(0, 1, len(way))], way, free(1), touch(1), firm, .9 * len(stops), **apart(1), say=name + ' goes along')
    x, v = pull.pull(b, nets(1), x, clothes.both('p', 1), goals[-1:], [calm], way[-1:], free(1), touch(1), firm, 1.2, v=v, damp=5, **apart(1), say=name + ' hangs')
    cutat = clothes.all['pants'][1]['net']['n']; np.save(os.path.join(clothes.work, f'mid_{name}.npy'), x); fine = np.concatenate([detail(clothes.all[k][1], clothes.all[k][2], q) for k, q in zip(WORN, (x[:cutat], x[cutat:]))])
    held = skier_bones.skin(m, straight(2), *who(2)); pins = free(2) < .5; fine[pins] = held[pins]
    fine, _ = pull.pull(b, nets(2), fine, clothes.both('p', 2), [held], [0 * free(2)], way[-1:], free(2), touch(2), firm, .12, apart=.0075, over=.02, damp=20, rate=900, gravity=2., **apart(2), say=name + ' finer')
    n = clothes.all['pants'][2]['net']['n']; return [fine[:n], fine[n:]]

def quiet(clothes, n):
    """How strongly every point is drawn to where its bones alone would have it (1/s): firm cloth keeps its shape. Hems stay with the boots, and nothing holds
    the cloth where a joint folds it."""
    out = []
    for k in WORN:
        c = clothes.all[k][n]; w = c['w']; i = clothes.b.id; joint = w[:, [i[x + s] for x in ('knee', 'elbow') for s in 'LR']].sum(1)
        if k == 'pants': out.append(.25 * (1 - .8 * joint) + 2. * np.minimum(1, w[:, [i['bootL'], i['bootR']]].sum(1)))
        else: out.append(.30 * (1 - .7 * joint))
    return np.concatenate(out)

if __name__ == '__main__':
    work = sys.argv[1]; clothes = Clothes(work)
    for name in sys.argv[2:] or [q for q in POSES if not os.path.exists(os.path.join(work, f'jacket_{q}.npy'))]:
        for k, p in zip(WORN, hang(clothes, name)): np.save(os.path.join(work, f'{k}_{name}.npy'), p)
