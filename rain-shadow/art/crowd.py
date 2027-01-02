# The people who watch: eight simple bodies in thick clothes, without faces. The game puts hundreds of them together, gives
# each of them a place, colors and a temper of their own, and moves them (src/view/things/crowd.js).
#
#   python art/crowd.py <folder for the game> [picture to look at]
#
# Every body comes three times: for when you stand before the stands, for across the run, and for far away. The name of a
# part says what the game may do with it: j, t and h take the color of the jacket, the trousers and the hat, o keeps its own.
# L and R are the left and the right arm, which turn around the shoulder.

import sys
from things_kit import *

SHOULDER = (.205, 0, 1.40)      # the same in crowd.js
SKIN, BOOT, DARK = (.42, .25, .17), (.05, .038, .03), (.03, .032, .036)


def body(name, detail, hat='beanie', long=.80, wide=1., arms='down', hand=None, scarf=False, belly=0., tall=1.):
    """`detail` 2 is close, 0 is far away. Looks along y."""
    m = Model(f'{name}{detail}'); n = (4, 5, 7)[detail]; k = (4, 4, 5)[detail]; S = at(s=1) @ np.diag([tall * wide, tall * wide, tall, 1.])
    put = lambda flag, path, r, sheet='weave', sides=n, flat=1., caps=(False, True), tint=(1, 1, 1): m.tube(np.array(path, float), 1, sheet, sides, scale=np.array(r, float), caps=caps, flag=flag, tint=tint, up=(0, 1, 0), M=S @ np.diag([1, flat, 1, 1.]))
    # legs and boots
    for s in (-1, 1):
        if detail: put('t', [(s * .105, 0, .02), (s * .10, .012, .46), (s * .085, 0, .95)], [.075, .080, .105], sides=k, caps=(False, False)); m.box(S @ at(s * .108, .055, .055), (.11, .29, .12), 'plastic', edge=0, flag='o', tint=BOOT)
    if not detail: put('t', [(0, 0, 0), (0, 0, .9)], [.15, .17], sides=4, flat=.7, caps=(False, False))
    # the jacket, quilted when you see it from close by
    z = {2: [long - .02, long, .98, 1.16, 1.32, 1.43, 1.50], 1: [long, 1.05, 1.34, 1.50], 0: [long, 1.25, 1.50]}[detail]; r = {2: [.17, .205 + belly * .4, .200 + belly, .205 + belly * .8, .222, .178, .085], 1: [.20 + belly * .4, .205 + belly, .222, .09], 0: [.21 + belly * .5, .22, .10]}[detail]
    if long < .7 and detail: r[0] += .05; r[1] += .045
    put('j', [(0, 0, q) for q in z], r, flat=.78)
    # arms: down, in the pockets, or folded before the chest
    sx, _, sz = SHOULDER; way = dict(down=[(.275, .01, 1.15), (.285, .075, .93)], pockets=[(.315, -.05, 1.15), (.20, .10, 1.00)], front=[(.285, .05, 1.17), (.10, .22, 1.20)])[arms]
    for s, f in ((-1, 'L'), (1, 'R')):
        p = [(s * (sx - .05), 0, sz + .035), (s * (sx + .035), 0, sz - .07)] + [(s * a, b, c) for a, b, c in way]; r = [.060, .083, .076, .060]
        if detail == 0: p, r = [p[0], p[2], p[3]], [.08, .08, .06]
        put('j' + f, p, r, sides=k if detail else 3, caps=(False, False)); e = np.array(p[-1]); d = unit(e - np.array(p[-2]))
        if detail: put('h' + f, [e - d * .01, e + d * .07, e + d * .155], [.052, .064, .030], sides=k, flat=1.)
    # a head with something on it. Between hat and collar nobody can make out more than a shadow
    H = 1.625; face = {2: [(0, .012, 1.47), (0, .018, 1.55), (0, .02, H), (0, .01, 1.71)], 1: [(0, .012, 1.47), (0, .018, 1.60), (0, .01, 1.71)], 0: [(0, 0, 1.47), (0, 0, 1.72)]}[detail]
    put('o', face, {2: [.06, .088, .100, .080], 1: [.07, .102, .08], 0: [.08, .09]}[detail], 'plastic', tint=SKIN)
    cap = lambda flag, path, r, sheet='weave', **w: put(flag, path, r, sheet, **w)
    if hat == 'beanie':
        cap('h', {2: [(0, -.004, 1.625), (0, -.006, 1.665), (0, -.01, 1.72), (0, -.015, 1.785), (0, -.018, 1.815)], 1: [(0, 0, 1.63), (0, -.01, 1.73), (0, -.015, 1.81)], 0: [(0, 0, 1.63), (0, 0, 1.82)]}[detail], {2: [.113, .119, .113, .070, .01], 1: [.117, .112, .02], 0: [.12, .04]}[detail])
        if detail == 2: cap('o', [(0, -.02, 1.80), (0, -.02, 1.845), (0, -.02, 1.89)], [.018, .050, .015], tint=(.8, .76, .68))
    elif hat == 'hood':
        cap('j', {2: [(0, -.05, 1.42), (0, -.035, 1.55), (0, -.022, 1.66), (0, -.03, 1.76), (0, -.05, 1.80)], 1: [(0, -.05, 1.42), (0, -.03, 1.62), (0, -.03, 1.79)], 0: [(0, -.03, 1.45), (0, -.03, 1.8)]}[detail], {2: [.125, .135, .132, .085, .01], 1: [.13, .135, .03], 0: [.14, .08]}[detail])
        if detail: m.turned(S @ at(0, .085, 1.60, rx=-82), [(.108, -.02), (.118, .01), (.098, .03)], 'weave', 6 + detail, flag='h')   # fur around it
        if detail == 2: m.turned(S @ at(0, .088, 1.60, rx=-82), [(.097, .004), (0, .0)], 'plastic', 7, flag='o', tint=(.02, .018, .018))
    elif hat == 'helmet':
        cap('h', {2: [(0, -.01, 1.57), (0, -.012, 1.66), (0, -.012, 1.74), (0, -.012, 1.80), (0, -.012, 1.822)], 1: [(0, -.01, 1.58), (0, -.01, 1.72), (0, -.01, 1.82)], 0: [(0, 0, 1.6), (0, 0, 1.82)]}[detail], {2: [.126, .134, .118, .068, .01], 1: [.13, .128, .03], 0: [.13, .07]}[detail], 'plastic')
        if detail: m.box(S @ at(0, .088, 1.635), (.185, .075, .085), 'plastic', edge=.02 if detail == 2 else 0, flag='o', tint=(.02, .022, .03))
    elif hat == 'flaps':
        cap('h', {2: [(0, 0, 1.60), (0, 0, 1.66), (0, -.005, 1.75), (0, -.008, 1.80)], 1: [(0, 0, 1.60), (0, 0, 1.72), (0, 0, 1.80)], 0: [(0, 0, 1.6), (0, 0, 1.8)]}[detail], {2: [.117, .125, .110, .06], 1: [.12, .12, .05], 0: [.13, .09]}[detail])
        if detail:
            m.box(S @ at(0, .112, 1.70), (.19, .05, .085), 'weave', edge=0, flag='o', tint=(.20, .14, .09))
            for s in (-1, 1): m.box(S @ at(s * .112, .012, 1.575, ry=90 + s * 6), (.15, .11, .03), 'weave', edge=0, flag='o', tint=(.20, .14, .09))
    elif hat == 'cloth':  # a scarf around the head, tied under the chin
        cap('h', {2: [(0, 0, 1.49), (0, -.008, 1.56), (0, -.016, 1.66), (0, -.02, 1.74), (0, -.025, 1.765)], 1: [(0, 0, 1.49), (0, -.014, 1.64), (0, -.02, 1.76)], 0: [(0, 0, 1.5), (0, 0, 1.76)]}[detail], {2: [.07, .108, .118, .075, .01], 1: [.08, .120, .03], 0: [.1, .09]}[detail])
        if detail: m.turned(S @ at(0, .088, 1.625, rx=-88), [(.066, .012), (0, .022)], 'plastic', 7, flag='o', tint=np.array(SKIN) * .8)
    if scarf and detail:
        put('h', [(0, .012, 1.465), (0, .018, 1.50), (0, .018, 1.56)], [.125, .142, .108], caps=(False, False))
        if detail == 2: m.box(S @ at(.055, .185, 1.33, rx=8, ry=90), (.34, .09, .028), 'weave', edge=0, flag='h')
    # what they have brought along
    e = S @ [way[1][0] + .01, way[1][1] + .05, way[1][2] - .10, 1]
    if hand == 'bell' and detail: m.turned(at(*e[:3]) @ at(rx=8), [(.066, -.13), (.055, -.03), (.030, .0), (0, .005)], 'zinc', 5 + detail, flag='oR', tint=(.95, .66, .26))
    if hand == 'spoon' and detail: a = e[:3]; m.tube([a + [0, -.05, .12], a + [0, .02, -.20]], .012, 'wood', 4, caps=(False, False), flag='oR', tint=(.85, .66, .42)); m.turned(at(*(a + [0, .03, -.25]), rx=80), [(0, -.015), (.045, -.01), (.045, .01), (0, .015)], 'wood', 6, flag='oR', tint=(.85, .66, .42))
    if hand == 'towel' and detail:
        a = S @ [-e[0], e[1], e[2], 1]; x = np.linspace(-.13, .13, 2 + detail)
        G = np.array([[(a[0] + q * (1 - .4 * (c < .1)), a[1] + .025 * math.sin(q * 30 + c * 4), a[2] + .04 - c * .46) for q in x] for c in np.linspace(0, 1, 2 + detail)]); m.net(G[::-1], 'weave', both=True, flag='oL', tint=(.76, .70, .58)); G2 = G.copy()
    return m.shade(.5, 32, dark=.05)


