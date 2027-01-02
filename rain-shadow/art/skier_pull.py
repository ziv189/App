# Hangs cloth on the body. A cloth of our own (skier_pull.c): some ten thousand lengths that want to stay as they are, over a body
# that is exact, and cloth that can't go through cloth. It starts as the clothes hang on somebody who stands upright, with all
# their folds, and goes along into a pose. Where it is pulled the folds open, where it is squeezed they get deeper.
import ctypes, os, subprocess, tempfile, time
import numpy as np
import skier_body as body, skier_bones as bones, skier_fit as fit

class Setup(ctypes.Structure): _fields_ = [(k, ctypes.c_int) for k in ('n', 'm', 'bars', 'frames', 'steps', 'layers')] + [(k, ctypes.c_double) for k in ('h', 'gravity', 'damp', 'rub', 'gap', 'apart', 'over', 'most')]

def library():
    code = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skier_pull.c'); out = os.path.join(tempfile.gettempdir(), f'skier_pull_{os.getuid()}_{int(os.path.getmtime(code))}.so')
    if not os.path.exists(out): subprocess.run(['cc', '-O3', '-march=native', '-ffast-math', '-fno-finite-math-only', '-shared', '-fPIC', '-o', out + '.new', code, '-lm'], check=True); os.replace(out + '.new', out)
    return ctypes.CDLL(out)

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

LEGS, TRUNK, ARMS, HANDS = 1, 2, 4, 8     # which bars of the body a point can touch

def pull(b, nets, x, lies, goals, draw, poses, free, kinds, firm, seconds, tug=None, rate=600, damp=3., rub=.3, gap=.004, apart=.011, over=.035, gravity=9.81, sides=None, v=None, spread=None, say=''):
    """`nets`: the garments, the lowest first. `x`: where the cloth is, `lies`: the shape its lengths are taken from. `goals`: for each of the
    `poses` on the way where the bones alone would put every point, `draw`: for each of them how strongly each point is drawn there (1/s). `firm`:
    for each kind of tie how hard it holds, when it gets longer and when it gets shorter, a list for each garment.
    `spread`: the clothes with arms and legs held away from the body. Answers the new places."""
    t0 = time.time(); start = np.cumsum([0] + [d['n'] for d in nets]); pairs, hold_ = [], []
    for k, d in enumerate(nets):
        if 'ties' not in d: d['ties'] = ties(d)
        p, kind = d['ties']; pairs.append(p + start[k]); q = np.array(firm[k], np.float32)[kind]; q[d['stiff'][p].all(1) & (kind == 2)] = .7; hold_.append(q)      # a hem is folded over and sewn, so it stays round
    pairs, hold_ = np.concatenate(pairs).astype(np.int32), np.concatenate(hold_).astype(np.float32); order = np.random.default_rng(3).permutation(len(pairs)); pairs, hold_ = pairs[order], hold_[order]; rest = np.linalg.norm(lies[pairs[:, 0]] - lies[pairs[:, 1]], axis=1)
    shape = body.Body(b); bars = np.stack([np.concatenate([q[0], q[1], q[2][:, None], q[3][:, None]], 1) for q in (shape.put(m) for m in poses)]); n = start[-1]; x = np.ascontiguousarray(x, float).copy(); v = np.zeros_like(x) if v is None else v
    s = Setup(n, len(pairs), bars.shape[1], len(poses), int(seconds * rate), len(nets), 1 / rate, gravity, damp, rub, gap, apart, over, 5.)
    layer = np.repeat(np.arange(len(nets)), [d['n'] for d in nets]).astype(np.int32); sides = np.concatenate([d['around'] + start[k] for k, d in enumerate(nets)]).astype(np.int32); c = lambda a, t: np.ascontiguousarray(a, t).ctypes.data_as(ctypes.c_void_p)
    keep = [np.ascontiguousarray(a, t) for a, t in ((free, float), (rest, float), (bars, float), (np.stack(goals), float), (np.stack(draw) / rate, np.float32), (spread, float), (np.zeros_like(x) if tug is None else tug, float), (kinds, np.int32), (shape.kinds, np.int32))]; free, rest, bars, goals, draw, spread, tug, kinds, bk = keep
    library().cloth(ctypes.byref(s), c(x, float), c(v, float), c(free, float), c(pairs, np.int32), c(rest, float), c(hold_, np.float32), c(bars, float), c(goals, float), c(draw, np.float32), c(layer.astype(np.int32), np.int32), c(spread, float), c(sides, np.int32), c(tug, float), c(kinds, np.int32), c(bk, np.int32))
    l = np.linalg.norm(x[pairs[:, 0]] - x[pairs[:, 1]], axis=1) / rest; print(f'  {say}: {n} points, {s.steps} steps, longer than cut: {np.percentile(l[hold_[:, 0] > .8], [1, 50, 99]).round(3)}, still moving {np.percentile(np.linalg.norm(v, axis=1), 95):.3f} m/s, {time.time() - t0:.0f} s', flush=True); return x, v
