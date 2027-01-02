// Points (p.57): "every trick is worth difficulty times style times landing". From 100 for a clean 180 to more than a
// million for a whole run without a pause.
//
//   const score = makeScore(skier);
//   score.tell(type, a, b, c);      everything the skier says (skier.on)
//   score.step();                   after every step of the skiing
//   score.by = 3;                   everything counts three times for a while (secrets.js)
//   score.on = (type, item) => {}   'scored', 'bank', 'lost', 'flow', 'flowend'
//
// What you do one after another is a combination. Everything new in it raises the number that all of it is multiplied
// with. On the snow a clock runs, and what you do down there (links.js) winds it up again. Fall and it is gone. Let the
// clock run out and it is yours.
//
// A combination that gets big enough puts you in flow: three times the points, and skier.rush, which makes you faster.
// This only watches. It makes nothing new while you ski but the names of tricks.

import { AIR, DOWN, GROUND } from './legs.js';
import { makeLinks } from './links.js';
import { STEP } from './numbers.js';

export const CLOCK = 5; // seconds on the snow until a combination is over
export const FLOW_AT = 25000; // points in one combination
export const FLOW_TIMES = 3;
const PROUD = 20000; // points in one combination after which both hands go to the helmet
export const FLOW_LASTS = 24; // seconds, if nothing else happens
const FLOW_MORE = 0.3; // how much of that a landed trick gives back
const RUSH_IN = 2.5; // seconds until you have all of the speed
const RUSH_OUT = 4;
const SEEN = 48; // things of one combination that are remembered by name
const FADES = 0.9; // how much of having done a thing is still there after each other thing...
const TIRED = 0.6; // ...and how much that counts, next to having done it in this same combination
const LEAST = 4; // times half: the same again is never worth less than a sixteenth
const PROPER = 600; // points of its own. A trick worth less than that lifts the number less...
const SMALL = 0.35; // ...but never less than this. Otherwise ten little hops in a row would be as good as ten big jumps
export const LANDING = { stomped: 1.2, clean: 1, 'hand drag': 0.7, sketchy: 0.5, '': 0.5, crash: 0 };

/** "10 for every 180 degrees. 25 for the first flip, 35 for the second, 45 for the third, and 10 more each time after that." */
export function difficulty({ degrees, flips, switched = false, other = false, changes = 0, grabs = 0, air = 0 }) {
  let d = Math.round(degrees / 180) * 10;
  for (let i = 0; i < flips; i++) d += 25 + 10 * i;
  if (switched) d += 10;
  if (other) d += 10;
  d += 15 * changes + 5 * Math.max(0, grabs - 1);
  return Math.max(d, 7 * air); // a long straight air is worth something too
}

/** Hard things are worth much more than easy ones: 100 for a 180, 950 for a flip, 4,000 for a double cork 1080. */
export const worth = (d) => (d < 6 ? 0 : 100 * (d / 10) ** 1.5);

const makeItem = () => ({ kind: '', name: '', key: '', points: 0, base: 0, times: 1, fresh: false, grade: '', at: 0, air: 0, going: false });

