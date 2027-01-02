// Draws one track of one piece. A piece (score/*.js) has six tracks that run side by side, and who is heard when is decided
// while you ski (mixer.js). Here every track plays all the time.
//
//   bed    what is there when nothing else is: a pad, dust, air
//   bass   the low line
//   beat   kick and snare
//   hats   everything small that keeps time
//   tune   chords and the melody
//   flow   what only flow has
//
// Each track has a chance of its own (a seed), so they can be drawn one by one, in any order, and always come out the same.
// `read()` goes through the same score without drawing a thing and answers a list of every note and every hit, for tests.

import { gain, RATE, stereo } from './tone.js';
import { add, drive, echo, filtered, grounded, held, lifted, loudness, pump, room, tape } from './space.js';
import { kick } from './drums.js';
import { bass, lead } from './voices.js';
import { barsOf, chordAt, highOf, TRACKS, wayOf } from './way.js';
import { weave } from './weave.js';
import { makeRandom } from '../../sim/random.js';

const SLOW = { bed: 2, bass: 2 }; // tracks with nothing high up need only every second sample
const LOUD = gain(-5); // all of it together then comes out about as loud as the clips

function makeKit(piece, name, dry) {
  const { bpm, swing = 0.5, seed = 1 } = piece;
  const bars = barsOf(piece);
  const step = (15 / bpm) * RATE; // samples in a sixteenth
  const n = Math.round(bars * 16 * step);
  const own = TRACKS.indexOf(name) + 1;
  const random = makeRandom(seed * 100 + own); // for the sound
  const dice = makeRandom(seed * 100 + own + 50); // for what is played
  const loosely = makeRandom(seed * 100 + own + 20); // for hands that are never quite on time
  const way = wayOf(piece);
  const track = dry ? null : stereo(n);
  const spare = [];
  const kicks = [];
  const log = [];

  /** A place on the grid, in samples. Every second sixteenth comes late by the swing. */
  const at = (s, loose = 0) => {
    const whole = Math.floor(s);
    const late = whole & 1 ? (swing - 0.5) * 2 : 0;
    return Math.round((s + late) * step + (loose ? (loosely() + loosely() - 1) * loose * RATE : 0));
  };

  const k = {
    bpm, bars, step, random, dice, way, name, at, seconds: n / RATE,
    beat: (4 * step) / RATE, // seconds
    notes: (s) => chordAt(way, s).notes,

    high: (s, low, count) => highOf(chordAt(way, s), low, count),

    /** An empty part. Old ones are used again: a piece would fill a gigabyte otherwise. */
    part() {
      if (dry) return null;
      const p = spare.pop();
      if (!p) return stereo(n);
      p[0].fill(0);
      p[1].fill(0);
      return p;
    },

    /**
     * Drums from a picture: one string of sixteen for every bar, and the list goes round. 1 to 9 is how hard, a dot is
     * nothing, t is two in the place of one, r is three, q is four, each a little harder than the last.
     */
    hits(part, drum, rows, { from = 0, to = bars, late = 0, loose = 0.002, ...how } = {}) {
      for (let b = from; b < to; b++) {
        const row = rows[(b - from) % rows.length];
        for (let s = 0; s < 16; s++) {
          const c = row[s];
          if (c === '.' || c === undefined) continue;
          const many = c === 't' ? 2 : c === 'r' ? 3 : c === 'q' ? 4 : 1;
          for (let i = 0; i < many; i++) {
            const v = many > 1 ? 0.35 + (0.4 * (i + 1)) / many : Number(c) / 9;
            log.push({ track: name, drum: drum.name, at: b * 16 + s + i / many, v });
            if (dry) continue;
            drum(part, at(b * 16 + s, loose) + Math.round((i * step) / many + late * RATE), v * (0.93 + 0.14 * random()), random, how);
          }
        }
      }
      return part;
    },

    weave: (rows, count, how) => weave(dice, rows, count, how),

    /**
     * Notes, one voice call each: [step, how long in steps, note or list of notes, how hard]. `from` is a bar, `up` moves
     * all of them, `spread` is how long a hand takes to come down on a chord, in seconds. `how` may depend on the place
     * in the chord, -0.5 to 0.5.
     */
    play(part, voice, list, { from = 0, up = 0, loose = 0.003, spread = 0, legato = 0.95, how = {} } = {}) {
      for (const [s, l, what, v = 0.7] of list) {
        const notes = Array.isArray(what) ? what : [what];
        const t = at(from * 16 + s, loose);
        notes.forEach((note, i) => {
          log.push({ track: name, voice: voice.name, at: from * 16 + s, long: l, note: note + up, v });
          if (dry) return;
          const x = notes.length > 1 ? i / (notes.length - 1) - 0.5 : 0;
          voice(part, t + Math.round(i * spread * RATE), Math.round(l * step * legato), note + up, v * (0.92 + 0.12 * random()), random, typeof how === 'function' ? how(x, i) : how);
        });
      }
      return part;
    },

    /** Whole chords for a voice that takes them as one (saws). */
    stack(part, voice, list, { from = 0, loose = 0.002, legato = 0.95, how = {} } = {}) {
      for (const [s, l, notes, v = 0.7] of list) {
        for (const note of notes) log.push({ track: name, voice: voice.name, at: from * 16 + s, long: l, note, v });
        if (!dry) voice(part, at(from * 16 + s, loose), Math.round(l * step * legato), notes, v, random, how);
      }
      return part;
    },

    /** One voice for a whole line, so that it can slide: [step, how long, note, how hard, slide]. `parts` are [bar, list]. */
    line(part, voice, parts, { up = 0, loose = 0, legato = 0.92, how = {} } = {}) {
      const all = [];
      for (const [from, list] of parts) {
        for (const [s, l, note, hard = 0.75, slide = 0] of list) {
          const v = hard * (0.9 + 0.16 * dice()); // nobody plays a line twice in the same way
          if (hard < 0.5 && dice() < 0.25) continue;
          log.push({ track: name, voice: voice.name, at: from * 16 + s, long: l, note: note + up, v });
          all.push({ at: at(from * 16 + s, loose), long: Math.round(l * step * legato), note: note + up, v, slide: Boolean(slide) });
        }
      }
      if (dry) return part;
      all.sort((a, b) => a.at - b.at);
      if (voice === bass) bass(part, all, how);
      else lead(part, all, random, how);
      return part;
    },

    /** Anything else that is drawn into a part. */
    also(fn) {
      if (!dry) fn(random);
    },

    /**
     * Put a finished part on the track and give it back. `db` is how loud it is while it sounds, `wet` and `repeat` how far
     * below that its room and its echo are, `clean` takes away what is lower, `dull` what is higher, `duck` is how far it
     * steps back for the kick and `up` how long it takes to return.
     */
    mix(part, db, { wet = -Infinity, size = 1.4, dark = 5000, before = 0.018, repeat = -Infinity, time = 3, back = 0.4, echoTop = 4200, clean = 0, dull = 0, push = 0, duck = 0, up = 0.14 } = {}) {
      if (dry) return;
      if (push) drive(part, push);
      if (dull) filtered(part, 'low', dull, 0.6);
      if (clean) filtered(part, 'high', clean, 0.7);
      const level = gain(db - loudness(part));
      for (const x of part) for (let i = 0; i < n; i++) x[i] *= level;
      if (repeat > -90) add(part, echo(part, (time * step) / RATE, back, 350, echoTop), gain(repeat));
      if (wet > -90) add(part, room(part, size, dark, before), gain(wet)); // the room hears the echo as well
      if (duck) pump(part, kicks, duck, up);
      add(track, part);
      spare.push(part);
    },
  };

  // Everybody steps back for the kick, so everybody has to know where it is, whichever track is being drawn. It has dice of
  // its own, or it would fall differently for each of them.
  const rows = piece.kick(makeRandom(seed * 100 + 90));
  for (let b = 0; b < bars; b++) for (let s = 0; s < 16; s++) if (rows[b][s] > '4') kicks.push(at(b * 16 + s));
  k.kick = (part, how) => k.hits(part, kick, rows, { loose: 0.0006, ...how });
  return { k, track, log };
}

/** Draw one track. Answers { rate, channels }. */
export function draw(piece, name) {
  const { k, track } = makeKit(piece, name, false);
  piece[name](k);
  const low = name === 'bass' || name === 'beat';
  for (const x of track) for (let i = 0; i < x.length; i++) x[i] *= LOUD;
  // The same machine for everybody at the end, so that they belong together. The drums are pressed hardest: their peaks are
  // what would make everything else quiet.
  let out = drive(track, name === 'beat' ? 1.9 : 1.3);
  if (!low) out = tape(out);
  const slow = SLOW[name];
  filtered(out, 'low', slow ? 6800 : 14000, 0.6);
  grounded(out);
  if (!slow) lifted(out);
  held(out, name === 'beat' ? 0.6 : 0.5);
  const channels = name === 'bass' ? [out[0]] : out;
  if (!slow) return { rate: RATE, channels };
  return { rate: RATE / slow, channels: channels.map((x) => x.filter((_, i) => i % slow === 0)) };
}

/** Every note and every hit of a track, without a sound. */
export function read(piece, name) {
  const { k, log } = makeKit(piece, name, true);
  piece[name](k);
  return log;
}
