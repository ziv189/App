# The evening sky without clouds, small and exact: half floats, all the way round. Also the numbers for sun and sky that the
# game uses (src/view/real/light.js). The high picture with clouds and mountains comes from sky.py and lies on top of it.
#
#   python art/sky_base.py <folder for the game>
import sys, math, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, cv2, numpy as np
from export import save_numbers

AZ, EL = 254, 1.9          # compass degrees and degrees up: last light, a little to the left of straight down Pour
AIR, AEROSOL, OZONE = 1.2, 1.7, 2.4

def sky_scene(disc=False):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.use_denoising = False; c.samples = 16
    sc.render.image_settings.file_format = 'HDR'; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; n = w.node_tree
    sky = n.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_elevation = math.radians(EL); sky.sun_rotation = math.radians(AZ); sky.altitude = 2200
    sky.air_density, sky.aerosol_density, sky.ozone_density, sky.sun_disc = AIR, AEROSOL, OZONE, disc; n.links.new(sky.outputs[0], n.nodes['Background'].inputs[0]); return sc

def all_round(sc, wide, high):
    """What a camera sees all the way round, north in the middle, as Blender draws it."""
    cd = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cd); sc.collection.objects.link(o); sc.camera = o; cd.type = 'PANO'; cd.panorama_type = 'EQUIRECTANGULAR'; o.rotation_euler = (math.radians(90), 0, 0)
    sc.render.resolution_x, sc.render.resolution_y = wide, high; sc.render.filepath = '/tmp/all_round.hdr'; bpy.ops.render.render(write_still=True)
    return cv2.imread('/tmp/all_round.hdr', cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)

def to_game(a, wide, high):
    """The same the way three.js reads it: from below to above, and turned so that u is the angle from x to z."""
    v = (np.arange(high) + .5) / high; u = (np.arange(wide) + .5) / wide
    up = (v - .5) * math.pi; turn = (u - .5) * 2 * math.pi
    x, z = np.cos(turn), np.sin(turn)               # game: x east, z south
    azimuth = np.arctan2(x, -z)                     # compass, from north to the east
    h, w = a.shape[:2]
    c = ((azimuth / (2 * math.pi) + .5) % 1) * w - .5; r = (.5 - up / math.pi) * h - .5
    mx, my = np.meshgrid(c.astype(np.float32), r.astype(np.float32))
    return cv2.remap(np.concatenate([a, a[:, :2]], 1), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

if __name__ == '__main__':
    a = to_game(all_round(sky_scene(), 1024, 512), 512, 256)
    # Below the horizon there is snow: some of it in the sun, most of it in the blue.
    ground = np.array([.95, .70, 1.02], np.float32); edge = np.clip((np.arange(256) + .5 - 128) / 3, 0, 1)[:, None, None]
    a = a * edge + ground * (1 - edge) * (1 - .25 * np.clip((128 - np.arange(256)) / 128, 0, 1))[:, None, None]
    save_numbers('sky_base', a, sys.argv[1])
    i = np.unravel_index(a.sum(-1).argmax(), a.shape[:2]); print('brightest at', round((i[0] + .5) / 256 * 180 - 90, 1), 'deg up, turned', round(((i[1] + .5) / 512 - .5) * 360, 1), a[i])
