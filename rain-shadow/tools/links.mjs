// Riders who never stop doing something: tricks over the jumps, and presses, butters, slashes and hands on the snow between
// them. How long does one combination live, how far does its number climb, and who falls?
//
//   node tools/links.mjs <place> [--tries 30] [--help cruise] [--limit real] [--dice 5] [--meters 800] [--seconds 60] [--aside 10] [--without] [--tell] [--who good] [--rush 2.5] [--way "x,z x,z ..."]
//
// --without leaves out everything between the jumps, so the two can be compared. --tell writes down the best run. --who first, good or superb: everybody is
// one of those. --aside
// starts so many meters to the right of the middle.

import { ride } from './try.mjs';
import { makeScore } from '../src/sim/score.js';
import { makeRandom } from '../src/sim/random.js';
import { SLIM, TUCK } from '../src/sim/air.js';
import * as W from '../src/sim/world.js';

/** Seconds of snow until the next edge, as somebody knows who has been down here before. */
function snowAhead(s, most = 6) {
  const lag = 0.03;
  const { v, base } = s;
  const y = (i) => W.height(base.x + v.x * lag * i, base.z + v.z * lag * i);
  for (let i = 0; i * lag < most; i++) {
    const a = y(i);
    if (a + (a - y(i - 1)) * 3 - 4.9 * (3 * lag) ** 2 - y(i + 3) > 0.06) return i * lag;
  }
  return most;
}

// What one can do on the snow: how long it takes, and what the hands do `t` seconds into it. `side` is 1 or -1.
const both = (pad, y) => { pad.ly = pad.ry = y; };
const bumper = (pad, side) => { pad[side > 0 ? 'lb' : 'rb'] = 1; };
const MOVES = {
  'tail press': [1.1, (pad, t) => both(pad, -1)],
  'nose press': [1.1, (pad, t) => both(pad, 1)],
  'butter 180': [1.35, (pad, t, side) => { both(pad, side); if (t > 0.3 && t < 0.62) bumper(pad, side); }],
  'butter 360': [2.3, (pad, t, side) => { if (t < 1.25) both(pad, side); if (t > 0.3 && t < 1.05) bumper(pad, side); }],
  slash: [0.85, (pad, t, side) => { if (t < 0.32) Object.assign(pad, { lx: 0.71 * side, ly: -0.71 }); }],
  'half turn': [0.8, (pad, t, side) => { if (t < 0.3) bumper(pad, side); }],
  '360 on the snow': [1.3, (pad, t, side) => { if (t < 0.3 || (t > 0.45 && t < 0.55)) bumper(pad, side); }],
  layback: [0.9, (pad, t) => { if (t < 0.75) Object.assign(pad, { ly: -1, lt: 1, rt: 1 }); }],
  'hand drag': [1, (pad, t, side, s) => { if (t < 0.65) { const way = s.switched ? -1 : 1; pad.lx = 0.6 * side * way; pad[pad.lx > 0 ? 'rt' : 'lt'] = 1; } }],
  hop: [1, (pad, t, side) => { if (t < 0.42) { pad.lt = pad.rt = 0.95; if (t > 0.1) bumper(pad, side); } }],
};

/** Lines that do not go straight on to their end. */
const BENDS = { seven: [[1545, 3850], [1508, 3849], [1474, 3841], [1226, 3698]] };
/**
 * Three people. `slop` seconds are how far off their hands are, `links` how often they do something on the snow when there is
 * time, `pops` how often they remember to pop, `kinds` what they throw, `hold` how long they wind up.
 */
export const PEOPLE = {
  first: { slop: 0.11, links: 0.12, pops: 0.6, kinds: ['straight', 'straight', 'spin'], hold: 0.3, far: 360, grabs: 0.5, moves: ['slash', 'half turn', 'hand drag', 'hop'] },
  good: { slop: 0.04, links: 0.4, pops: 0.95, kinds: ['straight', 'spin', 'spin', 'flip', 'cork'], hold: 0.45, far: 720, grabs: 0.7 },
  superb: { slop: 0.015, links: 1, pops: 1, kinds: ['spin', 'cork', 'cork', 'flip'], hold: 0.75, far: 9999, grabs: 0.9 },
};

