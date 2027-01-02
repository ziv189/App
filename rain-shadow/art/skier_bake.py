# Turns the small folds into pictures. The net you see in the game has every second point of the one Blender worked on, and
# both are cut from the same pieces. So for every pixel of a piece it is known where it lies on either of them, and nothing
# has to be shot from one surface at the other: a pixel holds how the fine cloth is tilted on the coarse one.
import numpy as np
import cv2
import bpy
import skier_drape as drape, skier_fit as fit

def grids(d, step):
    """For each piece of cloth the numbers of its points, as a rectangle. `step`: how many of them lie on a square of the coarse net."""
    out = []
    for k, (r, c) in enumerate(d['sizes']):
        on = d['piece'] == k; g = np.full((r * step + 1, c * step + 1), -1); s = np.round(d['spots'][on] * step).astype(int); g[s[..., 1].ravel(), s[..., 0].ravel()] = d['faces'][on].ravel(); out.append(g)
    return out

def normals(d, p):
    f = d['faces']; v = p[f]; n = np.cross(v[:, 2] - v[:, 0], v[:, 3] - v[:, 1]); out = np.zeros_like(p)
    for k in range(4): np.add.at(out, f[:, k], n)
    return out / (np.linalg.norm(out, axis=1, keepdims=True) + 1e-12)

def tangents(g, p):
    """Along the columns of a piece, from left to right."""
    q = p[g]; t = np.empty_like(q); t[:, 1:-1] = q[:, 2:] - q[:, :-2]; t[:, 0] = q[:, 1] - q[:, 0]; t[:, -1] = q[:, -1] - q[:, -2]; return t

def stretch(a, high, wide, smooth=False):
    """A rectangle of values at the corners of squares, as a picture whose pixels lie between them."""
    r, c = a.shape[:2]; y = (np.arange(high) + .5) / high * (r - 1); x = (np.arange(wide) + .5) / wide * (c - 1); mx, my = np.meshgrid(x.astype(np.float32), y.astype(np.float32))
    return cv2.remap(a.astype(np.float32), mx, my, cv2.INTER_CUBIC if smooth else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)

def tilt(coarse, pc, fine, pf, px):
    """For each piece a picture of how the fine cloth is tilted: along the piece to the right, and up."""
    nc, nf = normals(coarse, pc), normals(fine, pf); out = []
    for g, h in zip(grids(coarse, 2), grids(fine, 4)):
        high, wide = (g.shape[0] - 1) // 2 * px, (g.shape[1] - 1) // 2 * px
        n = unit(stretch(nc[g], high, wide)); t = stretch(tangents(g, pc), high, wide); t = unit(t - n * (t * n).sum(-1, keepdims=True)); u = np.cross(n, t); m = unit(stretch(nf[h], high, wide, True))
        out.append(np.stack([(m * t).sum(-1), (m * u).sum(-1)], -1))
    return out

def ridges(d, p, px):
    """For each piece a picture of where the cloth sticks out, 1, and where it goes in, 0, for folds as wide as a finger up to those as wide as a hand."""
    a, _ = fit.near(d); a = fit.diags(1 / np.maximum(np.asarray(a.sum(1)).ravel(), 1)) @ a; n = normals(d, p); f = d['faces']; step = float(np.median(np.linalg.norm(p[f[:, 0]] - p[f[:, 1]], axis=1))); q, done, total = p, 0, np.zeros(len(p))
    for _ in range(3): n = a @ n
    n = unit(n)
    for rounds, part in ((3, .30), (10, .40), (36, .55)):
        for _ in range(rounds - done): q = .5 * q + .5 * (a @ q)
        done = rounds; total += part * np.tanh(((p - q) * n).sum(1) / (step * .30 * np.sqrt(rounds)))
    total = .5 * total + .5 * (a @ total); return [stretch((.5 + .5 * np.clip(total, -1, 1))[g], (g.shape[0] - 1) // 4 * px, (g.shape[1] - 1) // 4 * px, True) for g in grids(d, 4)]

def lay(pictures, where, size, fill=0., gap=4, high=None):
    """All pieces on the table. What lies between them is filled from their edges, or light would leak in from there."""
    high = high or size; a = np.full((high, size, pictures[0].shape[2]), fill, np.float32); on = np.zeros((high, size), np.uint8)
    for k, im in enumerate(pictures):
        x, y = where[k]; h, w = im.shape[:2]; a[y:y + h, x:x + w] = im; on[y:y + h, x:x + w] = 1
    for _ in range(gap):
        b = cv2.blur(a * on[..., None], (3, 3), borderType=cv2.BORDER_CONSTANT); n = cv2.blur(on.astype(np.float32), (3, 3), borderType=cv2.BORDER_CONSTANT); new = (on == 0) & (n > 0); b = b.reshape(high, size, -1); a[new] = b[new] / n[new][:, None]; on[new] = 1
    return a

def out_of(p, faces):
    """Which way is out, at every corner of a shape with faces of any kind."""
    t = np.array([(f[0], f[i], f[i + 1]) for f in faces for i in range(1, len(f) - 1)]); n = np.zeros_like(p); v = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], v)
    return unit(n)

def hollow(parts, body, far=.35, rays=48):
    """How much of the sky every point sees, past the folds and the other clothes, 0 to 1. Blender counts. The body is a little thinner than
    it is, or there would be black spots where a shoulder touches the jersey."""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = rays; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = far; q = np.asarray(body[0], float); drape.thing('body', q - .028 * out_of(q, body[1]), body[1]); things = [drape.thing(f'c{k}', p, d['faces']) for k, (d, p) in enumerate(parts)]; out = []
    for o in things:
        a = o.data.color_attributes.new('hollow', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a; o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.materials.append(bpy.data.materials.new('m'))
        for x in bpy.data.objects: x.select_set(x == o)
        bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); c = np.empty(len(o.data.vertices) * 4, np.float32); o.data.color_attributes['hollow'].data.foreach_get('color', c); out.append(c.reshape(-1, 4)[:, 0].astype(float))
    return out

def hollow_picture(m, only, size, far=.12, rays=48):
    """The same for the gear, straight into its picture. `only`: the corners of the right hand side, since left ones share it."""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = rays; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = far; f = m['tri'][only[m['tri']].all(1)]; o = drape.thing('gear', m['p'], f); d = o.data
    uv = d.uv_layers.new(name='uv'); k = np.empty(len(d.loops), np.int32); d.loops.foreach_get('vertex_index', k); uv.data.foreach_set('uv', (m['uv'][k] * [1, -1] + [0, 1]).astype(np.float32).ravel()); d.polygons.foreach_set('use_smooth', [True] * len(d.polygons))
    a = bpy.data.materials.new('m'); a.use_nodes = True; im = bpy.data.images.new('hollow', size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; n = a.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; a.node_tree.nodes.active = n; d.materials.append(a)
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO', margin=4); out = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(out); return out.reshape(size, size, 4)[::-1, :, 0]
