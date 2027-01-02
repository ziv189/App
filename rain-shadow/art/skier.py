# The skier, all of it: body, clothes, helmet, gloves, boots and skis, from the bones of the game to one file and a few
# pictures. Nothing here is drawn by hand, so it can be made again after the skeleton has changed.
#
#   node tools/bones.mjs <work>                         the skeleton and how it moves
#   python art/skier_hang.py <work>                     jersey and jeans on it, in four poses (two minutes)
#   python art/skier.py <work> <folder for the game>    this. With `gear`, `sewn` or `weave` behind it only what isn't cloth,
#                                                       what is drawn on the cloth, or the cloth from very near. All are quick
#   node tools/standing.mjs <work>                      after new patterns: how they hang on somebody who stands like on the
#                                                       owner's sheet. Then `sewn` once more, and star and seams are in place
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
from skier_hard import Hard
import skier_bake as bake, skier_body as body, skier_bones as bones, skier_drape as drape, skier_fit as fit, skier_hang, skier_hold as hold, skier_hood, skier_mend as mend, skier_parts as parts, skier_save as out, skier_sew

work, game = sys.argv[1], sys.argv[2]; clothes = skier_hang.Clothes(work); b = clothes.b; hood = skier_hood.Hood(b); clothes.all['hood'] = [dict(c, part=np.zeros((c['net']['n'], 4))) for c in hood.all]
NAMES = ('hood', 'pants', 'jacket'); POSES = list(skier_hang.POSES); LOOKS = POSES[:3]      # the shapes, and those with pictures of their folds
PX = 14     # pixels for a square of the coarse net in the pictures of the folds

def together(nets):
    """All clothes as one net."""
    n = 0; faces, spots, piece, names, sizes = [], [], [], [], []
    for d in nets: faces.append(d['faces'] + n); spots.append(d['spots']); piece.append(d['piece'] + len(names)); names += d['names']; sizes += d['sizes']; n += d['n']
    return dict(n=n, faces=np.concatenate(faces), spots=np.concatenate(spots), piece=np.concatenate(piece), names=names, sizes=sizes)

def calm(d, p, rounds=1):
    """Without the folds that are too small for the net you see. The large ones keep their depth."""
    a, _ = fit.near(d); on = fit.rim(d); a = fit.diags(1 / np.asarray(a.sum(1)).ravel()) @ a
    for _ in range(rounds):
        for k in (.5, -.53): q = p + k * (a @ p - p); q[on] = p[on]; p = q
    return p

hard = Hard(b)       # everything that isn't cloth
if sys.argv[3:] == ['gear']: hard.save(game); sys.exit()
gear = hard.mesh

nets = [together([clothes.all[k][n]['net'] for k in NAMES]) for n in range(3)]; mid, fine = nets[1], nets[2]
where, first_, last_, SIZE = skier_sew.table(mid, [len(clothes.all[k][1]['net']['names']) for k in NAMES[:-1]], PX); print('pieces', len(mid['names']), 'picture', SIZE, 'by', last_)
def sew(): skier_sew.save(game, work, clothes, hood, {k: clothes.all[k][1]['net'] for k in NAMES}, where, first_, last_, PX, SIZE)
if sys.argv[3:] == ['sewn']: sew(); sys.exit()
if sys.argv[3:] == ['weave']: skier_sew.save_weave(game); sys.exit()
cat = lambda key, n=1: np.concatenate([clothes.all[k][n][key] for k in NAMES])
# The points of a net keep their numbers when it is cut finer, but every garment counts for itself.
start = [0]; [start.append(start[-1] + clothes.all[k][2]['net']['n']) for k in NAMES]
old = np.concatenate([start[i] + np.arange(clothes.all[k][1]['net']['n']) for i, k in enumerate(NAMES)])
tied = hood.shares(); still = hold.four(tied[2])      # the hood keeps its shape in every pose, and lies on the jersey
def worn_(k, q): return np.load(os.path.join(work, f'{k}_{q}.npy'))
def lies(q): p = bones.skin(clothes.pose(q), hood.all[2]['p'], *still); return skier_hood.over(hood.all[2], p, (worn_('jacket', q), clothes.all['jacket'][2]['net']['faces']), clothes.pose(q)[b.id['chest'], :3, :3])
hung = {q: [lies(q) if k == 'hood' else worn_(k, q) for k in NAMES] for q in POSES}
# In every pose the cloth has slid to another place on the body, so every pose has its own shares. The game carries all three
# shapes along with the bones and mixes what comes out.
who = {q: hold.four(np.concatenate([tied[1] if k == 'hood' else clothes.again(k, q, p[:clothes.all[k][0]['net']['n']])[1] for k, p in zip(NAMES, hung[q])])) for q in POSES}
bind, seen, tilts, dark = {}, {}, {}, {}
first = clothes.all['pants'][1]['net']; rest = clothes.all['jacket'][1]['net']; shell = np.isin(gear['index'], [b.id[x + s] for x in ('boot', 'shin') for s in 'LR']).any(1); boots = gear['tri'][shell[gear['tri']].all(1)]

