// The Nine Minute (p.31): "4.3 km, 3.5 km of it in the tunnel, at 29 km/h." Here are the parts you can see: a station on
// either side, the tracks to both mouths of the tunnel, the siding to the brine pond, and the two trains. They pass each
// other somewhere under The Bell. Each comes out of its mouth, stands at the station for a while and goes back in.
//
// The town has bricked up the old mouth next to Station Wall (hollis-south.js). This is the new one, further up.

import { gx } from '../map.js';
import { layTrack, longOf, runTrain } from '../trains.js';

const CARS = ['engine', 'coach', 'coach', 'engine'];
const TOP = 29 / 3.6; // m/s
const HIDES = 4; // meters inside the mouth that the nearer buffers stand while it is away
const TUNNEL = longOf(CARS) + HIDES + 6;

// `stop` is the map x where the buffers stand that are further from the tunnel.
const WEST = { path: [[1021, 2120], [860, 2110], [701, 2100]], out: 270, stop: 732 };
const EAST = { path: [[4400, 2760], [4560, 2782], [4780, 2812], [4987, 2840]], out: 98, stop: 4941 };
const SIDING = [[4470, 2769], [4530, 2762], [4570, 2724], [4584, 2660], [4584, 2560], [4580, 2470], [4575, 2392]];

export function shapeTrain() {}

export function buildTrain(k) {
  layTrack(k, { name: 'the siding', path: SIDING });
  side(k, WEST, { made: 'groomed', wait: 24, rest: 9, start: 46, leads: 'canteensail' });
  side(k, EAST, { made: 'rippled', wait: 24, rest: 9, start: 20, leads: 'hollisstation' });
}

/** One side of the mountain: the track, the mouth, and a train on its way between the two. */
function side(k, { path, out, stop }, { made, ...times }) {
  const track = layTrack(k, { name: 'the Nine Minute', path, tunnel: TUNNEL, into: out + 180 });
  mouth(k, { at: path[0], out, made });
  let to = 0;
  track.x.forEach((x, i) => { if (Math.abs(x - gx(stop)) < Math.abs(track.x[to] - gx(stop))) to = i; });
  runTrain({ name: 'the Nine Minute', track, cars: CARS, from: track.mouth - HIDES, to: to * track.step, top: TOP, ...times });
}

/**
 * Where the hill is not steep enough for a hole, somebody piled one up: a mound of snow over the first meters of the
 * tunnel, cut off square in front. `out` is the way the train comes out.
 */
function mouth(k, { at: [x, z], out, made }) {
  const back = 42;
  const from = k.from(x, z, out, -back);
  const top = k.sea(x, z) + 6;
  const rise = (Math.atan2(top - k.sea(from.x, from.z), back) * 180) / Math.PI;
  k.ramp({ name: 'over the tunnel', ...from, faces: out, half: 4.4, wall: 6, made, draw: (p) => p.line(back / Math.cos((rise * Math.PI) / 180), rise) });
  const box = (s, t, o) => k.box({ ...k.from(x, z, out, s, t), faces: out, ...o });
  box(0.1, 0, { long: 0.2, wide: 4.6, high: 4.9, tone: 'dark' });
  for (const t of [-2.95, 2.95]) box(0.35, t, { long: 0.9, wide: 1.3, high: 5.6, tone: 'rock' });
  box(0.35, 0, { long: 0.9, wide: 7.2, high: 1, on: 4.9, tone: 'rock' });
  for (const t of [-4.9, 4.9]) box(0.1, t, { long: 0.5, wide: 2.8, high: 3.2, tone: 'rock' });
  k.clear({ x, z, r: 12 });
}
