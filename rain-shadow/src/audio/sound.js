// All the sound of the game, made on the spot from noise and a few drawn waves (p.71).
//
//   const sound = makeSound();
//   sound.start();                    from a click or a key: browsers are silent until then (p.23)
//   sound.update(shot, dt);           once per frame
//   sound.tell(type, a, b, c, shot);  the moment something happens
//   sound.points(type, item, score);  everything the score says. It also moves the music
//   sound.follow(cheer);              the crowd at the Bake-Off (sim/cheer.js)
//   sound.hush(on);                   paused: the game is silent, the music stays, quiet and a little dark
//   sound.setVolume(v);               0 to 1, all of it
//   sound.setLoud(game, music);       0 to 1 each
//   sound.music, sound.radio          see music/music.js and music/radio.js
//
// The parts: loops.js and hits.js draw the sounds, drawings.js decides when. rig.js wires them up.
// ride.js moves what you hear all the time, moments.js plays what you hear once.
//
// A browser may refuse sound, stop it for a phone call, or take it away for good. None of that
// may ever reach the game, so everything here checks first and gives up quietly.

import { makeRandom } from '../sim/random.js';
import { makeCrowd } from './crowd.js';
import { makeDrawings } from './drawings.js';
import { makeRig } from './rig.js';
import { makeRide } from './ride.js';
import { makeMoments } from './moments.js';
import { countTime, makePoints, stepOf } from './points.js';
import { makeMixer } from './music/mixer.js';
import { makeMusic } from './music/music.js';
import { makeRadio } from './music/radio.js';
import { makeShelf } from './music/shelf.js';
import { makeTapes } from './music/tapes.js';

const SLEEP = 4000; // ms of silence before the sound machine is switched off altogether
const TOUCHES = ['pointerdown', 'pointerup', 'keydown']; // what a browser takes for a person
const DIVE = 0.1; // how much of the game is left while the music dives: 20 dB less

const nothing = () => {};

/**
 * `given` is for tests: a context of their own, for example one that renders to a file. So is `parts`: tapes or a radio
 * that were made elsewhere.
 */
export function makeSound(given = null, parts = {}) {
  const drawings = makeDrawings(!given);
  const music = makeMusic();
  const radio = parts.radio?.(music) || makeRadio({ music, tapes: parts.tapes || makeTapes(), shelf: makeShelf() });
  let ctx = null;
  let rig = null;
  let ride = null;
  let moments = null;
  let points = null;
  let crowd = null;
  let cheer = null;
  let volume = 1;
  let loud = 1; // the game...
  let song = 1; // ...and the music, as the player wants them
  let told = 1; // the last multiplier anybody heard of
  let paused = false;
  let sleeping = 0;
  let waiting = false; // for a click or a key, because the browser said no

  const hidden = () => globalThis.document?.hidden === true;
  const silent = () => volume === 0 || hidden() || (paused && radio.station === 'off');
  const live = () => rig !== null && (given !== null || ctx.state === 'running');

  function build() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    ctx = given || new Context({ latencyHint: 'interactive' });
    const random = makeRandom(given ? 7 : (Date.now() & 0xffffff) + 1);
    rig = makeRig(ctx, drawings, random);
    ride = makeRide(rig, random);
    moments = makeMoments(rig, ride, random);
    points = makePoints(ctx, drawings, music, rig.hits);
    if (cheer) crowd = makeCrowd(ctx, drawings, rig, cheer, random);
    const mixer = makeMixer(ctx, drawings, rig.music);
    music.wire(mixer);
    radio.wire(mixer);
    ctx.addEventListener('statechange', changed);
    settle();
  }

  function giveUp() {
    if (ctx && !given && ctx.state !== 'closed') ctx.close().then(nothing, nothing);
    ctx = rig = ride = moments = points = crowd = null; // the next start() tries again
    music.wire(null);
    radio.wire(null);
  }

  /** Make it as loud as it should be right now, awake or asleep. */
  function settle() {
    rig.at(ctx.currentTime);
    rig.volume.to(volume * volume); // squared, so that half sounds like half
    rig.loud.to(loud * loud);
    rig.song.to(song * song);
    rig.mute.to(silent() ? 0 : 1); // gone in about 80 ms
    rig.game.to(paused ? 0 : 1);
    music.away(paused);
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

  const again = () => {
    if (rig) settle();
  };
  if (!given) globalThis.document?.addEventListener?.('visibilitychange', again);
  radio.on(again); // switched off, there is nothing left to hear in a pause

  return {
    music, radio,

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
      music.update(shot, dt); // it counts and the heart beats, even if nobody can hear it
      radio.update();
      if (!live()) return;
      moments.settle(shot, ctx.currentTime);
      ride.update(shot, dt, ctx.currentTime);
      crowd?.update(shot, dt, ctx.currentTime);
      if (!paused) rig.game.to(music.state.dive ? DIVE : 1);
    },

    tell(type, a, b, c, shot) {
      music.tell(type, a, b);
      if (live()) moments.tell(type, a, b, c, ctx.currentTime, shot);
    },

    /** From score.on. Answers how long the number on the screen should take to count, in seconds, after a 'bank'. */
    points(type, item, score) {
      if (type === 'lost') {
        music.step(0);
        if (live()) points.lost();
        return 0;
      }
      music.step(stepOf(score));
      if (type === 'bank') {
        if (live()) points.count(item.points);
        return countTime(item.points);
      }
      if (type === 'scored' && live() && score.combo.times > 1 && score.combo.times > told) points.up(score.combo.times);
      told = score.combo.times;
      return 0;
    },

    /** Whom the crowd watches. */
    follow(excited) {
      cheer = excited;
      if (rig) crowd = makeCrowd(ctx, drawings, rig, cheer, Math.random);
      cheer.on = (what, much) => {
        if (live()) crowd?.shout(what, much, ctx.currentTime);
      };
    },

    hush(on) {
      paused = Boolean(on);
      radio.calm(paused);
      if (rig) settle();
    },

    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v) || 0));
      if (rig) settle();
    },

    setLoud(game, music) {
      loud = Math.min(1, Math.max(0, Number(game) || 0));
      song = Math.min(1, Math.max(0, Number(music) || 0));
      if (rig) settle();
    },

    /** The parts themselves, for tests and tuning. */
    get parts() {
      return rig;
    },
  };
}