KINDS = [dict(hat='beanie'), dict(hat='hood', arms='pockets'), dict(hat='helmet', arms='down'), dict(hat='cloth', long=.55, arms='front'), dict(hat='flaps', scarf=True, hand='bell', belly=.02),
         dict(hat='beanie', scarf=True, tall=.70, wide=1.12), dict(hat='flaps', wide=1.10, belly=.05, arms='pockets'), dict(hat='beanie', hand='towel', scarf=True), ]

if __name__ == '__main__':
    begin(5); done = []
    for d in (2, 1, 0):
        for i, o in enumerate(KINDS): seed(60 + i); done.append(body(f'body{i}', d, **o))
    write('crowd', done, sys.argv[1]); [print(d, [m.count for m in done[j * 8:j * 8 + 8]]) for j, d in enumerate((2, 1, 0))]
    if len(sys.argv) > 2:
        C = [(.25, .05, .04), (.05, .10, .17), (.45, .30, .08), (.20, .18, .16), (.05, .13, .09), (.55, .22, .05), (.10, .10, .12), (.42, .38, .30)]
        for m in done:
            i = int(m.name[4])
            for r in m.rows:
                c = r['flag'][0]; r['tint'] = r['tint'] * dict(j=C[i], t=(.05, .06, .09), h=C[(i * 3 + 2) % 8], o=(1, 1, 1))[c]
        preview([(m, at((i % 8) * .85 - 3, -(i // 8) * 1.8, 0, rz=(i * 37 % 50) - 25)) for i, m in enumerate(done)][::1], sys.argv[2], cam=(0, 5.2, 2.9), to=(0, -.9, .75), lens=68, size=(1000, 560), samples=10, sun=(300, 16))
