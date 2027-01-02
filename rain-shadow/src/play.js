// The game itself, without any menus: one skier, stepped 240 times a second and drawn between
// the last two steps, with everything that watches them.

import { makeCheer } from './sim/cheer.js';
import { makeEvent } from './sim/event.js';
import { makeScore } from './sim/score.js';
import { makeSecrets } from './sim/secrets.js';
import { Skier } from './sim/skier.js';
import { STEP } from './sim/numbers.js';
import { makePad } from './sim/hands.js';
import { blendShots, makeShot, takeShot } from './sim/shot.js';
import { toward } from './sim/vec.js';
import { isSand, PARTS, prepare } from './sim/world.js';
import { makeGround } from './view/ground.js';
import { makeForest } from './view/forest.js';
import { FINE, NEAR } from './view/woods.js';
import { makeThings } from './view/things.js';
import { makeMovers } from './view/movers.js';
import { makeBody } from './view/body.js';
import { makeSpray } from './view/spray.js';
import { makeTracks } from './view/tracks.js';
import { makeMarker } from './view/marker.js';
import { fitLens, makeGlide } from './view/glide.js';
import { makeFlow } from './view/flow/flow.js';
import { makeWeather } from './view/real/air.js';
import { makeFloods } from './view/real/floods.js';
import { wind } from './view/real/wind.js';
import { remember, remembered } from './ui/found.js';

const TALLEST = 1200; // never draw more lines than this (p.21), however sharp the screen is
const LONGEST = 0.1; // after a hiccup, catch up at most this much
const CHANGE = 1.3; // seconds from the light of one side of the mountain to the light of the other
const SLICE = 24; // ms of work in one go while the photo is up, so the page still listens

