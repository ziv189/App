# Lists of numbers as few bytes. In a model, neighbors in a list are neighbors in space. So each number is written as how far
# it is from the one before, which is mostly a small number, and small numbers pack well. All lists of a file go into one zip
# (deflate), and that as text into the JSON file. src/view/real/files.js undoes it, exactly.
#
#   python art/tight.py public/real/*.json     packs files that were written the old way, every list as plain text

import base64, json, os, sys, zlib
import numpy as np

KINDS = {'u1': np.uint8, 'i1': np.int8, 'u2': np.uint16, 'u4': np.uint32}


class Numbers:
    """A list of whole numbers that is still to be packed. `step`: so many of them belong together, like the three of a place."""
    def __init__(self, a, kind, step=1):
        a = np.ascontiguousarray(a)
        if kind == 'f2': a, kind = a.astype('<f2').view('<u2'), 'u2'
        self.a, self.kind, self.step = a.astype(KINDS[kind]).ravel(), kind, step


def _bytes(u):
    """First all the lowest bytes, then all the next ones."""
    b = u.astype('<u%d' % u.itemsize).view(np.uint8).reshape(-1, u.itemsize)
    return b.T.tobytes()


def _ways(n):
    """The ways to write a list: as it is, as steps from the one before, and for triangles as steps back from the newest corner."""
    u = n.a.view('u%d' % n.a.itemsize); bits = u.itemsize * 8
    yield 0, _bytes(u)
    for step in sorted({1, n.step}):
        d = u.copy(); d[step:] -= u[:-step]
        s = d.view('i%d' % u.itemsize); yield step, _bytes(((s << 1) ^ (s >> (bits - 1))).view(u.dtype))
    i = n.a.astype(np.int64)
    if n.kind in ('u2', 'u4') and len(i) % 3 == 0 and len(i) > 30:
        new = np.concatenate([[0], np.maximum.accumulate(i)[:-1] + 1])
        if (new >= i).all(): yield -1, _bytes((new - i).astype(u.dtype))


def _zip(b): return zlib.compress(b, 9)


def tight(out, path):
    """Writes the file. Everything in `out` is JSON already, apart from the Numbers in it."""
    all_, at = [], 0

    def walk(v):
        nonlocal at
        if isinstance(v, dict): return {k: walk(x) for k, x in v.items()}
        if isinstance(v, (list, tuple)): return [walk(x) for x in v]
        if not isinstance(v, Numbers): return v
        how, b = min(_ways(v), key=lambda w: len(_zip(w[1])))
        all_.append(b); start, at = at, at + len(b)
        return {'#': [v.kind, start, len(v.a), how]}
    d = walk(out)
    d['zip'] = base64.b64encode(_zip(b''.join(all_))).decode()
    json.dump(d, open(path, 'w'), separators=(',', ':'))
    print(f'{os.path.basename(path)}: {at // 1024} kB of numbers in {os.path.getsize(path) // 1024} kB')


def loose(path):
    """What was written, with every list as an array again."""
    d = json.load(open(path)); b = zlib.decompress(base64.b64decode(d.pop('zip', '') or base64.b64encode(zlib.compress(b''))))

    def walk(v):
        if isinstance(v, list): return [walk(x) for x in v]
        if not isinstance(v, dict): return v
        if '#' not in v: return {k: walk(x) for k, x in v.items()}
        kind, start, many, how = v['#']; size = KINDS[kind]().itemsize
        u = np.frombuffer(b, np.uint8, many * size, start).reshape(size, -1).T.copy().view('<u%d' % size).ravel()
        if how == -1:
            out, new = np.empty(many, np.int64), 0
            for k, s in enumerate(u.tolist()):
                out[k] = new - s
                if s == 0: new += 1
            return out.astype(KINDS[kind])
        if how > 0:
            u = (u >> 1) ^ (np.zeros_like(u) - (u & 1))
            for k in range(how): u[k::how] = np.cumsum(u[k::how], dtype=u.dtype)
        return u.view(KINDS[kind])
    return walk(d)


OLD = {  # what the lists in the older files hold, and how many numbers belong together
    'place': ('u2', 3), 'normal': ('i1', 3), 'uv': ('u2', 2), 'uv2': ('u2', 2), 'color': ('u1', 4), 'half': ('u2', 1),
    'hold': ('u1', 4), 'share': ('u1', 4), 'part': ('u4', 1), 'around': ('u2', 4), 'point': ('u2', 1), 'side': ('u2', 2), 'index': ('u2', 3),
    'full': ('u2', 1), 'near': ('u4', 2), 'parents': ('u4', 4), 'air': ('u4', 2),
}


def again(path):
    d = json.load(open(path)); before = os.path.getsize(path)
    if 'zip' in d: return print(os.path.basename(path), 'is packed already')
    shape = d.get('shape')

    def walk(v, key, near):
        if isinstance(v, dict): return {k: walk(x, k, v) for k, x in v.items()}
        if isinstance(v, list): return [walk(x, key, near) for x in v]
        if not isinstance(v, str) or key not in OLD: return v
        kind, step = OLD[key]; b = base64.b64decode(v)
        if key == 'half': step = shape[-1]
        if key == 'index' and near.get('corners', 0) > 65535: kind = 'u4'
        return Numbers(np.frombuffer(b, KINDS[kind]), kind, step)
    tight(walk(d, '', {}), path); print('   it was', before // 1024, 'kB')


if __name__ == '__main__':
    for p in sys.argv[1:]: again(p)
