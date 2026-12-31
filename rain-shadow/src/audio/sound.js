// All the sound of the game, made on the spot from noise and a few drawn waves (p.71).
//
//   const sound = makeSound();
//   sound.start();                    from a click or a key: browsers are silent until then (p.23)
//   sound.update(shot, dt);           once per frame
//   sound.tell(type, a, b, c, shot);  the moment something happens
//   sound.hush(on);                   paused, or the tab is hidden
//   sound.setVolume(v);               0 to 1
//
// The parts: loops.js and hits.js draw the sounds, drawings.js decides when. rig.js wires them up.
// ride.js moves what you hear all the time, moments.js plays what you hear once.
//
// A browser may refuse sound, stop it for a phone call, or take it away for good. None of that
// may ever reach the game, so everything here checks first and gives up quietly.

import { makeRandom } from '../sim/random.js';
import { makeDrawings } from './drawings.js';
import { makeRig } from './rig.js';
import { makeRide } from './ride.js';
import { makeMoments } from './moments.js';

const SLEEP = 4000; // ms of silence before the sound machine is switched off altogether
const TOUCHES = ['pointerdown', 'pointerup', 'keydown']; // what a browser takes for a person

const nothing = () => {};

/** `given` is for tests: a context of their own, for example one that renders to a file. */
export function makeSound(given = null) {
  const drawings = makeDrawings(!given);
  let ctx = null;
  let rig = null;
  let ride = null;
  let moments = null;
  let volume = 1;
  let paused = false;
  let sleeping = 0;
  let waiting = false; // for a click or a key, because the browser said no

  const silent = () => paused || volume === 0;
  const live = () => rig !== null && (given !== null || ctx.state === 'running');

  function build() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    ctx = given || new Context({ latencyHint: 'interactive' });
    const random = makeRandom(given ? 7 : (Date.now() & 0xffffff) + 1);
    rig = makeRig(ctx, drawings, random);
    ride = makeRide(rig, random);
    moments = makeMoments(rig, ride, random);
    ctx.addEventListener('statechange', changed);
    settle();
  }

  function giveUp() {
    if (ctx && !given && ctx.state !== 'closed') ctx.close().then(nothing, nothing);
    ctx = rig = ride = moments = null; // the next start() tries again
  }

  /** Make it as loud as it should be right now, awake or asleep. */
  function settle() {
    rig.at(ctx.currentTime);
    rig.volume.to(volume * volume); // squared, so that half sounds like half
    rig.mute.to(silent() ? 0 : 1); // gone in about 80 ms
    if (given) return;
    clearTimeout(sleeping);
    if (silent()) sleeping = setTimeout(sleep, SLEEP);
    else wake();
  }

  function sleep() {
    if (ctx && silent()) ctx.suspend().then(nothing, nothing);
  }

  function wake() {
    if (ctx.state === 'running') return;
    ctx.resume().then(nothing, nothing);
    if (waiting) return;
    waiting = true; // if that was refused, the next click or key will do
    for (const touch of TOUCHES) addEventListener(touch, touched, true);
  }

  function touched() {
    if (!ctx || silent()) return;
    if (ctx.state !== 'running') {
      ctx.resume().then(nothing, nothing);
      return;
    }
    waiting = false;
    for (const touch of TOUCHES) removeEventListener(touch, touched, true);
  }

  /** The browser started it, or something outside stopped it: a phone call, another program. */
  function changed() {
    if (!ctx) return;
    if (ctx.state === 'closed') giveUp();
    else if (!given) settle();
  }

  return {
    start() {
      try {
        if (!ctx) build();
        else settle();
      } catch (e) {
        giveUp();
        console.warn('No sound:', e && e.message);
      }
    },

    update(shot, dt) {
      if (!live()) return;
      moments.settle(shot, ctx.currentTime);
      ride.update(shot, dt, ctx.currentTime);
    },

    tell(type, a, b, c, shot) {
      if (live()) moments.tell(type, a, b, c, ctx.currentTime, shot);
    },

    hush(on) {
      paused = Boolean(on);
      if (rig) settle();
    },

    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v) || 0));
      if (rig) settle();
    },

    /** The parts themselves, for tests and tuning. */
    get parts() {
      return rig;
    },
  };
}
