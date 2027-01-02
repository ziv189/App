// Flow for the third time: the dive "Blood". Through the white star on the chest, past the ribs of a faint gray scan, into the great artery,
// with the stream around a fork and out into the lungs. They fill with light from the trunk to their finest ends, and in the last branch
// the mountain opens again. It begins without any color, and every beat of the heart is a push.
//
// It is one flight through one space (stream.js, airways.js), seen through one lens (lens.js). It has the same shape as the dive into the eye
// (dive.js), so flow.js can take either of them, and like that one it is drawn over the finished picture.

import * as THREE from 'three/webgpu';
import { abs, exp, Fn, length, max, min, mix, mod, pow, smoothstep, texture, screenUV, uniform, vec3, vec4 } from 'three/tsl';
import { json, picture } from '../real/files.js';
import { makeAirways } from './airways.js';
import { BLACK, COLD, EDGE, look as thread } from './eye.js';
import { makeLens } from './lens.js';
import { clamp, mix as between, smooth } from './plate.js';
import { makeMood, makeStream } from './stream.js';

/** Seconds at which each shot begins. `beats`: when the heart thumps. The last of them is the one that is heard in the first dive too. */
export const LONG = { iris: 0.4, artery: 0.56, lungs: 1.42, out: 2.05, end: 2.4, free: 2.7, beats: [0.7, 1.12, 1.55] };
export const SHORT = { iris: 0.22, artery: 0.22, lungs: 0.6, out: 0.85, end: 1.15, free: 1.45, beats: [0.3, 0.57] };

/** What one beat adds to the way: in the first moment hardly anything, then a push, and it dies down. And how far that has brought us. */
const RISE = 0.035;
const FALL = 0.17;
const BOTH = 1 / (1 / RISE + 1 / FALL);
const SURGE = 2.6; // how much faster we are then
const shove = (t) => (t <= 0 ? 0 : (1 - Math.exp(-t / RISE)) * Math.exp(-t / FALL) * 1.45);
const pushed = (t) => (t <= 0 ? 0 : FALL * (1 - Math.exp(-t / FALL)) - BOTH * (1 - Math.exp(-t / BOTH)));

const LUNGS = 9; // from the end of the artery into the middle of the lungs, in widths of the artery
const TAIL = 5.4; // so much of the end of the artery is the last branch once more
const LAST = 8; // and so long it is there
const LARGER = LAST / TAIL;
const LENS = Math.tan((38 * Math.PI) / 180);

