# The skier, all of it: body, clothes, helmet, gloves, boots and skis, from the bones of the game to one file and a few
# pictures. Nothing here is drawn by hand, so it can be made again after the skeleton has changed.
#
#   node tools/bones.mjs <work>                         the skeleton and how it moves
#   python art/skier_hang.py <work>                     the clothes on it, in three poses (some minutes)
#   python art/skier_hood.py <work>                     the hood
#   python art/skier.py <work> <folder for the game>    this
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import skier_bake as bake, skier_body as body, skier_bones as bones, skier_drape as drape, skier_fit as fit, skier_gear, skier_hang, skier_hold as hold, skier_hood, skier_parts as parts, skier_save as out, skier_sew

work, game = sys.argv[1], sys.argv[2]; clothes = skier_hang.Clothes(work); b = clothes.b; hood = skier_hood.Hood(b); HOODS = ('hoodDown', 'hoodUp')
for h in HOODS: clothes.all[h] = [dict(c, part=np.zeros((c['net']['n'], 4))) for c in hood.all]
# The hood for snow comes first and the one for sand last, so each outfit is one unbroken stretch of triangles.
NAMES = ('hoodDown', 'pants', 'jacket', 'hoodUp'); POSES = list(skier_hang.POSES)
PX, SIZE = 15, 1024     # pixels for a square of the coarse net in the pictures of the folds, and how large these are

def together(nets):
    """All clothes as one net."""
    n = 0; faces, spots, piece, names, sizes = [], [], [], [], []
    for d in nets: faces.append(d['faces'] + n); spots.append(d['spots']); piece.append(d['piece'] + len(names)); names += d['names']; sizes += d['sizes']; n += d['n']
    return dict(n=n, faces=np.concatenate(faces), spots=np.concatenate(spots), piece=np.concatenate(piece), names=names, sizes=sizes)

def calm(d, p, rounds=2):
    """Without the folds that are too small for the net you see."""
    a, _ = fit.near(d); f = d['faces']; es = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1); u, n = np.unique(es, axis=0, return_counts=True); on = np.zeros(d['n'], bool); on[u[n == 1].ravel()] = True
    a = fit.diags(1 / np.asarray(a.sum(1)).ravel()) @ a
    for _ in range(rounds): q = .5 * p + .5 * (a @ p); q[on] = p[on]; p = q
    return p

sheets = skier_gear.gear(b); spots, _ = parts.put(sheets, SIZE); gear = parts.mesh(b, sheets, spots, SIZE)     # everything hard

nets = [together([clothes.all[k][n]['net'] for k in NAMES]) for n in range(3)]; mid, fine = nets[1], nets[2]
cat = lambda key, n=1: np.concatenate([clothes.all[k][n][key] for k in NAMES])
# The points of a net keep their numbers when it is cut finer, but every garment counts for itself.
start = [0]; [start.append(start[-1] + clothes.all[k][2]['net']['n']) for k in NAMES]
old = np.concatenate([start[i] + np.arange(clothes.all[k][1]['net']['n']) for i, k in enumerate(NAMES)])
laid = {h: np.load(os.path.join(work, f'{h}.npy')) for h in HOODS}; tied = {h: hood.shares(h) for h in HOODS}      # a hood keeps its shape in every pose
hung = {q: [bones.skin(clothes.pose(q), laid[k], *hold.four(tied[k][2])) if k in HOODS else np.load(os.path.join(work, f'{k}_{q}.npy')) for k in NAMES] for q in POSES}
# In every pose the cloth has slid to another place on the body, so every pose has its own shares. The game carries all three
# shapes along with the bones and mixes what comes out.
who = {q: hold.four(np.concatenate([tied[k][1] if k in HOODS else clothes.again(k, q, p[:clothes.all[k][0]['net']['n']])[1] for k, p in zip(NAMES, hung[q])])) for q in POSES}
bind, seen, tilts, dark = {}, {}, {}, {}
first = clothes.all['pants'][1]['net']; rest = clothes.all['jacket'][1]['net']; shell = np.isin(gear['index'], [b.id[x + s] for x in ('boot', 'shin') for s in 'LR']).any(1); boots = gear['tri'][shell[gear['tri']].all(1)]

