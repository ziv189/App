# From Blender into the game. The page the game lives on only takes pictures and JSON, so a model is one JSON file with its
# numbers packed tightly inside, and its pictures lie beside it as WebP. src/view/real/model.js is the other half.
#
#   from export import save_model, save_picture
#   save_model('hut', [obj, ...], folder)      every object with its modifiers applied, one part for each material
#   save_picture('wood_color', array, folder)  rows from top to bottom, 0 to 1, as they should be seen (sRGB) or as plain numbers
#
# Blender's x, y, z becomes x, z, -y in the game: z up there, y up here. Meters stay meters.

import base64, json, os
import numpy as np
import bpy


def _parts(objects):
    """For each material: corners (place, normal, tangent, two sets of uv, color) and triangles."""
    deps = bpy.context.evaluated_depsgraph_get()
    parts = {}
    for o in objects:
        ev = o.evaluated_get(deps)
        m = ev.to_mesh()
        if not m.polygons:
            continue
        m.calc_loop_triangles()
        tris = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('loops', tris)
        mat = np.empty(len(m.loop_triangles), np.int32); m.loop_triangles.foreach_get('material_index', mat)
        vi = np.empty(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', vi)
        co = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        M = np.array(ev.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]
        no = np.array([c.vector for c in m.corner_normals], np.float32).reshape(-1, 3)
        N = np.linalg.inv(M[:3, :3]).T; no = no @ N.T; no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-12
        uvs = []
        for k in range(2):
            if k < len(m.uv_layers):
                uv = np.empty(len(m.loops) * 2, np.float32); m.uv_layers[k].uv.foreach_get('vector', uv); uvs.append(uv.reshape(-1, 2))
            else:
                uvs.append(None)
        col = None
        if m.color_attributes:
            a = m.color_attributes.active_color or m.color_attributes[0]
            c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4)
            col = c if a.domain == 'CORNER' else c[vi]
        flip = np.linalg.det(M[:3, :3]) < 0
        tris = tris.reshape(-1, 3)
        if flip: tris = tris[:, ::-1]
        names = [s.material.name if s.material else 'none' for s in ev.material_slots] or ['none']
        for k, name in enumerate(names):
            t = tris[mat == k]
            if not len(t):
                continue
            used = t.ravel()
            row = [co[vi[used]][:, [0, 2, 1]] * [1, 1, -1], no[used][:, [0, 2, 1]] * [1, 1, -1]]
            row += [u[used] if u is not None else None for u in uvs] + [col[used] if col is not None else None]
            parts.setdefault(name, []).append(row)
        ev.to_mesh_clear()
    return parts


def _pack(list_, kind):
    return base64.b64encode(np.ascontiguousarray(list_).astype(kind).tobytes()).decode()


def save_model(name, objects, folder, extra=None):
    """Writes <folder>/<name>.json and says how much is in it."""
    out = {'parts': []}
    if extra: out['extra'] = extra
    total = 0
    for mat, rows in _parts(objects).items():
        cols = [None if any(r[i] is None for r in rows) else np.concatenate([r[i] for r in rows]) for i in range(5)]
        p, n, uv, uv2, col = cols
        lo, hi = p.min(0), p.max(0); size = float(max((hi - lo).max(), 1e-6))
        q = np.round((p - lo) / size * 65535).astype(np.uint16)
        nn = np.round(n * 127).astype(np.int8)
        keys = [q, nn]
        uvr = None
        if uv is not None:
            a, b = uv.min(0), uv.max(0); s = float(max((b - a).max(), 1e-6)); uvr = [float(a[0]), float(a[1]), s]
            keys.append(np.round((uv - a) / s * 65535).astype(np.uint16))
        if uv2 is not None: keys.append(np.round(np.clip(uv2, 0, 1) * 65535).astype(np.uint16))
        if col is not None: keys.append(np.round(np.clip(col, 0, 1) * 255).astype(np.uint8))
        # Corners that are the same in every way are one.
        flat = np.concatenate([k.astype(np.int32) for k in keys], 1)
        _, first, back = np.unique(flat, axis=0, return_index=True, return_inverse=True)
        order = np.argsort(first); rank = np.empty(len(order), np.int64); rank[order] = np.arange(len(order))
        keep = first[order]; index = rank[back.ravel()]
        part = {'material': mat, 'corners': int(len(keep)), 'faces': int(len(index) // 3), 'low': lo.tolist(), 'size': size,
                'place': _pack(q[keep], '<u2'), 'normal': _pack(nn[keep], 'i1'), 'index': _pack(index, '<u4' if len(keep) > 65535 else '<u2')}
        k = 2
        if uv is not None: part['uv'] = _pack(keys[k][keep], '<u2'); part['uvRange'] = uvr; k += 1
        if uv2 is not None: part['uv2'] = _pack(keys[k][keep], '<u2'); k += 1
        if col is not None: part['color'] = _pack(keys[k][keep], 'u1')
        out['parts'].append(part); total += part['faces']
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name + '.json')
    json.dump(out, open(path, 'w'), separators=(',', ':'))
    print(f"{name}: {total} triangles in {len(out['parts'])} materials, {os.path.getsize(path) // 1024} kB")
    return out


def save_picture(name, a, folder, quality=88, lossless=False):
    """An array of rows x columns x 1, 3 or 4, from 0 to 1."""
    from PIL import Image
    a = np.asarray(a)
    if a.ndim == 2: a = a[..., None]
    if a.shape[2] == 1: a = np.repeat(a, 3, 2)
    im = Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB')
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name + '.webp')
    im.save(path, quality=quality, lossless=lossless, method=5, exact=True)
    print(f'{name}: {im.width} by {im.height}, {os.path.getsize(path) // 1024} kB')


def save_numbers(name, a, folder, extra=None):
    """Any list of numbers as half floats, for what needs more than 256 steps: light, heights."""
    a = np.asarray(a)
    path = os.path.join(folder, name + '.json')
    json.dump({'shape': list(a.shape), 'half': _pack(a, '<f2'), **(extra or {})}, open(path, 'w'), separators=(',', ':'))
    print(f'{name}: {a.shape}, {os.path.getsize(path) // 1024} kB')
