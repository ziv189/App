// Is the map in order? Looks at every place, and sends riders who don't know the way all over the mountain.
//
//   node tools/check.mjs places        every start: on the ground, free of trees, facing something, ridden away from
//   node tools/check.mjs wander 200 1  that many lost riders, with this number as the dice: falls, holes, strange jumps
//   node tools/check.mjs rails         can every rail be reached, and how steep and long is it
//   node tools/check.mjs slide          can a beginner on Cruise really slide every rail? Six tries each, with and without a pop.
//                                      `slide banister` only tries those with that in their name
//   node tools/check.mjs tour 60 1     that many people on holiday: they look where they are going, steer around trees, and
//                                      ski wherever they like for a minute and a half. They should hardly ever fall

import * as W from '../src/sim/world.js';
import { mapX, mapZ } from '../src/sim/land/map.js';
import { extras, lifts, spots, stops } from '../src/sim/land/places.js';
import { makeRandom } from '../src/sim/random.js';
import { ride } from './try.mjs';

const [what = 'places', many = '120', dice = '1'] = process.argv.slice(2);
const s = W.makeSample();
const DEG = 180 / Math.PI;

if (what === 'places') {
  const all = [...spots, ...extras, ...stops, ...lifts];
  const missing = all.filter((p) => !W.PLACES[p.key]).map((p) => p.key);
  if (missing.length) console.log('no start yet:', missing.join(' '));
  for (const p of all) {
    const at = W.PLACES[p.key];
    if (!at) continue;
    W.sample(at.x, at.z, s);
    const down = Math.atan2(-(W.height(at.x + at.fx * 6, at.z + at.fz * 6) - s.y), 6) * DEG;
    const tree = [];
    for (let d = 0; d < 25; d += 0.5) for (const t of [-1, 0, 1]) if (W.treeAt(at.x + at.fx * d - at.fz * t, at.z + at.fz * d + at.fx * t, 0.3)) tree.push(d);
    const r = ride({ place: p.key, seconds: 9, help: 'cruise' });
    const fell = r.events.find((e) => e.what === 'falls');
    const airs = r.events.filter((e) => e.what === 'lands').length;
    const marks = [];
    if (tree.length) marks.push(`something in the way after ${tree[0]} m`);
    if (down < -4 && !at.speed) marks.push('faces uphill');
    if (fell) marks.push(`fell after ${fell.t.toFixed(1)} s: ${fell.more}`);
    if (r.s.speed < 1 && p.kind !== 'stop' && p.kind !== 'lift') marks.push(`stands still after ${r.seconds.toFixed(0)} s`);
    if (!p.lines?.length && (p.kind === 'spot' || p.kind === 'extra')) marks.push('no lines written');
    console.log(`${p.kind.padEnd(5)} ${String(p.number || '').padStart(2)} ${p.key.padEnd(14)} ${Math.round(down)} deg down, rolls ${Math.round(at.speed * 3.6)} km/h, ${airs} airs, then ${Math.round(r.s.speed * 3.6)} km/h ${marks.length ? '   <-- ' + marks.join('; ') : ''}`);
  }
  // p.28: "Half of them are within 235 m of the next one."
  const near = spots.map((a) => Math.min(...[...spots, ...extras].filter((b) => b !== a).map((b) => Math.hypot(a.X - b.X, a.Z - b.Z)))).sort((a, b) => a - b);
  console.log(`${Object.keys(W.PLACES).length} places, half of the spots have a neighbour within ${Math.round(near[Math.floor(near.length / 2)])} m`);
}

if (what === 'rails') {
  for (const r of W.rails) {
    const a = r.y[0] - W.height(r.x[0], r.z[0]);
    const e = r.count - 1;
    const b = r.y[e] - W.height(r.x[e], r.z[e]);
    const fall = (Math.atan2(r.y[0] - r.y[e], Math.hypot(r.x[e] - r.x[0], r.z[e] - r.z[0])) * DEG).toFixed(0);
    console.log(`${r.kind.padEnd(5)} ${(r.name || '').padEnd(26)} ${r.length.toFixed(1)} m, starts ${a.toFixed(2)} and ends ${b.toFixed(2)} m over the ground, falls ${fall} degrees, at ${Math.round(mapX(r.x[0]))}, ${Math.round(mapZ(r.z[0]))}`);
  }
}

