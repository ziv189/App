// The Bake-Off: a competition with judges. You start by skiing through the gate at the top. A run is over under the arch in
// the stadium, or when you have fallen and are not back on your skis six seconds later. There are three runs, the best one
// counts, and seven others have been there before you.
//
//   const event = makeEvent(skier);
//   event.tell(type, a, b, c);      everything the skier says (skier.on)
//   event.step();                   after every step of the skiing
//   event.on = (type, now) => {}    'start', 'finish', 'mark', 'end'
//   event.now                       null, or what is going on (makeNow)
//   event.last                      the one before, once it is over
//
// The judges don't read your points. They look at five things: how high, how hard, how many different things, how clean you
// land, and how well one thing runs into the next. Every one of them has a soft spot for one of the five. The best and the
// worst of their numbers are taken away, and what is left is your mark.
//
// Like score.js this only watches. Chance comes from a fixed dice, so the same runs always end in the same place.

import { CONTESTS } from './land/regions/park-contests.js';
import { gx, gz } from './land/map.js';
import { arrow } from './land/frames.js';
import { GROUND } from './legs.js';
import { STEP } from './numbers.js';
import { makeRandom } from './random.js';
import { difficulty } from './score.js';

export const RUNS = 3;
export const UP_AGAIN = 6; // seconds you have to get up after a fall
const THINK = 2.5; // seconds until the judges hold up their numbers...
const QUICK = 1; // ...and when you went back to the gate yourself: it is two seconds away, and you want to read them before that
const WAIT = 240; // seconds between two runs until they stop waiting for you
const SEEN = 32; // things of one run that are remembered
const TINY = 0.55; // seconds: a shorter hop is nothing to a judge

/** How good a landing is to a judge. */
const CLEAN = { stomped: 1, clean: 0.88, 'hand drag': 0.5, sketchy: 0.25 };
/** What counts how much: height, difficulty, variety, landing, flow... */
const TASTE = [0.2, 0.33, 0.17, 0.18, 0.12];
const SOFT = 0.12; // ...and how much more the one thing counts that a judge has come for
const AGAIN = 0.6; // the same trick again is worth so much less
const STEEP = 1.37; // the last points are the hardest to get
const TOP = 1.12;
const FALL = 0.85; // what is left of a mark for every fall on the way...
const SHORT = 0.75; // ...and if you never get to the arch

/** Who else is there, and the mark of their best run on an ordinary day, and how much it goes up and down. */
const OTHERS = [
  ['Ginger Grater', 87, 4], ['Colin Ander', 78, 5], ['Patty Pann', 67, 5], ['Basil Stock', 60, 6], ['Sue Flay', 52, 7],
  ['Roland Pinn', 43, 8], ['Phyllis Dough', 32, 9],
];

const clamp = (x) => Math.max(0, Math.min(1, x));

/** One of the axes, one of the directions: what kind of thing was it? */
export function family(name) {
  const line = name.toLowerCase();
  const side = line.includes('alley-oop') ? 'up the hill' : line.includes('left') ? 'left' : line.includes('right') ? 'right' : '';
  for (const word of ['back flip', 'front flip', 'lincoln loop', 'flatspin', 'misty', 'rodeo', 'bio', 'cork']) if (line.includes(word)) return `${side} ${word}`;
  return side ? `${side} spin` : 'air';
}

const makeHit = () => ({ name: '', kind: '', air: 0, hard: 0, clean: 0, good: 0, from: 0, to: 0 });

/**
 * What the judges make of a run. `hits` are the things you did, `count` how many, `full` how many of them a whole run has,
 * and `pause` how many seconds may lie between two of them. Writes the five into `parts`, 0 to 1, and returns the mark.
 */
export function judgeRun(hits, count, { full, pause }, falls, whole, parts) {
  let high = 0;
  let hard = 0;
  let clean = 0;
  let runs = 0;
  let names = 0;
  let kinds = 0;
  // Only the best ones count, as many as a run has. So nobody loses anything with a small one in between.
  for (let i = 0; i < count; i++) {
    const a = hits[i];
    let before = 0;
    let newKind = true;
    for (let k = 0; k < i; k++) {
      if (hits[k].name === a.name) before++;
      if (hits[k].kind === a.kind) newKind = false;
    }
    if (before === 0) names++;
    if (newKind) kinds++;
    a.good = (1 - Math.exp(-a.hard / 55)) * AGAIN ** before;
    if (i > 0) runs += 1 - clamp((a.from - hits[i - 1].to - pause) / 4);
  }
  for (let n = 0; n < full; n++) {
    let best = -1;
    for (let i = 0; i < count; i++) if (hits[i].good >= 0 && (best < 0 || hits[i].good * 2 + hits[i].air > hits[best].good * 2 + hits[best].air)) best = i;
    if (best < 0) break;
    const a = hits[best];
    high += clamp((a.air - 0.7) / 1.9);
    hard += a.good;
    clean += a.clean;
    a.good = -1;
  }
  parts.height = high / full;
  parts.difficulty = hard / full;
  parts.variety = clamp((names + kinds - 1) / (full * 1.3));
  parts.landing = clean / full;
  parts.flow = clamp(runs / (full - 1));
  const five = [parts.height, parts.difficulty, parts.variety, parts.landing, parts.flow];
  const left = FALL ** falls * (whole ? 1 : SHORT);
  let sum = 0;
  let most = 0;
  let least = 100;
  for (let j = 0; j < 5; j++) {
    let mark = 0;
    for (let i = 0; i < 5; i++) mark += five[i] * (TASTE[i] * (1 - SOFT) + (i === j ? SOFT : 0));
    mark = Math.round(clamp(TOP * mark ** STEEP * left) * 100);
    parts.judges[j] = mark;
    sum += mark;
    most = Math.max(most, mark);
    least = Math.min(least, mark);
  }
  return Math.round(((sum - most - least) / 3) * 10) / 10;
}

