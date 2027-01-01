# Pulls the clothes on. They start on a body with arms and legs held away, as they were cut, and go along into a pose, while
# they grow from tight to their real size. This is a simple cloth of our own: a few thousand lengths that want to stay as
# they are, over a body that is exact, so nothing ever slips through. The folds come after it, in Blender (skier_drape.py).
import time
import numpy as np
import skier_body as body, skier_bones as bones, skier_fit as fit, skier_hold as hold

def ties(net):
    """All pairs of points with a length between them: along the squares, across them, and two squares further on."""
    f = net['faces']; _, e = fit.near(net); cross = np.concatenate([f[:, [0, 2]], f[:, [1, 3]]])
    # Two edges that meet in a point and share no square run on straight.
    near = [set() for _ in range(net['n'])]; side = [set() for _ in range(net['n'])]
    for a, b in e: near[a].add(b); near[b].add(a)
    for q in f:
        for k in range(4): side[q[k]].add((min(q[k - 1], q[(k + 1) % 4]), max(q[k - 1], q[(k + 1) % 4])))
    far = [(a, b) for i in range(net['n']) if len(near[i]) == 4 for a in near[i] for b in near[i] if a < b and (a, b) not in side[i]]
    return np.concatenate([e, cross, np.array(far)]), np.repeat([0, 1, 2], [len(e), len(cross), len(far)])

def rounds(pairs, n):
    """Sorts the pairs into groups in which every point comes up only once, so a whole group can be done in one go."""
    used = [0] * n; out = []
    for k, (a, b) in enumerate(pairs):
        free = ~(used[a] | used[b]); g = (free & -free).bit_length() - 1; used[a] |= 1 << g; used[b] |= 1 << g
        while len(out) <= g: out.append([])
        out[g].append(k)
    return [np.array(g) for g in out]

def pull(b, net, p, start, goal, tight, loose, index, share, pin, move=1.2, rest=.8, legs=0., firm=(1., .35, .12), rate=240, damp=2.5, rub=.25, gap=.004, ring=None, low=False, solid=None):
    """`tight` and `loose`: the cloth as it lies at first, and as large as it is. `ring`: points that are drawn toward a place on
    a bone without being tied to it, as (points, bones, places standing straight). `solid`: a shape the cloth lies on as soon as the pose
    is reached (skier_drape.Near). Answers where the cloth ends up."""
    t0 = time.time(); pairs, kind = ties(net); groups = rounds(pairs, net['n']); skin_ = body.Body(b, 0., legs, low=low); k = np.array(firm)[kind]
    l = lambda q: np.linalg.norm(q[pairs[:, 0]] - q[pairs[:, 1]], axis=1); l0, l1 = l(tight), l(loose); held = pin > .99; free = (~held).astype(float)
    straight = bones.unskin(start, p, index, share); x = p.copy(); v = np.zeros_like(x); h = 1 / rate; n = int((move + rest) * rate); was = None
    todo = [(g, pairs[g, 0], pairs[g, 1]) for g in groups]; still = start is goal
    for s in range(n):
        u = 1. if still else min(1, s * h / move); e = u * u * (3 - 2 * u)
        if s % 4 == 0 and (was is None or not still):
            m = goal if e >= 1 else b.between(start, goal, e); new = skin_.put(m); body_now = new
            hold_at = bones.skin(m, straight[held], index[held], share[held])
            if ring is not None: drawn = np.einsum('pij,pj->pi', m[ring[1], :3, :3], ring[2]) + m[ring[1], :3, 3]
        if not still and u < 1: x += (bones.skin(m, straight, index, share) - x) * (.2 * (1 - u) * free[:, None]) if s % 4 == 0 else 0
        v[:, 1] -= 9.81 * h; v *= np.exp(-damp * h); old = x; x = x + v * h; x[held] += (hold_at - x[held]) * .3
        if ring is not None: x[ring[0]] += (drawn - x[ring[0]]) * .015
        want = l0 + (l1 - l0) * e
        for g, i, j in todo:
            d = x[j] - x[i]; q = np.sqrt((d * d).sum(1)) + 1e-9; w = free[i] + free[j]; c = (q - want[g]) / (q * np.maximum(w, 1)) * k[g]; d *= c[:, None]; x[i] += d * free[i][:, None]; x[j] -= d * free[j][:, None]
        far, out = body.outside(body_now, x); inside = np.maximum(0, gap - far); x += out * inside[:, None]
        if solid is not None and e >= 1: more = solid.lift(x, gap); m_ = np.linalg.norm(more, axis=1); x += more; on = m_ > 1e-9; out[on] = more[on] / m_[on][:, None]; inside = np.maximum(inside, m_)
        v = (x - old) / h; touch = inside > 0
        along = v[touch] - out[touch] * (v[touch] * out[touch]).sum(1, keepdims=True); v[touch] -= along * rub
        fast = np.linalg.norm(v, axis=1, keepdims=True); v *= np.minimum(1, 4 / (fast + 1e-9))
    # Only what can move counts. Collar and cuffs are held, and would hide everything else.
    some = (kind == 0) & (free[pairs[:, 0]] + free[pairs[:, 1]] > 0); long_ = l(x)[some] / l1[some]; fixed = (kind == 0) & ~some
    print(f'  longer than cut: {np.percentile(long_, [1, 50, 99]).round(4)}, held edges {np.percentile((l(x) / l1)[fixed], [1, 99]).round(3)} ({fixed.sum()} of {(kind == 0).sum()})', end='')
    print(f'  pulled {net["n"]} points, {len(groups)} groups, {time.time() - t0:.0f} s', flush=True); return x
