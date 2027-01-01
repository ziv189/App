# The spruces: five of them, as models for near you and as pictures for further off.
#
#   python art/spruce_twigs.py ...                                    the needles first
#   python art/spruce.py models <folder for the game> <scratch>       spruces.json: every tree twice, fine and light
#   python art/spruce.py look <scratch> [kind ...]                    trial pictures with the real sky and sun: whole trees in a row
#   python art/spruce.py near <kind> <scratch>                        and one from 5 m away
#   python art/spruce.py pictures <kind> <scratch>                    the tree from 16 sides, once in the sky and once in the sun
#   python art/spruce.py sheet <folder for the game> <scratch>        all those pictures on two sheets
#
# For whoever bakes shadows (art/light.py): `plant_shadows(trees, material)` sets a light mesh of the right kind at every
# place of place.json. `shadow_tree(kind)` is that mesh, one meter tall, and `kind_of(x, z, tall)` says which of them stands at
# a place of the game, and whether it is seen in a mirror.

import json, math, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import spruce_grow as G

GAME = os.path.join(HERE, '..')
SIDES, PW, PH = 16, 128, 384                                  # pictures: directions, and dots for each
TALL, LOW, WIDE = 1.04, -.05, .40                             # what a picture shows, from under the snow to over the tip, and how wide, in tree heights

def strong(name):
    """How strong the light is, from the one place where that is written down: SUN or SKY in src/view/real/light.js."""
    text = open(os.path.join(GAME, 'src/view/real/light.js')).read(); return [float(v) for v in re.search(r'export const %s = \[(.*?)\]' % name, text).group(1).split(',')]

# ------------------------------------------------------------------------------------------------ which tree stands where

def dice(x, z, k):
    """A number from 0 to 1 for a place, the same here and in the game (src/view/woods.js)."""
    i, j = math.floor(x * 2) & 0xffff, math.floor(z * 2) & 0xffff; t = (i * 374761393 + j * 668265263 + k * 1274126177) & 0xffffffff
    t = ((t ^ (t >> 15)) * 2246822519) & 0xffffffff; t = ((t ^ (t >> 13)) * 3266489917) & 0xffffffff; return (t ^ (t >> 16)) / 4294967296

def kind_of(x, z, tall):
    """(number of the kind, seen in a mirror or not). Small trees carry more snow, the tall ones are old."""
    d = dice(x, z, 1); mirror = dice(x, z, 2) < .5
    if d < .035: return 4, mirror
    d = (d - .035) / .965; s = min(1, max(0, (tall - 7) / 9))
    share = [.34 + .06 * s, .08 + .40 * s, .42 - .36 * s, 0]
    for k in range(3):
        if d < share[k]: return k, mirror
        d -= share[k]
    return 3, mirror

# ---------------------------------------------------------------------------------------------------------- in Blender

def outline(scratch): return G.Outline(np.load(os.path.join(scratch, 'sheet.npz'))['cover'])

def to_mesh(s, name, light=None, size=1.):
    import bpy
    m = bpy.data.meshes.new(name); m.vertices.add(len(s.p)); m.vertices.foreach_set('co', (s.p * size).astype(np.float32).ravel()); m.loops.add(s.f.size); m.loops.foreach_set('vertex_index', s.f.ravel().astype(np.int32))
    m.polygons.add(len(s.f)); m.polygons.foreach_set('loop_start', np.arange(0, s.f.size, 3, dtype=np.int32)); m.polygons.foreach_set('loop_total', np.full(len(s.f), 3, np.int32)); m.polygons.foreach_set('use_smooth', np.ones(len(s.f), bool)); m.update()
    for layer, a in (('uv', s.uv), ('sway', s.sway)): m.uv_layers.new(name=layer).uv.foreach_set('vector', a[s.f.ravel()].astype(np.float32).ravel())
    c = np.ones((len(s.p), 4), np.float32); c[:, 3] = s.what
    if light is not None: c[:, :3] = np.stack(light, 1)
    m.color_attributes.new('light', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel()); m.normals_split_custom_set_from_vertices(s.n.astype(np.float32))
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o

