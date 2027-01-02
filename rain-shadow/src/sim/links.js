// What you do between two jumps, and on steel, and what it is worth. It keeps a combination alive.
//
// Three kinds of things are told here. Some go on for a while: a press, a slash, a hand on the snow. They count once they
// have gone on long enough, and when they are over the seconds count too. Some are done at once: half a turn, a hop, a
// branch. And a rail is as many things as you do on it: how you get on, every swap, the slide itself, every trick off it and
// back onto it. So "slide, cork 540 back on, 270 off" is three.
//
// Whoever does the same again helps the clock only half as much, until the next jump. So it has to be something else, and
// that is the whole game. A plain carve, a crouch and going fast are not in here, or holding one key all the way down the
// hill would be the best way to play.

import { GROUND, RAIL } from './legs.js';
import { difficulty, LANDING, worth } from './score.js';
import { treeAt } from './world.js';

const FAST = 5; // m/s: nothing counts while you stand about
const ACROSS = 6; // m/s: slower than this it is stopping and no slash
const TOUCHED = 0.4; // seconds after a landing in which a slash belongs to it
const SMALL = 0.9; // seconds: a hop off the flat is a link, and one that flies longer than this is a jump
const TAPPED = 0.3; // seconds: off a rail sooner than that and you only tapped it
const HOPPED = 0.35; // seconds: less than this is no hop
const BUMP = 0.12; // seconds
const CLOCK = 0.5; // of the whole clock: what a link gives back the first time

const bothHands = (s) => Math.min(s.dragL, s.dragR) > 0.7;
const across = (s) => s.hard > 0.5 || Math.min(Math.abs(s.slipL), Math.abs(s.slipR)) > 0.77 * s.speed;

/** Key, name, seconds before it counts, points for that, points a second after that, and the seconds it pays and stops the clock for. */
const LINKS = [
  { key: 'slash', name: 'Slash', need: 0.2, worth: 150, more: 100, most: 0.7, is: (s) => s.speed > ACROSS && !s.pivot && !s.butter && across(s) },
  { key: 'tail', name: 'Tail press', need: 0.35, worth: 150, more: 150, most: 3, is: (s) => s.pressed > 0 && s.pressing < 0 },
  { key: 'nose', name: 'Nose press', need: 0.35, worth: 200, more: 150, most: 3, is: (s) => s.pressed > 0 && s.pressing > 0 },
  { key: 'drag', name: 'Hand drag', need: 0.35, worth: 120, more: 100, most: 2.5, is: (s) => Math.max(s.dragL, s.dragR) > 0.7 && !bothHands(s) },
  { key: 'layback', name: 'Layback', need: 0.35, worth: 200, more: 100, most: 2.5, is: bothHands },
  { key: 'trees', name: 'Through the trees', need: 1, worth: 120, more: 120, most: 4, is: null },
  // This one goes on by itself, so it only slows the clock.
  { key: 'switch', name: 'Riding switch', need: 0.7, worth: 100, more: 50, most: 4, slow: true, is: (s) => s.switched && !s.pivot },
];
/** Those that are done at once. */
const ONCE = ['landing slash', 'turn', 'butter', 'hand spin', 'hop', 'hand plant', 'whole butter', 'tree'];
const SPINS = [0, 100, 250, 400, 550]; // points for so many half turns on the snow, one right after the other...
const BUTTERS = [0, 400, 700, 900, 1000]; // ...and up on one end of your skis

const upper = (line) => line.charAt(0).toUpperCase() + line.slice(1);
const landed = (grade) => (grade ? LANDING[grade] ?? 1 : 1);
/** kind: 'link', or 'rail' for a thing of its own. raise: how much it lifts the number that everything is multiplied with. more: only points for the one before. clock: what it gives back. ends: the combination is over, and yours. */
const makeLink = () => ({ kind: 'link', name: '', key: '', worth: 0, more: false, grade: '', clock: CLOCK, raise: 0.5, ends: false });