export function makeScore(s) {
  const links = makeLinks(s);
  const items = Array.from({ length: SEEN }, makeItem);
  const combo = {
    on: false, sum: 0, kinds: 0, times: 1, points: 0, // points is what it would bring right now
    left: 0, // of the clock, 1 to 0
    count: 0, began: 0, items,
  };
  const known = new Map(); // how often you have done each thing since you came here, and which one it was when you did it last
  let told = 0;
  const flow = { on: false, waits: false, left: 0, began: -9, due: FLOW_AT, times: 1, level: 0 }; // waits: the dive is still to come (view/flow/flow.js)
  let held = 0; // seconds of this flight with a hand on a ski...
  let tweaked = 0; // ...and with the feet somewhere they have to be held
  let hand = false; // over one hand
  let lastDir = 0;

  const score = { total: 0, best: 0, by: 1, combo, flow, links, on: () => {}, tell, step, reset, bank };

  /**
   * How often have you done this lately? Whoever goes back to the same jump for the same trick again and again gets less and
   * less for it, and after a dozen other things it is nearly new.
   */
  function lately(key) {
    let k = known.get(key);
    if (!k) known.set(key, (k = { often: 0, last: 0 }));
    const often = k.often * FADES ** (told - k.last);
    k.often = often + 1;
    k.last = told++;
    return often;
  }

  /**
   * One more thing done. `hard` is its worth before anything is multiplied, `clock` how much of the time it gives back, and
   * `raise` how much a new link lifts the number that everything is multiplied with.
   */
  function add(kind, name, key, hard, grade = '', clock = 1, raise = 1) {
    if (!(hard > 0)) return null;
    if (!combo.on) {
      combo.on = true;
      combo.sum = combo.kinds = combo.count = 0;
      combo.times = 1;
      combo.began = s.time;
    }
    let before = 0;
    const far = Math.min(combo.count, SEEN);
    for (let i = 0; i < far; i++) if (items[i].key === key) before++;
    const item = items[combo.count % SEEN];
    combo.count++;
    item.kind = kind;
    item.name = name;
    item.key = key;
    item.grade = grade;
    item.at = s.time;
    item.fresh = before === 0;
    const old = 0.5 ** Math.min(LEAST, Math.max(before, lately(key) * TIRED)); // the same again is worth half...
    item.base = Math.round((hard * score.by * old) / 10) * 10;
    if (item.fresh) combo.kinds += kind === 'link' ? raise : Math.max(SMALL, Math.min(1, hard / PROPER));
    combo.sum += item.base;
    combo.left = Math.min(1, combo.left + clock * Math.max(0.4, 0.75 ** before));
    count();
    item.times = combo.times * flow.times;
    item.points = item.base * item.times;
    score.on('scored', item);
    if (flow.on) flow.left = Math.min(1, flow.left + FLOW_MORE * (kind === 'link' ? 0.25 : 1) * old); // ...and keeps you in flow half as long
    else if (combo.sum * combo.times >= flow.due) begin();
    return item;
  }

  /** The last link went on for a while. That is more points, but not one more thing. */
  function longer(points) {
    if (!combo.on) return;
    combo.sum += Math.round((points * score.by) / 10) * 10;
    count();
  }

  function count() {
    combo.times = Math.max(1, Math.floor(combo.kinds));
    combo.points = combo.sum * combo.times * flow.times;
  }

  function begin() {
    flow.on = true;
    flow.left = 1;
    flow.began = s.time;
    flow.times = FLOW_TIMES;
    count();
    score.on('flow', null);
  }

  function end() {
    if (!flow.on) return;
    flow.on = false;
    flow.left = 0;
    flow.times = 1;
    flow.due = combo.on ? combo.sum * combo.times * 2 + FLOW_AT : FLOW_AT; // the same combination has to earn it again
    count();
    score.on('flowend', null);
  }

  /** It is yours. */
  function bank() {
    if (!combo.on) return 0;
    const points = Math.round(combo.points);
    combo.on = false;
    combo.left = 0;
    score.total += points;
    if (points > score.best) score.best = points;
    if (points >= PROUD) s.wonAt = s.time;
    combo.points = points;
    links.fresh();
    score.on('bank', combo);
    combo.sum = combo.kinds = combo.points = 0;
    combo.times = 1;
    if (!flow.on) flow.due = FLOW_AT;
    return points;
  }

  function lose() {
    links.clear();
    if (combo.on) {
      combo.on = false;
      score.on('lost', combo);
      combo.sum = combo.kinds = combo.points = combo.left = 0;
      combo.times = 1;
    }
    end();
    flow.due = FLOW_AT;
  }

  /** A new run: nothing left of the last one. */
  function reset() {
    links.clear();
    combo.on = false;
    combo.sum = combo.kinds = combo.count = combo.points = combo.left = score.total = 0;
    combo.times = 1;
    known.clear();
    told = 0;
    end();
    flow.due = FLOW_AT;
    s.rush = 0;
  }

  /** "Style runs from 0.6 to 1.6": holding the grab, showing it, and leaving the lip at the right moment. */
  function style(air) {
    const of = Math.max(0.3, air - 0.5); // nobody can hold on in the first and the last moments
    const pop = Math.abs(s.last.popError);
    return 0.6 + 0.5 * Math.min(1, held / (of * 0.75)) + 0.3 * Math.min(1, tweaked / (of * 0.6)) + 0.2 * (pop < 0.05 ? 1 : pop < 0.1 ? 0.5 : 0);
  }

  function landed(grade, name) {
    const a = s.flight;
    const { air } = s.last;
    const how = LANDING[grade] ?? 1;
    if (!name || a.fromRail || links.small()) return; // steel and everything off the flat counts as it is done (links.js)
    const dir = Math.abs(a.turns) > 90 ? Math.sign(a.dir) : 0;
    const d = difficulty({
      degrees: s.last.degrees, flips: a.dipsSeen, switched: a.switched, other: dir !== 0 && lastDir !== 0 && dir !== lastDir, grabs: s.grabs.length, air,
    }) + (hand ? 20 : 0);
    if (dir !== 0) lastDir = dir;
    const item = add(a.wall ? 'wall' : 'air', name, name, worth(d) * style(air) * how * (0.8 + 0.25 * air), grade);
    if (item) item.air = air;
  }

  function tell(type, a, b, c) {
    if (type === 'takeoff') {
      held = tweaked = 0;
      if (s.flight.hand === 0) hand = false;
    } else if (type === 'plant') hand = true;
    else if (type === 'land') {
      landed(b, c);
      hand = false;
    } else if (type === 'fall') lose();
    else if (type === 'place') {
      bank();
      reset();
    } else if (type === 'back') {
      // What you had before you went back is still yours. But nobody gets out of a landing that way, or out of the gorge.
      if (s.mode === AIR || s.mode === DOWN) lose();
      else bank();
    }
    links.tell(type, a, b, c);
  }

  function step() {
    const dt = STEP;
    const { mode } = s;
    if (mode === AIR) {
      const [l, r] = s.grab;
      if (l.hold > 0.5 || r.hold > 0.5) {
        held += dt;
        const f = s.feet;
        if (Math.abs(f.lx) + Math.abs(f.ly) + Math.abs(f.rx) + Math.abs(f.ry) > 0.7) tweaked += dt;
      }
    } else if (mode === DOWN) s.rush = 0;

    const link = links.step(dt);
    if (link && link.more) longer(link.worth);
    else if (link) add(link.kind, link.name, link.key, link.worth, link.grade, link.clock, link.raise);
    if (link && link.ends && combo.on) {
      combo.sum *= 1.1; // stopped on purpose, in a cloud of your own, and that is a tenth more
      count();
      bank();
    }

    if (combo.on) {
      const busy = mode !== GROUND || links.busy;
      if (!busy) combo.left -= (dt / CLOCK) * links.runs * (s.speed < 3 ? 2.5 : 1) * (flow.on ? 0.7 : 1);
      if (combo.left <= 0) bank();
    }
    if (flow.on) {
      if (mode === GROUND) flow.left -= dt / FLOW_LASTS;
      if (flow.left <= 0) end();
    }
    flow.level += ((flow.on ? 1 : 0) - flow.level) * Math.min(1, dt * 3);
    // It never goes away in the air: the throw at the lip has counted on those legs.
    if (flow.on && mode !== DOWN) s.rush = Math.min(1, s.rush + dt / RUSH_IN);
    else if (mode === GROUND) s.rush = Math.max(0, s.rush - dt / RUSH_OUT);
  }

  return score;
}
