// The game itself, without any menus: one skier, stepped 240 times a second and drawn between
// the last two steps, with everything that watches them.

import { Skier } from './sim/skier.js';
import { STEP } from './sim/numbers.js';
import { makePad } from './sim/hands.js';
import { blendShots, makeShot, takeShot } from './sim/shot.js';
import { isSand } from './sim/world.js';
import { makeGround } from './view/ground.js';
import { makeForest } from './view/forest.js';
import { makeBody } from './view/body.js';
import { fitLens, makeGlide } from './view/glide.js';

const TALLEST = 1200; // never draw more lines than this (p.21), however sharp the screen is
const LONGEST = 0.1; // after a hiccup, catch up at most this much

export function makePlay(stage) {
  makeGround(stage.scene);
  makeForest(stage.scene);
  const body = makeBody(stage.scene);
  const glide = makeGlide(stage.camera);

  const skier = new Skier();
  const pad = makePad();
  const before = makeShot();
  const after = makeShot();
  const now = makeShot();
  const watchers = [];
  let left = 0;

  function dress() {
    // Black on snow, white on sand. That is why you can always see yourself (p.24).
    const sand = isSand(skier.p.x);
    stage.setMood(sand ? 'sand' : 'snow');
    body.setOutfit(sand ? 'white' : 'black');
  }

  skier.on = (type, a, b, c) => {
    if (type === 'place') dress();
    for (let i = 0; i < watchers.length; i++) watchers[i](type, a, b, c, now);
  };

  const play = {
    skier, pad, now, stage, body, glide, scale: 1,

    /** Hear about everything that happens. */
    watch: (fn) => watchers.push(fn),

    place(name) {
      skier.goTo(name, true);
      takeShot(before, skier);
      takeShot(after, skier);
      blendShots(now, before, after, 1);
      left = 0;
    },

    /** Run the skiing forward. */
    advance(dt) {
      left += Math.min(dt, LONGEST);
      const steps = Math.floor(left / STEP);
      for (let i = 0; i < steps; i++) {
        if (i === steps - 1) takeShot(before, skier);
        skier.step(pad);
      }
      if (steps > 0) takeShot(after, skier);
      left -= steps * STEP;
      blendShots(now, before, after, left / STEP);
    },

    /** Move everything you see to where it is now. */
    show(dt) {
      body.update(now, dt);
      glide.update(now, now.mode === 1 ? skier.flight.spot : null, dt);
      stage.follow(now.p);
    },

    fit() {
      const w = Math.max(1, innerWidth);
      const h = Math.max(1, innerHeight);
      const sharp = Math.min(devicePixelRatio || 1, TALLEST / h) * play.scale;
      stage.renderer.setDrawingBufferSize(Math.max(2, Math.round(w * sharp)), Math.max(2, Math.round(h * sharp)), 1);
      fitLens(stage.camera, w, h);
    },
  };
  return play;
}