if (what === 'slide') {
  let good = 0;
  let tried = 0;
  for (const r of W.rails) {
    if (many !== '120' && !r.name.toLowerCase().includes(many.toLowerCase())) continue;
    tried++;
    const l = Math.hypot(r.x[1] - r.x[0], r.z[1] - r.z[0]) || 1;
    const dx = (r.x[1] - r.x[0]) / l;
    const dz = (r.z[1] - r.z[0]) / l;
    const faces = (Math.atan2(dx, -dz) * DEG + 360) % 360;
    let best = 0;
    let stayed = 0;
    let fell = '';
    const how = [];
    for (const [back, speed, pop] of [[14, 7, 0], [14, 7, 1], [14, 9, 0], [14, 9, 1], [20, 11, 0], [20, 11, 1]]) {
      let most = 0;
      const at = [mapX(r.x[0] - dx * back), mapZ(r.z[0] - dz * back), faces, speed];
      const end = [mapX(r.x[0] + dx * 60), mapZ(r.z[0] + dz * 60)];
      const t = ride({ from: at, way: [end], pop: Boolean(pop), help: 'cruise', seconds: 2.5 + back / speed + r.length / 4, stop: (k) => {
        if (k.mode === 3 && k.slide.rail === r) most = Math.max(most, Math.abs(k.slide.at - (k.slide.way < 0 ? r.length : 0)) / r.length);
        return false;
      } });
      const f = t.events.find((e) => e.what === 'falls');
      if (most > 0.8 && !f) stayed++;
      best = Math.max(best, most);
      if (f && !fell) fell = f.more;
      how.push(f ? 'fell' : most > 0 ? `${Math.round(most * 100)}%` : 'missed');
    }
    if (stayed >= 2) good++;
    else console.log(`${r.kind.padEnd(5)} ${(r.name || '').padEnd(24)} at ${Math.round(mapX(r.x[0]))}, ${Math.round(mapZ(r.z[0]))}: ${how.join(', ')}${fell ? `   ${fell}` : ''}`);
  }
  console.log(`${good} of ${tried} rails can be slid to the end`);
}

