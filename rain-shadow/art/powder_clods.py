# Clods of snow for the spray: what a ski kicks loose, 30 to 80 triangles each, five kinds.
#
#   python art/powder_clods.py <folder of the game>          writes clods.json. Add a second folder to get a picture too
#
# Each starts as a ball that is pushed out of shape, and is then broken along a few planes, the way old snow breaks: dull
# round backs and fresh flat faces. Each is about one meter wide, the game makes them as small as they are. Colors: red is
# how much sky a spot sees, green how thin the snow is there, so the game can let the low sun shine through thin edges.
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

# how long, wide and high; how lumpy; how many planes broke it and how deep; how many triangles are left
KINDS = [((1, .86, .78), .17, 2, .66, 72), ((1, .8, .42), .16, 5, .5, 56), ((1, .62, .5), .2, 4, .55, 64), ((1, .9, .9), .25, 1, .74, 80), ((1, .7, .3), .13, 6, .46, 44)]


def clod(n, squash, lumpy, breaks, deep, faces):
    rnd = np.random.default_rng(40 + n); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    for v in bm.verts:
        p = v.co * 1.3 + Vector((n * 7.3, 2.1, 5.5)); k = 1 + lumpy * noise.fractal(p, 1, 2.1, 4) * 1.5
        v.co = Vector((v.co.x * squash[0], v.co.y * squash[1], v.co.z * squash[2])) * k
    for _ in range(breaks):
        w = Vector(rnd.normal(size=3)).normalized(); far = max(v.co.dot(w) for v in bm.verts) * (deep + .3 * rnd.random())
        cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=w * far, plane_no=w, clear_outer=True)
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); m = bpy.data.meshes.new(f'clod{n}'); bm.to_mesh(m); bm.free()
    o = bpy.data.objects.new(f'clod{n}', m); bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new('fewer', 'DECIMATE'); d.ratio = faces / len(m.polygons); d.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='fewer'); m = o.data
    co = np.array([v.co for v in m.vertices]); co -= (co.max(0) + co.min(0)) / 2; co /= np.linalg.norm(co, axis=1).max() * 2; m.vertices.foreach_set('co', co.ravel().astype(np.float32)); m.update()
    for p in m.polygons: p.use_smooth = True
    m.set_sharp_from_angle(angle=math.radians(38))
    mat = bpy.data.materials.new(f'clod{n}'); mat.use_nodes = True; mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.9, .92, .95, 1); m.materials.append(mat)
    shade(o, rnd); return o


def shade(o, rnd):
    """What each corner sees of the sky, and how thin the snow is behind it."""
    m = o.data; tree = BVHTree.FromPolygons([v.co for v in m.vertices], [p.vertices for p in m.polygons]); ways = rnd.normal(size=(96, 3)); ways /= np.linalg.norm(ways, axis=1, keepdims=True)
    a = m.color_attributes.new('seen', 'FLOAT_COLOR', 'POINT'); m.color_attributes.active_color = a; out = np.ones((len(m.vertices), 4), np.float32)
    for v in m.vertices:
        n = v.normal; up = [Vector(w) if Vector(w).dot(n) > 0 else -Vector(w) for w in ways]; free = sum(w.dot(n) for w in up if tree.ray_cast(v.co + n * .01, w)[0] is None) / sum(w.dot(n) for w in up)
        thick = np.mean([(lambda h: h[3] if h[0] is not None else 0)(tree.ray_cast(v.co - n * .01, -w)) for w in up]); out[v.index, :2] = free, math.exp(-thick * 5)
    a.data.foreach_set('color', out.ravel())


if __name__ == '__main__':
    from export import save_model
    bpy.ops.wm.read_factory_settings(use_empty=True); clods = [clod(n, *k) for n, k in enumerate(KINDS)]; print([len(o.data.polygons) for o in clods])
    save_model('clods', clods, sys.argv[1])
    if len(sys.argv) > 2:
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
        for n, o in enumerate(clods): o.location = (n * 1.15 - 2.3, 0, .35)
        bpy.ops.mesh.primitive_plane_add(size=40); bpy.context.object.data.materials.append(clods[0].data.materials[0])
        s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.data.energy = 4; s.data.color = (1, .55, .3); s.rotation_euler = (math.radians(78), 0, math.radians(130)); sc.collection.objects.link(s)
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.2, .3, .6, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1
        c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); c.location = (0, -6, 2.2); c.rotation_euler = (math.radians(73), 0, 0); c.data.lens = 40; sc.collection.objects.link(c); sc.camera = c
        sc.render.resolution_x, sc.render.resolution_y = 900, 300; sc.render.filepath = os.path.join(sys.argv[2], 'clods.png'); bpy.ops.render.render(write_still=True)
