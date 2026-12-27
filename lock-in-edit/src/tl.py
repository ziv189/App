"""The beat map. One source of truth for picture AND sound."""
FPS = 30; BPM = 150; BEAT = 12; BAR = 48; SR = 48000
def bar(b, beat=0.): return int(round(b * BAR + beat * BEAT))      # -> frame
def sec(b, beat=0.): return (b * 4 + beat) * 60. / BPM             # -> seconds
# sections (bars)
HOOK, CROWD, CHAINS, WALL, POCKET, STOLEN, TURN, CRACK, DROP1, BREAK, DROP2, END, TITLE, STOP = 0, 2, 4, 5, 7, 9, 12, 13, 14, 22, 25, 31, 32, 35
TOTAL = bar(STOP)                                                   # 1680 frames = 56 s

# drop drums, 16 steps per bar (step = 3 frames)
KICK1 = [[0, 3, 10], [0, 3, 6, 10, 11], [0, 3, 10], [0, 3, 6, 10, 13], [0, 3, 10], [0, 3, 6, 10, 11], [0, 3, 6, 10], [0, 2, 4, 6]]
KICK2 = [[0, 3, 6, 10], [0, 3, 6, 10, 14], [0, 3, 6, 9, 12, 14], [0, 3, 6, 9, 12, 14], [0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15]]
SNARE = 8
def drop_hits():
    """(frame, weight, kind)"""
    h = []
    for i, k in enumerate(KICK1):
        for s in k: h.append((bar(DROP1 + i) + s * 3, 1. if s == 0 else .6, 'k'))
        if i < 7: h.append((bar(DROP1 + i) + SNARE * 3, .9, 's'))
    for i, k in enumerate(KICK2):
        for s in k: h.append((bar(DROP2 + i) + s * 3, 1. if s == 0 else .55, 'k'))
        if i < 4: h.append((bar(DROP2 + i) + SNARE * 3, .9, 's'))
    return sorted(h)

# swipes: life being flicked away, faster and faster (frames)
SWIPES = [bar(9, 0), bar(9, 2), bar(10, 0), bar(10, 1), bar(10, 2), bar(10, 3), bar(11, 0), bar(11, .5), bar(11, 1), bar(11, 1.5)] + [bar(11, 2) + 3 * i for i in range(4)] + [bar(11, 3) + 2 * i for i in range(6)]

# circle montage cuts: half notes -> beats -> 8ths -> 16ths -> single frames
def circle_cuts():
    c = [bar(25, 0), bar(25, 2), bar(26, 0), bar(26, 2)]
    c += [bar(27, b) for b in range(4)] + [bar(28, b) for b in range(4)]
    c += [bar(29) + 6 * i for i in range(8)] + [bar(30) + 3 * i for i in range(8)] + [bar(30, 2) + 2 * i for i in range(6)] + [bar(30, 3) + i for i in range(12)]
    return c
LETTERS = [bar(TITLE) + 3 * i for i in range(6)]; SLAM = bar(TITLE, 2)

# voice: (clip key, start seconds)
VO = [('already', 0.10), ('just', 1.80), ('wrong', 2.48), ('plato', 4.82), ('chained', 6.60), ('shadows', 8.10), ('life', 9.90), ('now', 11.74), ('pocket', 12.36),
      ('short', 14.50), ('stolen', 16.02), ('swipe', 17.26), ('so', 19.44), ('turn', 20.06), ('nomore', 21.08), ('become', 35.46), ('lockinto', 36.42), ('choose', 50.05), ('lockin', 51.22)]