const known = new Map();
/** Every jump of a line for somebody who only pops: where it throws you, and how long that is. */
function jumpsOf(place, help, limit, meters, way, seconds) {
  const key = `${place} ${help} ${limit} ${way}`;
  if (known.has(key)) return known.get(key);
  const P = W.PLACES[place];
  const list = [];
  let from = null;
  ride({
    place, help, limit, pop: true, seconds, ...(way ? { way } : {}),
    hands(pad, s) {
      if (s.mode === 1 && !from) from = { x: s.p.x, z: s.p.z, air: 0 };
      else if (s.mode !== 1 && from) {
        from.air = s.last.air;
        if (from.air > 0.5) list.push(from);
        from = null;
      }
    },
    stop: (s) => Math.hypot(s.p.x - P.x, s.p.z - P.z) > meters,
  });
  known.set(key, list);
  return list;
}

export function rider({ place, help, limit, random, skill, seconds, meters, aside = 0, links = true, who = null, way = null, rush = null, keep = null }) {
  const P = W.PLACES[place];
  const pick = (list) => list[Math.floor(random() * list.length)];
  const me = who ? PEOPLE[who] : null;
  const slop = me ? me.slop : [0.05, 0.03, 0.015][skill];
  const KINDS = me ? me.kinds : [['straight', 'spin', 'spin'], ['spin', 'spin', 'flip', 'cork'], ['spin', 'cork', 'cork', 'flip']][skill];
  const most = me ? me.far : Infinity; // degrees they would dare
  const jumps = jumpsOf(place, help, limit, meters, way, seconds);
  /** What to do over the next jump, by somebody who knows how long it is. */
  const next = (s) => {
    let air = 0;
    let near = Infinity;
    if (s) for (const j of jumps) {
      const far = Math.hypot(j.x - s.p.x, j.z - s.p.z);
      if (far < near && (j.x - s.p.x) * s.v.x + (j.z - s.p.z) * s.v.z > 0) {
        near = far;
        air = j.air;
      }
    }
    let kind = pick(KINDS);
    if (air < 1.15 && kind === 'cork') kind = 'spin';
    if (air < 1.05 && kind === 'flip') kind = 'spin';
    return { kind, hold: kind === 'straight' || kind === 'flip' ? 0 : (me ? me.hold : [0.25, 0.45, 0.75][skill]) * (0.7 + random() * 0.5), pops: !me || random() < me.pops, dir: pick([1, -1]), y: kind === 'flip' ? pick([-1, -1, 1]) : kind === 'cork' ? -0.55 : 0, grab: me ? (random() < me.grabs ? pick(['lt', 'rt']) : null) : pick(['lt', 'rt', null]), late: (random() - 0.5) * 2 * slop, off: (random() - 0.5) * 2 * slop };
  };
  const out = { combos: [], log: [], falls: [], done: {}, jumps: 0, level: 0, raw: 0, inFlow: 0 };
  let score = null;
  let plan = next(null);
  let air = false, goal = 0, chosen = false;
  let move = null, began = 0, side = 1, rest = 0;
  const lately = [];
  const X = P.x + 2140 - P.fz * aside; // so many meters to the right of the middle
  const Z = P.z + 3240 + P.fx * aside;
  const r = ride({
    ...(aside ? { from: [X, Z, (Math.atan2(P.fx, -P.fz) * 180) / Math.PI, P.speed] } : { place }), help, limit, seconds, keep,
    way: way || [[X + P.fx * 40, Z + P.fz * 40], ...(BENDS[place] ?? [[X + P.fx * 1500, Z + P.fz * 1500]])],
    hands(pad, s, t) {
      if (!score) {
        score = makeScore(s);
        const { on } = s;
        s.on = (type, a, b, c) => { on(type, a, b, c); score.tell(type, a, b, c); };
        score.on = (type, item) => {
          if (type === 'scored') {
            out.log.push(`${s.time.toFixed(1)} ${item.name}${item.grade ? ` ${item.grade}` : ''} ${item.base} x${item.times}`);
            out.done[item.kind] = (out.done[item.kind] || 0) + 1;
            if (item.kind === 'link') out.done[item.name] = (out.done[item.name] || 0) + 1;
          } else if (type === 'bank' || type === 'lost') {
            out.combos.push({ long: s.time - item.began, times: item.times, count: item.count, points: type === 'bank' ? item.points : 0, type });
            out.log.push(`${s.time.toFixed(1)} == ${type} ${Math.round(item.points)} after ${(s.time - item.began).toFixed(1)} s`);
          } else {
            if (type === 'flow') out.level = Math.max(out.level, item);
            out.log.push(`${s.time.toFixed(1)} ** ${type}${type === 'flow' ? ` ${item}` : ''}`);
          }
        };
      }
      score.step();
      if (score.combo.on) out.raw = Math.max(out.raw, score.combo.sum * score.combo.times);
      if (score.flow.on) out.inFlow += 1 / 240;
      if (rush !== null) s.rush = rush; // as fast and as high as at some level of flow, all the way down
      const f = s.flight;
      if (s.mode === 0 || s.mode === 3) {
        if (air) {
          air = false;
          chosen = false;
          rest = t + 0.25;
        }
        goal = 0;
        if (!chosen && !(s.mode === 0 && s.lipIn > 1)) {
          chosen = true;
          plan = next(s);
        }
        const ends = s.mode === 3 ? (s.slide.way > 0 ? s.slide.rail.length - s.slide.at : s.slide.at) / Math.max(1, s.slide.speed) : s.lipIn;
        if (move && (t - began > move[0] || s.mode === 3 || s.lipIn < 0.85)) {
          move = null;
          rest = t + 0.1;
        }
        if (links && !move && s.mode === 0 && t > rest && s.lipIn > 1 && s.speed > 6 && s.pivot === 0) {
          const free = snowAhead(s) - 1;
          const names = (me?.moves ?? Object.keys(MOVES)).filter((n) => MOVES[n][0] < free && !lately.includes(n) && (n !== 'slash' || s.speed > 11));
          rest = t + 0.2;
          if (names.length && me && random() > me.links) rest = t + 1;
          else if (names.length) {
            const name = pick(names);
            lately.push(name);
            if (lately.length > 5) lately.shift();
            move = MOVES[name];
            began = t;
            side = name === 'hand drag' && Math.abs(pad.lx) > 0.05 ? Math.sign(pad.lx) * (s.switched ? -1 : 1) : pick([1, -1]); // back to the middle
          }
        }
        if (move) {
          if (!['hand drag', 'slash'].some((n) => MOVES[n] === move)) pad.lx *= 0.6;
          move[1](pad, t - began, side, s);
          return;
        }
        if (s.mode === 3 && links && s.slide.time > 0.15 && s.slide.time < 0.25 && ends > 0.9 && plan.dir > 0) pad.lb = 1;
        if (plan.pops && ends < 0.8 && ends > Math.max(0.004, plan.late + 0.02)) pad.lt = pad.rt = 0.95;
        if (ends < plan.hold) bumper(pad, plan.dir);
        if (plan.y && ends < 0.25) both(pad, plan.y);
      } else if (s.mode === 1) {
        if (!air) out.jumps++;
        air = true;
        move = null;
        // How far round will it be by the landing, opened up now, and folded up as long as there is time?
        const left = s.landIn + plan.off;
        if (plan.kind !== 'straight' && f.thrown && !f.half && !f.planned) {
          const over = plan.kind !== 'spin' && f.leant;
          const total = Math.hypot(f.L.x, f.L.y, f.L.z) * (over ? 1 : SLIM) * 57.3;
          const is = Math.abs(f.dips) + (over ? 0 : Math.abs(f.turns));
          const step = over ? 360 : 180;
          const opened = is + total * (left + (s.tuck / 4.4) * (TUCK - 1) * s.tuck * 0.5);
          const folded = is + total * (left + (TUCK - 1) * Math.max(0, left - 0.35));
          if (!goal && s.airTime > 0.25) goal = Math.max(Math.ceil((opened - 30) / step) * step, skill > 0 ? Math.min(most, Math.floor((folded - 20) / step) * step) : 0);
          const needs = goal - opened;
          if (goal && needs > 4 && left > 0.1) {
            // A hand on a ski folds you halfway. If that is enough, it is the better way to get there.
            if (plan.grab && total * (TUCK - 1) * 0.6 * Math.max(0, left - 0.4) > needs) pad[plan.grab] = 1;
            else pad.lt = pad.rt = 0.85;
          }
        } else if (plan.grab && s.airTime > 0.2 && left > 0.4) pad[plan.grab] = 1;
        if (s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      }
    },
    stop: (s) => Math.hypot(s.p.x - P.x, s.p.z - P.z) > meters || s.time > seconds - 1,
  });
  score.bank();
  out.falls = r.events.filter((e) => e.what === 'falls').map((e) => `${e.more} (${e.X}, ${e.Z}, ${e.t.toFixed(1)} s)`);
  out.total = score.total;
  out.best = score.best;
  out.seconds = r.seconds;
  return out;
}

const ENDS = { starters: 300, mains: 290, flambe: 270, cutlery: 200, grinder: 90, potluck: 262, seven: 1050, stairs: 225 }; // meters to where a line is over

const at = (list, k) => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) * k)] ?? 0;