hidden = []; start_ = np.cumsum([0] + [clothes.all[k][1]['net']['n'] for k in NAMES])
def layers(m, p):
    """Boots, pants, jacket: each a little outside of the one before."""
    n0 = hood.all[1]['net']['n']; n1 = n0 + first['n']; n2 = n1 + rest['n']; a, c = p[n0:n1], p[n1:n2]; a = drape.above(a, (bones.skin(m, gear['p'], gear['index'], gear['share']), boots), .004, .05, net=first)
    c = drape.above(c, (a, first['faces']), .009, .05, net=rest); a, k = drape.tuck(first, a, (c, rest['faces'])); hidden.append(k); return np.concatenate([p[:n0], a, c, p[n2:]])
for q in POSES:
    m = clothes.pose(q); p = np.concatenate(hung[q]); seen[q] = layers(m, calm(fine, p)[old]); bind[q] = bones.unskin(m, seen[q], *who[q]); tilts[q] = bake.tilt(mid, seen[q], fine, p, PX)
where, high = out.pieces(mid, PX, SIZE); print('pieces', len(mid['names']), 'picture', SIZE, 'by', high)
for q in POSES:
    m = clothes.pose(q); worn = [(clothes.all[k][2]['net'], p) for k, p in zip(NAMES, hung[q])]; in_ = body.Body(b).mesh(m)
    h = bake.hollow(worn[:3], in_); h = np.concatenate(h + [bake.hollow(worn[2:], in_)[1]])      # only one hood is worn at a time
    dark[q] = [bake.stretch(h[g], (g.shape[0] - 1) // 4 * PX, (g.shape[1] - 1) // 4 * PX)[..., None] for g in bake.grids(fine, 4)]
flat = [bake.lay(tilts[q], where, SIZE) for q in POSES]; ao = [bake.lay(dark[q], where, SIZE, 1.) for q in POSES]
# Where snow catches first, 1, and where last: in hollows, and otherwise by chance.
lumps = .50 * parts.noise((SIZE, SIZE), 300, 61, 2) + .24 * parts.noise((SIZE, SIZE), 90, 65, 3) + .26 * parts.noise((SIZE, SIZE), 16, 62, 3); catch = [np.clip(.80 * lumps + .30 * (1 - a[..., 0]), 0, 1) for a in ao]
sheet = np.vstack([np.hstack([f[..., 0] * .5 + .5, f[..., 1] * .5 + .5, a[..., 0], c]) for f, a, c in zip(flat, ao, catch)]); out.picture(os.path.join(game, 'skier_folds.webp'), sheet, 92)
sewn = bake.lay(skier_sew.sew(nets[0]), {k: (x * 2, y * 2) for k, (x, y) in where.items()}, SIZE * 2); g = lambda i: np.clip(sewn[..., i] * .5 + .5, 0, 1)
out.picture(os.path.join(game, 'skier_sewn.webp'), np.vstack([np.hstack([g(0), g(1)]), np.hstack([g(2), g(3)])]), 88)

uv = (np.array([where[k] for k in range(len(where))], float)[mid['piece']][:, None] + mid['spots'] * PX) / SIZE
key = np.concatenate([mid['faces'].reshape(-1, 1), mid['piece'].repeat(4)[:, None], np.round(uv.reshape(-1, 2) * 65535)], 1).astype(np.int64)
u, corner, back = np.unique(key, axis=0, return_index=True, return_inverse=True); q4 = back.reshape(-1, 4); point = u[:, 0]; tri = q4[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)     # garment after garment, for the draw range
# What of the pants is well under the jacket in every pose is never seen, and could only come through it. It is left out.
gone = np.zeros(mid['n'], bool); gone[start_[1]:start_[2]] = np.min(hidden, 0) > .9; keep = ~gone[mid['faces']].all(1); tri = tri[np.repeat(keep, 2)]; print('left out', int((~keep).sum() * 2), 'triangles under the jacket')
side = np.zeros((len(point), 2), int)        # the points to the right and to the left on the same piece
at = {}
for g, k in zip(bake.grids(mid, 2), range(99)):
    for j in range(g.shape[0]):
        for i in range(g.shape[1]): at[(k, j, i)] = (g[j, min(i + 1, g.shape[1] - 1)], g[j, max(i - 1, 0)])
spot = np.round(mid['spots'].reshape(-1, 2)[corner] * 2).astype(int); side = np.array([at[(int(k), int(s[1]), int(s[0]))] for k, s in zip(u[:, 1], spot)])
print(mid['n'], 'points', len(point), 'corners', len(tri), 'triangles')
cloth = dict(points=mid['n'], corners=len(point), faces=len(tri), **out.places(np.concatenate([bind[q] for q in POSES])),
    hold=out.pack(np.concatenate([who[q][0] for q in POSES]), 'u1'), share=out.pack(np.concatenate([out.shares(who[q][1]) for q in POSES]), 'u1'), part=out.pack(np.round(cat('part') * 255), 'u1'),
    around=out.pack(out.around(mid), '<u2'), point=out.pack(point, '<u2'), side=out.pack(side, '<u2'), uv=out.pack(np.round(uv.reshape(-1, 2)[corner] * 65535), '<u2'), index=out.pack(tri, '<u2'))

# ---- how the chip moves it: the coarse net, its neighbors, which of its points every visible one lies between, and its air
import skier_air as air
low = nets[0]; parents = []; n0 = 0
for k in NAMES: c0, c1 = clothes.all[k][:2]; parents.append(c1['table'] + n0); n0 += c0['net']['n']
full = np.concatenate([start_[i] + np.arange(clothes.all[k][0]['net']['n']) for i, k in enumerate(NAMES)])
owner = lambda net: [int((keep & (net['piece'] < 1)).sum() * 2), int((keep & (net['piece'] < len(net['names']) - 1)).sum() * 2)]
cloth.update(few=low['n'], draw=owner(mid), full=out.pack(full, '<u2'), near=out.pack(out.around(low), '<u2'), parents=out.pack(np.concatenate(parents), '<u2'), air=out.pack(np.round(air.air(clothes, hung, NAMES) * 255), 'u1'))

# ---- the gear
m = gear; painted = parts.pictures(sheets, spots, SIZE); print('gear', len(m['p']), 'corners', len(m['tri']), 'triangles')
apart = dict(m, p=m['p'] + np.where(np.isin(m['index'][:, :1], [b.id['poleR'], b.id['poleL']]), [1., 0, 0], 0)); shade = bake.hollow_picture(apart, m['right'], SIZE)
g = lambda k, i=0: painted[k][..., i]; 
caught = np.zeros((SIZE, SIZE)); lumps = .6 * parts.noise((SIZE, SIZE), 320, 63, 2) + .4 * parts.noise((SIZE, SIZE), 50, 64, 3)
for s in sheets:        # snow stays on gloves, boots, bindings and the tops of the skis, and a little on the helmet
    k = dict(palm=1, finger=1, shell=1, cuff=1, toe=1, heel=1, wire=.9, top=.72, helmet=.5, frame=.5, warmer=.6).get(s.name, 0); x, y = spots[s.name]; w, h = s.px; caught[y:y + h, x:x + w] = k * lumps[y:y + h, x:x + w]
out.picture(os.path.join(game, 'skier_gear.webp'), np.vstack([np.hstack([g('tilt') * .5 + .5, g('tilt', 1) * .5 + .5]), np.hstack([g('rough'), g('metal')]), np.hstack([shade, caught])]), 90)
for k in ('black', 'white'): out.colors(os.path.join(game, f'skier_{k}.webp'), painted[k], 90)
hard = dict(corners=len(m['p']), faces=len(m['tri']), **out.places(m['p']), normal=out.pack(np.round(np.c_[m['n'], 0 * m['n'][:, 0]] * 127), 'i1'), uv=out.pack(np.round(m['uv'] * 65535), '<u2'), hold=out.pack(m['index'], 'u1'), share=out.pack(out.shares(m['share']), 'u1'), index=out.pack(m['tri'], '<u2'))
out.save(os.path.join(game, 'skier.json'), dict(cloth=cloth, gear=hard))
np.savez(os.path.join(work, 'seen.npz'), **seen)
