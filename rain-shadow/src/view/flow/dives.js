// Which dive belongs to which level of flow. The first has none: there the picture just changes.
//
// A dive is { into, LONG, SHORT, hides(t, shots), draw(t, shots, beat, since, aspect), load(), warmUp() }:
//   into     where the camera flies before it: 'goggles', the 'star' on the chest or the 'crown' of the head (flow.js). At `iris` it is
//            there. What you look at then stands in the middle of the picture
//   LONG     the seconds at which its shots begin, the first time in a run, and SHORT, every time after that. Everybody has `iris`, the
//            picture is covered from 0.08 after it; `out`, the hole begins to open onto the mountain; `end`, nothing is left of it, 2.4
//            and 1.15; and `free`, 0.3 later, when the mountain runs as always. The heart beats at lub(shots) (when.js), or at the times in `beats`
//   hides    is nothing at all to be seen of the mountain at this moment? Then it isn't drawn
//   draw     over the finished picture (plate.js), from 0 to `end`. `beat` is the heart, 0 to 1, `since` the seconds since it thumped
//   calm     is set before it begins, for people who asked for a steady horizon: nothing turns then, and nothing shakes
//   load     what has to come over the net, if anything
//   warmUp   draw every shot once. After that nothing may be made any more

import { makeBlood } from './blood.js';
import { makeDive } from './dive.js';
import { makeFibers } from './fibers.js';
import { makePlate } from './plate.js';

/** `room` is the picture the mountain is drawn in (stage.js). */
export function makeDives(renderer, room) {
  const plate = makePlate(renderer, room);
  const first = makeDive(plate);
  const of = [null, null, first, makeBlood(plate, first.chest), makeFibers(plate)]; // by level
  const all = of.filter(Boolean);
  return {
    of, fan: plate.fan,
    load: () => Promise.all(all.map((dive) => dive.load?.())),
    warmUp() { for (const dive of all) dive.warmUp(); },
  };
}
