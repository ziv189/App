# The net of Pour's kicker, the loose snow at its foot, and the blocks that lie on it.
#
#   python art/snow_lumps.py <work folder> <folder for the game> [preview.png]        after art/snow_kicker.py
#
# Twelve broken pieces of snow are cut out of a ball with flat planes, like snow breaks. Then some of them are let go over
# the foot of every wall, and Blender works out how they fall, push each other and come to rest (rigid bodies). Small
# crumbs are only laid down where such a slope is flat enough to hold them.

import json, math, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh
from mathutils import Vector, Matrix, Quaternion, noise as mnoise
from mathutils.bvhtree import BVHTree
from scipy import ndimage as nd
from export import save_model
from snow import smooth

work, out = sys.argv[1], sys.argv[2]
shape = json.load(open(f'{work}/kicker_shape.json')); G = shape['ground']; LIP = shape['lip']
ground = np.fromfile(f'{work}/kicker_ground.f32', np.float32).reshape(G['lines'], G['cols'])
walls = [dict(zip(('name', 'side', 'flat', 'h', 'r0', 'c0'), w)) for w in np.load(f'{work}/kicker_walls.npy', allow_pickle=True)]
CELL, LONG, TALL = 0.0092, 2048, 1024
TO_SUN = np.array([-0.9607, 0.0332, 0.2755])

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
# Here x is the way down the run (the game's -x), y is to the right (the game's -z) and z is up. A skier sees the same either way,
# so at the end x is turned around and every triangle with it.


def height(s, t):
    return nd.map_coordinates(ground, [(np.asarray(t) - G['t0']) / G['step'], (np.asarray(s) - G['s0']) / G['step']], order=1, mode='nearest')


def mesh(name, v, f, uv=None, material='snow', smooth_=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in v], [], [tuple(int(i) for i in q) for q in f]); m.update()
    if uv is not None:
        layer = m.uv_layers.new(name='uv'); vi = np.empty(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', vi); layer.uv.foreach_set('vector', np.asarray(uv, np.float32)[vi].ravel())
    if smooth_: m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool))
    mat = bpy.data.materials.get(material) or bpy.data.materials.new(material); m.materials.append(mat)
    o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o


def quads(H, W, side=-1):
    """The squares of a net, seen from outside. On the right side of the run everything is the other way round."""
    i = (np.arange(H - 1)[:, None] * W + np.arange(W - 1)[None, :]).ravel(); q = np.stack([i, i + 1, i + W + 1, i + W], -1); return q[:, ::-1] if side > 0 else q


def outward(flat, side):
    """Which way an even wall faces."""
    n = np.cross(np.gradient(flat, axis=1), np.gradient(flat, axis=0)); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    # Away from the middle of the kicker. The face beside the lip looks back up the run.
    want = np.where(np.abs(n[..., 0:1]) > 0.75, -np.sign(n[..., 0:1]), np.sign(n[..., 1:2]) * side)
    return n * want


# ------------------------------------------------------------------------------------------------------------- the walls