if (what === 'wander') {
  const random = makeRandom(Number(dice));
  const why = new Map();
  const odd = [];
  let air = 0;
  let meters = 0;
  for (let n = 0; n < Number(many); n++) {
    const X = 260 + random() * 5600;
    const Z = 120 + random() * 3760;
    const faces = (X < 3150 ? 270 : 90) + (random() - 0.5) * 120;
    const wish = { lx: 0, until: 0 };
    let still = 0;
    let last = null;
    const help = ['cruise', 'session', 'feet'][n % 3];
    const r = ride({
      from: [X, Z, faces, 4 + random() * 12], seconds: 24, help,
      hands(pad, me, t) {
        if (t > wish.until) Object.assign(wish, { lx: random() < 0.4 ? 0 : (random() - 0.5) * 1.6, until: t + 0.5 + random() * 2, press: random() < 0.25, wind: random() < 0.15 });
        pad.lx = wish.lx;
        pad.lt = pad.rt = wish.press && me.mode === 0 ? 0.9 : pad.lt;
        pad.lb = wish.wind ? 1 : 0;
        if (me.mode === 0 && me.speed < 5) pad.push = 1;
      },
      stop(me) {
        const { p } = me;
        if (!Number.isFinite(p.x + p.y + p.z + me.speed)) {
          odd.push(`not a number, started ${X.toFixed(0)}, ${Z.toFixed(0)}, ${help}`);
          return true;
        }
        if (me.going > 0) return true;
        if (last && Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) > 0.6) odd.push(`jumped ${Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z).toFixed(1)} m in one step at ${mapX(p.x).toFixed(0)}, ${mapZ(p.z).toFixed(0)}, mode ${me.mode}, ${help}`);
        if (p.y < W.height(p.x, p.z) - 0.25 && me.mode !== 2) odd.push(`${(W.height(p.x, p.z) - p.y).toFixed(2)} m inside the ground at ${mapX(p.x).toFixed(0)}, ${mapZ(p.z).toFixed(0)}, mode ${me.mode}`);
        if (me.speed > 45) odd.push(`${Math.round(me.speed * 3.6)} km/h at ${mapX(p.x).toFixed(0)}, ${mapZ(p.z).toFixed(0)}`);
        last ||= { x: 0, y: 0, z: 0 };
        last.x = p.x;
        last.y = p.y;
        last.z = p.z;
        still = me.speed < 0.6 && me.mode === 0 ? still + 1 / 240 : 0;
        if (still > 4) {
          odd.push(`stuck at ${mapX(p.x).toFixed(0)}, ${mapZ(p.z).toFixed(0)}`);
          return true;
        }
        return false;
      },
    });
    for (const e of r.events) {
      if (e.what === 'falls') {
        const k = e.more.replace(/[\d.]+/g, '#');
        why.set(k, [...(why.get(k) || []), `${e.X.toFixed(0)},${e.Z.toFixed(0)}`]);
      }
      if (e.what === 'lands') air++;
    }
    for (let i = 1; i < r.run.length; i++) meters += Math.hypot(r.run[i][0] - r.run[i - 1][0], r.run[i][1] - r.run[i - 1][1]);
  }
  console.log(`${many} riders, ${(meters / 1000).toFixed(0)} km, ${air} landings`);
  for (const [k, list] of [...why].sort((a, b) => b[1].length - a[1].length)) console.log(`${String(list.length).padStart(4)} x ${k}   ${list.slice(0, 5).join('  ')}`);
  const count = new Map();
  for (const o of odd) count.set(o.split(' at ')[0].replace(/[\d.]+/g, '#'), [...(count.get(o.split(' at ')[0].replace(/[\d.]+/g, '#')) || []), o]);
  for (const [k, list] of count) console.log(`ODD ${list.length} x ${k}: ${list.slice(0, 4).join(' | ')}`);
}

