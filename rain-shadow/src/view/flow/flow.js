// Flow as a picture (score.js decides when you are in it, and how deep: levels 1 to 4). The first level is just there. Before every
// other one comes a dive (dives.js). Then, as long as it lasts, you go on looking out of the eye: its threads stand around the edge
// of the picture and breathe with the heart, time gets thick at the top of a long jump, and your own body stays behind in the
// air (echo.js). With every level there is more of all that, and more color.
//
//   flow.next(dt)        before the mountain moves: how fast it runs in this picture, 1 is as always
//   flow.show(s, dt)     after the camera knows where it is
//   flow.tell(type)      what the score and the skier say
//   flow.skip()          a key was pressed. Answers whether that was for the dive
//   flow.sound           { dive(seconds, level, shots), surface(), heart() }, if somebody listens

import { Vector3 } from 'three/webgpu';
import { ramp, toward } from '../../sim/vec.js';
import { BONE, PLACES } from '../body/skeleton.js';
import * as W from '../../sim/world.js';
import { makeBlocks } from './blocks.js';
import { makeDives } from './dives.js';
import { beatAt, between, makeWhen, pulse } from './when.js';

const LENS = 50; // degrees at the end of the flight before a dive
export const WIDER = [0, 0.05, 0.1, 0.14, 0.18]; // in flow the lens sees this much more to every side, by level
const LOW = 0.35; // meters over the snow
const IN = 0.35; // seconds
const OUT = 1.2;
const BREAKS = 0.25; // when you fall
const DEEPER = 1.2; // from the look of one level to the next...
const BACK = 0.1; // ...and back again, when flow begins anew before it was quite gone
const WARNS = 3; // seconds before the end the edge gets thinner
/** Where a dive goes in: on which bone, where that is standing straight, from where you look at it, what is up then, and how near it ends. */
const DOORS = {
  goggles: { bone: 'head', at: [0, 0.095, -0.1], from: [0, 0, -1], up: [0, 1, 0], near: 0.24 },
  star: { bone: 'chest', at: [-0.1, 0.25, -0.13], from: [0, 0.4, -0.92], up: [0, 0.92, 0.4], near: 0.24 }, // from a little above, over your hands
  crown: { bone: 'head', at: [0, 0.18, -0.1], from: [0, 0.77, -0.64], up: [0, 0.64, 0.77], near: 0.24 },
};
for (const door of Object.values(DOORS)) {
  const { x, y, z } = PLACES[BONE[door.bone]];
  door.at = [x + door.at[0], y + door.at[1], z + door.at[2]];
  door.bone = BONE[door.bone] * 16;
}
const smooth = (k) => k * k * (3 - 2 * k);