NET = 5
made = []; feet = []
for w in walls:
    flat, h, side = w['flat'], w['h'], w['side']; n = outward(flat, side); H, W = h.shape
    ri = np.unique(np.concatenate([np.arange(0, H, NET), [H - 1]])); ci = np.unique(np.concatenate([np.arange(0, W, NET), [W - 1]]))
    soft = nd.gaussian_filter(h, 1.2)
    P = (flat + n * soft[..., None])[np.ix_(ri, ci)]; uv = np.stack(np.meshgrid((w['c0'] + ci + 0.5) / LONG, (w['r0'] + ri + 0.5) / TALL), -1).reshape(-1, 2)
    # Over the edge and a hand along the top, where it dives into the snow you ski on.
    up = np.array([0, 0, 1.0]); inn = -n[-1][ci] * [1, 1, 0]; inn /= np.linalg.norm(inn, axis=-1, keepdims=True) + 1e-9
    r = np.random.default_rng(7 + side); rough = nd.gaussian_filter1d(r.standard_normal(len(ci)), 1.3) * 0.006
    edge = flat[-1][ci]; cap = [edge + inn * 0.012 + up * (0.006 + rough[:, None]), edge + inn * 0.055 + up * (0.004 + 0.5 * rough[:, None]), edge + inn * 0.13 - up * 0.02]
    P = np.concatenate([P.reshape(-1, 3)] + cap); rows_ = len(ri) + 3; cols = len(ci)
    uv = np.concatenate([uv] + [np.stack([(w['c0'] + ci + 0.5) / LONG, np.full(cols, (w['r0'] + H - 0.5) / TALL)], -1)] * 3)
    o = mesh(f"{w['name']}{side}", P, quads(rows_, cols, side), uv, 'wall')
    # Which way the wall faces without its marks. The picture knows those, and nothing may be counted twice.
    even = np.concatenate([n[np.ix_(ri, ci)].reshape(-1, 3), (n[-1][ci] + up * 0.6), (n[-1][ci] * 0.3 + up), np.tile(up, (cols, 1))]); even /= np.linalg.norm(even, axis=-1, keepdims=True)
    c = o.data.color_attributes.new('even', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.concatenate([np.stack([-even[:, 0], even[:, 2], -even[:, 1]], -1) * 0.5 + 0.5, np.ones((len(even), 1))], -1).astype(np.float32).ravel())
    keep = o.modifiers.new('fewer', 'DECIMATE'); keep.ratio = 0.16
    made.append(o); feet.append((flat[0], n[0], side, w['name']))

# ------------------------------------------------------------------------------------- loose snow that came down the walls

slopes = []
for (foot, n, side, name), w in zip(feet, walls):
    step = 6; foot = foot[::step]; n = n[::step] * [1, 1, 0]; n = nd.gaussian_filter1d(n, 2.0, axis=0, mode='nearest'); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    u = np.arange(len(foot)) * CELL * step; r = np.random.default_rng(11 + side + len(foot))
    def drift(size, seed): a = nd.gaussian_filter1d(np.random.default_rng(seed).standard_normal(len(u)), size / (CELL * step) * 0.35); return a / a.std()
    tall = np.linalg.norm(w['flat'][-1] - w['flat'][0], axis=-1)[::step]
    high = np.clip(0.13 + 0.05 * drift(1.3, 1 + side) + 0.05 * drift(0.45, 4 + side), 0.03, 0.34) * smooth(tall, 0.5, 2.0); wide = high / 0.62 + 0.07
    if name == 'deck': high = high * (1 - smooth(u, 12.5, 16.5)); wide = high / 0.62 + 0.07
    K = 11; a = np.linspace(0, 1, K); P = np.zeros((K, len(u), 3))
    lump = nd.gaussian_filter(r.standard_normal((K, len(u))), (0.7, 0.8)); lump /= lump.std()
    for k in range(K):
        d = -0.02 + (1 - a[k]) * wide * (1 + 0.10 * drift(0.3, 20 + side))
        q = foot + n * d[:, None]; g = height(q[:, 0], q[:, 1]); P[k, :, 0:2] = q[:, 0:2]
        P[k, :, 2] = g + high * a[k] ** 1.25 + 0.016 * lump[k] * smooth(high, 0.03, 0.12) * (0.25 + np.sin(a[k] * math.pi)) - 0.035 * (1 - smooth(a[k], 0, 0.22)) - 0.02 * (high < 0.04)
    o = mesh(f'slope{name}{side}', P.reshape(-1, 3), quads(K, len(u), side), None, 'slope'); o.modifiers.new('fewer', 'DECIMATE').ratio = 0.5; slopes.append(o)

# ------------------------------------------------------------------------------------------------------- broken pieces