/** The seven others. `dice` is a different number for every competition. */
export function field(dice) {
  const random = makeRandom(dice);
  return OTHERS.map(([name, usual, varies]) => ({ name, best: Math.round(Math.min(97, usual + (random() + random() - 1) * varies * 1.6) * 10) / 10 }));
}

const makeNow = (c, dice) => ({
  key: c.key, name: c.name, run: 0, going: false, time: 0, marks: [null, null, null], best: 0, place: 8,
  others: field(dice), // { name, best }
  parts: { height: 0, difficulty: 0, variety: 0, landing: 0, flow: 0, judges: [0, 0, 0, 0, 0] }, // what the last mark is made of
  whole: false, // did the last run end under the arch?
});

const LINES = CONTESTS.map((c) => ({ ...c, gate: line(c.gate), arch: line(c.arch) }));
function line({ x, z, faces, half }) {
  const [fx, fz] = arrow(faces);
  return { x: gx(x), z: gz(z), fx, fz, half };
}
/** Meters behind this line, or NaN when you are not between its posts. */
function behind(l, p) {
  const t = (p.z - l.z) * l.fx - (p.x - l.x) * l.fz;
  return Math.abs(t) > l.half ? NaN : (p.x - l.x) * l.fx + (p.z - l.z) * l.fz;
}

export function makeEvent(s) {
  const hits = Array.from({ length: SEEN }, makeHit);
  const was = LINES.map(() => NaN); // meters behind every gate, one step ago
  let count = 0;
  let falls = 0;
  let contest = null;
  let ahead = NaN; // and behind the arch
  let downAt = -1; // since when you have been lying there
  let leftAt = 0; // when you last left the snow
  let thinks = 0; // seconds until the judges are done
  let waits = 0;
  let held = 0; // how many competitions there have been
  let cuts = 0;

  const event = { now: null, last: null, on: () => {}, tell, step, quit: end };

  function start(c) {
    if (event.now && contest !== c) end();
    if (!event.now) {
      contest = c;
      event.now = makeNow(c, 1000 * (LINES.indexOf(c) + 1) + held++);
    }
    const { now } = event;
    if (thinks > 0) mark();
    if (event.now !== now) return start(c); // that was the last mark, so this is a new competition
    now.run++;
    now.going = true;
    now.whole = false;
    now.time = 0;
    count = falls = 0;
    downAt = -1;
    ahead = NaN;
    event.on('start', now);
    return undefined;
  }

  function finish(whole, think = THINK) {
    const { now } = event;
    now.going = false;
    now.whole = whole;
    thinks = think;
    waits = 0;
    event.on('finish', now);
  }

  function mark() {
    const { now } = event;
    thinks = 0;
    const m = judgeRun(hits, count, contest, falls, now.whole, now.parts);
    now.marks[now.run - 1] = m;
    now.best = Math.max(now.best, m);
    now.place = 1;
    for (const o of now.others) if (o.best >= now.best) now.place++;
    event.on('mark', now);
    if (now.run === RUNS) end();
  }

  function end() {
    const { now } = event;
    if (!now) return;
    if (now.going) finish(false);
    if (thinks > 0 && now.marks[now.run - 1] === null) {
      thinks = 0;
      mark();
      if (event.now !== now) return; // that was the last one, and it has told everybody
    }
    event.last = now;
    event.now = contest = null;
    event.on('end', now);
  }

  /** Somebody has landed something. */
  function landed(grade, name) {
    const { last, flight: f } = s;
    if (!name || last.air < TINY || !(grade in CLEAN)) return;
    const hit = hits[Math.min(count, SEEN - 1)];
    count = Math.min(count + 1, SEEN);
    hit.name = name;
    hit.kind = family(name);
    hit.air = last.air;
    hit.hard = difficulty({ degrees: last.degrees, flips: f.dipsSeen, switched: f.switched, grabs: s.grabs.length + 1, air: last.air }) + (s.grabs.length ? 4 : 0);
    hit.clean = CLEAN[grade];
    hit.to = s.time;
    hit.from = leftAt;
  }

  function tell(type, a, b, c) {
    const going = event.now !== null && event.now.going;
    if (type === 'takeoff') leftAt = s.time;
    else if (type === 'place') {
      // Picked on the map: this one again, another one, or something else altogether.
      if (going) finish(false);
      if (event.now && a !== event.now.key) end();
    } else if (!going) return;
    else if (type === 'land') landed(b, c);
    else if (type === 'fall') {
      falls++;
      downAt = s.time;
    } else if (type === 'back' && a !== 2) finish(false, QUICK); // back to the marker, and not only back on your feet
  }

  function step() {
    const { p } = s;
    // Whoever was put somewhere else has not skied through anything.
    const jumped = s.cuts !== cuts;
    cuts = s.cuts;
    for (let i = 0; i < LINES.length; i++) {
      const far = behind(LINES[i].gate, p);
      const through = !jumped && was[i] < 0 && far >= 0;
      was[i] = far;
      if (through && !(event.now && event.now.going)) start(LINES[i]);
    }
    const { now } = event;
    if (now === null) return;
    if (now.going) {
      now.time += STEP;
      if (downAt >= 0) {
        if (s.mode === GROUND && s.going <= 0) downAt = -1;
        else if (s.time - downAt > UP_AGAIN) return finish(false);
      }
      const far = behind(contest.arch, p);
      const through = !jumped && ahead < 0 && far >= 0;
      ahead = far;
      if (through) finish(true);
    } else if (thinks > 0) {
      if ((thinks -= STEP) <= 0) mark();
    } else if ((waits += STEP) > WAIT) end();
  }

  return event;
}
