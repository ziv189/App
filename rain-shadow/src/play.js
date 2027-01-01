// The game itself, without any menus: one skier, stepped 240 times a second and drawn between
// the last two steps, with everything that watches them.

import { Skier } from './sim/skier.js';
import { STEP } from './sim/numbers.js';
import { makePad } from './sim/hands.js';
import { blendShots, makeShot, takeShot } from './sim/shot.js';
import { toward } from './sim/vec.js';
import { isSand, PARTS, prepare } from './sim/world.js';
import { makeGround } from './view/ground.js';
import { makeForest } from './view/forest.js';
import { makeThings } from './view/things.js';
import { makeMovers } from './view/movers.js';
import { makeBody } from './view/body.js';
import { makeSpray } from './view/spray.js';
import { makeTracks } from './view/tracks.js';
import { makeMarker } from './view/marker.js';
import { fitLens, makeGlide } from './view/glide.js';
import { makeWeather } from './view/real/air.js';
import { wind } from './view/real/wind.js';

const TALLEST = 1200; // never draw more lines than this (p.21), however sharp the screen is
const LONGEST = 0.1; // after a hiccup, catch up at most this much
const CHANGE = 1.3; // seconds from the light of one side of the mountain to the light of the other
const SLICE = 24; // ms of work in one go while the photo is up, so the page still listens

export function makePlay(stage) {
  const { scene, camera } = stage;
  const ground = makeGround(scene);
  const forest = makeForest(scene);
  const things = makeThings(scene);
  const movers = makeMovers(scene);
  const others = new Set(scene.children);
  const tracks = makeTracks(scene, stage.renderer);
  const spray = makeSpray(scene);
  const weather = makeWeather(scene, spray);
  const marker = makeMarker(scene);
  const marks = scene.children.filter((o) => !others.has(o));
  const body = makeBody(scene, stage.renderer);
  stage.keepSharp(body.group);
  const glide = makeGlide(camera);

  const skier = new Skier();
  const pad = makePad();
  const before = makeShot();
  const after = makeShot();
  const now = makeShot();
  const watchers = [];
  let left = 0;
  let sandy = 0; // 0 dressed and lit for snow, 1 for sand

  /**
   * "Black on snow, white on sand. That is why you can always see yourself" (p.24). Ski over the line and the light, the
   * air and your clothes come along within a second or so. Arrive by the map and they are there already.
   */
  function dress(dt) {
    const sand = isSand(skier.p.x, skier.p.z);
    play.side = sand ? 'sand' : 'snow';
    sandy = dt > 0 ? toward(sandy, sand ? 1 : 0, dt / CHANGE) : sand ? 1 : 0;
    stage.setMood(sandy);
    body.setOutfit(sandy);
  }

  weather.letsGo = (x, y, z) => forest.tell('brush', x, y, z, null); // a branch that got too heavy

  skier.on = (type, a, b, c) => {
    if (type === 'place') dress(0);
    spray.tell(type, a, b, c);
    weather.tell(type, a);
    marker.tell(type);
    forest.tell(type, a, b, c, skier);
    for (let i = 0; i < watchers.length; i++) watchers[i](type, a, b, c, now);
  };

  /** Everything that stands still and is only worked out once: [how much work it is, a function that does some of it]. */
  let part = 0;
  const works = [
    [1, () => part >= PARTS || (prepare(part++), false)],
    [9, () => ground.grow(SLICE)],
    [1.5, () => forest.grow(SLICE)],
    [2, () => things.grow(SLICE)],
  ];

  const play = {
    skier, pad, now, stage, body, glide, scale: 1, side: 'snow', ground, forest, things,
    /** What belongs to what, for the speed test. */
    parts: { ground: ground.group, trees: [forest.group, things.group, movers.group], skier: body.group, marks },

    /** Build the whole mountain behind the opening photo (p.22). `tell` hears now and then how far it is, 0 to 1. */
    async build(tell = () => {}) {
      const all = works.reduce((sum, [much]) => sum + much, 0);
      let sum = 0;
      for (const [much, work] of works) {
        let until = performance.now() + SLICE;
        while (!work()) {
          if (performance.now() < until) continue;
          tell(sum / all);
          await breathe();
          until = performance.now() + SLICE;
        }
        sum += much;
        tell(sum / all);
        await breathe();
      }
      await things.words(); // what is written on the signs
      // What the snow looks like from close up, the clothes, the clouds of snow.
      await Promise.all([ground.load(), body.load(), spray.load(), weather.load()]);
    },

    /** Hear about everything that happens. */
    watch: (fn) => watchers.push(fn),

    place(name) {
      skier.goTo(name, true);
      play.settle();
    },

    /** Show the skier where they are now, and not on the way there. */
    settle() {
      takeShot(before, skier);
      takeShot(after, skier);
      blendShots(now, before, after, 1);
      left = 0;
      dress(0);
    },

    /** Fresh ground, nothing in the air. */
    clear() {
      tracks.clear();
      spray.clear();
      weather.clear();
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
      if (dt > 0) dress(dt);
      wind.time += Math.min(dt, LONGEST);
      body.update(now, dt);
      tracks.update(now, dt, body.pose); // skis and gloves leave their marks where they are drawn
      spray.update(now, dt, body.pose);
      marker.update(now, dt, skier.marker);
      glide.update(now, now.mode === 1 ? skier.flight.spot : null, dt);
      camera.updateMatrixWorld();
      weather.update(now, dt, camera);
      stage.follow(now.p, dt);
      ground.follow(now.p);
      play.around(now, dt);
    },

    /** For a camera that has left the skier (tools/see.mjs): it stands at `a` and looks at `b`. */
    watchFrom(a, b) {
      const far = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      stage.setMood(isSand(a[0], a[2]) ? 1 : 0); // the light and the air of the side it stands on
      if (far < 160) ground.follow({ x: b[0], z: b[2] });
      else ground.look(a[0], a[2], far);
      stage.follow({ x: b[0], y: b[1], z: b[2] });
      play.around(null);
    },

    /** For the view from above (view/above.js): the camera looks at this place from so many meters away. */
    from(x, z, far) {
      stage.asMap();
      ground.look(x, z, far);
      play.around(null);
    },

    /** Everything that depends on where the camera is. `at` is the skier, or null if the camera has left them. */
    around(at, dt = 0) {
      ground.update(camera);
      forest.update(at, camera, dt);
      things.update(at, camera);
      movers.update(skier.time, camera.position);
    },

    fit() {
      const w = Math.max(1, innerWidth);
      const h = Math.max(1, innerHeight);
      const sharp = Math.min(devicePixelRatio || 1, TALLEST / h) * play.scale;
      stage.renderer.setDrawingBufferSize(Math.max(2, Math.round(w * sharp)), Math.max(2, Math.round(h * sharp)), 1);
      fitLens(camera, w, h);
    },
  };
  return play;
}

/** Let the page do what it has to do, also in a tab in the background, where timers sleep. */
const breathe = () => new Promise((done) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    port1.close();
    done();
  };
  port2.postMessage(0);
});
