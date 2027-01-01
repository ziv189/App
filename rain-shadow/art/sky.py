# The picture all the way round: a real evening sky, the range beside the Great Sand Dunes and fog in the valley.
#
#   python art/sky.py <scratch folder> <folder for the game> [step ...]
#
# Steps: get (fetch), air (the sky), far and land (the mountains, in Blender), fog (march.c), join. Each leaves its result in the scratch
# folder, so one can be done again alone. Angles: `turn` is degrees to the right of the sun, `up` is degrees over the horizon.
#
# The game gets sky_base.json, small and exact: the light that things get from every side. And sky.webp, which says how much
# brighter or darker than that the fine picture is. So a smooth evening sky has no steps, and clouds and ridges are sharp.

import json, math, os, subprocess, sys
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)

SUN_AT, SUN_UP = 254, 1.9      # compass degrees and degrees up
WIDE, LOW, HIGH = 8192, -8, 40 # the fine picture: pixels all the way round, from and to how many degrees up
TALL = int(round((HIGH - LOW) * WIDE / 360))
MOST = 4                       # the fine picture is at most 2^4 times brighter or darker than the base
BEND = 1.7                     # small differences get more of the 256 steps than large ones
DIM = .53                      # a phone exposes for the bright sky: things get so much of its light (src/view/real/light.js)

scratch, out = sys.argv[1], sys.argv[2]; steps = sys.argv[3:] or ['get', 'air', 'far', 'land', 'fog', 'join']
os.makedirs(scratch, exist_ok=True)
at = lambda name: os.path.join(scratch, name)
PHOTO = 'glasshouse_sunset'    # polyhaven.com, by Greg Zaal and Jarod Guest, free for any use (CC0)

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def grid(wide=WIDE, low=LOW, high=HIGH):
    """The two angles of every pixel of a picture of the sky."""
    tall = int(round((high - low) * wide / 360))
    turn = (np.arange(wide) + .5) / wide * 360 - 180; up = high - (np.arange(tall) + .5) / tall * (high - low)
    return np.meshgrid(turn.astype(np.float32), up.astype(np.float32))

