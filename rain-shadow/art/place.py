# Brings the place from the game (tools/place.mjs) into Blender. Game (x, y up, z south) becomes Blender (x, -z, y).
import json, math, os
import numpy as np
import bpy

def read(folder):
    p = json.load(open(os.path.join(folder, 'place.json')))
    for k in ('ground', 'bare', 'wide', 'mountain'):
        g = p[k]; g['y'] = np.fromfile(os.path.join(folder, g['file']), np.float32).reshape(g['rows'], g['cols'])
    return p

def grid(name, g, skip=1, hole=None, smooth=True):
    """A net of heights as a mesh. `hole` (x0, x1, z0, z1) is left out, because something finer lies there."""
    y = g['y'][::skip, ::skip]; rows, cols = y.shape; s = g['step'] * skip
    x = g['x0'] + np.arange(cols) * s; z = g['z0'] + np.arange(rows) * s
    X, Z = np.meshgrid(x, z); v = np.stack([X, -Z, y], -1).reshape(-1, 3).astype(np.float32)
    i = np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)[None, :]
    if hole is not None:
        cx, cz = X[:-1, :-1] + s / 2, Z[:-1, :-1] + s / 2
        i = i[~((cx > hole[0]) & (cx < hole[1]) & (cz > hole[2]) & (cz < hole[3]))]
    i = i.reshape(-1); f = np.stack([i, i + cols, i + cols + 1, i + 1], -1)
    m = bpy.data.meshes.new(name); m.vertices.add(len(v)); m.vertices.foreach_set('co', v.ravel())
    m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel().astype(np.int32))
    m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); m.polygons.foreach_set('loop_total', np.full(len(f), 4, np.int32))
    if smooth: m.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    m.update(); m.validate()
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o

def scatter(name, mesh, spots):
    """The same mesh at many places: rows of x, y, z (game), turn in radians, size. One object with instances on points."""
    for n, (x, y, z, turn, size) in enumerate(spots):
        o = bpy.data.objects.new(f'{name}{n}', mesh); o.location = (x, -z, y); o.rotation_euler = (0, 0, turn); o.scale = (size,) * 3 if np.isscalar(size) else size
        bpy.context.scene.collection.objects.link(o)

def sun(azimuth, elevation):
    """Compass degrees and degrees up, as an arrow to the sun in Blender. North is +y there."""
    a, e = math.radians(azimuth), math.radians(elevation)
    return (math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))