export function makePlay(stage) {
  const { scene, camera } = stage;
  const ground = makeGround(scene);
  const forest = makeForest(scene);
  const things = makeThings(scene);
  makeFloods(scene);
  const movers = makeMovers(scene);
  const others = new Set(scene.children);
  const tracks = makeTracks(scene, stage.renderer);
  const spray = makeSpray(scene);
  const weather = makeWeather(scene, spray);
  const marker = makeMarker(scene);
  const marks = scene.children.filter((o) => !others.has(o));
  const body = makeBody(scene, stage.renderer);
  stage.keepSharp(body.group);
  const known = new Set(scene.children);
  const glide = makeGlide(camera);

  const skier = new Skier();
  const score = makeScore(skier);
  const event = makeEvent(skier);
  const cheer = makeCheer(skier);
  const secrets = makeSecrets(skier, score, remembered());
  secrets.on = (type, item) => {
    if (type === 'found') remember(secrets.found);
    for (let i = 0; i < counters.length; i++) counters[i](type, item, score);
  };
  const flow = makeFlow({ stage, body, glide, skier, score });
  stage.also.push(flow.warmUp);
  const pad = makePad();
  const before = makeShot();
  const after = makeShot();
  const now = makeShot();
  const watchers = [];
  const counters = [];
  const judges = [];
  let left = 0;
  let sandy = 0; // 0 lit for snow, 1 for sand

  /**
   * Ski over the line between snow and sand, and the light and the air come along within a second or so.
   * Arrive by the map and they are there already.
   */
  function dress(dt) {
    const sand = isSand(skier.p.x, skier.p.z);
    play.side = sand ? 'sand' : 'snow';
    sandy = dt > 0 ? toward(sandy, sand ? 1 : 0, dt / CHANGE) : sand ? 1 : 0;
    stage.setMood(sandy);
  }

  weather.letsGo = (x, y, z) => forest.tell('brush', x, y, z, null); // a branch that got too heavy

  score.on = (type, item) => {
    cheer.tell(type, item);
    flow.tell(type, item);
    for (let i = 0; i < counters.length; i++) counters[i](type, item, score);
  };

  event.on = (type, now) => {
    cheer.judge(type, now);
    for (let i = 0; i < judges.length; i++) judges[i](type, now);
  };

  skier.on = (type, a, b, c) => {
    if (type === 'place') dress(0);
    score.tell(type, a, b, c);
    event.tell(type, a, b, c);
    secrets.tell(type);
    spray.tell(type, a, b, c);
    weather.tell(type, a);
    marker.tell(type);
    forest.tell(type, a, b, c, skier);
    flow.tell(type, a, b, c);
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
    skier, score, event, cheer, secrets, pad, now, stage, body, glide, flow, scale: 1, calmed: 0, side: 'snow', ground, forest, things,
    /** What belongs to what, for the speed test. */
    parts: { ground: ground.group, trees: [forest.group, things.group, movers.group], skier: body.group, marks },

    /**
     * Build the whole mountain behind the opening photo (p.22), while everything that was made in Blender comes in over the
     * net. `tell` hears now and then how far the building is, 0 to 1.
     */
    async build(tell = () => {}) {
      const all = works.reduce((sum, [much]) => sum + much, 0);
      let sum = 0;
      // What the snow looks like from close up, the clouds of snow, the surfaces of things. Without one of them you can ski.
      const extras = [ground.load(), spray.load(), weather.load(), things.words()].map(spare);
      const clothes = Promise.all([body.load(), flow.load()]);
      clothes.catch(() => {}); // it is told below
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
      await Promise.all([clothes, ...extras, spare(things.words())]); // now there are signs to write on
      marks.push(...scene.children.filter((o) => !known.has(o))); // what came over the net: loose snow in the wind
    },

    /** Hear about everything that happens. */
    watch: (fn) => watchers.push(fn),

    /** Hear about the points: 'scored', 'bank', 'lost', 'flow', 'flowend' (score.js), and 'found' and 'through' (secrets.js). */
    count: (fn) => counters.push(fn),

    /** Hear about the competitions: 'start', 'finish', 'mark', 'end' (event.js). */
    judge: (fn) => judges.push(fn),

    /** There at once, wherever you were. In the air that costs what you had, like going back to the marker. */
    place(name) {
      score.tell('back');
      skier.stay();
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
      left += Math.min(dt, LONGEST) * flow.next(dt); // in flow time gets slower now and then
      const steps = Math.floor(left / STEP);
      for (let i = 0; i < steps; i++) {
        if (i === steps - 1) takeShot(before, skier);
        skier.step(pad);
        score.step();
        event.step();
        secrets.step();
      }
      if (steps > 0) takeShot(after, skier);
      left -= steps * STEP;
      blendShots(now, before, after, left / STEP);
    },

    /** Move everything you see to where it is now. */
    show(real) {
      const dt = real * flow.speed; // only the shutter, the dive and the heart go by your own clock
      if (dt > 0) dress(dt);
      wind.time += Math.min(dt, LONGEST);
      body.update(now, dt);
      tracks.update(now, dt, body.pose); // skis and gloves leave their marks where they are drawn
      spray.update(now, dt, body.pose);
      marker.update(now, dt, skier.marker);
      glide.update(now, now.mode === 1 ? skier.flight.spot : null, dt);
      flow.show(now, real);
      camera.updateMatrixWorld();
      weather.update(now, dt, camera);
      stage.follow(now.p, real);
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
      flow.rest();
      ground.look(x, z, far);
      play.around(null);
    },

    /** Everything that depends on where the camera is. `at` is the skier, or null if the camera has left them. */
    around(at, dt = 0) {
      ground.update(camera);
      forest.update(at, camera, dt);
      cheer.step(dt);
      things.update(at, camera, cheer.level, play.board?.read);
      movers.update(skier.time, camera.position);
    },

    /**
     * For a machine that is too slow (perf/pace.js): what nobody misses much is taken away in three steps, 0 to 3. Every one
     * only sets numbers, leaves things out or draws them less often. So nothing has to be prepared in the middle of a run.
     *   1  the shadows of trees are drawn in every second picture, and grooves lose their finest net
     *   2  no crystals in the air, no snow drifting along the ground, and trees turn into pictures sooner
     *   3  nothing blurs with speed any more, and grooves are only painted
     * In flow fewer of you stay behind in the air with every step, and from the second on no blocks break out of the picture.
     */
    calm(level) {
      play.calmed = level;
      stage.shadows.every = [1, 2, 2, 3][level];
      ground.coarser = [0, 1, 1, 2][level];
      things.plainer = [0, 1, 1, 2][level]; // the people at the Bake-Off
      weather.still = level >= 2;
      const { most } = forest.woods;
      most.near = level >= 2 ? NEAR * 0.6 : NEAR;
      most.fine = level >= 2 ? FINE * 0.5 : FINE;
      stage.film.shutter.off = level >= 3;
      if (body.echo) body.echo.share = [1, 0.8, 0.5, 0][level];
      flow.fewer = level >= 2;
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

/** Something that is nice to have: without it the game goes on. */
const spare = (coming) => coming.catch((e) => console.warn('Going on without:', e));

/** Let the page do what it has to do, also in a tab in the background, where timers sleep. */
const breathe = () => new Promise((done) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    port1.close();
    done();
  };
  port2.postMessage(0);
});