def look(a, turn, up, low=LOW, high=HIGH):
    """Reads a picture of the sky at these angles."""
    h, w = a.shape[:2]; a = np.concatenate([a[:, -2:], a, a[:, :2]], 1)
    x = ((turn + 180) % 360) / 360 * w - .5 + 2; y = (high - up) / (high - low) * h - .5
    return cv2.remap(a, x.astype(np.float32), y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

def soft(a, x, y):
    """Blurred by so many pixels, across the edge at the back."""
    p = int(x * 3) + 1; b = cv2.GaussianBlur(np.concatenate([a[:, -p:], a, a[:, :p]], 1), (0, 0), sigmaX=x, sigmaY=y); return b[:, p:-p]

def broad(a, x, y):
    """The same for wide blurs: on a picture an eighth as large."""
    h, w = a.shape[:2]; b = cv2.resize(a, (w // 8, h // 8), interpolation=cv2.INTER_AREA); b = soft(b, x / 8, y / 8); b = cv2.resize(b, (w, h), interpolation=cv2.INTER_LINEAR); return b if b.ndim == 3 else b[..., None]

# ---------------------------------------------------------------------------------------------------------------- fetch
def get():
    f = at(PHOTO + '.hdr')
    if not os.path.exists(f): subprocess.run(['curl', '-sf', '-o', f, f'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/8k/{PHOTO}_8k.hdr'], check=True)

# ------------------------------------------------------------------------------------------------------------------ air
def air():
    """A photo of clouds lit from below, turned to our sun, with the low clear strip of a real last light under it."""
    a = cv2.imread(at(PHOTO + '.hdr'), cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
    bright = 222                                # degrees from the left edge of the photo to where its light comes from
    turn, up = grid(WIDE, LOW, 90); az = (turn + bright + 90) % 360 - 90
    # Its hills go: the lowest degrees of the clouds are stretched down to the horizon.
    e = np.where(up < 14, 4.2 + (np.maximum(up, 0) / 14) ** 1.25 * 9.8, up)
    read = lambda x: look(a, x - 180, e, -90, 90)
    s = read(az)
    # There stands a house in the photo, opposite the sun. Clouds from 99 degrees further on cover it, as bright as the sky around it.
    wave = np.sin(up / 3.4); k = smooth(-22 + 5 * wave, -7 + 5 * wave, az) * (1 - smooth(78 + 9 * wave, 112 + 9 * wave, az)) * (1 - smooth(31, 46, up)); other = read(az + 99)
    good = ((az < -2) | (az > 68) | (up > 31)).astype(np.float32)[..., None]; level = broad(s * good, 620, 70) / (broad(good, 620, 70) + 1e-5)
    s = s * (1 - k[..., None]) + other * level / (broad(other, 620, 70) + 1e-4) * k[..., None]
    np.save(at('air.npy'), s.astype(np.float32)); show('air', s)

# ----------------------------------------------------------------------------------------------------------------- land
# The real view from Gardner, Colorado: over the Huerfano valley to the Sangre de Cristo range, and behind it lie the Great
# Sand Dunes. At compass 254 the sun goes down in the dip of Mosca Pass, with Blanca Peak to the left of it and the
# Crestones to the right. Only the height is not true: everything lies 250 m lower, because our valley does.
EARTH = 6371000 * 1.15                          # the air bends light a little around the earth
HERE_AT = (37.80, -105.15)
SINK = 250
EYE, FLOOR = 2185, 1900                         # the top of the kicker and the valley floor, meters over the sea

def heights():
    """Real heights from free elevation tiles: a fine net for the range and a coarse one for what lies behind it."""
    f = at('heights.npz')
    if not os.path.exists(f):
        from concurrent.futures import ThreadPoolExecutor
        nets = {}
        for z, la0, la1, lo0, lo1 in [(12, 37.25, 38.35, -106.05, -104.85), (9, 36.0, 39.8, -109.2, -103.2)]:
            x0, y0 = tile(la1, lo0, z); x1, y1 = tile(la0, lo1, z); xs, ys = range(int(x0), int(x1) + 1), range(int(y0), int(y1) + 1)
            def one(t):
                g = at(f'tile_{z}_{t[0]}_{t[1]}.png')
                if not os.path.exists(g): subprocess.run(['curl', '-sf', '--retry', '3', '-o', g, f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{t[0]}/{t[1]}.png'], check=True)
                b = cv2.imread(g).astype(np.float64); return b[..., 2] * 256 + b[..., 1] + b[..., 0] / 256 - 32768
            T = [(x, y) for y in ys for x in xs]
            with ThreadPoolExecutor(8) as p: R = list(p.map(one, T))
            a = np.zeros((len(ys) * 256, len(xs) * 256), np.float32)
            for (x, y), r in zip(T, R): a[(y - ys[0]) * 256:][:256, (x - xs[0]) * 256:][:, :256] = r
            bad = a < 500                       # a few holes in the data
            if bad.any(): a[bad] = cv2.medianBlur(a, 5)[bad]; a[a < 500] = np.median(a)
            nets[f'h{z}'] = a; nets[f'o{z}'] = np.array([xs[0], ys[0]])
        np.savez(f, **nets)
    return dict(np.load(f))

def tile(lat, lon, z): n = 2.0 ** z; return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n

def height(d, turn, far):
    """How high the ground is, so many degrees to the right of the sun and so many meters away. The earth curves down."""
    az = np.radians(turn + SUN_AT); lat = HERE_AT[0] + np.degrees(far * np.cos(az) / 6371000); lon = HERE_AT[1] + np.degrees(far * np.sin(az) / (6371000 * math.cos(math.radians(HERE_AT[0]))))
    def net(z):
        x, y = tile(lat, lon, z); a, o = d[f'h{z}'], d[f'o{z}']; x = (x - o[0]) * 256 - .5; y = (y - o[1]) * 256 - .5
        v = cv2.remap(a, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        return v, np.clip(np.minimum(np.minimum(x, a.shape[1] - x), np.minimum(y, a.shape[0] - y)) / 64, 0, 1)
    b, _ = net(9); a, k = net(12); h = b * (1 - k) + a * k - SINK
    k = smooth(4100, 11000, far); return FLOOR * (1 - k) + h * k - far * far / (2 * EARTH)

def mesh(name, v, f, bpy):
    m = bpy.data.meshes.new(name); m.vertices.add(len(v)); m.vertices.foreach_set('co', v.astype(np.float32).ravel())
    m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel().astype(np.int32)); m.polygons.add(len(f))
    m.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); m.polygons.foreach_set('loop_total', np.full(len(f), 4, np.int32)); m.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o

def polar(d, wide, rings, start=2200, end=170000):
    """A net around the eye: fine where it is near. Returns turn, far, height and the angle up of every point."""
    turn = ((np.arange(wide) + .5) / wide * 360 - 180).astype(np.float32); far = np.geomspace(start, end, rings).astype(np.float32); T, F = np.meshgrid(turn, far)
    h = height(d, T, F).astype(np.float32); return T, F, h, np.degrees(np.arctan2(h - EYE, F)).astype(np.float32)

LAND_LOW, LAND_HIGH = -4, 5.5
def far():
    """How far away the mountains are, in every direction, or 1e9 where there is only sky. Two rows for each pixel."""
    T, F, h, up = polar(heights(), WIDE, 2600); top = np.maximum.accumulate(up, 0); f = F[:, 0]
    tall = int((LAND_HIGH - LAND_LOW) * WIDE / 360) * 2; rows = LAND_HIGH - (np.arange(tall) + .5) / tall * (LAND_HIGH - LAND_LOW); gone = np.full((tall, WIDE), 1e9, np.float32)
    for i in range(WIDE): k = np.searchsorted(top[:, i], rows); ok = k < len(f); gone[ok, i] = f[k[ok]]
    np.save(at('gone.npy'), gone); l = np.log(gone / 2000) / 4.5; cv2.imwrite(at('gone.png'), (np.where(gone > 1e8, 1, np.clip(l, 0, .9)) * 255).astype(np.uint8)[::2, ::4])

def land():
    """The mountains as Blender sees them in this light."""
    import bpy, mathutils
    d = heights(); low, high = LAND_LOW, LAND_HIGH; tall = int((high - low) * WIDE / 360)
    T, F, h, up = polar(d, WIDE, 2000); far, turn = F[:, 0].copy(), T[0].copy(); del T, F
    # Only what can be seen from here is worth its triangles. The rest, much coarser, throws shadows.
    top = np.maximum.accumulate(up, 0); seen = up[1:] >= top[:-1] - .04; del top, up; seen = cv2.dilate(seen.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0; seen[far[1:] < 3500] = False
    r, t = np.nonzero(seen[:-1] | seen[1:]); del seen; r = r.astype(np.int32); t = t.astype(np.int32); n = (t + 1) % WIDE
    used, index = np.unique(np.stack([r * WIDE + t, r * WIDE + n, (r + 1) * WIDE + n, (r + 1) * WIDE + t], -1), return_inverse=True); index = index.reshape(-1, 4).astype(np.int32); del r, t, n
    a = np.radians(turn[used % WIDE]); f = far[used // WIDE]; h = h.ravel()[used]; v = np.stack([f * np.sin(a), f * np.cos(a), h - EYE], -1) / 1000   # kilometers: x to the right of the sun, y toward it
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = 20; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 2
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'
    o = mesh('range', v, index, bpy); print('range:', len(index), 'squares', flush=True)
    sea = o.data.attributes.new('sea', 'FLOAT', 'POINT'); sea.data.foreach_set('value', (h + f * f / (2 * EARTH) + SINK).astype(np.float32))   # meters over the real sea
    del v, index, used, a, f, h
    T, F, h, _ = polar(d, 1024, 500); a = np.radians(T); i = np.arange(499)[:, None] * 1024 + np.arange(1024)[None, :]; j = np.arange(499)[:, None] * 1024 + (np.arange(1024)[None, :] + 1) % 1024
    back = mesh('back', np.stack([F * np.sin(a), F * np.cos(a), h - EYE - 45], -1).reshape(-1, 3) / 1000, np.stack([i, j, j + 1024, i + 1024], -1).reshape(-1, 4), bpy); back.visible_camera = back.visible_diffuse = back.visible_glossy = False; del d, T, F, h
    o.data.materials.append(cover(bpy)); back.data.materials.append(bpy.data.materials.new('back'))
    # The sky of this picture lights them, and the sun from behind.
    a = np.load(at('air.npy')); e = np.zeros((512, 1024, 3), np.float32); t2, u2 = np.meshgrid((np.arange(1024) + .5) / 1024 * 360 - 180, 90 - (np.arange(512) + .5) / 512 * 180)
    e[:] = look(soft(a, 6, 6), t2, u2, LOW, 90); e[u2 < 0] = (.3, .32, .5); cv2.imwrite(at('env.hdr'), e[..., ::-1])
    wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; n = wo.node_tree; x = n.nodes.new('ShaderNodeTexEnvironment'); x.image = bpy.data.images.load(at('env.hdr')); m = n.nodes.new('ShaderNodeMapping'); g = n.nodes.new('ShaderNodeTexCoord')
    m.inputs['Rotation'].default_value = (0, 0, math.radians(-90)); n.links.new(g.outputs['Generated'], m.inputs['Vector']); n.links.new(m.outputs[0], x.inputs[0]); n.links.new(x.outputs[0], n.nodes['Background'].inputs[0])
    sd = bpy.data.lights.new('sun', 'SUN'); so = bpy.data.objects.new('sun', sd); sc.collection.objects.link(so); sd.energy = 10.5; sd.color = (1, .229, .021); sd.angle = math.radians(.6)
    u = math.radians(SUN_UP); so.rotation_euler = mathutils.Vector((0, -math.cos(u), -math.sin(u))).to_track_quat('-Z', 'Y').to_euler()
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cd.type = 'PANO'; cd.panorama_type = 'EQUIRECTANGULAR'; cd.clip_end = 1000; cd.clip_start = .01
    cd.latitude_min, cd.latitude_max, cd.longitude_min, cd.longitude_max = math.radians(low), math.radians(high), -math.pi, math.pi; cam.rotation_euler = (math.radians(90), 0, 0)
    sc.render.resolution_x, sc.render.resolution_y = WIDE, tall; s = sc.render.image_settings; s.file_format = 'PNG'; s.color_mode = 'RGBA'; s.color_depth = '16'; sc.view_settings.exposure = -1
    sc.render.filepath = at('land.png'); bpy.ops.render.render(write_still=True)

def cover(bpy):
    """Snow where it holds, rock where it is too steep, and dark forest below the tree line."""
    m = bpy.data.materials.new('cover'); m.use_nodes = True; t = m.node_tree; n = t.nodes
    b = n['Principled BSDF']; b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = .1
    def link(a, b): t.links.new(a, b)
    def math_(op, a, b=None, c=None):
        x = n.new('ShaderNodeMath'); x.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: link(v, x.inputs[i])
        return x.outputs[0]
    def noise(scale, detail=6, rough=.6):
        x = n.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough; link(pos.outputs['Position'], x.inputs['Vector']); return x.outputs[0]
    def step(a, b, v):
        x = n.new('ShaderNodeMapRange'); x.interpolation_type = 'SMOOTHSTEP'; x.inputs['From Min'].default_value = a; x.inputs['From Max'].default_value = b; link(v, x.inputs['Value']); return x.outputs[0]
    pos = n.new('ShaderNodeNewGeometry'); sea = n.new('ShaderNodeAttribute'); sea.attribute_name = 'sea'; sea = sea.outputs['Fac']; z = n.new('ShaderNodeSeparateXYZ'); link(pos.outputs['Normal'], z.inputs[0]); flat = z.outputs['Z']
    fine, broad = noise(9), noise(1.6, 4)
    line = math_('ADD', sea, math_('MULTIPLY', math_('SUBTRACT', broad, .5), 900))              # the tree line wanders
    trees = math_('MULTIPLY', math_('SUBTRACT', 1, step(3380, 3620, line)), step(.36, .5, math_('ADD', broad, math_('MULTIPLY', fine, .35))))
    patch = math_('MAXIMUM', step(2250, 2450, sea), step(.47, .53, noise(.9, 5)))                  # on the plain it stands in patches
    trees = math_('MULTIPLY', trees, patch)
    rock = math_('SUBTRACT', 1, step(.74, .86, math_('ADD', flat, math_('MULTIPLY', math_('SUBTRACT', fine, .5), .22))))
    def mix(k, a, b):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; link(k, x.inputs['Factor'])
        for i, v in ((6, a), (7, b)):
            if isinstance(v, tuple): x.inputs[i].default_value = (*v, 1)
            else: link(v, x.inputs[i])
        return x.outputs[2]
    col = mix(rock, (.82, .85, .9), (.07, .065, .07)); col = mix(math_('MULTIPLY', trees, .93), col, (.022, .027, .026)); link(col, b.inputs['Base Color'])
    bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .5; bump.inputs['Distance'].default_value = .03; link(fine, bump.inputs['Height']); link(bump.outputs[0], b.inputs['Normal']); return m

# ------------------------------------------------------------------------------------------------------------------ fog
FOG_LOW, FOG_HIGH = -12, 6
TOP = 1962                                      # the fog ends here, meters over the sea. In the game that is 298 m below the doorstep

def noise_cube(n=128, slope=1.15, seed=5):
    """Soft noise that repeats in all directions, 0 to 1."""
    f = np.fft.fftfreq(n) * n; k = np.sqrt(f[:, None, None] ** 2 + f[None, :, None] ** 2 + np.fft.rfftfreq(n)[None, None, :] ** 2 * n * n); k[0, 0, 0] = 1
    a = np.fft.irfftn(np.fft.rfftn(np.random.default_rng(seed).normal(size=(n, n, n))) * k ** -slope * (k < n * .42), s=(n, n, n)); a = (a - a.mean()) / a.std()
    return np.clip(.5 + a * .19, 0, 1).astype(np.float32)

def fog(wide=WIDE // 2):
    """The fog all the way round: red, green, blue, and how much of what lies behind gets through."""
    tall = int((FOG_HIGH - FOG_LOW) * wide / 360); out = walk((np.arange(wide) + .5) / wide * 360 - 180, FOG_HIGH - (np.arange(tall) + .5) / tall * (FOG_HIGH - FOG_LOW))
    np.save(at('fog.npy'), out); print('fog:', out.shape, 'brightest', out[..., 0].max().round(2)); show('fog', out[..., :3], .6, False)

def walk(turn, up, threads=2):
    """Lets march.c look in these directions."""
    import ctypes as C
    turn, up = np.float32(turn), np.float32(up); wide, tall = len(turn), len(up)
    so = at('march.so'); src = os.path.join(HERE, 'march.c')
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src): subprocess.run(['cc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', so, src, '-lpthread', '-lm'], check=True)
    F = C.POINTER(C.c_float); lib = C.CDLL(so); ptr = lambda a: a.ctypes.data_as(F)
    class Net(C.Structure): _fields_ = [('g', F), ('nx', C.c_int), ('ny', C.c_int), ('x0', C.c_float), ('y0', C.c_float), ('step', C.c_float)]
    class Work(C.Structure): _fields_ = [('ground', Net), ('line', Net), ('soft', F), ('n', C.c_int), ('eye', C.c_float), ('sun_up', C.c_float), ('top', C.c_float), ('lumps', C.c_float), ('rise', C.c_float), ('thick', C.c_float),
        ('sun', C.c_float * 3), ('sky', C.c_float * 3), ('low', C.c_float * 3), ('wide', C.c_int), ('tall', C.c_int), ('turn', F), ('up', F), ('out', F), ('stop', F), ('next', C.c_int), ('lock', C.c_byte * 128)]
    d = heights(); step, x0, y0 = 80, -60000, -60000; x, y = np.meshgrid(np.arange(x0, 90000, step), np.arange(y0, 60000, step)); far = np.hypot(x, y) + 1
    g = height(d, np.degrees(np.arctan2(y, x)), far).astype(np.float32); line = np.empty_like(g); lib.shadow_line.argtypes = [F, C.c_int, C.c_int, C.c_float, C.c_float, F]
    lib.shadow_line(ptr(g), g.shape[1], g.shape[0], step, math.tan(math.radians(SUN_UP)), ptr(line)); round_ = (far * far / (2 * EARTH)).astype(np.float32); g += round_; line += round_
    T, U = np.meshgrid(turn, up); stop = look(np.minimum(np.load(at('gone.npy')), 1e6), T, U, LAND_LOW, LAND_HIGH); stop = np.where(U < LAND_LOW + .1, (EYE - FLOOR) / np.sin(np.radians(np.maximum(-U, .1))), stop); stop = np.where(U > LAND_HIGH - .05, 1e6, stop).astype(np.float32)
    soft_ = noise_cube(); out = np.zeros((tall, wide, 4), np.float32); w = Work(); net = lambda a: Net(ptr(a), a.shape[1], a.shape[0], x0, y0, step)
    w.ground, w.line, w.soft, w.n = net(g), net(line), ptr(soft_), 128; w.eye, w.sun_up, w.top, w.lumps, w.rise, w.thick = EYE, math.radians(SUN_UP), TOP, 42, 170, 42
    w.sun[:] = (4.4, 1.12, .17); w.sky[:] = (.17, .24, .44); w.low[:] = (.17, .09, .06); w.wide, w.tall, w.turn, w.up, w.out, w.stop = wide, tall, ptr(turn), ptr(up), ptr(out), ptr(stop)
    lib.march.argtypes = [C.POINTER(Work), C.c_int]; lib.march(C.byref(w), threads); return out

# ----------------------------------------------------------------------------------------------------------------- join
def gain(turn, up):
    """The video has more light in the low sky around the sun, and less overhead, than the evening of the photo."""
    near = np.exp(-(turn / 70) ** 2)
    return .54 * (.76 + .18 * smooth(62, 34, up) + (.16 + .62 * near) * smooth(36, 17, up))

def between(x, *spots):
    """Colors at a few heights, and smoothly from one to the next."""
    from scipy.interpolate import PchipInterpolator
    k = [q[0] for q in spots]; return PchipInterpolator(k, [q[1] for q in spots])(np.clip(x, k[0], k[-1])).astype(np.float32)

def clear(turn, up):
    """The strip without clouds over the horizon, as the video has it: yellow beside the sun, then nearly white, then blue.
    Away from the sun it is pink and lilac."""
    sunny = between(up, (-2, (3.6, .85, .20)), (.8, (4.2, 1.08, .24)), (2.2, (5.0, 1.8, .33)), (3.8, (5.7, 3.0, .62)), (5.6, (5.4, 4.1, 1.7)), (8, (4.3, 4.4, 3.5)), (11, (2.9, 3.4, 3.9)), (15, (1.7, 2.3, 3.4)), (22, (1.0, 1.5, 2.6)), (30, (.8, 1.2, 2.2)))
    other = between(up, (-2, (.95, .60, .62)), (1, (1.15, .74, .72)), (4, (1.0, .76, .86)), (8, (.72, .72, 1.02)), (16, (.50, .68, 1.2)), (30, (.42, .62, 1.2)))
    k = np.exp(-np.abs(turn / 46) ** 1.7)[..., None]; return sunny * k + other * (1 - k)

def join():
    a = np.load(at('air.npy')); turn, up = grid(WIDE, LOW, 90); tint = np.array([.90, 1.0, 1.06], np.float32)
    # The clouds of the photo are softer than those of the video: darker where they are thick, pinker where the sun gets under them.
    calm = broad(a, 210, 110); more = (1.18 + .95 * smooth(2, 9, up) * (1 - smooth(20, 44, up)) * (.55 + .45 * np.exp(-(turn / 95) ** 2)))[..., None].astype(np.float32)
    a = calm * np.clip(a / (calm + 1e-4), .05, 8) ** more; del calm, more
    grey = a @ np.array([.25, .6, .15], np.float32); warm = (.24 * smooth(.85, 1.5, a[..., 0] / (a[..., 2] + 1e-4)) * (1 - smooth(18, 40, up)))[..., None].astype(np.float32); a = grey[..., None] * (a / (grey[..., None] + 1e-4)) ** (1 + warm); del warm, grey
    a *= tint; a *= gain(turn, up)[..., None].astype(np.float32); n = int((90 - 24) * WIDE / 360)      # below row n lies the strip that needs work
    t, u, low = turn[n:], up[n:], a[n:]; near = np.exp(-(t / 60) ** 2)
    detail = low / (broad(low, 90, 24) + 1e-4); edge = 1.6 + 3.0 * near + 1.1 * (detail[..., 1] - 1); k = (1 - smooth(edge, edge + 2.6 + 2.2 * near, u))[..., None]
    a[n:] = low * (1 - k) + clear(t, u) * np.clip(detail, .5, 1.6) ** .5 * k
    # Thin haze around the sun makes it as large as a phone sees it.
    off = np.hypot(t, u - SUN_UP)[..., None]; halo = np.array([1, .66, .24]) * 95 * np.exp(-off / .62) + np.array([1, .42, .10]) * 9 * np.exp(-off / 2.6); a[n:] += halo
    # Mountains, with the air in front of them: the further away, the more they look like the sky behind them.
    L = cv2.imread(at('land.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535; cover = L[..., 3]; light = L[..., 2::-1] * 2
    gone = np.load(at('gone.npy')); gone = np.minimum(gone[::2], gone[1::2]); gone = np.where(gone > 1e8, cv2.erode(gone, np.ones((5, 5))), gone).clip(0, 2e5)
    i = int((90 - LAND_HIGH) * WIDE / 360); part = a[i:i + len(L)]; t, u = turn[i:i + len(L)], up[i:i + len(L)]
    k = np.exp(-np.abs(t / 34) ** 1.6)[..., None]; veil = np.array([1.15, .52, .32]) * k + np.array([.38, .44, .70]) * (1 - k); thin = np.exp(-gone / 320000)[..., None] ** np.array([.8, 1.0, 1.3])
    part[:] = part * (1 - cover[..., None]) + cover[..., None] * (halo[i - n:][:len(L)] * .07 + light / np.maximum(cover, .02)[..., None] * (cover > .02)[..., None] * thin + veil * (1 - thin))
    # And the fog in front of everything.
    f = np.load(at('fog.npy')); i = int((90 - FOG_HIGH) * WIDE / 360); F = look(f, turn[i:], up[i:], FOG_LOW, FOG_HIGH); a[i:] = a[i:] * F[..., 3:] + F[..., :3]
    np.save(at('join.npy'), a[:, ::4].astype(np.float32)); i, j = int((90 - 26) * WIDE / 360), WIDE // 2; show('near', a[i:, j - 800:j + 800], half=False); save(a, turn, up, f)

def save(a, turn, up, f):
    from export import save_numbers, save_picture
    ground = [v * DIM for v in (.95, .70, 1.02)]  # snow below, some of it in the sun and most of it in the blue: lights things from below
    # small and exact, the way three.js reads it: from below to above, and turned so that u is the angle from east to south
    v = (np.arange(256) + .5) / 256 * 180 - 90; u = (np.arange(512) + .5) / 512 * 360 - 180
    blur = soft(a, 8, 8); U, V = np.meshgrid((u + 90 - SUN_AT + 180) % 360 - 180, v)
    b = look(blur, U, V, LOW, 90); k = smooth(-7, -9.5, V)[..., None]; b = b * (1 - k) + look(soft(f, 6, 3), U, V, FOG_LOW, FOG_HIGH)[..., :3] * k   # the fog goes on below
    save_numbers('sky_base', b * DIM, out, {'ground': ground})
    c = np.radians(V); w = np.maximum(np.sin(c), 0) * np.cos(c) * (math.pi / 256) * (2 * math.pi / 512)
    print('SKY', (b * DIM * w[..., None]).sum((0, 1)).round(3), 'light on level ground, for src/view/real/light.js')
    t2, u2 = turn[-TALL:], up[-TALL:]; fine = a[-TALL:]
    b2 = np.float32(np.float16(b * DIM)) / DIM; near = look(b2[::-1], (t2 + SUN_AT - 90 + 180) % 360 - 180, u2, -90, 90)
    r = np.log2(np.maximum(fine, 1e-5) / np.maximum(near, 1e-5)) / MOST; r *= smooth(HIGH, HIGH - 6, u2)[..., None]
    save_picture('sky', .5 + .5 * np.sign(r) * np.abs(np.clip(r, -1, 1)) ** (1 / BEND), out, quality=88)
    show('sky', a)

def show(name, a, gain=.42, half=True):
    """As the game would show it (grade.py), to look at."""
    from grade import grade
    if half: a = cv2.resize(a, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    cv2.imwrite(at(name + '.png'), (grade(a * gain) * 255).astype(np.uint8)[..., ::-1])

for s in steps: globals()[s]()
