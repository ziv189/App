// Flow as a picture (score.js decides when you are in it). First the dive (dive.js), then, as long as it lasts, you go on looking
// out of the eye: its threads stand around the edge of the picture and breathe with the heart, time gets thick at the top of
// a long jump, and your own body stays behind in the air (echo.js).
//
//   flow.next(dt)        before the mountain moves: how fast it runs in this picture, 1 is as always
//   flow.show(s, dt)     after the camera knows where it is
//   flow.tell(type)      what the score and the skier say
//   flow.skip()          a key was pressed. Answers whether that was for the dive
//   flow.sound           { dive(seconds), surface(), heart() }, if somebody listens

import { Vector3 } from 'three/webgpu';
import { ramp, toward } from '../../sim/vec.js';
import { BONE, PLACES } from '../body/skeleton.js';
import * as W from '../../sim/world.js';
import { makeBlocks } from './blocks.js';
import { makeDive } from './dive.js';
import { makeWhen } from './when.js';

const NEAR = 0.24; // meters in front of them the flight ends
const LENS = 50; // degrees there
const WIDER = 1.1; // in flow the lens sees this much more to every side
const LOW = 0.35; // meters over the snow
const IN = 0.35; // seconds
const OUT = 1.2;
const BREAKS = 0.25; // when you fall
const WARNS = 3; // seconds before the end the edge gets thinner
const HEAD = BONE.head * 16;
const GLASS = [PLACES[BONE.head].x, PLACES[BONE.head].y + 0.095, PLACES[BONE.head].z - 0.1]; // the middle of the goggles, standing straight
const smooth = (k) => k * k * (3 - 2 * k);

/** A heart for when nobody plays any sound: lub, dub, and a long pause. */
const thump = (t) => (t < 0 ? 0 : Math.min(1, t / 0.06) * Math.exp(-Math.max(0, t - 0.06) / 0.11));
const pulse = (t) => Math.max(thump(t), 0.62 * thump(t - 0.27));