export function makeFlow({ stage, body, glide, skier, score }) {
  const { camera, film } = stage;
  const dives = makeDives(stage.renderer, stage.room);
  const when = makeWhen(dives.of);
  const blocks = makeBlocks(stage.scene);
  film.threads.value = dives.fan;

  const spot = new Vector3();
  const face = new Vector3();
  const crown = new Vector3();
  const way = new Vector3();
  const up = new Vector3();
  let clock = 0;
  let since = 9; // seconds since the last thump of the heart
  let loud = 0;
  let broken = 0; // 1 right after a fall, going down
  let look = 1; // the level, softly
  let drift = 0; // seconds, for the colors that wander. Everything in there comes round after 400
  let jolt = 0; // tiles of the picture that are in the wrong place: a few after a landing, many after a fall
  let seed = 0;
  let sees = null; // the shot of the last picture
  let usual = camera.fov; // the lens as the window wants it (glide.js), and as it was set here last
  let given = -1;
  let was = 0; // on the snow or in the air, in the last picture
  const moment = { at: null, v: null };

  /** Nothing stands in the way of the next second, a good meter to both sides. */
  function free(s) {
    for (let t = 0.15; t <= 1.3; t += 0.12) if (W.treeAt(s.p.x + s.v.x * t, s.p.z + s.v.z * t, 1.3)) return false;
    return true;
  }

  const flow = {
    when, dives,
    level: 0, // the one you see, 0 to 4. While a dive waits for its moment it is still the one before
    speed: 1, beat: 0,
    much: 0, // how much of flow there is, 0 to 1
    sound: null,
    steady: false,
    fewer: false, // no blocks: for a slow machine
    off: false, // for the speed test, which has to be the same every time
    away: false, // in the dive, where nothing is to be read
    thump: 0, // how hard the heart beats, in the one picture in which it does

    next(dt) {
      if (!sees) return 1;
      when.steady = flow.steady;
      const said = when.next(dt, sees, free);
      if (said === 'dive') {
        dives.of[when.level].calm = flow.steady;
        flow.sound?.dive(when.shots.end, when.level, when.shots);
      }
      if (said === 'dive' || said === 'late') score.flow.waits = false;
      if (said === 'late') {
        flow.level = when.wants;
        flow.late?.();
      }
      return (flow.speed = when.rate(sees, flow.much, Math.round(look)));
    },

    skip() {
      const yes = when.skip();
      if (yes) flow.sound?.surface();
      return yes;
    },

    /** With 'flow' `a` is the level, and with 'land' `b` how well you did it. */
    tell(type, a, b) {
      if (flow.off && type !== 'place') return;
      if (type === 'back' || type === 'place') { // you are somewhere else now, and nothing of you is left where you were
        body.echo?.clear();
        blocks.clear();
      }
      if (type === 'back' && when.t >= 0) { // the picture is covered for that, and two things over it are one too many
        flow.sound?.surface();
        when.drop();
      }
      if (type === 'flow') {
        // The picture goes gray at once. What comes after that has to wait for its dive.
        if (flow.level === 0) flow.level = 1;
        if (!dives.of[a]) return;
        when.wish(a);
        score.flow.waits = true;
      } else if (type === 'flowend') {
        score.flow.waits = when.waits = false;
        flow.level = 0;
      } else if (type === 'fall') {
        if (flow.much > 0.1) jolt = broken = 1;
        when.drop();
      } else if (type === 'land' && flow.much > 0.5 && skier.last.air > 0.6 && !flow.steady && !flow.fewer) {
        blocks.land(skier, b);
        jolt = b === 'stomped' || b === 'clean' ? 0.15 : 0.28;
      } else if (type === 'place') {
        when.fresh();
        flow.level = flow.much = broken = jolt = 0;
      }
    },

    /** Move the camera and the numbers that the film reads. `s` is the skier at this moment. */
    show(s, dt) {
      sees = s;
      clock += dt;
      const { t, shots } = when;
      if (t > shots.out && score.flow.on) flow.level = Math.max(flow.level, when.level); // you come out of it in the next one
      score.flow.shown = flow.level;
      const inside = score.flow.on && !flow.off;
      flow.much = glide.flow = toward(flow.much, inside ? 1 : 0, dt / (inside ? IN : broken > 0 ? BREAKS : OUT));
      broken = Math.max(0, broken - dt / BREAKS);

      if (flow.much === 0) look = Math.max(1, flow.level);
      else if (t >= 0 && dives.of[when.level].hides(t, shots)) look = when.level; // nobody sees it change, and what the hole opens onto is new
      else if (flow.level > 0) look = toward(look, flow.level, dt / (flow.level < look ? BACK : DEEPER));

      const before = flow.beat;
      if (flow.sound) flow.beat = flow.sound.heart();
      else if (t >= 0) flow.beat = beatAt(t, shots); // for when nobody plays any sound
      else flow.beat = flow.much > 0 ? pulse(clock % 0.9) * 0.7 : 0;
      const beats = flow.beat > before + 0.05 && since > 0.12;
      since = beats ? 0 : since + dt;
      loud = flow.beat;
      flow.thump = beats ? (t >= 0 ? 1 : flow.much * (0.28 + 0.06 * flow.level)) : 0;

      const f = film.flow;
      const calm = flow.steady ? 0.45 : 1;
      const left = score.flow.on ? score.flow.left : 0;
      f.on.value = smooth(flow.much);
      f.level.value = look;
      f.time.value = drift = (drift + dt * (flow.steady ? 0.3 : 1)) % 400;
      f.beat.value = loud * calm;
      f.threads.value = (0.6 + 0.4 * ramp(left, 0, WARNS / 24)) * calm;
      // The tiles change places eight times a second, not with every picture.
      jolt = Math.max(0, jolt - dt * (broken > 0 ? 2.6 : 1.1));
      if (jolt > 0 && Math.floor(clock * 8) !== Math.floor((clock - dt) * 8)) seed = (seed + 53) % 251;
      f.jolt.value = jolt;
      f.seed.value = seed;
      f.broken.value = broken;
      f.dark.value = 1;

      if (t >= 0 && t < shots.out) {
        const k = Math.min(1, t / (shots.iris + 0.08));
        f.dark.value = 0.03 ** smooth(Math.min(1, k * 1.15));
        f.threads.value *= f.dark.value; // and nothing else is left of what was there
        zoom(t < shots.iris + 0.1 && !flow.steady ? fly(k, DOORS[dives.of[when.level].into]) : 0);
      } else zoom(0);
      flow.away = t >= 0 && t < shots.end;
      stage.cover = flow.away ? cover : null;

      const { echo } = body;
      if (!echo) return;
      const flying = s.mode === 1 && s.hand === 0 && !s.flat && flow.much > 0.3 && s.airTime + s.landIn > 1 && s.landIn > 0.3;
      if (was === 1 && s.mode !== 1) echo.leave(s.mode === 2);
      was = s.mode;
      moment.at = body.group.position;
      moment.v = s.v;
      echo.beat.value = loud * calm;
      echo.level.value = blocks.level.value = look;
      echo.update(body.all, moment, camera, dt * flow.speed, flying);
      blocks.update(camera, dt * flow.speed, skier.mode === 1 ? skier.flight.spot : null, flying && !flow.fewer);
    },

    /** Somebody looks at the mountain from somewhere else, and not through an eye. */
    rest() {
      stage.cover = null;
      film.flow.on.value = film.flow.jolt.value = 0;
      film.flow.dark.value = 1;
      body.echo?.hide();
      blocks.mesh.visible = false;
    },

    /** What has to come over the net first. */
    load: dives.load,

    /** Everything once, behind the opening photo. */
    warmUp() {
      dives.warmUp();
      body.echo?.warmUp();
    },
  };

  const cover = {
    get whole() { return dives.of[when.level].hides(when.t, when.shots); },
    draw() { dives.of[when.level].draw(when.t, when.shots, loud, since, camera.aspect); },
  };

  /** From where the camera is round to the door of the dive. What was up stays up, and at the end it is what the body calls up. */
  function fly(k, door) {
    const m = body.pose.bones;
    const at = body.group.position;
    const b = door.bone;
    const put = (to, [x, y, z]) => to.set(m[b] * x + m[b + 4] * y + m[b + 8] * z, m[b + 1] * x + m[b + 5] * y + m[b + 9] * z, m[b + 2] * x + m[b + 6] * y + m[b + 10] * z);
    put(spot, door.at);
    spot.x += m[b + 12] + at.x;
    spot.y += m[b + 13] + at.y;
    spot.z += m[b + 14] + at.z;
    put(face, door.from).normalize();
    put(crown, door.up).normalize();
    way.copy(camera.position).sub(spot);
    const far = way.length();
    way.divideScalar(far);
    const u = smooth(k);
    // Round you the shorter way, level first and then up or down.
    const from = Math.atan2(way.x, way.z);
    let turn = Math.atan2(face.x, face.z) - from;
    turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    const a = from + turn * smooth(Math.min(1, k * 1.25));
    const tip = Math.asin(Math.max(-1, Math.min(1, way.y))) * (1 - u) + Math.asin(Math.max(-0.99, Math.min(0.99, face.y))) * u;
    const d = Math.exp(Math.log(far) * (1 - u ** 1.5) + Math.log(door.near) * u ** 1.5);
    camera.position.set(spot.x + Math.sin(a) * Math.cos(tip) * d, spot.y + Math.sin(tip) * d, spot.z + Math.cos(a) * Math.cos(tip) * d);
    camera.position.y = Math.max(camera.position.y, W.height(camera.position.x, camera.position.z) + LOW * (1 - u));
    up.set(0, 1, 0).lerp(crown, u * u);
    if (up.lengthSq() < 0.01) up.copy(crown);
    camera.up.copy(up.normalize());
    camera.lookAt(spot);
    camera.up.set(0, 1, 0);
    return smooth(Math.max(0, k * 2 - 1));
  }

  /** The lens: a little wider in flow, and narrow in front of you. `near` is how much of that, 0 to 1. */
  function zoom(near) {
    if (camera.fov !== given) usual = camera.fov; // the window has another size, or somebody else has set it
    const wide = flow.steady ? 1 : 1 + between(WIDER, look) * smooth(flow.much);
    const fov = (2 * Math.atan(Math.tan((usual * Math.PI) / 360) * wide) * 180) / Math.PI;
    given = fov + (LENS - fov) * near;
    if (given === camera.fov) return;
    camera.fov = given;
    camera.updateProjectionMatrix();
  }

  return flow;
}