def piece(seed, flatness, cuts, detail, faces):
    """A ball cut by random planes, a little rough, 1 meter large, made of about so many triangles."""
    r = np.random.default_rng(seed); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.25)
    for _ in range(cuts):
        way = Vector(r.normal(size=3)).normalized(); d = r.uniform(0.30, 0.47)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=way * d, plane_no=way, clear_outer=True)
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
    m = bpy.data.meshes.new(f'p{seed}'); bm.to_mesh(m); bm.free(); o = bpy.data.objects.new(f'p{seed}', m); sc.collection.objects.link(o)
    o.scale = (1, r.uniform(0.7, 1), flatness)
    b = o.modifiers.new('round', 'BEVEL'); b.width = 0.05; b.segments = 2; b.limit_method = 'ANGLE'
    rm = o.modifiers.new('even', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.035
    deps = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(deps)); M = o.matrix_basis.to_3x3(); big = 0
    for v in m2.vertices:
        p = M @ v.co; q = p * 1.0 + Vector((seed * 3.1, 0, 0))
        rough = mnoise.noise(q * 3.2) * 0.055 + mnoise.noise(q * 8) * 0.032 + mnoise.noise(q * 19) * 0.016
        p = p + p.normalized() * rough * detail; v.co = p; big = max(big, p.length)
    for v in m2.vertices: v.co = v.co / (2 * big)
    bpy.data.objects.remove(o); m2.polygons.foreach_set('use_smooth', np.ones(len(m2.polygons), bool)); m2.materials.clear()
    o = bpy.data.objects.new(f'piece{seed}', m2); sc.collection.objects.link(o); d = o.modifiers.new('fewer', 'DECIMATE'); d.ratio = min(1, faces / max(1, len(m2.polygons) * 2))
    deps = bpy.context.evaluated_depsgraph_get(); m3 = bpy.data.meshes.new_from_object(o.evaluated_get(deps)); bpy.data.objects.remove(o)
    return m3

BLOCKS, CRUMBS, LARGE = 6, 6, 0.16  # three shapes for large blocks, three for small ones, and six for crumbs
pieces = [piece(k, 0.55 + 0.4 * ((k * 0.37) % 1), 9, 1.0, 120 if k < 3 else 56) for k in range(BLOCKS)] + [piece(20 + k, 0.7 + 0.3 * ((k * 0.61) % 1), 7, 1.5, 22) for k in range(CRUMBS)]
for k, m in enumerate(pieces): m.name = f'lump{k}'; m.materials.clear(); m.materials.append(bpy.data.materials.new(f'lump{k}'))
print('pieces', [len(m.polygons) for m in pieces])

# ---------------------------------------------------------------------------------------- let them fall. Ten times as large,
# because small things are hard to work out.
BIG = 10.0; rng = np.random.default_rng(5)
bpy.ops.rigidbody.world_add(); rw = sc.rigidbody_world; rw.substeps_per_frame = 12; rw.solver_iterations = 20; sc.gravity = (0, 0, -9.81 * BIG); rw.time_scale = 1.0
coll = bpy.data.collections.new('bodies'); sc.collection.children.link(coll); rw.collection = coll
deps = bpy.context.evaluated_depsgraph_get()
solid_v, solid_f = [], []
for o in made + slopes:
    m = o.evaluated_get(deps).to_mesh(); n0 = sum(len(a) for a in solid_v); v = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', v); solid_v.append(v.reshape(-1, 3)); m.calc_loop_triangles(); f = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', f); solid_f.append(f.reshape(-1, 3) + n0)