hidden = []; start_ = np.cumsum([0] + [clothes.all[k][1]['net']['n'] for k in NAMES])
def layers(m, p):
    """Boots, jeans, jersey, hood: each a little outside of the one before."""
    n0 = hood.all[1]['net']['n']; n1 = n0 + first['n']; a, c = p[n0:n1], p[n1:]; a = drape.above(a, (bones.skin(m, gear['p'], gear['index'], gear['share']), boots), .004, .05, net=first)
    c = drape.above(c, (a, first['faces']), .009, .05, net=rest); a, k = drape.tuck(first, a, (c, rest["faces"]), .032); hidden.append(k); return np.concatenate([skier_hood.over(hood.all[1], p[:n0], (c, rest['faces']), m[b.id['chest'], :3, :3]), a, c])
for q in POSES:
    m = clothes.pose(q); p = np.concatenate(hung[q]); seen[q] = layers(m, calm(fine, p)[old]); bind[q] = bones.unskin(m, seen[q], *who[q])
    if q in LOOKS: tilts[q] = bake.tilt(mid, seen[q], fine, p, PX)
for q in LOOKS:
    m = clothes.pose(q); worn = [(clothes.all[k][2]['net'], p) for k, p in zip(NAMES, hung[q])]; in_ = body.Body(b).mesh(m)
    h = np.concatenate(bake.hollow(worn, in_))
    dark[q] = [bake.stretch(h[g], (g.shape[0] - 1) // 4 * PX, (g.shape[1] - 1) // 4 * PX)[..., None] for g in bake.grids(fine, 4)]
flat = [bake.lay(tilts[q], where, SIZE, high=last_) for q in LOOKS]; ao = [bake.lay(dark[q], where, SIZE, 1., high=last_) for q in LOOKS]
for k, q in enumerate(LOOKS): a, part_ = mend.mend(np.clip(ao[k][..., 0] * 255 + .5, 0, 255).astype(np.uint8)); ao[k][..., 0] = a / 255.; print('shade', q, f'{part_ * 100:.1f}% filled')
# Where the cloth of each pose sticks out, 1, and where it lies in a valley, 0: there it is darker, and denim is worn white on a ridge.
out_ = [bake.lay([r[..., None] for r in bake.ridges(fine, np.concatenate(hung[q]), PX)], where, SIZE, .5, high=last_)[..., 0] for q in LOOKS]
sheet = np.vstack([np.hstack([f[..., 0] * .5 + .5, f[..., 1] * .5 + .5, a[..., 0], c]) for f, a, c in zip(flat, ao, out_)]); out.picture(os.path.join(game, 'skier_folds.webp'), sheet, 92)


uv = (np.array([where[k] for k in range(len(where))], float)[mid['piece']][:, None] + mid['spots'] * PX) / SIZE
key = np.concatenate([mid['faces'].reshape(-1, 1), mid['piece'].repeat(4)[:, None], np.round(uv.reshape(-1, 2) * 65535)], 1).astype(np.int64)
u, corner, back = np.unique(key, axis=0, return_index=True, return_inverse=True); q4 = back.reshape(-1, 4); point = u[:, 0]; tri = q4[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)     # garment after garment, for the draw range
# What of the jeans is well under the jersey in every pose is never seen, and could only come through it. It is left out.
gone = np.zeros(mid['n'], bool); gone[start_[1]:start_[2]] = np.min(hidden, 0) > .9; keep = ~gone[mid['faces']].all(1); tri = tri[np.repeat(keep, 2)]; print('left out', int((~keep).sum() * 2), 'triangles under the jersey')
side = np.zeros((len(point), 2), int)        # the points to the right and to the left on the same piece
at = {}
for g, k in zip(bake.grids(mid, 2), range(99)):
    for j in range(g.shape[0]):
        for i in range(g.shape[1]): at[(k, j, i)] = (g[j, min(i + 1, g.shape[1] - 1)], g[j, max(i - 1, 0)])
spot = np.round(mid['spots'].reshape(-1, 2)[corner] * 2).astype(int); side = np.array([at[(int(k), int(s[1]), int(s[0]))] for k, s in zip(u[:, 1], spot)])
mm = skier_sew.table_mm({k: clothes.all[k][1]['net'] for k in NAMES}, {k: clothes.all[k][1]['p' if k == 'hood' else 'cut'] for k in NAMES}); mm = np.array([mm[int(k)][int(s[1]), int(s[0])] for k, s in zip(u[:, 1], spot)])      # millimeters on the cloth
print(mid['n'], 'points', len(point), 'corners', len(tri), 'triangles')
kind = np.array([2 if n in ('hood', 'collar') else 1 if n[:3] in ('leg', 'sea') else 0 for n in mid['names']])      # what each piece is made of: knitted mesh, denim, fleece
sees = np.ones(mid['n']); xy = (uv.reshape(-1, 2)[corner] * SIZE).astype(int).clip(0, SIZE - 1); np.minimum.at(sees, point, ao[1][xy[:, 1], xy[:, 0], 0])
bind['deep'] = mend.sink(bind['deep'], sees, out.around(mid), cat('part'), np.arange(mid['n']) < start_[1])
cloth = dict(points=mid['n'], corners=len(point), faces=len(tri), **out.places(np.concatenate([bind[q] for q in POSES])),
    hold=out.pack(np.concatenate([who[q][0] for q in POSES]), 'u1'), share=out.pack(np.concatenate([out.shares(who[q][1]) for q in POSES]), 'u1'), part=out.pack(np.round(cat('part') * 255), 'u1'),
    around=out.pack(out.around(mid), '<u2'), point=out.pack(point, '<u2'), side=out.pack(side, '<u2'), uv=out.pack(np.round(uv.reshape(-1, 2)[corner] * 65535), '<u2'), kind=out.pack(kind[u[:, 1]], 'u1'), mm=out.pack(np.round((mm + 2000) * 16), '<u2'), index=out.pack(tri, '<u2'))

# ---- how the chip moves it: the coarse net, its neighbors, which of its points every visible one lies between, and its air
import skier_air as air
low = nets[0]; parents = []; n0 = 0
for k in NAMES: c0, c1 = clothes.all[k][:2]; parents.append(c1['table'] + n0); n0 += c0['net']['n']
full = np.concatenate([start_[i] + np.arange(clothes.all[k][0]['net']['n']) for i, k in enumerate(NAMES)])
cloth.update(few=low['n'], full=out.pack(full, '<u2'), near=out.pack(out.around(low), '<u2'), parents=out.pack(np.concatenate(parents), '<u2'), air=out.pack(np.round(air.air(clothes, hung, NAMES) * 255), 'u1'))
np.savez(os.path.join(work, 'seen.npz'), **seen)
out.save(os.path.join(game, 'skier.json'), dict(cloth=cloth)); hard.save(game)
skier_sew.save_weave(game)
if os.path.exists(os.path.join(work, 'standing.json')): sew()       # else: node tools/standing.mjs <work>, and then this once more with `sewn`
