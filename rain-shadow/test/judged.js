// People who ski a whole run for the judges, from somebody on the first day to somebody who wins. They steer in the pipe like
// piper.js, look for the landing like anybody who listens, and straighten up for The Cherry.

import { AIR, GROUND } from '../src/sim/legs.js';
import { mapX } from '../src/sim/land/map.js';
import { CHERRY } from '../src/sim/land/regions/park-arena.js';
import { makeRandom } from '../src/sim/random.js';
import { piper } from './piper.js';

// What they do in the air, one after the other: how long they wind up, which way (1 down the pipe, -1 up it), how far
// they lean, and how many turns they wait for.
const AIRS = { grab: {}, spin: { wind: 0.42, way: 1 }, more: { wind: 0.75, way: 1, want: 3 }, oop: { wind: 0.7, way: -1 }, back: { y: -1 }, front: { y: 1 }, cork: { wind: 0.5, way: 1, y: -0.55 } };
const KINDS = {
  'first day': { pipe: { pump: false, sloppy: 1.2, amount: 0.9 }, airs: ['none'] },
  easy: { pipe: { sloppy: 1, pop: 0.03 }, airs: ['grab'] },
  solid: { pipe: { sloppy: 0.5 }, airs: ['grab', 'spin', 'grab', 'spin', 'spin', 'grab', 'spin'] },
  good: { pipe: { sloppy: 0.35 }, airs: ['spin', 'oop', 'more', 'spin', 'grab', 'oop', 'more'] },
  great: { pipe: { sloppy: 0.2 }, late: 0.02, airs: ['more', 'oop', 'back', 'more', 'cork', 'oop', 'front', 'more'] },
};
const WAYS = {
  bakeoff: [[1590, 3288], [1316, 3288], [1300, 3274], [1160, 3274], [1126, 3270], [1092, 3246]],
  bigrun: [[2070, 3390], [1764, 3390], [1712, 3389], [1660, 3377], [1616, 3345], [1584, 3309], [1558, 3290], [1316, 3288], [1160, 3274], [1126, 3270], [1092, 3246]],
};

export function rider(kind, dice, place = 'bakeoff') {
  const { pipe, airs, late = 0.1 } = KINDS[kind];
  const random = makeRandom(dice);
  const inPipe = piper({ ...pipe, first: dice % 2 ? 1 : -1, random });
  let n = 0;
  let was = GROUND;
  let side = 1;
  let letGo = 0;
  let falls = 0;
  return {
    way: WAYS[place],
    hands(pad, s, t) {
      const X = mapX(s.p.x);
      const walls = X < 1570 && X > 1303;
      const beside = X < 1303 && X > 1180 && Math.abs(s.p.z + 3240 - CHERRY.z) > 5; // past the kicker there is no air for anything
      const trick = beside ? null : AIRS[falls && !walls ? 'grab' : airs[n % airs.length]];
      const f = s.flight;
      if (walls) {
        for (const k in pad) pad[k] = 0;
        inPipe(pad, s, t);
      } else if (s.mode === GROUND && s.speed > 9) {
        const most = beside && X < 1275 ? 0 : X < 1303 ? 0.7 : 0.4; // too late to get onto it, so straight on
        pad.lx = Math.max(-most, Math.min(most, pad.lx));
      }
      if (s.mode === GROUND) {
        if (was === AIR && f.air !== 0 && s.last.air > 0.6) n++;
        letGo = 0;
        if (s.steep > 0.5 && s.v.y > 0) side = -s.wall.x * s.flow.fz + s.wall.z * s.flow.fx > 0 ? 1 : -1;
        if (!walls && !beside && kind !== 'first day' && s.lipIn < 0.7 && s.lipIn > 0.02) pad.lt = pad.rt = 0.95;
        if (trick && (walls ? s.v.y > 0 && s.steep > 0.5 : true)) {
          if (s.lipIn < (trick.wind || 0)) pad[(trick.way * side > 0) ? 'lb' : 'rb'] = 1;
          if (trick.y && s.lipIn < 0.25) pad.ly = pad.ry = trick.y;
        }
      } else if (s.mode === AIR && trick) {
        const turns = trick.wind || trick.y;
        if (walls) pad.lt = pad.rt = 0;
        if (!turns) { if (s.airTime > 0.2 && s.landIn > 0.45) pad[n % 2 ? 'lt' : 'rt'] = 1; }
        else {
          // Small until the landing comes round, and a moment longer, because nobody is quicker than that.
          if (f.ready && f.spotted >= (trick.want || 1) && !letGo) letGo = s.airTime + late + random() * 0.08;
          if (letGo ? s.airTime < letGo : s.airTime > 0.15 && s.landIn > 0.35) pad.lt = pad.rt = 0.95;
        }
        if (s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      }
      if (s.mode === 2 && was !== 2) falls++;
      was = s.mode;
    },
  };
}
