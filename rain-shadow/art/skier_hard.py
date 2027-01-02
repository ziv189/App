# Everything on the skier that isn't cloth, as one net and two pictures: first how each spot is tilted, how rough it is and how
# much like metal, then its color and how much of the sky it sees. skier_gear_make.py writes them.
import os
import cv2
import numpy as np
import skier_bake as bake, skier_gear, skier_gear_kit as kit, skier_save as out

SIZE = 2048

class Hard:
    def __init__(self, b): self.b = b; self.parts = skier_gear.gear(b); self.spots = kit.put(self.parts, SIZE); self.mesh = kit.mesh(b, self.parts, self.spots, SIZE)

    def save(self, game, fast=False):
        """Writes net and pictures."""
        m, b = self.mesh, self.b; painted = kit.pictures(self.parts, self.spots, SIZE); g = lambda k, i=0: painted[k][..., i]; poles = [b.id['poleR'], b.id['poleL']]; bare = ~np.isin(m['index'][:, 0], poles)[m['tri'][:, 0]]; assert not (np.diff(bare.astype(int)) > 0).any()
        print('gear', len(m['p']), 'corners', int(bare.sum()), 'triangles, and', int((~bare).sum()), 'for poles'); assert len(m['p']) < 65536
        # How much sky a spot sees is soft, so half the size is enough. The poles are moved away first, or the gloves would lie in their shade.
        apart = dict(m, p=m['p'] + np.where(np.isin(m['index'][:, :1], poles), [1., 0, 0], 0)); shade = 1. if fast else cv2.resize(bake.hollow_picture(apart, m['right'] & (m['grain'][:, 4] < .5), SIZE // 2, rays=32), (SIZE, SIZE), interpolation=cv2.INTER_LINEAR)
        for p in self.parts:       # some know that better themselves
            if p.bare == 2 and not fast: (x, y), (w, h) = self.spots[p.picture], p.px; shade[y - 3:y + h + 3, x - 3:x + w + 3] = 1
        if not fast: (x, y), (w, h) = self.spots['shell'], next(p.px for p in self.parts if p.name == 'shell'); k = h // 12; shade[y:y + k, x:x + w] = shade[y + k, x:x + w].mean(); shade[y + h - k:y + h, x:x + w] = shade[y + h - k, x:x + w].mean()      # the very tips of the boot, where the net comes together in one point
        out.picture(os.path.join(game, 'skier_shape.webp'), np.vstack([np.hstack([g('tilt') * .5 + .5, g('tilt', 1) * .5 + .5]), np.hstack([g('rough'), g('metal')])]), 88); out.colors(os.path.join(game, 'skier_paint.webp'), np.dstack([painted['color'], shade * painted['open'][..., 0]]), 92)
        x, y = self.spots['lens']; w, h = next(s for s in self.parts if s.name == 'lens').px; q = m['grain']       # where the glass of the goggles is on the picture
        out.save(os.path.join(game, 'skier_hard.json'), dict(corners=len(m['p']), faces=len(m['tri']), bare=int(bare.sum()), glass=[x / SIZE, y / SIZE, (x + w) / SIZE, (y + h) / SIZE], **out.places(m['p']), normal=out.pack(np.round(np.c_[m['n'], 0 * m['n'][:, 0]] * 127), 'i1'), uv=out.pack(np.round(m['uv'] * 65535), '<u2'),
            often=out.pack(np.round(q[:, :2] * 512), '<u2'), grain=out.pack(np.round(np.c_[q[:, 2], q[:, 3] * 100, q[:, 4] == 1, 0 * q[:, 2]]), 'u1'), hold=out.pack(m['index'], 'u1'), share=out.pack(out.shares(m['share']), 'u1'), index=out.pack(m['tri'], '<u2')))