def shadow_tree(kind, name=None):
    """
    A light mesh of one of the trees for whoever bakes shadows: one meter tall, foot at zero, z up. `kind` is a number from
    `kind_of` or a name. Every branch is two or four triangles cut along its needles, so nothing has to be cut out of a picture.
    Seen in a mirror it has to be flipped at the plane the sun stands in, as the game does it: see `mirror_matrix`.
    """
    import bpy
    kind = kind if isinstance(kind, str) else G.ORDER[kind]; name = name or f'shadow_{kind}'
    if name in bpy.data.meshes: return bpy.data.meshes[name]
    s = G.grow(kind, None, False, slim=1); p = s.p / s.tall; m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in p], [], [tuple(int(i) for i in f) for f in s.f]); m.update(); return m

def mirror_matrix():
    """Flips a tree at the upright plane the sun stands in, so that the light on it stays right."""
    import mathutils
    x, y = math.sin(math.radians(G.AZ)), math.cos(math.radians(G.AZ)); return mathutils.Matrix(((2 * x * x - 1, 2 * x * y, 0, 0), (2 * x * y, 2 * y * y - 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))

def plant_shadows(trees, material=None):
    """Every tree of place.json (x, y, z, height) as the game has it: its kind, its size, and seen in a mirror or not. Answers the objects."""
    import bpy, mathutils
    flip, out = mirror_matrix(), []
    for n, t in enumerate(trees):
        k, mirrored = kind_of(t[0], t[2], t[3]); m = shadow_tree(k)
        if material and not m.materials: m.materials.append(material)
        o = bpy.data.objects.new(f'tree{n}', m); o.matrix_world = mathutils.Matrix.Translation((t[0], -t[2], t[1])) @ mathutils.Matrix.Scale(t[3], 4) @ (flip if mirrored else mathutils.Matrix()); bpy.context.scene.collection.objects.link(o); out.append(o)
    return out

def models(out, scratch):
    import bpy
    from export import save_model
    bpy.ops.wm.read_factory_settings(use_empty=True); edge = outline(scratch); objects, size = [], {}
    for kind in G.ORDER:
        for fine in (True, False):
            t0 = time.time(); s = G.grow(kind, edge, fine); light = G.shade(s); name = f"{kind}{'' if fine else '_light'}"; o = to_mesh(s, name, light, 1 / s.tall)
            mat = bpy.data.materials.new(name); o.data.materials.append(mat); objects.append(o); size[name] = dict(tall=s.tall, faces=len(s.f)); print(name, len(s.f), 'triangles', len(s.p), 'corners', [round(float(np.mean(l)), 2) for l in light], f'{time.time() - t0:.1f} s')
    # And one for all of them that only throws soft shadows.
    s = G.grow('spire', None, False, slim=2); o = to_mesh(s, 'shade', None, 1 / s.tall); o.data.materials.append(bpy.data.materials.new('shade')); objects.append(o); print('shade', len(s.f), 'triangles')
    save_model('spruces', objects, out, extra=dict(order=G.ORDER, size=size))

def paint(scratch, part=None):
    """Needles, bark and snow for Cycles, from the same sheet the game uses."""
    import bpy
    m = bpy.data.materials.new('spruce'); m.use_nodes = True; t = m.node_tree; N = t.nodes; N.clear(); L = t.links.new; out = N.new('ShaderNodeOutputMaterial')
    def node(kind, **k):
        n = N.new('ShaderNode' + kind)
        for a, v in k.items(): setattr(n, a, v)
        return n
    def math_(op, a, b=None, c=None, clamp=False):
        n = node('Math', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L(v, n.inputs[i])
        return n.outputs[0]
    im = bpy.data.images.load(os.path.join(scratch, 'sheet_rgba.png')); im.alpha_mode = 'CHANNEL_PACKED'; tex = node('TexImage', image=im, interpolation='Linear'); uv = node('UVMap', uv_map='uv'); L(uv.outputs[0], tex.inputs[0])
    what = node('Attribute', attribute_name='light').outputs['Alpha']; snow = math_('GREATER_THAN', what, .75); needle = math_('LESS_THAN', what, .25)
    leaf = node('BsdfDiffuse'); L(tex.outputs[0], leaf.inputs[0]); glow = node('BsdfTranslucent'); tint = node('Mix', data_type='RGBA', blend_type='MULTIPLY'); tint.inputs['Factor'].default_value = 1; L(tex.outputs[0], tint.inputs['A']); tint.inputs['B'].default_value = (1.7, 1.5, .9, 1); L(tint.outputs['Result'], glow.inputs[0])
    both = node('MixShader'); L(math_('MULTIPLY', needle, .38), both.inputs[0]); L(leaf.outputs[0], both.inputs[1]); L(glow.outputs[0], both.inputs[2])
    part = node('SeparateXYZ'); L(uv.outputs[0], part.inputs[0]); cover = node('Mix', data_type='RGBA'); L(math_('GREATER_THAN', part.outputs[0], (G.SHEET - G.BARK) / G.SHEET), cover.inputs['Factor']); L(tex.outputs[0], cover.inputs['A']); cover.inputs['B'].default_value = (.86, .875, .89, 1)
    white = node('BsdfDiffuse'); L(cover.outputs['Result'], white.inputs[0]); deep = node('BsdfTranslucent'); deep.inputs[0].default_value = (.7, .78, .86, 1); cush = node('MixShader'); cush.inputs[0].default_value = .18; L(white.outputs[0], cush.inputs[1]); L(deep.outputs[0], cush.inputs[2])
    pick = node('MixShader'); L(snow, pick.inputs[0]); L(both.outputs[0], pick.inputs[1]); L(cush.outputs[0], pick.inputs[2])
    # Snow: the less of it there is, the thicker a spot has to be to show. Below .8 nothing is snow.
    a = tex.outputs['Alpha']; thin = math_('MULTIPLY', math_('SUBTRACT', 1, what), 5 * .55); cut = math_('MULTIPLY', math_('SUBTRACT', a, math_('ADD', thin, .05)), 8., clamp=True)
    needles = math_('MULTIPLY', math_('SUBTRACT', a, .30), 2.6, clamp=True); alpha = math_('ADD', math_('MULTIPLY', cut, snow), math_('MULTIPLY', needles, math_('SUBTRACT', 1, snow)))
    way = node('TexImage', image=bpy.data.images.load(os.path.join(scratch, 'shape.png')), interpolation='Linear'); way.image.colorspace_settings.name = 'Non-Color'; L(uv.outputs[0], way.inputs[0]); tilt = node('NormalMap', uv_map='uv'); L(way.outputs[0], tilt.inputs['Color']); tilt.inputs['Strength'].default_value = 1
    for n in (white, deep): L(tilt.outputs[0], n.inputs['Normal'])
    clear = node('BsdfTransparent'); fin = node('MixShader'); L(alpha, fin.inputs[0]); L(clear.outputs[0], fin.inputs[1]); L(pick.outputs[0], fin.inputs[2]); L(fin.outputs[0], out.inputs[0]); return m

def real_sky(scratch):
    """The sky of the game (sky_base.json), all the way round, with snow below the horizon, as a picture for Blender."""
    import base64, cv2
    d = json.load(open(os.path.join(GAME, 'public/real/sky_base.json'))); a = np.frombuffer(base64.b64decode(d['half']), np.float16).reshape(d['shape']).astype(np.float32).copy()
    if 'ground' in d: a[:len(a) // 2] = d['ground']
    path = os.path.join(scratch, 'sky.hdr'); cv2.imwrite(path, a[::-1, :, ::-1]); return path

def evening(w, h, spp, scratch, sky=True, sun=True, threads=2):
    """An empty stage in the light of the place: this very sky, this very sun, and snow that falls away to the west."""
    import bpy, mathutils
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 6; c.diffuse_bounces = 3; c.transparent_max_bounces = 32; c.transmission_bounces = 3
    sc.render.threads_mode = 'FIXED'; sc.render.threads = threads; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.view_settings.view_transform = 'Raw'; sc.render.use_persistent_data = True
    i = sc.render.image_settings; i.file_format = 'HDR'; world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True; n = world.node_tree; SUNLIGHT = strong('SUN')
    s = n.nodes.new('ShaderNodeTexEnvironment'); s.image = bpy.data.images.load(real_sky(scratch)); s.image.colorspace_settings.name = 'Linear Rec.709'; n.links.new(s.outputs[0], n.nodes['Background'].inputs[0]); n.nodes['Background'].inputs[1].default_value = 1 if sky else 0
    d = bpy.data.lights.new('sun', 'SUN'); o = bpy.data.objects.new('sun', d); sc.collection.objects.link(o); d.energy = SUNLIGHT[0]; d.color = tuple(v / SUNLIGHT[0] for v in SUNLIGHT); d.angle = math.radians(.53); o.rotation_euler = mathutils.Vector([-v for v in G.SUN]).to_track_quat('-Z', 'Y').to_euler(); o.hide_render = not sun
    bpy.ops.mesh.primitive_circle_add(radius=45, vertices=64, fill_type='NGON', location=(0, 0, 0)); g = bpy.context.object; g.name = 'snow'; fall = math.radians(9); a = math.radians(G.AZ); g.rotation_mode = 'QUATERNION'; g.rotation_quaternion = mathutils.Quaternion((math.cos(a), -math.sin(a), 0), -fall)
    m = bpy.data.materials.new('snow'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.86, .875, .89, 1); b.inputs['Roughness'].default_value = .8; b.inputs['Specular IOR Level'].default_value = .2; g.data.materials.append(m); return sc, o, n.nodes['Background'], g

def seen(x):
    """Light to picture with the film of the game (art/grade.py)."""
    from grade import grade
    return grade(x * .42)

def develop(sc, scratch, out, name):
    """Render, put it through the film and keep it where we can look at it."""
    import bpy, cv2
    sc.render.filepath = os.path.join(scratch, 'look.hdr'); t0 = time.time(); bpy.ops.render.render(write_still=True); a = cv2.imread(sc.render.filepath, cv2.IMREAD_UNCHANGED)[..., ::-1]
    cv2.imwrite(os.path.join(scratch, out), (seen(a) * 255).astype(np.uint8)[..., ::-1]); print(name, f'{time.time() - t0:.0f} s'); return a

def look(scratch, *kinds, turn=75., w=300, h=900, spp=32, fine=True):
    """The whole trees side by side, seen from the compass direction `turn`: 254 is the side of the sun."""
    import bpy, mathutils
    kinds = kinds or G.ORDER; sc, *_ = evening(w * len(kinds), h, spp, scratch); mat = paint(scratch); edge = outline(scratch); bpy.data.objects['snow'].hide_render = True; a = math.radians(turn); right = mathutils.Vector((-math.cos(a), math.sin(a), 0))
    for i, kind in enumerate(kinds): s = G.grow(kind, edge, fine); o = to_mesh(s, kind, None, 1 / s.tall); o.data.materials.append(mat); o.location = right * (i - (len(kinds) - 1) / 2) * (TALL - LOW) * w / h; print(kind, len(s.f), 'triangles')
    c = camera(sc, 1, turn, 1); c.data.type = 'ORTHO'; c.data.ortho_scale = TALL - LOW; develop(sc, scratch, 'look.png', 'look')

def near(kind, scratch, turn=100., far=5., lens=52., w=900, h=700, spp=32, up=1.7, at=1.9, fine=True):
    """What you see when you stop beside a tree. The ground is level here."""
    import bpy, mathutils
    sc, sun, sky, ground = evening(w, h, spp, scratch); ground.rotation_quaternion = (1, 0, 0, 0); s = G.grow(kind, outline(scratch), fine); o = to_mesh(s, kind); o.data.materials.append(paint(scratch)); cd = bpy.data.cameras.new('c'); c = bpy.data.objects.new('c', cd); sc.collection.objects.link(c); sc.camera = c
    a = math.radians(turn); c.location = mathutils.Vector((math.sin(a), math.cos(a), 0)) * far + mathutils.Vector((0, 0, up)); c.rotation_euler = (mathutils.Vector((0, 0, at)) - c.location).to_track_quat('-Z', 'Y').to_euler(); cd.sensor_fit = 'VERTICAL'; cd.angle = math.radians(lens); print(len(s.f), 'triangles'); develop(sc, scratch, f'near_{kind}.png', kind)

def camera(sc, tall, turn, aspect, zoom=1., ortho=True):
    """Level, from `turn` degrees on the compass, and as much as a picture of the game shows."""
    import bpy, mathutils
    cd = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cd); sc.collection.objects.link(o); sc.camera = o; cd.type = 'ORTHO'; cd.sensor_fit = 'VERTICAL'; cd.ortho_scale = (TALL - LOW) * tall * zoom; a = math.radians(turn); d = mathutils.Vector((math.sin(a), math.cos(a), 0)); o.location = d * 60 + mathutils.Vector((0, 0, (TALL + LOW) / 2 * tall)); o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cd.clip_end = 400; return o

def pictures(kind, scratch, spp=24, over=1, first=0, last=SIDES):
    """The tree from all sides, once with nothing but the sky and once with nothing but a white sun. Divided by how strong both are in
    the game, so if the light of the place changes, the far trees change with it."""
    import bpy, cv2
    sc, sun, sky, ground = evening(PW * over, PH * over, spp, scratch); s = G.grow(kind, outline(scratch), True); o = to_mesh(s, kind); o.data.materials.append(paint(scratch)); ground.visible_camera = False
    sc.render.pixel_aspect_x = WIDE / (TALL - LOW) * PH / PW; sc.render.film_transparent = True; i = sc.render.image_settings; i.file_format = 'PNG'; i.color_mode = 'RGBA'; i.color_depth = '16'; sun.data.color = (1, 1, 1); sun.data.energy = math.pi; folder = os.path.join(scratch, 'sides'); os.makedirs(folder, exist_ok=True); t0 = time.time(); cam = None
    for light in ('sky', 'sun'):
        sky.inputs[1].default_value = .22 if light == 'sky' else 0; sun.hide_render = light == 'sky'
        for k in range(first, last):
            if cam: bpy.data.objects.remove(cam)
            cam = camera(sc, s.tall, G.AZ + k * 360 / SIDES, PW / PH); sc.render.filepath = os.path.join(folder, f'{kind}_{light}_{k:02d}.png'); bpy.ops.render.render(write_still=True)
    print(kind, f'{time.time() - t0:.0f} s')

def sheet(out, scratch, over=1):
    """All pictures side by side: a row for each kind, a column for each direction, from the sun's own side on."""
    import cv2
    from export import save_numbers, save_picture
    from spruce_twigs import spread
    rows = len(G.ORDER); got = {}
    for light in ('sky', 'sun'):
        big = np.zeros((rows * PH, SIDES * PW, 4), np.float32)
        for r, kind in enumerate(G.ORDER):
            for k in range(SIDES):
                a = cv2.imread(os.path.join(scratch, 'sides', f'{kind}_{light}_{k:02d}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32)[..., [2, 1, 0, 3]] / 65535; a[..., :3] *= a[..., 3:]
                a = cv2.resize(a, (PW, PH), interpolation=cv2.INTER_AREA); big[r * PH:(r + 1) * PH, k * PW:(k + 1) * PW] = a
        cover = big[..., 3]; cover[np.arange(rows * PH) % PH >= PH - 11] = 0; c = big[..., :3] / np.maximum(cover, 1e-3)[..., None]; c = np.where(cover[..., None] > .02, c, 0)
        if light == 'sky': c = c / .22 / np.array(strong('SKY')); alpha = cover
        got[light] = spread(c, np.where(cover > .05, cover, 0)); print(light, 'percentiles', np.percentile(c[cover > .5], [5, 50, 95, 99.5], axis=0).round(3).tolist())
    save_picture('spruce_sky', np.dstack([np.sqrt(np.clip(got['sky'] / 1.6, 0, 1)), alpha]), out, quality=88); save_picture('spruce_sun', np.sqrt(np.clip(got['sun'], 0, 1)), out, quality=88)
    # What is left of a living tree when it is one dot wide, seen from each side: its color in the sky, its color in the sun, and
    # how wide a triangle has to be to cover as much. The simple shapes behind everything are made of that.
    alive = 4 * PH; w = alpha[:alive].reshape(alive, SIDES, PW); mean = lambda c: (c[:alive].reshape(alive, SIDES, PW, 3) * w[..., None]).sum((0, 2)) / w.sum((0, 2))[:, None]; far = np.stack([mean(got['sky']), mean(got['sun'])])
    side = float(w.mean() * WIDE * (TALL - LOW)); save_numbers('spruce_far', far, out, extra=dict(wide=side)); print('far: wide', round(side, 3), 'sky', far[0].round(4).tolist(), 'sun', far[1].round(4).tolist())

if __name__ == '__main__':
    what, *rest = sys.argv[1:]; number = lambda a: float(a) if re.fullmatch(r'-?[\d.]+', a) else a
    names = dict(a.split('=') for a in rest if '=' in a); rest = [a for a in rest if '=' not in a]; names = {k: int(number(v)) if re.fullmatch(r'-?\d+', v) else number(v) for k, v in names.items()}
    {'models': models, 'look': look, 'near': near, 'pictures': pictures, 'sheet': sheet}[what](*rest, **names)
