// The music follows the skiing. This file knows what it should sound like at every moment, and mixer.js makes it so.
//
//   music.step(n)              0 no combination, 1 the first trick, 2 x2, 3 x3 and x4, 4 x5 and up, and 5 to 8 the four levels of
//                              flow. The first of them comes with one heartbeat and one breath, and then the floor
//   music.dive(seconds, level, shots)  into the eye (level 2), the blood (3) or the fibers (4): everything goes under, a heart
//                              beats, and after so many seconds the bass comes in and that level begins. `shots` are the
//                              times of the pictures (view/flow), so that both go by the same clock
//   music.surface()            out of it right now. Later on, while flow lasts, it ends flow
//   music.heart()              0 to 1, the heart as it beats at this moment: for the picture and for the controller
//   music.fall()               the tape sags, goes dark and comes back quietly
//   music.next()               the next piece or song
//
// In the air the music steps back and is all there again on the landing. The longer the combination, the less it steps back,
// or you would hear half a song: on a good line you fly half of the time. In flow it is the other way round: the floor goes
// away before every lip, and on the lip it comes in again.
//
// All of this goes on without any sound too: with no sound machine, or a silent one, the steps are counted and the heart
// beats, and you just don't hear it. Time is the time of the game: it stands still while the game does.

import { chordAt, highOf } from './way.js';
import { makeDeeper } from './deeper.js';
import { OPEN } from './mixer.js';
import { THREADS } from './strikes.js';

const BASE = [3200, 6000, 9000, 12000, 15000, OPEN]; // the whole music opens with the combination, Hz
const SONG = [4500, 7500, 10000, 13000, 16000, OPEN]; // people want to hear their song, so that starts milder
const OURS_DB = [0, 0, 0, 0, 0, 1.5];
const SONG_DB = [-4, -2.5, -1.5, -0.5, 0, 1.5]; // a song has no tracks that could come in, so all of it gets louder
const FLOW = 5; // the step that is the first level of flow. Louder than that it doesn't get, there is only more of it
const BREATH = 0.95; // seconds from the first beat of the heart to the floor, when flow begins without a dive
// In the air: how far everything steps back (dB), how dark it gets (Hz), and how much further the bass and the beat go (dB).
const AIR = [[-6, 900, -9], [-5, 1300, -7], [-4, 2000, -6], [-4, 3000, -4], [-3, 5000, -3], [0, OPEN, 0]];
const SHORT = 0.45; // seconds of flight that change nothing, or small hops would make the music flutter...
const LONG = 1.1; // ...and from here on it goes all the way
const MEET = 0.8; // flights from here on land on the beat
const UNDER = 180; // Hz, in the dive
const HUSH = 0.14; // seconds of nothing before the floor comes back
const LUB = 0.27; // seconds from the first half of a heartbeat to the second...
const DUB = 0.62; // ...which is smaller
const DIVE = 2.4; // seconds
const THREADED = 14; // strings in the chord of the fibers
const ENDS = ['climb', 'breath', 'threadLow', 'threadMid', 'threadHigh']; // what goes on until the silence, and no further
const LOST = 2.2; // seconds until a lost combination is forgiven
const SOON = 0.12; // sounds are handed over this long before they are due
const AWAY = 2500; // Hz, on the map, and...
const AWAY_DB = -8;
const dbs = (db) => 10 ** (db / 20);

