# The skeleton of the game in numpy: where its bones are, the poses it gets into (tools/bones.mjs), and a pose of our own
# with arms and legs away from the body, in which clothes are easy to cut. All in the game's own space: x to the right,
# y up, z backward, meters.

import json, math, os
import numpy as np

class Bones:
    def __init__(self, folder):
        j = json.load(open(os.path.join(folder, 'bones.json')))
        self.names, self.size, self.runs, self.long = j['bones'], j['size'], j['runs'], j['long']
        self.id = {n: i for i, n in enumerate(self.names)}
        self.place = np.array(j['places'], float)
        a = np.fromfile(os.path.join(folder, 'moves.bin'), np.float32).reshape(j['pictures'], j['long']).astype(float)
        n = len(self.names)
        self.moves = a[:, :n * 16].reshape(-1, n, 4, 4).transpose(0, 1, 3, 2)   # matrices, rows first
        # Two bones only the gloves need: the fist, which turns half way with the pole it holds (src/view/real/skierbends.js).
        for s in 'LR': self.id['fist' + s] = len(self.place); self.place = np.vstack([self.place, self.at('pole' + s)])
        # And four that close the fingers: at the knuckles, and at the joint after them. Here they are as open as the fist.
        for joint, drop in (('bend', -.082), ('curl', -.110)):
            for s in 'LR': self.id[joint + s] = len(self.place); self.place = np.vstack([self.place, self.at('hand' + s) + [0, drop, 0]])
        self.moves = np.concatenate([self.moves, np.stack([self.fists(m) for m in self.moves])], 1); self.moves = np.concatenate([self.moves, self.moves[:, -2:], self.moves[:, -2:]], 1)
        self.about = a[:, n * 16:]                                            # see tools/bones.mjs

    def at(self, name):
        return self.place[self.id[name]].copy()

    def fists(self, m, most=30):
        out = np.tile(np.eye(4), (2, 1, 1))
        for k, s in enumerate('LR'):
            hand, pole = m[self.id['hand' + s], :3, :3], m[self.id['pole' + s], :3, :3]; at = m[self.id['pole' + s], :3, :3] @ self.at('pole' + s) + m[self.id['pole' + s], :3, 3]
            # The pole runs out of the back of the fist. Seen from the hand: how far up or down does it point there?
            d = hand.T @ -pole[:, 1]; tip = math.degrees(math.atan2(d[1], d[2])); r = hand @ turn_about((1, 0, 0), max(-most, min(most, -.6 * tip))); out[k, :3, :3] = r; out[k, :3, 3] = at - r @ self.at('pole' + s)
        return out

    def joint(self, m, name):
        """Where a joint is, in the pose `m`."""
        i = self.id[name]
        return m[i, :3, :3] @ self.place[i] + m[i, :3, 3]

    def cutting(self, arms=48, legs=15, elbow=10, knee=0):
        """Standing straight with arms and legs away from the body, by so many degrees."""
        m = np.tile(np.eye(4), (len(self.names), 1, 1))
        def put(name, turn, joint):
            i = self.id[name]; m[i, :3, :3] = turn; m[i, :3, 3] = joint - turn @ self.place[i]
        for side, s in (('L', -1), ('R', 1)):
            z = lambda d: turn_about((0, 0, 1), s * d)
            a = z(arms); root = self.at('upperArm' + side)
            put('upperArm' + side, a, root)
            e = root + a @ (self.at('elbow' + side) - root)
            half, fore = a @ turn_about((1, 0, 0), elbow / 2), a @ turn_about((1, 0, 0), elbow)
            put('elbow' + side, half, e); put('forearm' + side, fore, e)
            w = e + fore @ (self.at('hand' + side) - self.at('elbow' + side))
            put('hand' + side, fore, w); put('pole' + side, fore, w + fore @ (self.at('pole' + side) - self.at('hand' + side)))
            l = z(legs); hip = self.at('thigh' + side); put('thigh' + side, l, hip)
            k = hip + l @ (self.at('knee' + side) - hip)
            put('knee' + side, l, k); put('shin' + side, l, k)
            put('cuff' + side, l, k + l @ (self.at('cuff' + side) - self.at('knee' + side)))
            ankle = k + l @ np.array([0, -self.size['shin'], 0])
            foot = np.array([ankle[0], 0, ankle[2]])
            lift = ankle[1] - self.size['ankle']
            for b in ('boot', 'ski', 'tip', 'tail'):
                off = self.at(b + side) - self.at('boot' + side)
                put(b + side, np.eye(3), foot + [0, lift, 0] + off)
        return m

    def standing(self, side=0.):
        """Exactly like on the owner's sheet: the pose of the ruler (tools/sheet.json and the same joints as in tools/sheet.page.js).
        `side`: how far both feet stand beside the middle."""
        p = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../tools/sheet.json')))['pose']; t, at = {}, {}
        # A turn about x by a positive angle tips the top of something back.
        spin = lambda x=0., y=0., z=0.: turn_about((0, 1, 0), y) @ turn_about((1, 0, 0), x) @ turn_about((0, 0, 1), z)
        def hang(name, on, more=None): at[name] = at[on] + t[on] @ (self.at(name) - self.at(on)); t[name] = t[on] if more is None else t[on] @ more
        half = lambda a, c: slerp(t[a], t[c], .5); t['pelvis'] = spin(p['hips']['tip']); at['pelvis'] = self.at('pelvis') + [0, p['hips']['up'], -p['hips']['ahead']]
        hang('belly', 'pelvis', spin(p['belly'])); hang('chest', 'pelvis', spin(p['chest'])); t['belly'] = half('pelvis', 'chest'); hang('neck', 'chest', spin(p['neck'])); hang('head', 'neck'); t['head'] = spin(p['head']['tip'], p['head']['turn'], p['head'].get('lean', 0))
        for n in ('hoodDown', 'chain'): hang(n, 'chest')
        for n in ('hemFront', 'hemBack', 'hemL', 'hemR'): hang(n, 'pelvis')
        for s, m in (('L', -1), ('R', 1)):
            a, l = p['arm'], p['leg']; U, F, H = 'upperArm' + s, 'forearm' + s, 'hand' + s; hang(U, 'chest'); t[U] = spin(a['ahead'], 0, m * a['out']) @ spin(0, m * a['twist'], 0); hang(F, U, spin(a['bend'], 0, -m * a['inward'])); hang('elbow' + s, U); t['elbow' + s] = half(U, F); hang(H, F, spin(a['hand'], m * a['roll'], 0)); hang('pole' + s, H)
            T, N = 'thigh' + s, 'shin' + s; hang(T, 'pelvis'); hip = at[T]; foot = np.array([m * l['apart'] + side, 0, -l['ahead']]); way = foot + [0, self.size['ankle'], 0] - hip; a1, a2 = self.size['thigh'], self.size['shin']; long_ = min(np.linalg.norm(way), a1 + a2 - 1e-4); bend = math.acos((a1 ** 2 + long_ ** 2 - a2 ** 2) / (2 * a1 * long_)); way = way / np.linalg.norm(way)
            out = np.array([m * math.sin(math.radians(l['toes'])), 0, -math.cos(math.radians(l['toes']))]); out = out - way * (out @ way); out /= np.linalg.norm(out); knee = hip + way * math.cos(bend) * a1 + out * math.sin(bend) * a1
            def stand(a_, c_): u = (a_ - c_) / np.linalg.norm(a_ - c_); r = np.cross(out, u); r /= np.linalg.norm(r); return np.stack([r, u, np.cross(r, u)], 1)
            t[T], t[N] = stand(hip, knee), stand(knee, foot + [0, self.size['ankle'], 0]); at[N] = at['knee' + s] = knee; t['knee' + s] = half(T, N); hang('cuff' + s, N); at['boot' + s] = foot; t['boot' + s] = spin(0, -m * l['toes'], 0)
            for k in ('ski', 'tip', 'tail'): hang(k + s, 'boot' + s)
        n = len([x for x in self.names]); out = np.tile(np.eye(4), (len(self.place), 1, 1))
        for i, x in enumerate(self.names): out[i, :3, :3] = t[x]; out[i, :3, 3] = at[x] - t[x] @ self.place[i]
        out[n:n + 2] = self.fists(out); out[n + 2:n + 4] = out[n:n + 2]; out[n + 4:n + 6] = out[n:n + 2]; return out

    def mixed(self, legs, arms):
        """The legs of one pose with the trunk and the arms of another."""
        out = legs.copy(); p = self.id['pelvis']; to = legs[p] @ np.linalg.inv(arms[p])
        for n in UPPER: out[self.id[n]] = to @ arms[self.id[n]]
        return out

    def between(self, a, b, k):
        """A pose part of the way from a to b. Good enough for a body that only pushes cloth around."""
        out = np.tile(np.eye(4), (len(self.names), 1, 1))
        for i in range(len(self.names)):
            r = slerp(square(a[i, :3, :3]), square(b[i, :3, :3]), k)
            ja, jb = a[i, :3, :3] @ self.place[i] + a[i, :3, 3], b[i, :3, :3] @ self.place[i] + b[i, :3, 3]
            out[i, :3, :3] = r; out[i, :3, 3] = ja + (jb - ja) * k - r @ self.place[i]
        return out