gs, gt = np.meshgrid(np.arange(G['cols'])[::2] * G['step'] + G['s0'], np.arange(G['lines'])[::2] * G['step'] + G['t0']); gz = ground[::2, ::2]
n0 = sum(len(a) for a in solid_v); solid_v.append(np.stack([gs, gt, gz], -1).reshape(-1, 3)); q = quads(*gz.shape) + n0; solid_f.append(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
V, F = np.concatenate(solid_v), np.concatenate(solid_f); mid = np.array([LIP, 0, -79.0])
floor = mesh('floor', (V - mid) * BIG, F, None, 'floor'); tree = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(int(i) for i in f) for f in F])
def body(o, kind, shape_, mass=1.0):
    coll.objects.link(o); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.rigidbody.object_add(type=kind); b = o.rigid_body; b.collision_shape = shape_; b.use_margin = True; b.collision_margin = 0.02; b.friction = 0.95; b.restitution = 0.0; b.mass = mass; b.linear_damping = 0.25; b.angular_damping = 0.5; return b
body(floor, 'PASSIVE', 'MESH')
falling = []
for (foot, n, side, name), w in zip(feet, walls):
    tall = np.linalg.norm(w['flat'][-1] - w['flat'][0], axis=-1); n = n * [1, 1, 0]; n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    many = 62 if name == 'kicker' else 104
    # They come down in heaps, where somebody has worked, and not everywhere.
    places = []
    while len(places) < many:
        c = rng.integers(0, len(foot)); k = int(rng.integers(1, 9))
        for _ in range(k):
            i = int(np.clip(c + rng.normal(0, 0.35) / CELL, 0, len(foot) - 1))
            if tall[i] > 1.0 and not (name == 'deck' and i * CELL > 13.5): places.append(i)
    for i in places[:many]:
        size = 0.07 + 0.30 * rng.random() ** 3.2; out_ = 0.12 + size * 0.6 + abs(rng.normal(0, 0.16)); p = foot[i] + n[i] * out_; top = 0.35 + rng.random() * 0.9
        o = bpy.data.objects.new('b', pieces[int(rng.integers(0, 3)) + (0 if size > LARGE else 3)]); sc.collection.objects.link(o)
        o.location = tuple((np.array([p[0], p[1], foot[i][2] + top]) - mid) * BIG); o.rotation_mode = 'QUATERNION'; q = rng.normal(size=4); o.rotation_quaternion = tuple(q / np.linalg.norm(q)); o.scale = (size * BIG,) * 3
        body(o, 'ACTIVE', 'CONVEX_HULL', mass=max(0.2, (size * BIG) ** 3 * 0.3)); falling.append((o, size))
t = time.time(); rw.point_cache.frame_end = 150
for frame in range(1, 131): sc.frame_set(frame)
deps = bpy.context.evaluated_depsgraph_get(); lying = []
for o, size in falling:
    M = o.evaluated_get(deps).matrix_world; p = np.array(M.translation) / BIG + mid; q = M.to_quaternion()
    under = tree.ray_cast(Vector((p[0], p[1], p[2] + 1.5)), Vector((0, 0, -1)))[0]
    if under is None or abs(p[2] - under.z) > 0.45 or p[2] < under.z - size * 0.4: continue
    lying.append((int(o.data.name.replace('lump', '')), p - np.array([0, 0, 0.13 * size]), q, size))  # they press themselves into the loose snow a little
print(f'{len(falling)} blocks fell for {time.time() - t:.0f} s, {len(lying)} lie')

# The crumbs: thick at the foot of the wall and around the blocks, thinner further out.
spots = [(p[0], p[1], 0.10 + s) for _, p, _, s in lying]
for (foot, n, side, name), w in zip(feet, walls):
    tall = np.linalg.norm(w['flat'][-1] - w['flat'][0], axis=-1); n = n * [1, 1, 0]; n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    for _ in range(380 if name == 'kicker' else 640):
        i = int(rng.integers(0, len(foot)))
        if tall[i] < 0.5 or (name == 'deck' and i * CELL > 15): continue
        d = 0.06 + rng.exponential(0.20); p = foot[i] + n[i] * d; spots.append((p[0], p[1], 0))