if (process.argv[1]?.endsWith('links.mjs')) {
  const args = process.argv.slice(2);
  const take = (name, other) => {
    const i = args.indexOf(`--${name}`);
    return i < 0 ? other : args.splice(i, 2)[1];
  };
  const flag = (name) => args.includes(`--${name}`) && Boolean(args.splice(args.indexOf(`--${name}`), 1));
  const [without, tell] = [flag('without'), flag('tell')];
  const [tries, limit, dice, meters, seconds] = [Number(take('tries', 30)), take('limit', 'real'), Number(take('dice', 5)), Number(take('meters', 0)), Number(take('seconds', 60))];
  const only = take('help', null);
  const who = take('who', null);
  const way = take('way', null)?.trim().split(/\s+/).map((p) => p.split(',').map(Number)) ?? null;
  const aside = Number(take('aside', 0));
  const rush = take('rush', null);
  for (const place of args) for (const help of only ? [only] : ['cruise', 'session', 'feet']) {
    const runs = [];
    for (let n = 0; n < tries; n++) runs.push({ skill: n % 3, ...rider({ place, help, limit, who, random: makeRandom(dice * 1000 + n), skill: who ? Object.keys(PEOPLE).indexOf(who) : n % 3, seconds, meters: meters || (way ? 1e9 : ENDS[place] || 500), aside, way, links: !without, rush: rush === null ? null : Number(rush) }) });
    const longest = runs.map((r) => Math.max(0, ...r.combos.map((c) => c.long)));
    const times = runs.map((r) => Math.max(1, ...r.combos.map((c) => c.times)));
    const whys = {};
    for (const r of runs) for (const f of r.falls) { const w = f.replace(/\(.*/, '').replace(/[\d.]+/g, '#').slice(0, 50); whys[w] = (whys[w] || 0) + 1; }
    const done = {};
    for (const r of runs) for (const k in r.done) done[k] = (done[k] || 0) + r.done[k];
    console.log(`${place} ${help} ${without ? 'jumps only' : 'with links'}: ${tries} runs of ${at(runs.map((r) => r.seconds), 0.5).toFixed(0)} s | longest combination, middle ${at(longest, 0.5).toFixed(0)} s, best ${at(longest, 1).toFixed(0)} s | times ${at(times, 0.5)} and ${at(times, 1)} | best combination, middle ${at(runs.map((r) => r.best), 0.5)}, good ${at(runs.map((r) => r.best), 0.9)}, top ${at(runs.map((r) => r.best), 1)} | fell ${[0, 1, 2].map((k) => `${runs.filter((r) => r.skill === k && r.falls.length).length}/${runs.filter((r) => r.skill === k).length}`).join(' ')}`);
    console.log(`   ${Object.entries(done).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
    console.log(`   ${Object.entries(whys).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w, n]) => `${n}x ${w}`).join('; ')}`);
    if (tell) for (const r of runs) if (r.falls.length) console.log(`   fell: ${r.falls[0]} after ${r.log.filter((l) => !l.includes('**')).slice(-5, -1).join(' | ')}`);
    if (tell) console.log(`   ${runs.sort((a, b) => b.best - a.best)[0].log.join('\n   ')}`);
  }
}