UPPER = ('belly', 'chest', 'neck', 'head', 'hoodDown', 'chain', 'upperArmL', 'upperArmR', 'elbowL', 'elbowR', 'forearmL', 'forearmR', 'handL', 'handR', 'poleL', 'poleR', 'fistL', 'fistR', 'bendL', 'bendR', 'curlL', 'curlR')

def turn_about(axis, degrees):
    x, y, z = np.array(axis, float) / np.linalg.norm(axis); a = math.radians(degrees); c, s = math.cos(a), math.sin(a); d = 1 - c
    return np.array([[c + x * x * d, x * y * d - z * s, x * z * d + y * s], [y * x * d + z * s, c + y * y * d, y * z * d - x * s], [z * x * d - y * s, z * y * d + x * s, c + z * z * d]])

def square(m):
    """Only the turn in a matrix, without the thickening of bent elbows and knees."""
    u, _, v = np.linalg.svd(m); return u @ v

def slerp(a, b, k):
    d = a.T @ b; angle = math.acos(min(1, max(-1, (np.trace(d) - 1) / 2)))
    if angle < 1e-6: return a
    axis = np.array([d[2, 1] - d[1, 2], d[0, 2] - d[2, 0], d[1, 0] - d[0, 1]])
    return a @ turn_about(axis, math.degrees(angle) * k) if np.linalg.norm(axis) > 1e-9 else a

def blend(m, index, weight):
    """One matrix for every point: points x 4 x 4."""
    return np.einsum('pk,pkij->pij', weight, m[index])

def skin(m, p, index, weight):
    """Points on their way from standing straight into the pose `m`."""
    b = blend(m, index, weight); return np.einsum('pij,pj->pi', b[:, :3, :3], p) + b[:, :3, 3]

def unskin(m, p, index, weight):
    """And back."""
    b = blend(m, index, weight); return np.linalg.solve(b[:, :3, :3], (p - b[:, :3, 3])[..., None])[..., 0]
