// The ways nobody tells you about. You find one by skiing through its beginning, and from then on it is on your map. The
// first time, everything you do on it counts three times, until you come out at the other end.
//
//   const secrets = makeSecrets(skier, score, known);   known: the keys somebody has found before
//   secrets.tell(type);                                 everything the skier says
//   secrets.step();                                     after every step of the skiing
//   secrets.found                                       a list of keys
//   secrets.on = (type, item) => {}                     'found' and 'through', with { key, name, text, x, z }
//
// It only watches, and score.by is the one thing it changes.

import { SECRETS } from './land/regions/park-woodshed.js';
import { gx, gz } from './land/map.js';
import { hidden } from './land/places.js';
import { DOWN } from './legs.js';

const TIMES = 3;
const LEFT = 9; // meters beside a way: now you have left it
const FAST = 1.5; // m/s. Whoever stands in front of it hasn't found anything yet
const INSIDE = 24; // meters into it. Before that somebody may still be on the way everybody takes
const OUT = 15; // meters before its end, where it joins that way again
const EVERY = 8; // steps

/** Where each of them runs, in the game's own coordinates, and how far along every corner is. */
export const ways = SECRETS.map(({ key, name, text, path, half }) => {
  const points = path.map(([X, Z]) => [gx(X), gz(Z)]);
  const s = [0];
  for (let i = 1; i < points.length; i++) s.push(s[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return { key, name, text, half, points, s, long: s.at(-1), x: points[0][0], z: points[0][1] };
});

const _at = { s: 0, off: 0 };
/** How far along a way (x, z) is, and how far beside it. */
function along(way, x, z) {
  _at.off = Infinity;
  for (let i = 1; i < way.points.length; i++) {
    const [ax, az] = way.points[i - 1];
    const [bx, bz] = way.points[i];
    const dx = bx - ax;
    const dz = bz - az;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const off = Math.hypot(x - ax - dx * u, z - az - dz * u);
    if (off < _at.off) {
      _at.off = off;
      _at.s = way.s[i - 1] + (way.s[i] - way.s[i - 1]) * u;
    }
  }
  return _at;
}

export function makeSecrets(s, score, known = []) {
  const found = ways.filter((w) => known.includes(w.key)).map((w) => w.key);
  for (const key of found) hidden.delete(key);
  const done = new Set(found); // these count like everything else
  let now = null; // the one you are on
  let furthest = 0;
  let tick = 0;

  const secrets = { found, ways, on: () => {}, step, tell, get now() { return now; } };

  function enter(way) {
    now = way;
    furthest = 0;
    score.by = done.has(way.key) ? 1 : TIMES;
    if (found.includes(way.key)) return;
    found.push(way.key);
    hidden.delete(way.key);
    secrets.on('found', way);
  }

  function leave(out) {
    const way = now;
    now = null;
    score.by = 1;
    if (done.has(way.key)) return;
    // Whoever falls or goes back up may try again. It is over when you have come out on your feet.
    if (!out) return;
    done.add(way.key);
    secrets.on('through', way);
  }

  function tell(type) {
    if (now && (type === 'place' || type === 'back')) leave(false);
  }

  function step() {
    if (tick++ % EVERY) return;
    const { x, z } = s.p;
    if (now) {
      along(now, x, z);
      furthest = Math.max(furthest, _at.s);
      if (_at.s > now.long - OUT) leave(true);
      else if (_at.off > LEFT + (s.p.y - s.base.y) * 0.5) leave(furthest > now.long * 0.5);
      return;
    }
    if (s.mode === DOWN || s.v.x * s.v.x + s.v.z * s.v.z < FAST * FAST) return;
    for (let i = 0; i < ways.length; i++) {
      const way = ways[i];
      // Past what hides it, going the way it goes.
      if (Math.abs(x - way.x) > 60 || Math.abs(z - way.z) > 60) continue;
      along(way, x, z);
      if (_at.off > way.half || _at.s < INSIDE || _at.s > INSIDE + 18) continue;
      const [a, b] = way.points;
      if (s.v.x * (b[0] - a[0]) + s.v.z * (b[1] - a[1]) > 0) enter(way);
    }
  }

  return secrets;
}
