# The light of the place, worked out once because the sun stands still: where it reaches the ground past every tree, with
# the soft edges a real sun gives a shadow, and how much of the sky each spot can see.
#
#   python art/light.py <folder of place.json> <folder for the game> [samples]
#
# Writes shade.webp: red is the sun, green is the sky. x0, z0 and size are in SHADE in src/view/real/light.js.

import sys, math, time, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, cv2, numpy as np, random
import place as P
from export import save_picture

src, out = sys.argv[1], sys.argv[2]; spp = int(sys.argv[3]) if len(sys.argv) > 3 else 48
AZ, EL = 254, 1.9
X0, Z0, LONG, WIDE = -960, -256, 1280, 832
PX = int(sys.argv[4]) if len(sys.argv) > 4 else 4  # pixels for a meter

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; p = P.read(src)
sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 3
sc.render.image_settings.file_format = 'HDR'; sc.render.resolution_x = LONG * PX; sc.render.resolution_y = WIDE * PX
pl, ar = p['place'], p['around']
ground = [P.grid('ground', p['ground'], 2), P.grid('wide', p['wide'], 1, (pl['x0'] + 1, pl['x1'] - 1, pl['z0'] + 1, pl['z1'] - 1)), P.grid('far', p['mountain'], 1, (ar['x0'] + 8, ar['x1'] - 8, ar['z0'] + 8, ar['z1'] - 8))]

def material(name, toward=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); d = n.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (1, 1, 1, 1); o = n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(d.outputs[0], o.inputs[0])
    if toward is not None:
        v = n.nodes.new('ShaderNodeCombineXYZ'); [setattr(v.inputs[i], 'default_value', toward[i]) for i in range(3)]; n.links.new(v.outputs[0], d.inputs['Normal'])
    return m
S = P.sun(AZ, EL)
faces_sun, plain = material('faces the sun', S), material('plain')
dark = bpy.data.materials.new('spruce'); dark.use_nodes = True; dark.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.01, .014, .01, 1)
random.seed(3)
def cone():
    v, f = [], []
    for k in range(12):
        y0 = .05 + k * .077; r = .165 * (1 - k / 13); n = 13; b = len(v)
        for i in range(n): a = i / n * 6.283 + k; rr = r * (1 if i % 2 else .45); v.append((rr * math.cos(a), rr * math.sin(a), y0))
        v.append((0, 0, y0 + .13)); f += [(b + i, b + (i + 1) % n, b + n) for i in range(n)]
    m = bpy.data.meshes.new('cone'); m.from_pydata(v, [], f); m.materials.append(dark); return m
P.scatter('t', cone(), [(t[0], t[1] - .1, t[2], random.random() * 6.28, t[3]) for t in p['trees'] if -1500 < t[0] < 330 and -620 < t[2] < 760])

cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
cd.type = 'ORTHO'; cd.ortho_scale = LONG; cam.location = (X0 + LONG / 2, -(Z0 + WIDE / 2), 900); cd.clip_end = 3000
# Trees must not stand in the picture, only throw their shadows into it.
for o in bpy.data.objects:
    if o.type == 'MESH' and o.data.materials and o.data.materials[0] == dark: o.visible_camera = False
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
def shoot(name):
    sc.render.filepath = f'/tmp/{name}.hdr'; t = time.time(); bpy.ops.render.render(write_still=True); print(name, round(time.time() - t), 's'); return cv2.imread(f'/tmp/{name}.hdr', cv2.IMREAD_UNCHANGED)[..., 1]
for g in ground: g.data.materials.clear(); g.data.materials.append(faces_sun)
bg.inputs[1].default_value = 0
sd = bpy.data.lights.new('sun', 'SUN'); so = bpy.data.objects.new('sun', sd); sc.collection.objects.link(so); sd.energy = math.pi; sd.angle = math.radians(0.6)
import mathutils; so.rotation_euler = mathutils.Vector([-v for v in S]).to_track_quat('-Z', 'Y').to_euler()
c.max_bounces = 0; sun = shoot('sun')
# Cycles darkens a surface that is made to face somewhere else than it does. So divide by the same picture without any shadows.
sd.use_shadow = False; c.samples = 4; free = shoot('free'); c.samples = spp
sun = np.where(free > .02, sun / np.maximum(free, .02), 0)
for g in ground: g.data.materials.clear(); g.data.materials.append(plain)
so.hide_render = True; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1; c.max_bounces = 2; c.samples = max(16, spp // 3); sky = shoot('sky')
print('sun', np.percentile(sun, [1, 25, 50, 75, 99]).round(3), 'sky', np.percentile(sky, [1, 25, 50, 75, 99]).round(3))
save_picture('shade', np.stack([np.clip(sun, 0, 1), np.clip(sky, 0, 1), np.zeros_like(sun)], -1), out, quality=90)
