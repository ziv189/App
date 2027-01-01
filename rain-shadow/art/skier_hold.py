# Which bones every point of the clothes listens to. First each part belongs to its own bone alone, then the shares are
# spread over the cloth, a neighbor at a time, until an arm or a leg can bend without a crease.

import numpy as np
from scipy.sparse import diags
import skier_fit as fit

def hat(t, middle, wide):
    k = np.clip(1 - np.abs(t - middle) / wide, 0, 1); return k * k * (3 - 2 * k)

def rise(t, a, b):
    k = np.clip((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)

def spread(d, w, rounds, keep=.5):
    a, _ = fit.near(d); a = diags(1 / np.asarray(a.sum(1)).ravel()) @ a
    for _ in range(rounds): w = keep * w + (1 - keep) * (a @ w)
    return w

def along(p, joints):
    """Meters along a limb, from its first joint."""
    best = np.full(len(p), np.inf); out = np.zeros(len(p)); done = 0
    for a, b in zip(joints[:-1], joints[1:]):
        d = b - a; l = np.linalg.norm(d); t = (p - a) @ d / l; far = np.linalg.norm(p - a - np.clip(t, 0, l)[:, None] * d / l, axis=1)
        k = far < best; out[k] = done + (t if b is joints[-1] else np.minimum(t, l))[k]; best = np.minimum(best, far); done += l
    return out

def jacket(b, s, d, rows, p, still=None):
    """Shares as a table: points x bones. Also which part of the body a point belongs to: left leg, right leg, left arm, right arm.
    Cloth slides along the body. So this is asked again once it hangs: then `p` and the joints in `s` are those of the pose, and
    `still` are roughly the same points on somebody standing straight."""
    n = d['n']; w = np.zeros((n, len(b.names))); i, j = b.id, s.j; hip, back = b.at('pelvis')[1], b.at('chest')[1]
    q = p if still is None else still; y = q[:, 1]; arm = {}
    for side in 'LR':
        on = np.zeros((n, 1)); on[rows['sleeve' + side][1:]] = 1; arm[side] = spread(d, on, 9)[:, 0]
    body = np.maximum(0, 1 - arm['L'] - arm['R'])
    neck = np.zeros((n, 1)); neck[rows['collar'][:-1]] = 1; neck = spread(d, neck, 4)[:, 0] * .6
    chest = rise(y, back - .03, back + .2); flap = rise(hip + .10 - y, 0, .12); belly = (1 - chest) * rise(y, hip - .01, back + .02); pelvis = np.maximum(0, 1 - chest - belly)
    flap = np.minimum(flap, 1); angle = np.arctan2(q[:, 0], -q[:, 2]); c2, s2 = np.cos(angle) ** 2, np.sin(angle) ** 2
    w[:, i['chest']] += body * chest * (1 - neck); w[:, i['neck']] += body * chest * neck; w[:, i['belly']] += body * belly * (1 - flap); rest = body * (1 - chest)
    w[:, i['pelvis']] += body * pelvis * (1 - flap); f = rest * flap
    w[:, i['hemFront']] += f * c2 * (q[:, 2] < 0); w[:, i['hemBack']] += f * c2 * (q[:, 2] >= 0); w[:, i['hemR']] += f * s2 * (q[:, 0] > 0); w[:, i['hemL']] += f * s2 * (q[:, 0] <= 0)
    for side in 'LR':
        t = along(p, [j['upperArm' + side], j['elbow' + side], j['hand' + side]]); e = hat(t, .30, .10); hand = rise(t, .53, .60) * .5
        w[:, i['upperArm' + side]] += arm[side] * (1 - e) * (t < .30); w[:, i['elbow' + side]] += arm[side] * e
        w[:, i['forearm' + side]] += arm[side] * (1 - e) * (t >= .30) * (1 - hand); w[:, i['hand' + side]] += arm[side] * (1 - e) * (t >= .30) * hand
    # Below the belt the jacket lies on the pants, so it has to go from pose to pose together with the legs under it.
    low = spread(d, (rise(hip + .16 - y, 0, .16) * body)[:, None], 3)[:, 0]; right = rise(q[:, 0], -.10, .10)
    part = np.stack([low * (1 - right), low * right, arm['L'], arm['R']], 1); part /= np.maximum(1, part.sum(1, keepdims=True)); return w / w.sum(1, keepdims=True), part

def pants(b, s, d, rows, p, still=None):
    n = d['n']; w = np.zeros((n, len(b.names))); i, j = b.id, s.j; leg = {}
    for side in 'LR':
        on = np.zeros((n, 1)); on[rows['leg' + side][1:]] = 1; leg[side] = spread(d, on, 8)[:, 0]
    w[:, i['pelvis']] = np.maximum(0, 1 - leg['L'] - leg['R'])
    for side in 'LR':
        t = along(p, [j['thigh' + side], j['knee' + side], j['low' + side]]); k = hat(t, .436, .12); cuff = rise(t, .62, .76); foot = .55 * rise(t, .76, .86); low = t >= .436
        w[:, i['thigh' + side]] += leg[side] * (1 - k) * ~low; w[:, i['knee' + side]] += leg[side] * k
        w[:, i['shin' + side]] += leg[side] * (1 - k) * low * (1 - cuff); w[:, i['cuff' + side]] += leg[side] * (1 - k) * low * cuff * (1 - foot); w[:, i['boot' + side]] += leg[side] * (1 - k) * low * cuff * foot     # the hem stays with the boot
    part = np.stack([leg['L'], leg['R'], 0 * leg['L'], 0 * leg['L']], 1); return w / w.sum(1, keepdims=True), part

def four(w):
    """The four strongest bones of each point, and their shares."""
    k = np.argsort(-w, 1)[:, :4]; s = np.take_along_axis(w, k, 1); s = np.where(s < .004, 0, s); s /= s.sum(1, keepdims=True); return np.where(s > 0, k, 0), s
