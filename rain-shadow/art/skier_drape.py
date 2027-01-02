# The small folds. The clothes already hang on the body (skier_pull.py), but on a net too wide for a wrinkle. Here they are
# cut finer and given to Blender's cloth, which lets them settle for a moment, with a stiff shell fabric and its own weight.
import time
import numpy as np
import bpy
import skier_body as body, skier_cut as cut, skier_fit as fit

to_blender = lambda p: p[..., [0, 2, 1]] * [1, -1, 1]
to_game = lambda p: p[..., [0, 2, 1]] * [1, 1, -1]

def thing(name, p, faces):
    m = bpy.data.meshes.new(name); m.from_pydata(to_blender(p).tolist(), [], [list(map(int, f)) for f in faces]); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o

def read(o):
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); out = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', out)
    f = [tuple(q.vertices) for q in m.polygons]; e.to_mesh_clear(); return to_game(out.reshape(-1, 3).astype(float)), f

def one_skin(p, faces, size=.008, soft=4):
    """The bars of the body melted into one smooth shape."""
    o = thing('bars', p, faces); r = o.modifiers.new('one', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = size; r.use_smooth_shade = True; s = o.modifiers.new('soft', 'SMOOTH'); s.factor = .5; s.iterations = soft
    out = read(o); bpy.data.objects.remove(o); return out

def dressed(b, goal, pants, faces, edges):
    """Body and finished pants as one closed shape, for the jacket: nothing can slip in at the open waist then. `edges`: the
    points round the waist and round both hems, each in order. All three are closed, or Blender takes the pants for hollow."""
    p, f = body.Body(b).mesh(goal); n = len(p); f = f + [[int(i) + n for i in q] for q in faces]; n2 = n + len(pants)
    for j, e in enumerate(edges): f += [[int(e[k]) + n, int(e[k - 1]) + n, n2 + j] for k in range(len(e))]
    return one_skin(np.concatenate([p, pants, np.array([pants[e].mean(0) for e in edges])]), f, .007, 2)

class Near:
    """Asks quickly how far points are outside of a closed shape: the nearest corner, and which way is out there."""
    def __init__(self, p, faces):
        from scipy.spatial import cKDTree
        t = np.array([q[:3] for q in faces] + [[q[0], q[2], q[3]] for q in faces if len(q) > 3]); n = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        for k in range(3): np.add.at(n, t[:, k], f)
        self.p, self.n, self.tree = p, n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12), cKDTree(p)

    def lift(self, x, gap, reach=.08):
        """How far every point has to be moved to be `gap` outside."""
        far, i = self.tree.query(x, distance_upper_bound=reach); on = far < reach; i = np.where(on, i, 0); out = ((x - self.p[i]) * self.n[i]).sum(1); return self.n[i] * (np.maximum(0, gap - out) * on)[:, None]

def drape(b, net, p, goal, pin, cut_, pictures=10, quality=5, mass=.0006, tension=25., compress=None, bending=.05, friction=3., gap=.002, air=2., soft_=None, solid=None, full=0.):
    """`p`: where the cloth hangs in the pose `goal`, `cut_`: the same points on a garment that lies there without any pull.
    `soft_`: points that only move a little. `solid`: what it hangs on, if that is not the bare body with boots."""
    t = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, pictures; sc.render.fps = 30
    skin = solid or one_skin(*body.Body(b, 0., low=True, full=full).mesh(goal)); lifted = above(p, skin, .003, .06, net=net); p = np.where((pin > .99)[:, None], p, lifted)
    s = thing('body', *skin); s.modifiers.new('push', 'COLLISION'); k = s.collision; k.thickness_outer = gap; k.cloth_friction = friction; k.damping = .2
    o = thing('cloth', p, net['faces']); g = o.vertex_groups.new(name='pin'); g.add(np.flatnonzero(pin > .99).tolist(), 1., 'REPLACE')
    if soft_ is not None: g.add([int(i) for i in soft_], .3, 'REPLACE')
    o.shape_key_add(name='lies'); r = o.shape_key_add(name='cut'); r.data.foreach_set('co', to_blender(cut_).astype(np.float32).ravel())
    c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = quality; s.mass = mass; s.air_damping = air; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.rest_shape_key = r; r.value = 0
    s.tension_stiffness = tension; s.compression_stiffness = compress or tension; s.shear_stiffness = tension * .3; s.bending_model = 'ANGULAR'; s.bending_stiffness = bending
    s.tension_damping = s.compression_damping = s.shear_damping = 5; s.bending_damping = .5
    k = c.collision_settings; k.collision_quality = 2; k.distance_min = gap; k.use_self_collision = False
    for f in range(1, pictures + 1): sc.frame_set(f)
    out = read(o)[0]; print(f'  Blender: {len(net["faces"])} squares, {time.time() - t:.0f} s', flush=True); return out

def soft(net, p, still, rounds, pull=.5):
    """Takes the corners off what was only cut in half."""
    a, _ = fit.near(net); a = fit.diags(1 / np.asarray(a.sum(1)).ravel()) @ a
    for _ in range(rounds):
        for k in (pull, -pull * 1.04): p = p + k * (a @ p - p) * (~still)[:, None]
    return p

def above(p, under, gap=.005, reach=.07, rounds=3, net=None):
    """Lifts points out of the garment `under` them, (points, squares), until they lie a little outside of it. With `net` the
    neighbors come along, so no dent is left. Past an open edge of that garment there is nothing to be lifted out of."""
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(under[0].tolist(), [list(map(int, f)) for f in under[1]]); p = p.copy(); edge = fit.rim(dict(faces=np.asarray([list(f)[:4] for f in under[1]]), n=len(under[0])))[np.asarray([list(f)[:4] for f in under[1]])].any(1)
    if net is not None: a, _ = fit.near(net); a = fit.diags(1 / np.asarray(a.sum(1)).ravel()) @ a
    for _ in range(rounds):
        move = np.zeros_like(p)
        for i, q in enumerate(p):
            at, n, which, far = tree.find_nearest(q, reach)
            if at is None: continue
            n = np.array(n); out = float((q - np.array(at)) @ n)
            if edge[which] and abs(out) < .8 * far and far > .002: continue
            if out < gap and (out > 0 or far < reach * .9): move[i] = n * (gap - out)
        if net is not None:
            m = move.copy()
            for _ in range(3): m = .5 * m + .5 * (a @ m)
            l = np.linalg.norm(move, axis=1, keepdims=True); move = np.where(l > np.linalg.norm(m, axis=1, keepdims=True), move, m)
        p += move
    return p

def tuck(net, p, over, deep=.018, reach=.12):
    """Cloth that lies well under another garment `over` it, (points, squares), goes in a little, so it can't come through
    when the two move. Nobody sees it there."""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    import skier_bake as bake
    tree = BVHTree.FromPolygons(over[0].tolist(), [list(map(int, f)) for f in over[1]]); n = bake.normals(net, p); k = np.array([tree.ray_cast(Vector(q + 1e-4 * m), Vector(m), reach)[0] is not None for q, m in zip(p, n)], float); a, _ = fit.near(net)
    a = fit.diags(1 / np.asarray(a.sum(1)).ravel()) @ a; soft_ = k
    for _ in range(2): soft_ = .5 * soft_ + .5 * (a @ soft_)
    well = k
    for _ in range(3): well = np.minimum(well, a @ well)
    return p - n * (deep * soft_)[:, None], well      # the second says what lies well under it, away from its edge