export function makeFlow({ stage, body, glide, skier, score }) {
  const { camera, film } = stage;
  const when = makeWhen();
  const dive = makeDive(stage.renderer);
  const blocks = makeBlocks(stage.scene);
  film.threads.value = dive.fan;

  const head = new Vector3();
  const face = new Vector3();
  const crown = new Vector3();
  const way = new Vector3();
  const up = new Vector3();
  let clock = 0;
  let since = 9; // seconds since the last thump of the heart
  let loud = 0;
  let broken = 0; // 1 right after a fall, going down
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
    when, dive,
    speed: 1, level: 0, beat: 0,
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
      if (said === 'dive') flow.sound?.dive(when.shots.end);
      if (said === 'dive' || said === 'late') score.flow.waits = false;
      if (said === 'late') flow.late?.();
      return (flow.speed = when.rate(sees, flow.level));
    },

    skip() {
      const yes = when.skip();
      if (yes) flow.sound?.surface();
      return yes;
    },

    /** `b` is how well you landed. */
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
        when.wish();
        score.flow.waits = true;
      } else if (type === 'flowend') {
        score.flow.waits = false;
        if (when.t < 0) when.drop();
      } else if (type === 'fall') {
        if (flow.level > 0.1) jolt = broken = 1;
        when.drop();
      } else if (type === 'land' && flow.level > 0.5 && skier.last.air > 0.6 && !flow.steady && !flow.fewer) {
        blocks.land(skier, b);
        jolt = b === 'stomped' || b === 'clean' ? 0.15 : 0.28;
      } else if (type === 'place') {
        when.fresh();
        flow.level = broken = jolt = 0;
      }
    },

    /** Move the camera and the numbers that the film reads. `s` is the skier at this moment. */
    show(s, dt) {
      sees = s;
      clock += dt;
      const { t, shots } = when;
      const inside = score.flow.on && !flow.off && !when.waits && (t < 0 || t > shots.out + 0.15);
      const level = toward(flow.level, inside ? 1 : 0, dt / (inside ? IN : broken > 0 ? BREAKS : OUT));
      flow.level = glide.flow = level;
      broken = Math.max(0, broken - dt / BREAKS);

      const before = flow.beat;
      if (flow.sound) flow.beat = flow.sound.heart();
      else if (t >= 0) flow.beat = pulse(t - (shots.end - 0.85));
      else flow.beat = flow.level > 0 ? pulse(clock % 0.9) * 0.7 : 0;
      const beats = flow.beat > before + 0.05 && since > 0.12;
      since = beats ? 0 : since + dt;
      loud = flow.beat;
      flow.thump = beats ? (t >= 0 ? 1 : flow.level * 0.4) : 0;

      const f = film.flow;
      const calm = flow.steady ? 0.45 : 1;
      const left = score.flow.on ? score.flow.left : 0;
      f.on.value = smooth(flow.level);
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
        zoom(t < shots.iris + 0.1 && !flow.steady ? fly(k) : 0);
      } else zoom(0);
      flow.away = t >= 0 && t < shots.end;
      stage.cover = flow.away ? cover : null;

      const { echo } = body;
      if (!echo) return;
      const flying = s.mode === 1 && s.hand === 0 && !s.flat && flow.level > 0.3 && s.airTime + s.landIn > 1 && s.landIn > 0.3;
      if (was === 1 && s.mode !== 1) echo.leave(s.mode === 2);
      was = s.mode;
      moment.at = body.group.position;
      moment.v = s.v;
      echo.beat.value = loud * calm;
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

    /** Everything once, behind the opening photo. */
    warmUp() {
      dive.warmUp();
      body.echo?.warmUp();
    },
  };

  const cover = {
    get whole() { return dive.hides(when.t, when.shots); },
    draw() { dive.draw(when.t, when.shots, loud, since, camera.aspect); },
  };

  /** From where the camera is round to the front of the goggles. What was up stays up, and at the end it is what the head calls up. */
  function fly(k) {
    const m = body.pose.bones;
    const at = body.group.position;
    const put = (to, x, y, z) => to.set(m[HEAD] * x + m[HEAD + 4] * y + m[HEAD + 8] * z, m[HEAD + 1] * x + m[HEAD + 5] * y + m[HEAD + 9] * z, m[HEAD + 2] * x + m[HEAD + 6] * y + m[HEAD + 10] * z);
    put(head, ...GLASS);
    head.x += m[HEAD + 12] + at.x;
    head.y += m[HEAD + 13] + at.y;
    head.z += m[HEAD + 14] + at.z;
    put(face, 0, 0, -1).normalize();
    put(crown, 0, 1, 0).normalize();
    way.copy(camera.position).sub(head);
    const far = way.length();
    way.divideScalar(far);
    const u = smooth(k);
    // Round the head the shorter way, level first and then up or down.
    const from = Math.atan2(way.x, way.z);
    let turn = Math.atan2(face.x, face.z) - from;
    turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    const a = from + turn * smooth(Math.min(1, k * 1.25));
    const tip = Math.asin(Math.max(-1, Math.min(1, way.y))) * (1 - u) + Math.asin(Math.max(-0.99, Math.min(0.99, face.y))) * u;
    const d = Math.exp(Math.log(far) * (1 - u ** 1.5) + Math.log(NEAR) * u ** 1.5);
    camera.position.set(head.x + Math.sin(a) * Math.cos(tip) * d, head.y + Math.sin(tip) * d, head.z + Math.cos(a) * Math.cos(tip) * d);
    camera.position.y = Math.max(camera.position.y, W.height(camera.position.x, camera.position.z) + LOW * (1 - u));
    up.set(0, 1, 0).lerp(crown, u * u);
    if (up.lengthSq() < 0.01) up.copy(crown);
    camera.up.copy(up.normalize());
    camera.lookAt(head);
    camera.up.set(0, 1, 0);
    return smooth(Math.max(0, k * 2 - 1));
  }

  /** The lens: a little wider in flow, and narrow in front of the goggles. `near` is how much of that, 0 to 1. */
  function zoom(near) {
    if (camera.fov !== given) usual = camera.fov; // the window has another size, or somebody else has set it
    const wide = flow.steady ? 1 : 1 + (WIDER - 1) * smooth(flow.level);
    const fov = (2 * Math.atan(Math.tan((usual * Math.PI) / 360) * wide) * 180) / Math.PI;
    given = fov + (LENS - fov) * near;
    if (given === camera.fov) return;
    camera.fov = given;
    camera.updateProjectionMatrix();
  }

  return flow;
}