for x, y, near in spots:
    for _ in range(3 if near else 1):
        px, py = (x + rng.normal(0, near), y + rng.normal(0, near)) if near else (x, y)
        size = 0.018 + 0.055 * rng.random() ** 2.4
        hit, nn, _, _ = tree.ray_cast(Vector((px, py, -60)), Vector((0, 0, -1)))
        if hit is None or nn.z < 0.62: continue
        q = Quaternion(nn.cross(Vector((0, 0, 1))).normalized() if nn.z < 0.999 else Vector((1, 0, 0)), -nn.angle(Vector((0, 0, 1)))) @ Quaternion((0, 0, 1), rng.random() * 6.28) @ Quaternion((1, 0, 0), rng.normal(0, 0.5))
        lying.append((BLOCKS + int(rng.integers(0, CRUMBS)), np.array(hit) + np.array(nn) * size * 0.22, q, size))

# ------------------------------------------------------------------------------------------------- into the game's own axes
def turned(o):
    """Here x runs down the hill, there it runs up it, and everything turns inside out with that. So turn the triangles too."""
    m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); m.transform(Matrix.Diagonal((-1, 1, 1, 1))); m.flip_normals(); m.name = o.name + '_'
    p = bpy.data.objects.new(o.name + '_', m); sc.collection.objects.link(p); return p
final = [turned(o) for o in made + slopes]
save_model('snow_kicker', final, out)
spread = [bpy.data.objects.new(f'l{k}', m) for k, m in enumerate(pieces)]
for o in spread: sc.collection.objects.link(o)
# Mirrored the same way: a place (s, t, up) is (-s, up, -t) in the game, a turn q is the same turn seen in the mirror.
spots = []
for kind, p, q, size in sorted(lying, key=lambda l: l[0]):
    # Blender (x, y, z) = (-s, t, up) after the mirror, and the game's axes are (x, z, -y).
    w_, x_, y_, z_ = q.w, q.x, -q.y, -q.z                      # the turn in the mirror x -> -x
    spots.append([kind, round(float(-p[0]), 3), round(float(p[2]), 3), round(float(-p[1]), 3), round(x_, 3), round(z_, 3), round(-y_, 3), round(w_, 3), round(size, 3)])
save_model('snow_lumps', spread, out, {'spots': spots, 'blocks': BLOCKS, 'large': LARGE})
print(len(spots), 'pieces lie there')

if len(sys.argv) > 3:
    for kind, p, q, size in lying:
        o = bpy.data.objects.new('see', pieces[kind]); sc.collection.objects.link(o); o.location = tuple(p); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q; o.scale = (size,) * 3
    for o, _ in falling: bpy.data.objects.remove(o)
    for o in final + spread: bpy.data.objects.remove(o)
    bpy.data.objects.remove(floor); g = mesh('g', np.stack([gs, gt, gz], -1).reshape(-1, 3), quads(*gz.shape), None, 'snow')
    m = bpy.data.materials.new('white'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.84, .855, .875, 1); b.inputs['Roughness'].default_value = .7
    for o in sc.objects:
        if o.type == 'MESH': o.data.materials.clear(); o.data.materials.append(m)
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = 24; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (0.98 / 3.14, 1.51 / 3.14, 2.78 / 3.14, 1)
    sd = bpy.data.lights.new('sun', 'SUN'); so = bpy.data.objects.new('sun', sd); sc.collection.objects.link(so); sd.energy = 10.5; sd.color = (1, 2.4 / 10.5, .22 / 10.5); sd.angle = 0.0094; so.rotation_euler = Vector((-0.9607, 0.2755, -0.0332)).to_track_quat('-Z', 'Y').to_euler()
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (LIP - 5.5, -7.2, -78.6); cam.rotation_euler = (Vector((LIP - 0.5, -3.6, -79.3)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cd.lens = 24
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = -0.9; sc.render.resolution_x, sc.render.resolution_y = 960, 600; sc.render.filepath = sys.argv[3]; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