export function makeLinks(s) {
  const going = LINKS.map(() => 0); // seconds
  const gone = LINKS.map(() => 0); // seconds since it was last there, because a bump on the way ends nothing
  const paid = LINKS.map(() => false);
  const names = LINKS.map(() => '');
  const shares = LINKS.map(() => 1); // 1 the first time since the last jump, then a half, and a quarter
  const used = new Map([...LINKS.map((l) => l.key), ...ONCE].map((key) => [key, 0])); // how often since then
  const queue = Array.from({ length: 12 }, makeLink); // what has been told and not handed on yet
  let first = 0;
  let count = 0;
  let near = -9; // when a trunk was last close beside you
  let halves = 0; // half turns on the snow in the one that is going on...
  let onEnd = 0; // ...on one end of the skis: 1 the tips, -1 the tails, and...
  let onHand = false; // ...over one hand
  let off = ''; // what threw you off the flat, if it was no jump
  let railTime = 0;
  let slides = 0; // plain ones in this combination
  let stopped = true;

  const share = (key) => 0.5 ** Math.min(6, used.get(key));
  const use = (key) => used.set(key, used.get(key) + 1);
  const allNew = () => {
    for (const key of used.keys()) used.set(key, 0);
  };
  function put(kind, name, key, points, clock, grade = '') {
    const link = queue[(first + Math.min(count, queue.length - 1)) % queue.length];
    count = Math.min(count + 1, queue.length);
    link.kind = kind;
    link.name = name;
    link.key = key;
    link.worth = points * landed(grade);
    link.clock = clock;
    link.grade = grade;
    link.raise = kind === 'link' ? 0.5 : 1;
    link.more = link.ends = false;
    return link;
  }
  /** One of those that are done at once. */
  function once(what, name, points, grade) {
    put('link', name, name, points, CLOCK * share(what), grade);
    use(what);
  }
  /** A trick onto steel, off it or back onto it is a thing of its own, like a jump. */
  const steel = (word, d, grade) => put('rail', upper(word), word, worth(d), 1, grade);
  /** Sliding, swapping and tapping are links, but every rail is a new one, and they wind the clock right up. */
  const along = (word, d, key = word) => put('link', upper(word), key, worth(d), 1);

  const links = {
    busy: false, // one is going on right now that stops the clock
    runs: 1, // how fast the clock goes otherwise: half as fast while you ride backward
    now: '', // the name of the one that is going on
    list: LINKS,
    /** A combination is over, and everything helps the next one again. */
    fresh() {
      allNew();
      slides = 0;
    },
    /** Is this flight one of these, a hop, over a hand, off the tips, and no jump? */
    get little() { return off !== ''; },
    /** Was the flight that just ended one of these, and no jump? */
    small: () => off !== '' && (off !== 'hop' || s.last.air < SMALL),

    clear() {
      going.fill(0);
      paid.fill(false);
      allNew();
      count = halves = railTime = slides = 0;
      near = -9;
      off = '';
      links.busy = false;
      links.runs = 1;
      links.now = '';
    },

    /** Everything the skier says. */
    tell(type, a, b, c) {
      const f = s.flight;
      const o = s.slide;
      if (type === 'brush' && s.speed > 8) once('tree', 'Tree tap', 160);
      else if (type === 'pivot' && s.butter === 0) {
        if (s.halves <= 1) {
          onEnd = 0;
          onHand = false;
        }
        halves = s.halves;
        if (s.pressed > 0) onEnd = Math.sign(s.pressing);
        if (Math.max(s.dragL, s.dragR) > 0.5) onHand = true;
      } else if (type === 'takeoff') off = f.hand ? 'hand plant' : f.butter && f.tips ? 'whole butter' : f.flat ? 'hop' : '';
      else if (type === 'rail') {
        railTime = 0;
        off = '';
        if (o.word === 'hop') once('hop', 'Hop on it', 60);
        else {
          allNew();
          if (o.word === 'gap') along('gap', 10);
          else if (o.word) steel(o.word, (o.tap !== 0 ? 21 : 8) + difficulty({ degrees: Math.abs(f.dips) + Math.abs(f.turns), flips: f.dipsSeen }) + 5 * s.grabs.length);
        }
      } else if (type === 'swap' && b) along(b, 14);
      else if (type === 'offrail') {
        const which = o.last?.name ?? '';
        if (o.tap !== 0) railTime = 0; // that is told already
        else if (railTime < TAPPED) along('tap', 12, `tap ${which}`);
        // Every rail is a new one. But only to slide over ten of them is still one idea.
        else along('slide', 8 + 9 * Math.min(4, railTime), `slide ${which}`).raise = slides++ === 0 ? 0.5 : 0.15;
        railTime = 0;
        off = '';
      } else if (type === 'land' && b) {
        if (f.fromRail) {
          if (o.word) steel(o.word, 8 + difficulty({ degrees: s.last.degrees, flips: f.dipsSeen }) + 5 * s.grabs.length, b);
        } else if (!links.small()) allNew();
        else if (off !== 'hop') once(off, c, off === 'hand plant' ? 500 : 450, b);
        else if (s.last.degrees > 90) once('hop', c, 80 * Math.round(s.last.degrees / 180) + 40, b);
        else if (s.last.air > HOPPED) once('hop', 'Hop', 50, b);
        off = '';
      }
    },

    /** One step further. Answers the next thing that counts, or null. Never more than one in a step. */
    step(dt) {
      links.busy = false;
      links.runs = 1;
      links.now = '';
      if (s.mode === RAIL) railTime += dt;
      const on = s.mode === GROUND && s.going <= 0;
      const can = (on || s.mode === RAIL) && s.speed > FAST && !s.sand;
      if ((s.tick & 15) === 0) near = can && s.speed > 9 && treeAt(s.p.x, s.p.z, 3.5) ? s.time : near;
      for (let i = 0; i < LINKS.length; i++) {
        const l = LINKS[i];
        if (can && (l.is === null ? s.time - near < 0.9 : l.is(s))) {
          if (going[i] === 0) {
            names[i] = l.key === 'slash' && s.time - s.landedAt < TOUCHED && s.last.air > SMALL ? 'Landing slash' : l.name;
            shares[i] = share(l.key);
          }
          gone[i] = 0;
          going[i] += dt;
          if (l.slow && going[i] < l.need + l.most) links.runs = 0.5;
          if (going[i] < l.need) continue;
          if (going[i] < l.need + l.most * shares[i]) {
            links.busy ||= !l.slow;
            links.now = names[i];
          }
          if (paid[i]) continue;
          paid[i] = true;
          if (names[i] !== l.name) once('landing slash', names[i], 250);
          else put('link', l.name, l.key, l.worth, CLOCK * shares[i]);
          use(l.key);
        } else if (going[i] > 0 && (gone[i] += dt) > BUMP) {
          const more = paid[i] ? Math.round(Math.min(l.most, going[i] - l.need) * l.more * shares[i]) : 0;
          if (more >= 40) put('link', names[i], l.key, more, 0).more = true;
          going[i] = 0;
          paid[i] = false;
        }
      }
      // Round and round on the snow counts once, when it is over.
      if (halves > 0 && on && s.pivot === 0 && s.time - s.pivotAt > 0.15) {
        if (s.speed <= FAST) halves = 0; // round and round on the spot is nothing at all
        else if (onEnd !== 0) once('butter', `${onEnd > 0 ? 'Nose' : 'Tail'} butter ${halves * 180}`, BUTTERS[halves]);
        else if (onHand) once('hand spin', 'Hand spin', 400);
        else once('turn', halves === 1 ? 'Half turn' : `${halves * 180} on the snow`, SPINS[halves]);
        halves = 0;
      }
      // Slash until you stand in your own cloud, and what you have is yours.
      if (s.speed > ACROSS) stopped = false;
      else if (!stopped && on && s.slashed > 0.6 && s.speed < 2) {
        stopped = true;
        put('link', 'Last slash', 'last slash', 200, 0).ends = true;
      }
      if (count === 0) return null;
      const link = queue[first];
      first = (first + 1) % queue.length;
      count--;
      return link;
    },
  };
  return links;
}
