# The parts that every rail and box in the game is put together from at run time (src/view/things/rails.js): the feet that
# stand in the snow, the plates under a pipe, the trestles of a log. Lengths and bends come from the simulation.
#
#   python art/things_rails.py <folder for the game> [picture to look at]

import sys
import numpy as np
from things_kit import *

BLACK2 = (.020, .022, .026)


def foot(name, brace):
    """Across the rail lies a square tube in the snow, and the leg stands on a plate that is bolted to it."""
    m = Model(name); steel = dict(sheet='paint', tint=BLACK2, wear=.30)
    m.box(at(0, 0, .012), (.96, .055, .055), 'paint', edge=.006, cuts=4, tint=BLACK2, wear=.34)
    for s in (-1, 1):
        m.box(at(s * .482, 0, .012), (.006, .07, .07), 'paint', edge=.002, tint=BLACK2, wear=.38)
        if brace: m.beam((s * .30, 0, .035), (s * .026, 0, .27), .042, .008, 'paint', up=(0, 1, 0), edge=.002, tint=BLACK2, wear=.28)
    m.box(at(0, 0, .046), (.17, .17, .012), 'paint', edge=.003, tint=BLACK2, wear=.33)
    for x in (-.06, .06):
        for y in (-.06, .06): m.bolt((x, y, .052), (0, 0, 1), .011, tint=(.55, .5, .46), washer=False)
    m.turned(at(0, 0, .050), [(.042, 0), (.036, .010), (.029, .016)], 'paint', 10, tint=(.05, .045, .04), wear=.5)  # the weld
    m.snow(deep=.05, step=.014, faces=420, above=.03, least=.008, hang=.25)
    m.drift(.06, .46, .075, way=(.94, .34), rings=4, n=12)
    return m.shade(.35, 64)


def saddle():
    """Two plates that hold the pipe on its leg. They run along the rail, below it: its underside is z = 0."""
    m = Model('saddle')
    for s in (-1, 1):
        shape = outline([(-.085, .0), (.085, .0), (.020, -.085), (-.020, -.085)])
        m.sweep(shape, [(s * .030 - .003, 0, 0), (s * .030 + .003, 0, 0)], 'paint', up=(0, 0, 1), tint=BLACK2, wear=.27)
    m.turned(at(0, 0, -.006, rx=180), [(.045, 0), (.031, .018)], 'paint', 10, tint=(.05, .045, .04), wear=.55)
    return m.shade(.25, 48, ground=False)


def trestle():
    """Two short logs crossed like an X carry a big one. Its belly lies at z = 1, the game stretches it."""
    m = Model('trestle')
    for s in (-1, 1):
        a, b = np.array([s * .42, .05 * s, -.12]), np.array([-s * .20, .05 * s, 1.16]); k = np.linspace(0, 1, 6); p = a + (b - a) * k[:, None] + np.random.default_rng(3 + s).normal(0, .008, (6, 3))
        m.tube(p, .062, 'bark', 9, scale=1 + .08 * np.sin(k * 9 + s), caps=(False, True))
    m.turned(at(0, 0, .80, rx=90), [(.0, -.17), (.012, -.17), (.012, .17), (0, .17)], 'zinc', 8, tint=(.6, .5, .42))
    return m.shade(.5, 64)


if __name__ == '__main__':
    begin(11); models = [foot('foot', True), foot('footlow', False), saddle(), trestle()]
    write('things_rails', models, sys.argv[1])
    if len(sys.argv) > 2:
        t = Model('t'); t.tube([(0, 0, .05), (0, 0, .42)], .024, 'paint', 10, tint=BLACK2, wear=.28); t.tube([(0, -1, .485), (0, 1, .485)], .032, 'slide', 14, tint=(.011, .012, .015), wear=.34, v0=0)
        preview([models[0], t, (models[2], at(0, 0, .452)), (models[1], at(1.5, 0, 0)), (models[3], at(3, 0, 0) @ np.diag([1, 1, .5, 1]))], sys.argv[2], cam=(.5, -2.1, .75), to=(.9, 0, .22), lens=55, size=(760, 420), samples=16, sun=(254, 14))