/** Somebody who can steer and brake, sees what is in front of them, and has no plan. */
function tourist(random, easy) {
  const want = { way: 0, lx: 0, slow: false, until: 0 };
  return (pad, s, t) => {
    for (const k in pad) pad[k] = 0;
    if (s.mode === 1) {
      if (s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      return;
    }
    if (s.mode !== 0) return;
    if (t > want.until) {
      want.way = (random() - 0.5) * 1.5;
      want.until = t + 3 + random() * 6;
    }
    if (s.tick % 10 === 0) {
      const v = Math.max(3, s.speed);
      const back = s.switched ? -1 : 1;
      const vx = s.speed > 1 ? s.v.x : s.f.x * back;
      const vz = s.speed > 1 ? s.v.z : s.f.z * back;
      const going = Math.atan2(vz, vx);
      const far = Math.min(45, 7 + v * 1.9);
      let best = -Infinity;
      for (let a = -1.1; a <= 1.11; a += 0.11) {
        const cx = Math.cos(going + a);
        const cz = Math.sin(going + a);
        let clear = far;
        let y = s.base.y;
        for (let d = 1.5; d < far; d += 1.5) {
          const x = s.p.x + cx * d;
          const z = s.p.z + cz * d;
          const h = W.height(x, z);
          if (W.treeAt(x, z, 1) || h - y > 1.5 || y - h > (easy ? 4 : 9)) {
            clear = d;
            break;
          }
          y = h;
        }
        const drop = s.base.y - W.height(s.p.x + cx * 8, s.p.z + cz * 8);
        const score = clear * 2 - Math.abs(a) * 7 - Math.abs(a - want.way * 0.5) * 3 + Math.min(4, drop) * (s.speed < 12 ? 2 : -1);
        if (score > best) {
          best = score;
          want.lx = Math.max(-1, Math.min(1, a * 2.4));
          want.slow = clear < far * 0.55;
        }
      }
    }
    pad.lx = want.lx;
    const most = easy ? 12 : 18;
    if (s.speed > most || (want.slow && s.speed > 7)) {
      pad.ly = -1;
      pad.lx = Math.max(-0.6, Math.min(0.6, pad.lx));
    } else if (s.speed < 5) pad.push = 1;
  };
}

if (what === 'tour') {
  const random = makeRandom(Number(dice));
  const falls = [];
  const stuck = [];
  let meters = 0;
  const gone = [0, 0]; // careful ones on Cruise, faster ones on Session
  let air = 0;
  let seconds = 0;
  const from = Object.keys(W.PLACES);
  for (let n = 0; n < Number(many); n++) {
    const easy = n % 2 === 0;
    const hands = tourist(random, easy);
    // Half of them start at a place on the map, half anywhere at all.
    const start = n % 4 < 2 ? { place: from[Math.floor(random() * from.length)] } : { from: [300 + random() * 4300, 120 + random() * 3760, 0, 3] };
    if (start.from) {
      const [X, Z] = start.from;
      W.sample(X - 2140, Z - 3240, s);
      start.from[2] = (Math.atan2(s.nx, -s.nz) * DEG + 360) % 360; // straight down the hill
      if (W.treeAt(X - 2140, Z - 3240, 1.5)) continue;
    }
    let still = 0;
    let lastFall = -1;
    const r = ride({
      ...start, seconds: 90, help: easy ? 'cruise' : 'session', hands, tour: true,
      stop(me, t) {
        still = me.speed < 0.7 && me.mode === 0 && me.going <= 0 ? still + 1 / 240 : 0;
        if (me.mode === 2 && t - lastFall > 2) {
          lastFall = t;
          falls.push({ why: me.why, X: mapX(me.p.x), Z: mapZ(me.p.z), easy, place: start.place || '' });
        }
        if (still > 6) {
          const slope = Math.acos(Math.min(1, me.n.y)) * DEG;
          if (mapX(me.p.x) < 4650 && mapX(me.p.x) > 330) stuck.push(`${mapX(me.p.x).toFixed(0)},${mapZ(me.p.z).toFixed(0)} (${slope.toFixed(0)} deg, from ${start.place || 'anywhere'})`);
          return true;
        }
        return W.offTheMap(me.p.x, me.p.z);
      },
    });
    const before = meters;
    for (let i = 1; i < r.run.length; i++) meters += Math.min(4, Math.hypot(r.run[i][0] - r.run[i - 1][0], r.run[i][1] - r.run[i - 1][1]));
    gone[easy ? 0 : 1] += meters - before;
    air += r.events.filter((e) => e.what === 'lands').length;
    seconds += r.seconds;
  }
  const km = meters / 1000;
  console.log(`${many} tours, ${km.toFixed(0)} km in ${(seconds / 60).toFixed(0)} minutes: ${air} jumps (${(air / km).toFixed(1)} a km), ${falls.length} falls (one every ${(km / Math.max(1, falls.length)).toFixed(1)} km), ${stuck.length} stuck`);
  const mine = [falls.filter((f) => f.easy).length, falls.filter((f) => !f.easy).length];
  console.log(`careful on Cruise: one fall every ${(gone[0] / 1000 / Math.max(1, mine[0])).toFixed(1)} km. Faster on Session: one every ${(gone[1] / 1000 / Math.max(1, mine[1])).toFixed(1)} km`);
  const by = new Map();
  for (const f of falls) {
    const k = f.why.replace(/[\d.]+/g, '#');
    by.set(k, [...(by.get(k) || []), `${f.X.toFixed(0)},${f.Z.toFixed(0)}${f.place ? `(${f.place})` : ''}`]);
  }
  for (const [k, list] of [...by].sort((a, b) => b[1].length - a[1].length)) console.log(`${String(list.length).padStart(4)} x ${k}   ${list.slice(0, 8).join('  ')}`);
  if (stuck.length) console.log('stuck:', stuck.slice(0, 12).join('  '));
}
