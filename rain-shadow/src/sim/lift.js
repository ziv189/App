// "Sit down, the screen cuts, stand up at the top" (p.31). Take hold at the foot of a lift and it brings you up. The
// train works the same way: hold on at one station and the doors open at the other.

import { travel } from './marker.js';
import { gx, gz } from './land/map.js';
import { lifts, stops } from './land/places.js';

const REACH = 16; // meters from the foot of a lift
const PLATFORM = 34; // and from the middle of a station, because a train is long
const SLOW = 6; // m/s: nobody takes hold of a bar faster than that

const feet = lifts.map((l) => ({ key: l.key, name: l.name, x: gx(l.X), z: gz(l.Z), reach: REACH }));
const at = (key) => stops.find((s) => s.key === key);
const train = (from, to) => ({ key: to, name: 'the Nine Minute', x: gx(at(from).X), z: gz(at(from).Z), reach: PLATFORM });
feet.push(train('hollisstation', 'canteensail'), train('canteensail', 'hollisstation'));

/** The lift you could take hold of from here, or null. */
export function liftAt(x, z) {
  for (let i = 0; i < feet.length; i++) {
    const f = feet[i];
    const dx = f.x - x;
    const dz = f.z - z;
    if (dx * dx + dz * dz < f.reach * f.reach) return f;
  }
  return null;
}

/** True if there was something to hold on to. */
export function holdOn(s) {
  if (s.mode !== 0 || s.speed > SLOW || s.going > 0) return false;
  const lift = liftAt(s.p.x, s.p.z);
  if (!lift) return false;
  travel(s, lift.key);
  return true;
}
