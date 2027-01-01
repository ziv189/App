// "The brink crumbles" (p.50). The skiing knows how far the crest has given way (sim/shortshift.js). This is
// the same hollow, worked out on the graphics chip for everything that is drawn on that sand.

import { Fn, float, max, normalLocal, normalize, positionLocal, transformNormalToView, uniform, vec3 } from 'three/tsl';
import { SLUMP } from '../sim/shortshift.js';
import * as W from '../sim/world.js';

const amount = uniform(0).onRenderUpdate(() => W.slump.amount);
const across = uniform(0).onRenderUpdate(() => W.slump.t);

/** At this place in the world: how much lower the sand is now, in y, and how steeply that begins, in x and z. */
export const hollow = Fn(([p]) => {
  const t = float(W.SHIFT.z).sub(p.z).toVar();
  const along = float(W.SHIFT.brinkX).sub(p.x).sub(t.mul(t).div(260)); // the crest is a curve
  const u = along.div(SLUMP.long);
  const w = t.sub(across).div(SLUMP.wide);
  const left = max(float(1).sub(u.mul(u)).sub(w.mul(w)), 0).toVar();
  const deep = left.mul(amount).mul(SLUMP.deep).toVar();
  return vec3(deep.mul(u).mul(4 / SLUMP.long), deep.mul(left), deep.mul(w).mul(4 / SLUMP.wide));
});

/** Let a material sink with the crest. */
export function sinks(material, tilts) {
  const here = hollow(positionLocal);
  material.positionNode = positionLocal.sub(vec3(0, here.y, 0));
  if (tilts) material.normalNode = transformNormalToView(normalize(normalLocal.div(normalLocal.y).add(vec3(here.x, 0, here.z))));
}
