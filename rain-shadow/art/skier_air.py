# How far every point of the clothes may move away from where the pose puts it, when wind and landings pull at it
# (src/view/real/skierflow.js): inward only as far as there is air under it, outward a little more toward hems and cuffs.
import numpy as np
import skier_body as body, skier_drape as drape, skier_hold as hold

MOST = .06      # meters that 255 stands for

def air(clothes, hung, names):
    """For each point of the coarse nets: inward, outward (both as a share of MOST), and how freely it hangs, 0 to 1."""
    out = []; poses = list(hung)
    for i, k in enumerate(names):
        c = clothes.all[k][0]; n = c['net']['n']
        if 'along' in c:        # a hood
            free = np.clip(c['along'] * 1.6, 0, 1) * (c['pin'] < .5) * (.45 if k == 'hoodUp' else .8); free = free * (1 - c['face'] * (k == 'hoodUp')); out.append(np.stack([.004 / MOST * (free > 0), .03 / MOST * free, free, 0 * free], 1)); continue
        p = c['p']; free = np.zeros(n); room = np.full(n, 1.)
        for q in poses:
            m = clothes.pose(q); x = hung[q][i][:n]
            if k == 'pants': far = body.outside(body.Body(clothes.b, low=True).put(m), x)[0]
            else:
                s = drape.Near(*drape.dressed(clothes.b, m, hung[q][names.index('pants')], clothes.all['pants'][2]['net']['faces'], clothes.edges())); far = ((x - s.p[s.tree.query(x)[1]]) * s.n[s.tree.query(x)[1]]).sum(1)
            room = np.minimum(room, far)
        if k == 'pants':
            for s in 'LR': r = c['rows']['leg' + s]; down = np.linspace(0, 1, len(r)); free[r] = np.interp(down, [0, .25, .6, .9, 1], [.12, .35, .8, 1, .7])[:, None]
        else:
            free = np.interp(p[:, 1], [.86, 1.1, 1.42, 1.55], [1, .6, .18, .05])
            for s in 'LR': r = c['rows']['sleeve' + s]; down = np.linspace(0, 1, len(r)); free[r] = np.interp(down, [0, .2, .55, .85, 1], [.15, .45, .7, .6, 0])[:, None]
        free = hold.spread(c['net'], free[:, None], 2)[:, 0] * (c['pin'] < .5); inward = np.clip(room - .004, 0, .04) * (free > 0); outward = (.008 + .042 * free) * (free > 0)
        out.append(np.stack([inward / MOST, outward / MOST, free, 0 * free], 1)); print(k, 'air inward, mm', (np.percentile(inward, [10, 50, 90]) * 1000).round(1))
    return np.clip(np.concatenate(out), 0, 1)