export function makeMusic({ random = Math.random } = {}) {
  let t = 0; // seconds of the game
  let mixer = null;
  let program = null; // what you hear
  let leaving = null; // what is on its way out: { program, until }
  let step = 0;
  let flow = false; // the floor has come in
  let dive = null; // { end, level, at: where the music goes on, met: how often it was helped to get there }
  let due = 0; // flow was asked for without a dive: it begins then, unless somebody dives after all...
  let wants = 1; // ...and on this level
  let dropped = -99;
  let fallen = -99;
  let dark = { until: -99, hz: OPEN };
  let air = 0; // how far the music has stepped back, 0 to 1
  let flying = false;
  let flight = 0; // how long this one will be
  let lip = 0; // 1 the floor is going, 2 there is nothing
  let lipAt = 0;
  let met = false; // this flight has had its turn with the other deck
  let aim = 0; // where on the tape the waiting deck should be when it is its turn
  let away = false;
  let nextBeat = 0; // of the heart, while flow lasts
  let later = []; // [when, what to do]
  const beats = Array.from({ length: 6 }, () => ({ at: -99, v: 0 }));
  const seen = { t: 0.5, step: 0, flow: false, dive: false, air: 0.5, lip: 0, away: false, fallen: false, program: null, hz: 0.5 };
  let b = 0;

  const now = () => mixer.ctx.currentTime;
  /** A moment of the game, as the sound machine counts. It is heard a little later than it is played, and the picture isn't. */
  const when = (at) => now() + Math.max(0.002, at - t - (mixer.ctx.outputLatency || 0));
  const do_ = (at, fn) => later.push([at, fn]);

  /** Turn everything to where it belongs now, in about `glide` seconds. */
  function settle(glide = 0.1, at = mixer ? now() : 0) {
    if (!mixer) return;
    const song = program !== null && !program.tracks;
    const open = Math.min(step, FLOW);
    let hz = (song ? SONG : BASE)[open];
    let db = (song ? SONG_DB : OURS_DB)[open];
    let low = 0;
    if (dive) {
      const deep = dive.level > 1; // the first level has no dive. There the music only holds its breath
      hz = deep ? UNDER : 620;
      db = deep ? -8 : -5;
      low = deep ? -20 : -14;
    } else {
      if (t - fallen < LOST) hz = 420;
      else if (t < dark.until) hz = Math.min(hz, dark.hz);
      if (air > 0 && !flow) {
        const [less, to, floor] = AIR[open];
        db += less * air;
        low = floor * air;
        hz = Math.min(hz, hz * (Math.min(hz, to) / hz) ** air);
      }
    }
    if (lip === 2) db = -99;
    if (away) {
      hz = Math.min(hz, AWAY);
      db = Math.max(db, -6) + AWAY_DB;
    }
    mixer.dark(hz, at, glide * 0.7);
    mixer.all.to(db < -90 ? 0 : dbs(db), at, glide);
    mixer.cut.to(lip > 0 && !away ? 260 : 10, at, glide);
    if (song) mixer.low.to(low, at, glide);
    else {
      mixer.low.to(0, at, glide);
      program?.low(low, at, glide);
    }
  }

  const levels = (glide, at = now()) => program?.levels(step, at, glide);

  /** One heartbeat. */
  function beat(at, v) {
    for (const [late, k] of [[0, 1], [LUB, DUB]]) {
      const one = beats[b++ % beats.length];
      one.at = at + late;
      one.v = v * k;
      do_(at + late - SOON, () => mixer?.hit('heart', when(at + late), -4 + 20 * Math.log10(v * k)));
    }
  }

  /** The nearest place on the tape that is a beat, or the start of a bar if one is within `reach` beats. */
  function nearest(p, reach) {
    const { beat: one, first } = program;
    const near = Math.round((p - first) / one) * one + first;
    const bar = Math.round((p - first) / one / 4) * one * 4 + first;
    return Math.max(0, Math.abs(bar - p) <= reach * one ? bar : near);
  }

  /** Get ready to be on the beat in so many seconds. */
  function meet(seconds, reach) {
    if (!program?.beat) return;
    const at = now() + seconds;
    aim = nearest(program.place(at), reach);
    if (!program.ready(at, aim)) program.bend(seconds, aim);
  }

  /** The moment it was for. Too far off, and it is better to leave the music alone. */
  function land(at) {
    if (!program) return;
    if (program.waiting && Math.abs(program.off(at, aim)) > 0.07) program.forget();
    else program.cut(at);
  }

  // ------------------------------------------------------------------------------------------ what happens

  /** The floor comes in. `at` is a moment of the game. */
  function drop(at) {
    const { level } = dive;
    dive = null;
    if (due < at) due = 0;
    later = [];
    flow = true;
    step = FLOW - 1 + level;
    lip = 0;
    dropped = at;
    fallen = -99;
    dark.until = -99;
    nextBeat = 0;
    if (!mixer) return;
    const go = when(at);
    settle(0.002, go);
    levels(0.002, go);
    program?.cut(go);
    mixer.all.to(dbs(3), go + 0.001, 0.002); // the first half second is a little too much, and is meant to be
    do_(at + 0.5, () => settle(0.4));
    mixer.hit('sub', go, level > 1 ? -7 : -9);
    mixer.hit('crash', go, -19 + level);
    // And out of the fibers all of it goes up once more, like a hand over a harp.
    if (level > 3) notesAt(go, 60, 14).forEach((note, i) => mixer.glass(go + 0.03 + i * 0.032, -21 + i * 0.35, note, i & 1));
  }

  /** Where on its tape the music goes on after a dive: the next place that is worth it. */
  function goal(at) {
    if (!program?.drops.length) return null;
    const p = program.place(at);
    if (program.song && !program.waiting) {
      const loud = program.song.loud.find(([from, to]) => p >= from && p < to - 15);
      if (loud && program.left() < Infinity) return null; // it is in the middle of a loud part already
    }
    return program.drops.find((d) => d > p + 0.5) ?? program.drops[0];
  }

  /** Notes that fit what will be on the tape at a moment of the sound machine, from `from` up. */
  function notesAt(at, from, count) {
    if (program?.way) return highOf(chordAt(program.way, (program.place(at) / program.beat) * 4), from, count);
    return fits(program?.notes, from, count);
  }

  function dives(until, level, shots) {
    later = [];
    due = 0;
    flow = false;
    lip = 0;
    dive = { end: t + until, level, at: null, met: 0 };
    deeper.forget();
    mixer?.quiet('climb', now());
    settle(0.08);
    if (program?.seek) {
      // A long song can be moved now, while nobody can hear it, and takes a moment for that. The rest is in update().
      dive.at = goal(now());
      if (dive.at !== null) program.seek(dive.at - until);
    }
    if (level === 1) return arrives(until);
    // The heart is counted back from the drop, so that there is always one just before it. Or the pictures say when it beats.
    if (shots?.beats) for (const at of shots.beats) beat(t + at, 1);
    else for (let back = 0.85; back < until - 0.1; back += 1) beat(t + until - back, 1);
    (level === 3 ? throughBlood : level === 4 ? throughFibers : throughEye)(until, shots);
    do_(t + until - HUSH, hush);
  }

  /** The first level: one beat, one breath, and the floor. */
  function arrives(until) {
    beat(t + 0.02, 1);
    const from = 0.24;
    do_(t + from, () => mixer?.hit('breath', now(), -13, 1.1 / (until - HUSH * 0.6 - from)));
    do_(t + until - HUSH * 0.6, hush);
  }

  function throughEye(until) {
    const k = until / DIVE;
    do_(t + 0.55 * k, () => mixer?.hit('crackle', now(), -15));
    do_(t + 0.72 * k, () => mixer?.hit('crackle', now(), -12, 1.2));
    do_(t + 0.95 * k, () => mixer?.hit('boom', now(), -7));
    if (until > 1.5) do_(t + until - HUSH - 1.1, () => mixer?.hit('climb', now(), -19));
  }

  /** With every beat the blood goes past your ears, and in the lungs there is one breath. */
  function throughBlood(until, shots) {
    const k = until / DIVE;
    const { iris = 0.4 * k, lungs = 1.46 * k, out = until - 0.35 * k, beats: list = [until - 0.85] } = shots || {};
    do_(t + iris, () => mixer?.hit('boom', now(), -9));
    const start = t;
    list.forEach((at, i) => do_(t + at + 0.03 - SOON, () => mixer?.hit('blood', when(start + at + 0.03), -9 + i, 0.94 + 0.07 * i)));
    const ends = Math.min(out + 0.12, until - HUSH); // full when the picture is
    do_(t + lungs, () => mixer?.hit('breath', now(), -10, 1.1 / Math.max(0.25, ends - lungs)));
  }

  /**
   * One string after the other begins to sound, from the lowest up and outward, and all of them grow until the last moment. It is
   * the chord that the floor comes in on.
   */
  function throughFibers(until, shots) {
    const k = until / DIVE;
    const { iris = 0.4 * k, out = until - 0.35 * k } = shots || {};
    do_(t + iris, () => mixer?.hit('boom', now(), -9));
    if (!mixer) return;
    const place = goal(now() + until - 0.3);
    const notes = program?.way && place !== null ? highOf(chordAt(program.way, (place / program.beat) * 4), 43, THREADED) : fits(program?.notes, 43, THREADED);
    const grows = out - iris;
    notes.forEach((note, i) => {
      const u = i / (THREADED - 1);
      const name = note < 55 ? 'threadLow' : note < 69 ? 'threadMid' : 'threadHigh';
      const speed = 2 ** ((note - THREADS[name]) / 12);
      // They come in waves, closer and closer together. Each of them is as long as there is time, or gone before the others.
      do_(t + iris + grows * (1 - (1 - u) ** 1.35) * 0.92, () => mixer?.hit(name, now(), -12 + 4 * u, speed, 1600 + 7400 * u));
    });
  }

  /** The last moment before the floor comes in is silent. That is most of what makes it big. */
  function hush() {
    if (!mixer) return;
    for (const name of ENDS) mixer.quiet(name, now());
    lip = 2;
    settle(0.008);
  }

  function endFlow() {
    later = []; // also what was still to come in a dive. Its last moment is silence, and nobody would end that
    flow = false;
    dive = null;
    lip = 0;
    dark = { until: t + 1.6, hz: 600 };
    do_(t + 1.62, () => settle(0.5));
    beat(t + 0.35, 0.7);
    beat(t + 1.45, 0.5);
    nextBeat = 0;
  }

  /** In flow the heart goes on under the music, on the beat: once every two, or on every one if that would be too slow. */
  function pulse() {
    if (t + SOON * 1.5 < nextBeat) return;
    let every = 0.9;
    let at = Math.max(nextBeat, t + SOON);
    if (mixer && program?.beat) {
      const one = program.beat;
      every = 30 / one >= 45 ? one * 2 : one;
      const p = program.place(now() + SOON) - program.first;
      at = t + SOON + Math.ceil(p / every - 1e-3) * every - p;
      if (at < nextBeat - every * 0.4) at += every; // the tape has been moved since the last one
    }
    nextBeat = at;
    if (at > t + SOON * 2) return;
    beat(at, (flying ? 0.42 : 0.24) + 0.03 * (step - FLOW)); // and a little more on every level
    nextBeat = at + every;
  }

  const fits = (pcs, from, count) => {
    const out = [];
    for (let n = from; out.length < count; n++) if ((pcs?.length ? pcs : [9, 0, 4]).includes(n % 12)) out.push(n);
    return out;
  };
  const sixteenth = (n) => n % ((program.way.at(-1).at + program.way.at(-1).long) || 1);
  const deeper = makeDeeper(
    (n) => (program.way ? chordAt(program.way, sixteenth(n)).low : program.notes?.[0] ?? 9),
    (n, from, count) => (program.way ? highOf(chordAt(program.way, sixteenth(n)), from, count) : fits(program.notes, from, count)),
  );

  const music = {
    step(n) {
      n = Math.max(0, Math.min(FLOW + 3, Math.round(Number(n) || 0)));
      if (n === step && !(n >= FLOW && !flow)) return;
      const up = n > step;
      if (n >= FLOW) {
        if (flow && n < step) return; // that is an old story
        // The next frame will know whether somebody dives.
        if (!dive) due = due || t + 0.05;
        else if (dive.level > 1 || n === FLOW) return;
        else due = dive.end + 0.3; // one after the other
        wants = Math.max(1, n - FLOW + 1);
        return;
      }
      if (flow || dive || due) endFlow();
      due = 0;
      step = n;
      settle(up ? 0.12 : 0.4);
      if (mixer) levels(up ? 0.09 : 0.35);
    },

    dive(seconds = DIVE, level = 2, shots = null) {
      dives(Math.max(0.3, Math.min(20, Number(seconds) || DIVE)), Math.max(1, Math.min(4, Math.round(Number(level) || 2))), shots);
    },

    surface() {
      if (dive) {
        if (dive.end - t <= HUSH) return;
        later = [];
        dive.end = t + HUSH;
        hush();
      } else if (flow && t - dropped > 3) {
        endFlow();
        step = 1;
        settle(0.35);
        if (mixer) levels(0.3);
      }
    },

    heart() {
      let most = 0;
      for (let i = 0; i < beats.length; i++) {
        const s = t - beats[i].at;
        if (s < 0 || s > 0.8) continue;
        most = Math.max(most, beats[i].v * (s < 0.06 ? s / 0.06 : Math.exp(-(s - 0.06) / 0.11)));
      }
      return Math.min(1, flow ? most * 2 : most); // softer in the ear while the music plays, not in the picture
    },

    fall() {
      if (t - fallen < 0.5) return;
      later = [];
      dive = null;
      flow = false;
      due = lip = 0;
      air = 0;
      flying = false;
      fallen = t;
      step = 0;
      beat(t + 0.5, 0.6);
      beat(t + 1.6, 0.4);
      if (mixer) {
        mixer.quiet('climb', now());
        settle(0.12);
        levels(0.17);
        if (program) {
          // The tape runs down. Half a second later it goes on at its own speed, from the top of a bar.
          program.forget();
          program.sag(now(), 0.5);
          const p = program.place(now() + 0.55);
          const at = program.beat ? nearest(p, 2) : p;
          const go = now() + 0.55;
          do_(t + 0.25, () => program?.ready(Math.max(go, now() + 0.06), at));
          do_(t + 0.55, () => program?.cut(now() + 0.002));
        }
      }
      do_(t + LOST + 0.01, () => settle(0.5));
    },

    next() {
      music.skip();
    },

    /** The radio puts something on the air. `fast` is a skip, otherwise the two change over in `seconds`. */
    play(what, { fast = false, seconds = 2.5, at = 0 } = {}) {
      if (!mixer) return;
      const go = now() + (fast ? 0.03 : 0.05);
      if (leaving) {
        leaving.program.stop(now());
        if (leaving.program !== what) leaving.program.empty();
        leaving = null;
      }
      if (program) {
        program.forget();
        // The tail of two songs over each other is a mess in two keys. So the old one is nearly gone when the new one comes.
        program.fade(false, go, fast ? 0.04 : seconds * 0.16);
        leaving = { program, until: go + (fast ? 0.3 : seconds) };
      }
      const from = go + (program && !fast ? seconds * 0.45 : 0);
      program = what;
      what.fade(false, now(), 0.001);
      what.levels(step, now(), 0.001);
      what.start(from, at);
      what.fade(true, from, fast ? 0.004 : 0.12);
      if (fast) mixer.hit('boot', go, -12);
      lip = 0;
      if (dive) dive.met = 0;
      settle(0.02);
    },

    /** Nothing on the air any more. */
    off(seconds = 1) {
      if (!mixer || !program) return;
      program.forget();
      program.fade(false, now(), seconds * 0.2);
      if (leaving) {
        leaving.program.stop(now());
        leaving.program.empty();
      }
      leaving = { program, until: now() + seconds };
      program = null;
    },

    /** The map or the pause: the music stays, quiet and a little dark. */
    away(on) {
      if (away === on) return;
      away = on;
      settle(on ? 0.12 : 0.06);
      program?.wake?.();
    },

    /** From the skier, at the moment it happens: takeoff, land, fall. */
    tell(type, a, grade) {
      if (type === 'takeoff') leave();
      else if (type === 'land') touch(grade);
      else if (type === 'rail') touch('');
      else if (type === 'fall') music.fall();
      else if (type === 'back' || type === 'place') {
        flying = false;
        air = lip = 0;
        program?.forget();
        settle(0.1);
      }
    },

    /** Once a frame, with the newest shot. `dt` are real seconds: the music doesn't slow down with the mountain. */
    update(s, dt) {
      t += dt;
      for (let i = 0; i < later.length; i++) {
        if (later[i][0] > t) continue;
        const [, fn] = later[i];
        later.splice(i--, 1);
        fn();
      }
      if (due && t >= due) {
        dives(wants > 1 ? DIVE * 0.5 : BREATH, wants); // nobody dives, so the music does, and not for long
      }
      if (dive) {
        const left = dive.end - t;
        if (mixer && program && !program.seek && dive.met === 0 && left < 0.32) {
          dive.met = 1;
          const at = goal(now());
          if (at !== null) program.ready(when(dive.end), at);
        } else if (program?.seek && dive.at !== null && dive.met < 2 && left < [1.1, 0.5][dive.met]) {
          // Did it get there? If it is far off, move it once more, by as much. A little is made up by going faster or slower.
          const off = dive.at - left - program.place();
          if (dive.met++ === 0 && Math.abs(off) > 0.03 && Math.abs(off) < 1) program.seek(program.place() + off * 2);
          else program.bend(left, dive.at);
        }
        if (dive.end - t < 0.035) drop(Math.max(t, dive.end));
      }
      if (leaving && now() > leaving.until) {
        leaving.program.stop(now());
        leaving.program.empty();
        leaving = null;
      }
      if (flow) pulse();
      if (flow && mixer && !dive && !away && lip === 0) deeper.play(mixer, program, step - FLOW + 1, now());
      if (!s) return;
      if (mixer && lip === 0 && !dive && t - dropped > 0.5 && !(s.mode === 1 && s.landIn < 0.4)) program?.stock();

      if (s.mode === 1) {
        if (!flying) leave();
        if (flight === 0) {
          flight = Number.isFinite(s.landIn) ? Math.max(0.01, s.airTime + s.landIn) : 0;
          air = flow ? 0 : Math.min(1, Math.max(0, (flight - SHORT) / (LONG - SHORT)));
          if (air > 0 && !dive) settle(0.05);
        }
        if (mixer && !dive && program && !program.waiting && flight > MEET && s.landIn < 0.3 && s.landIn > 0.03 && !met) {
          met = true;
          meet(s.landIn + 0.008, 1);
        }
      } else if (flying) {
        if (s.mode === 2) {
          flying = false;
          program?.forget();
        } else touch('');
      } else {
        if (flow && !dive && s.mode === 0) edge(s);
        else if (lip > 0 && !dive) noLip(); // straight from the snow onto steel, and there the floor is back
        if (program?.waiting && !dive && lip === 0 && t - lipAt > 0.6) program.forget();
      }
    },

    /** Somebody built a sound machine, or it is gone (null). */
    wire(m) {
      mixer = m;
      program = leaving = null;
      later = [];
      if (mixer) settle(0.001);
    },

    /** Notes that fit what plays right now, from `low` up. For the small sounds of the points. */
    notes(low, count) {
      if (program?.way && mixer) {
        const s = (program.place(now()) / program.beat) * 4;
        return highOf(chordAt(program.way, s), low, count);
      }
      return fits(program?.notes, low, count);
    },

    /** Set by the radio. */
    skip: () => {},

    /** For the radio and for tests. Always the same object: it is asked for with every picture. */
    get state() {
      seen.t = t;
      seen.step = step;
      seen.flow = flow;
      seen.dive = dive !== null && dive.level > 1; // the first level keeps the sound of the skis
      seen.air = air;
      seen.lip = lip;
      seen.away = away;
      seen.fallen = t - fallen < LOST;
      seen.program = program;
      seen.hz = mixer?.hz ?? 0;
      return seen;
    },
  };

  // ---------------------------------------------------------------------------------- lips and landings

  /** In flow, half a second before a lip, the floor starts to go, and for the last moment there is nothing. */
  function edge(s) {
    const near = s.lipIn < 0.5 && s.speed > 6;
    if (lip === 0) {
      if (!near || t - dropped < 1) return;
      lip = 1;
      lipAt = t;
      settle(0.12);
      if (mixer && program) meet(Math.max(0.05, s.lipIn), 2);
    } else if (lip === 1 && s.lipIn < HUSH) {
      lip = 2;
      lipAt = t;
      settle(0.008);
      if (mixer && program?.waiting && Math.abs(program.off(now() + s.lipIn, aim)) > 0.02) meet(s.lipIn, 2); // it knows better now
    } else if (!near || t - lipAt > 1) noLip(); // you turned away, or it was no lip after all
  }

  function noLip() {
    lip = 0;
    lipAt = t;
    settle(0.03);
    program?.forget();
  }

  function leave() {
    if (flying) return;
    flying = true;
    flight = 0;
    const was = lip;
    met = false;
    lip = 0;
    if (dive || !flow) return;
    if (was === 0) return;
    if (mixer) {
      const go = now() + 0.002;
      land(go);
      settle(0.002, go);
      mixer.all.to(dbs(3), go + 0.001, 0.002);
      do_(t + 0.4, () => settle(0.3));
      mixer.hit('sub', go, -8);
    }
  }

  function touch(grade) {
    if (!flying) return;
    flying = false;
    const was = flight;
    flight = 0;
    air = 0;
    lipAt = t;
    if (dive) return;
    if (!mixer) return;
    const go = now() + 0.002;
    land(go);
    if (grade === 'sketchy' && !flow && program?.beat) {
      dark = { until: t + program.beat * 4, hz: 2500 };
      do_(dark.until + 0.01, () => settle(0.3));
    }
    settle(0.005, go);
    if (was > SHORT && program) {
      mixer.hit('boot', go, -11);
      if (grade === 'stomped' || grade === 'clean') mixer.hit('crash', go, grade === 'stomped' ? -18 : -22);
    }
  }

  return music;
}