/** `plate` is what it is drawn with (plate.js), and `chest` the body of the second dive (heart.js), which is there already. */
export function makeBlood({ renderer, room, fan, time, p, shown, over, put }, chest) {
  const u = Object.fromEntries(['star', 'white', 'pointed', 'disc', 'soft', 'hole', 'round', 'bright', 'full', 'sparks', 'zoom', 'awake'].map((k) => [k, uniform(0)]));
  const mood = makeMood();
  const lens = makeLens(renderer, room);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(76, 1.6, 0.02, 60);
  const screen = new THREE.Vector2(1280, 800);
  let stream = null;
  let airways = null;

  /** A star with five points that reaches as far as 1: this is 1 on its edge, less inside and more outside. */
  const star = (q) => {
    const IN = 0.42; // how far its inner corners are out
    const turn = (2 * Math.PI) / 5;
    const a = abs(mod(q.x.atan(q.y).add(turn / 2).add(20 * turn), turn).sub(turn / 2)); // from the nearest point, 0 to 36 degrees
    const r = length(q);
    const nx = IN * Math.sin(turn / 2);
    const ny = 1 - IN * Math.cos(turn / 2);
    const d = nx / Math.hypot(nx, ny);
    return r.mul(a.cos().mul(nx).add(a.sin().mul(ny))).div(Math.hypot(nx, ny)).div(d);
  };

  const quads = {
    // The scan of the chest: the amounts that heart.js counts, drawn a little simpler, because it is only there for a moment.
    scan: over(Fn(() => {
      const c = texture(room.target.texture, screenUV).level(0).toVar();
      const front = c.b.mul(0.8).toVar();
      const back = max(c.a.sub(min(c.r, 1)), 0).toVar();
      const bones = pow(max(front, 0), 1.75).add(pow(back, 1.75).mul(0.5)).negate().exp().oneMinus();
      const gray = vec3(0.9, 0.96, 1.05).mul(bones.mul(0.62).add(max(c.r.sub(1), 0).mul(0.9))).toVar();
      const q = star(p.div(u.star)).toVar();
      const seen = smoothstep(1.02, 0.97, q).toVar();
      // The star is still as white as on the jersey, and in the end only its edge is.
      gray.addAssign(vec3(0.75, 0.87, 1).mul(exp(q.sub(0.97).abs().mul(-26)).mul(0.9).add(u.white)).mul(seen));
      return vec4(shown(gray.add(BLACK)).mul(seen), seen);
    })()),
    film: over(Fn(() => {
      const c = lens.seen().toVar();
      const r = length(p).toVar();
      c.mulAssign(smoothstep(1.5, 0.35, r).mul(0.5).add(0.5));
      // Electric blue, only at the edge: the lightning of the iris, and it is flung outward.
      const t = thread(fan, p.div(u.zoom)).toVar();
      const on = smoothstep(t.w, t.w.add(0.05), u.awake).mul(smoothstep(t.w.add(0.75), t.w.add(0.4), u.awake)).mul(smoothstep(0.46, 0.66, r));
      c.addAssign(mix(COLD, EDGE, smoothstep(0.5, 1, t.z)).mul(t.z.pow(3)).mul(on).mul(1.3).mul(u.sparks));
      c.assign(pow(max(c.sub(0.006), 0), vec3(1.45)).mul(-2.7).exp().oneMinus()); // deep shadows, and nothing burns out
      // At the end of the last branch it is bright and round, and the light spills over its rim.
      const rim = u.hole.abs().mul(0.05).add(0.008);
      const from = r.div(u.round).toVar();
      const empty = smoothstep(0.04, 0.01, texture(room.target.texture, screenUV).level(0).a).mul(smoothstep(3, 1.5, from));
      c.addAssign(vec3(1, 0.5, 0.2).mul(exp(from.mul(from).mul(-1.1)).mul(0.7).add(exp(from.mul(-1.6)).mul(0.5))).mul(u.bright));
      c.assign(mix(c, mix(vec3(1, 0.42, 0.13), vec3(1, 0.85, 0.66), exp(from.mul(from).mul(-1.8))), empty.mul(u.full)));
      const points = star(p.div(u.star)).toVar();
      c.addAssign(vec3(0.75, 0.87, 1).mul(exp(points.sub(0.97).abs().mul(-26)).mul(0.9).add(u.white)).mul(u.pointed));
      const seen = mix(smoothstep(u.disc, u.disc.sub(u.soft), r), smoothstep(1.02, 0.97, points), u.pointed).mul(smoothstep(u.hole.sub(rim), u.hole.add(rim), r)).toVar();
      return vec4(shown(c.add(BLACK)).mul(seen), seen);
    })()),
  };

  // ------------------------------------------------------------------------------------------------------ the flight

  const line = new Float32Array(10);
  const ahead = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const aim = new THREE.Vector3();

  /** The three directions at a place of the artery and the place itself: across, across, and along. */
  function frame(s, size) {
    stream.trunk.read(s, line);
    side.set(line[3], line[4], line[5]).multiplyScalar(size);
    up.set(line[6], line[7], line[8]).multiplyScalar(size);
    return new THREE.Matrix4().makeBasis(side, up, ahead.crossVectors(side, up).multiplyScalar(1 / size)).setPosition(line[0], line[1], line[2]);
  }

  /**
   * All of it is one line: the artery, straight on into the lungs, and in their middle the last branch. This says how far we are at each
   * moment. In the artery every beat pushes. Out of it we hang before the lungs for as long as they take a breath, and then fall into them.
   */
  function makePlan(shots, start) {
    const { artery, lungs, out, end, beats } = shots;
    const { far } = stream;
    const raw = (t) => {
      let way = t - artery;
      for (const b of beats) way += SURGE * (pushed(t - b) - pushed(artery - b));
      return way;
    };
    const pace = (far - start) / raw(lungs);
    const plan = { start, enter: far + LUNGS, leave: far + LUNGS + LAST, last: null, tree: null, mouth: new THREE.Vector3(), way: null };
    plan.way = (t) => {
      if (t <= lungs) return start + pace * raw(t);
      const x = (t - lungs) / (out - lungs);
      if (x <= 1) return far + LUNGS * (0.24 * (1 - (1 - x) ** 3) + 0.76 * x ** 2.7);
      return plan.enter + (LAST * (t - out)) / (end + 0.01 - out);
    };
    plan.last = frame(plan.enter, LARGER).multiply(frame(far - TAIL, 1).invert());
    point(plan, plan.leave - 0.5, aim);
    point(plan, plan.leave, plan.mouth);
    plan.mouth.addScaledVector(aim.subVectors(plan.mouth, aim).normalize(), 0.2);
    // The lungs stand upright for somebody who comes out of the artery: their right is at our left, and they look at us.
    plan.tree = frame(plan.enter, LUNGS * 4).multiply(new THREE.Matrix4().makeScale(-1, 1, -1)).multiply(new THREE.Matrix4().makeTranslation(0.016, -0.02, 0.03));
    return plan;
  }
  const plans = new Map();

  /** A place on the whole line. */
  function point(plan, s, out) {
    const { trunk, far } = stream;
    const late = s > plan.enter;
    trunk.read(late ? far - TAIL + (s - plan.enter) / LARGER : s, line);
    out.set(line[0], line[1], line[2]);
    return late ? out.applyMatrix4(plan.last) : out;
  }

  /** How hard the last beat still pushes, 0 to 1. */
  function push(t, { beats }) {
    let most = 0;
    for (const b of beats) most = Math.max(most, shove(t - b));
    return most;
  }

  /** Puts the camera where it is, and answers how far that is. */
  function fly(plan, t, hard, aspect) {
    const s = plan.way(t);
    const { trunk, far } = stream;
    point(plan, s, camera.position);
    point(plan, Math.min(s + 2.4, plan.leave), aim);
    if (s > plan.enter - 2.4) aim.lerp(plan.mouth, smooth(plan.enter - 2.4, plan.enter + 1, s));
    trunk.read(Math.min(s, far), line);
    side.set(line[3], line[4], line[5]);
    up.set(line[6], line[7], line[8]);
    // A stream throws you a little to the outside of every bend.
    const thrown = blood.calm ? 0 : clamp((far - s) / 3);
    camera.position.addScaledVector(side, thrown * 0.16 * Math.sin(s * 0.55)).addScaledVector(up, thrown * 0.1 * Math.sin(s * 0.41 + 1));
    ahead.copy(aim).sub(camera.position).normalize();
    camera.up.copy(up).applyAxisAngle(ahead, thrown * 0.24 * Math.sin(s * 0.33 + 0.4));
    camera.lookAt(aim);
    camera.aspect = aspect;
    // A little wider with every push. In the artery a very wide window sees no more to the sides than it has to, but the lungs fit into all of them.
    const narrow = between(Math.min(1, (1.9 / aspect) ** 0.5), Math.max(1, 1.45 / aspect), smooth(far - 2, far + 1, s));
    camera.fov = (360 / Math.PI) * Math.atan(LENS * narrow * (1 + (blood.calm ? 0 : 0.1) * hard));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camera.getWorldDirection(ahead);
    return s;
  }

  const blood = {
    into: 'star', LONG, SHORT,
    calm: false, // for who gets sick easily: no rolling, no swaying
    /** Does it hide the whole mountain at this moment? */
    hides: (t, shots) => t > shots.iris + 0.08 && t <= shots.out,

    async load() {
      const [vessel, lungs, sheet] = await Promise.all([json('blood'), json('blood_lungs'), picture('blood_wall', { seen: false })]);
      stream = makeStream(vessel, sheet, mood);
      airways = makeAirways(lungs);
      for (const m of [stream.vessel, airways.mesh]) m.matrixAutoUpdate = false;
      scene.add(stream.group, airways.mesh);
      plans.set(LONG, makePlan(LONG, 0.6));
      plans.set(SHORT, makePlan(SHORT, 13.4)); // behind the fork
    },

    /** `t` seconds in, by the times in `shots`. When the heart beats is in there too, because every beat pushes. */
    draw(t, shots, beat, since, aspect) {
      const opens = smooth(-0.07, 0.08, t - shots.iris);
      if (opens <= 0) return;
      time.value = t;
      u.star.value = 0.06 + 4.4 * opens ** 2.2;
      u.white.value = 0.75 * (1 - smooth(0.05, 0.45, opens));
      const scan = shots.artery > shots.iris; // the short one has no time for it
      const inside = scan ? smooth(-0.02, 0.1, t - shots.artery) ** 2 : opens;
      if (scan && inside < 1) {
        ribs(clamp((t - shots.iris + 0.06) / (shots.artery + 0.16 - shots.iris)), aspect);
        put(quads.scan, false);
      }
      if (inside <= 0) return;
      const plan = plans.get(shots);
      const hard = push(t, shots);
      const s = fly(plan, t, hard, aspect);
      artery(plan, s, t, hard, shots);
      breathe(plan, s, t, shots);
      end(plan, s, t, shots);
      lens.set.focus.value = 1 / between(3, Math.max(3, plan.enter - s), smooth(stream.far - 3, stream.far + 0.6, s));
      lens.set.rush.value = (plan.way(t + 0.004) - plan.way(t - 0.004)) / 0.008 / 300;
      lens.expose(scene, camera);
      u.disc.value = 0.02 + 1.6 * inside;
      u.soft.value = 0.03 + 0.25 * inside;
      u.pointed.value = scan || opens >= 1 ? 0 : 1;
      put(quads.film, false);
    },

    /** Draw every shot once, so that nothing has to be prepared later. */
    warmUp() {
      for (const t of [LONG.artery + 0.05, 1, LONG.lungs + 0.1, LONG.out + 0.2]) blood.draw(t, LONG, 0, 9, 1.6);
    },
  };

  /** The chest, `k` of the way from in front of it to the great artery that leaves the heart. */
  function ribs(k, aspect) {
    const { camera: sees } = chest;
    chest.look(0, aspect);
    const on = smooth(0, 1, k);
    sees.position.set(0.02 * (1 - k) + 0.006, 0.03 + 0.016 * on, between(0.54, 0.085, k ** 1.2));
    sees.lookAt(0.006 * on, 0.02 + 0.03 * on, 0);
    sees.updateMatrixWorld();
    lens.expose(chest.scene, sees, true);
  }

  /** The artery, its light, and the blood. */
  function artery(plan, s, t, hard, { beats }) {
    const { far, vessel } = stream;
    const [first] = beats;
    const late = s > plan.enter - 3; // now its end is the last branch
    vessel.visible = late || s < far + 0.3;
    stream.only(late ? far - TAIL : 0);
    if (late) vessel.matrix.copy(plan.last);
    else vessel.matrix.identity();
    point(plan, Math.min(s + 4.6, plan.leave + 0.4), mood.lamp.value);
    // With the first beat the red comes from behind and overtakes us.
    mood.warm.value = smooth(first - 0.01, first + 0.1, t);
    mood.front.value = late ? 99 : s - 2.5 + 46 * Math.max(0, t - first);
    mood.power.value = between(0.5, 0.85, mood.warm.value) + 0.35 * hard;
    mood.glow.value = late ? 1 : 0;
    mood.from.value = late ? far - TAIL : -9;
    const here = late ? far - TAIL + (s - plan.enter) / LARGER : s;
    const waves = mood.push.value.set(0, 0, 0, 0);
    let since = 9;
    let k = 0;
    for (const b of beats) {
      const x = t - b;
      if (x <= 0) continue;
      since = x;
      waves.setComponent(k, here + 26 * x - 1.5);
      waves.setComponent(k + 1, smooth(0, 0.05, x) * Math.exp(-x / 0.3));
      k = 2 - k;
    }
    stream.flow((s - plan.start) * 0.55, plan.start + 0.3, plan.start + (far - plan.start) * 0.45 + 9, t, camera.position, ahead, s > far);
    // And the lightning crawls once around the edge of the picture and is flung outward.
    u.zoom.value = 1.05 + 1.1 * since;
    u.awake.value = Math.min(1.4, since / 0.24);
    u.sparks.value = (s > far ? 0.45 : 0.9) * smooth(0, 0.03, since) * smooth(0.42, 0.2, since);
  }

  /** One breath: it begins when we come out of the artery, and the light comes with it. */
  function breathe(plan, s, t, { lungs, out }) {
    const { mesh, set } = airways;
    mesh.visible = s > stream.far - 9 && s < plan.enter + 1;
    if (!mesh.visible) return;
    mesh.matrix.copy(plan.tree);
    const k = clamp((t - lungs) / (out - lungs - 0.16));
    set.fill.value = -0.08 + 1.2 * k ** 0.8;
    set.breath.value = 0.07 * smooth(0, 1, k);
    airways.look(camera, renderer.getDrawingBufferSize(screen).y);
  }

  /** The end of the last branch: first it is bright and round, and then there is the mountain. */
  function end(plan, s, t, { out }) {
    stream.trunk.read(stream.far, line);
    const left = Math.max(0.02, plan.leave - 0.25 * LARGER - s);
    const round = (1.1 * line[9] * LARGER) / left / (2 * Math.tan((camera.fov * Math.PI) / 360));
    u.round.value = round;
    u.bright.value = smooth(plan.enter - 7, plan.enter + 0.5, s);
    u.full.value = smooth(plan.enter - 2.5, plan.enter - 0.5, s);
    u.hole.value = t > out ? round * smooth(out - 0.02, out + 0.1, t) : -1;
  }

  return blood;
}
