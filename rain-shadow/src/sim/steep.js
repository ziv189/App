// Skis on walls: pipes, quarter pipes, curved walls, everything too steep to stand on (p.34, p.35, p.36).
//
// On a slope the skis decide where you go. On a wall gravity does, and the skis follow. So four things are added here to
// what snow.js does anyway. One stick says which wall you want, not how hard you turn. The skis swing round quickly to
// where you are going. Legs that work in the bend keep your speed. And the edge at the top is found in time.
//
// Nothing in this file happens on ground that is less steep than 40 degrees, except on the floor of a pipe.

import { FOLDED, LEG_B, LEG_K, LEG_MOST } from './legs.js';
import { DRAG_CROUCHED, DRAG_STANDING, GRAVITY, HELP, LIMITS, RAD } from './numbers.js';
import {
  addScaled, clamp, copy, cross, dot, flatten, length, mix, ramp, scale, set, share, tilt, toward, vec,
} from './vec.js';
import * as W from './world.js';

// How much the ground faces up, as the height of its normal.
export const STEEP = 0.77; // steeper than 40 degrees: it begins to feel like a wall
export const WALL = 0.5; // steeper than 60 degrees: it is one

const LINE = 62 * RAD; // as steep as one stick takes you up, seen from the way along the pipe
const SLIDE = 26 * RAD; // the skis never point further up than this from where you are really going
const FOLLOW = 4.5; // how eagerly loose skis turn to where you are going, on top of what they do on a slope
const TURNS = 9; // rad/s: how fast you can follow a bend that is built to be ridden
const NEAR = 0.02; // meters
const ENOUGH = 0.8; // m/s: slower than this at the edge nothing throws you, and you slide back in

/**
 * How much of a wall the ground at (x, z) is, 0 to 1. The square cut sides of a jump don't count, nobody rides those, and
 * neither does a step that is over after half a meter.
 */
export function steepness(g, x, z) {
  if (g.cut || g.ny >= STEEP) return 0;
  const k = 0.5 / Math.hypot(g.nx, g.nz);
  if (W.height(x - g.nx * k, z - g.nz * k) - W.height(x + g.nx * k, z + g.nz * k) < 0.7) return 0;
  W.sample(x + g.nx * k * 0.2, z + g.nz * k * 0.2, _g); // right at its top edge a cut side doesn't know yet that it is one
  return _g.cut ? 0 : ramp(g.ny, STEEP, WALL);
}

const _e = vec(); // along the wall, or along the pipe, the way you are going
const _left = vec();
const _n = vec();
const _to = vec();
const _g = W.makeSample();

/**
 * The line that steering counts from, written into _e: the way the pipe runs or, on a single wall, level along it. False
 * where there is none, or where you go straight up and no side is the right one yet.
 */
function findLine(s) {
  const { v, n } = s;
  if (s.piped) set(_e, s.flow.fx, 0, s.flow.fz);
  else if (s.steep > 0.2) set(_e, n.z, 0, -n.x);
  else return false;
  flatten(_e, n);
  const along = dot(v, _e);
  if (along < 0) scale(_e, -1);
  cross(_left, n, _e);
  return Math.abs(along) > 0.16 * length(v);
}

/** Meters of pipe still in front of you. */
export const pipeLeft = ({ v, flow }) => (v.x * flow.fx + v.z * flow.fz < 0 ? flow.s : flow.long - flow.s);

/** Before snow.js reads the stick: hold it to one side and you carve up that wall, hold it to the other and you come back down. */
export function aimUp(s, h) {
  const help = HELP[s.help];
  const x = (h.rollL + h.rollR) / 2;
  if (help.groundSticks === 2 || Math.abs(x) < 0.12 || s.speed < 2.5 || !findLine(s)) return;
  const way = s.switched ? -1 : 1;
  const points = Math.atan2(dot(s.f, _left) * way, dot(s.f, _e) * way); // + is to the left of the line
  const goes = Math.atan2(dot(s.v, _left), dot(s.v, _e));
  let goal = -clamp(x * 1.6, -1, 1) * LINE * (s.piped ? mix(0.3, 1, ramp(pipeLeft(s), 26, 38)) : 1); // no more airs where there is no pipe left to come back to
  // Up there your speed runs out, and what is left of it points along the wall and then down. So do the skis.
  goal += (clamp(goal, goes - SLIDE, goes + SLIDE) - goal) * s.steep;
  const need = (points - goal) / (18 * RAD); // as a stick: + to the right
  if (help.pickGrab) h.rollL = h.rollR = clamp(need, -1, 1);
  else h.rollL = h.rollR = x * clamp(need * Math.sign(x), 0, 1); // only holds back what would be too much
}

/** After snow.js has worked out the turning: on a wall the skis come round to where you are going, like a falling leaf with a keel. */
export function followFall(s, out) {
  if (s.steep === 0) return;
  const way = s.switched ? -1 : 1;
  const along = dot(s.v, s.f) * way;
  const across = dot(s.v, s.r) * way;
  out.swing -= s.steep * FOLLOW * (Math.atan2(across, Math.max(0.05, along)) - s.ahead) * ramp(s.speed, 0.4, 3);
}

// ------------------------------------------------------------------------------------------------ legs in the bend

// A bend presses you into the snow with several times your weight, and the skis rub. What it takes is a share of your speed
// for every radian it turns you, more the faster you are, and it depends on your legs. So a pipe has a height it likes.
const RUB = { stiff: 0.24, soft: 0.2 }; // at 15 m/s
const WORK = { real: 12, pushed: 18, unreal: 28 }; // what standing up in time gives back, in joules for every kilo of you. Slow or fast, it is the same push
const KNOWS = { cruise: 0.6, session: 0.3, feet: 0 }; // how much of this your legs do by themselves

/** How well the legs take a bend right now, 0 stiff to 1 soft. */
const soft = (s) => Math.max(KNOWS[s.help], ramp(s.crouch, 0.2, 0.75));

/**
 * Pumping: crouch in the bend, stand up on the wall. With good legs a pipe gives back what it takes, with stiff ones you get
 * a little lower on every wall. `s.pumped` is what the bend has put into your legs.
 */
function pump(s, dt) {
  const { v, n } = s;
  const turned = Math.abs(s.bend) / Math.max(4, length(v)) * dt; // radians in this step
  const good = soft(s);
  scale(v, 1 - mix(RUB.stiff, RUB.soft, good) * turned * Math.min(2, dot(v, v) / 225));
  s.pumped = Math.min(1, s.pumped + good * turned * 1.3);
  // Up you go, and the legs get long.
  if (s.pumped > 0 && n.y < 0.72 && v.y > 0.5 && (s.crouch < 0.45 || s.crouch < s.deepest - 0.3)) {
    standUp(s, dt * 7);
  }
}

/** This much of what is in your legs turns into speed. Letting go right at the edge lets out all that is left. */
export function standUp(s, most = 1) {
  const gives = Math.min(s.pumped, most);
  s.pumped -= gives;
  scale(s.v, Math.sqrt(1 + (2 * WORK[s.limit] * gives) / Math.max(1, dot(s.v, s.v))));
}

// ------------------------------------------------------------------------------------------------ the edge at the top

/**
 * The boots are at the top of a wall when it stops climbing two centimeters further in. 1 if you have the speed to fly, -1 if
 * you only just got there and slide back, 0 if there is more wall.
 */
export function atTheEdge(s) {
  const { n, v, base } = s;
  if (s.steep < 1 || v.y < -0.2) return 0;
  const k = NEAR / Math.hypot(n.x, n.z);
  const here = W.height(base.x - n.x * k, base.z - n.z * k);
  if (W.height(base.x - 2 * n.x * k, base.z - 2 * n.z * k) - here > NEAR) return 0;
  return v.y > ENOUGH ? 1 : -1;
}

/**
 * One step along a wall. On a slope the body flies on its own and the legs follow the ground. Here the boots run along the
 * ground, the speed turns with it, and the legs are a spring on top of them, pressed by the bend. So nothing is lost in a
 * bend but what friction takes. Returns 0 if you are still on it, 1 if you have left it and -1 if you ran into something.
 */
export function alongWall(s, out, dt) {
  const { p, v, n, f, r, base } = s;
  const edge = atTheEdge(s);
  if (edge > 0) return 1;
  let rise = dot(v, n);
  addScaled(v, n, -rise);
  if (edge < 0) v.y = Math.min(v.y, -0.2); // too slow to get over: back down, and gravity does the rest
  if (v.y < 0 && s.steep > 0) s.popReady = s.popError = 0;

  const own = GRAVITY * n.y;
  const press = clamp(own + LEG_K * (s.legGoal - s.leg) - LEG_B * rise, 0, LEG_MOST * LIMITS[s.limit].legs);
  rise += (press - own - s.bend) * dt;
  s.leg += rise * dt;
  s.press = press;
  if (s.leg < FOLDED) {
    // Knees in your chest. Now the bones carry you.
    s.leg = FOLDED;
    rise = Math.max(0, rise);
    s.press = Math.max(press, own + s.bend);
  }

  const k = length(v) * mix(DRAG_STANDING, DRAG_CROUCHED, s.crouch);
  v.x += (n.x * own + out.x - v.x * k) * dt;
  v.y += (n.y * own + out.y - v.y * k - GRAVITY) * dt;
  v.z += (n.z * own + out.z - v.z * k) * dt;
  addScaled(v, n, -dot(v, n));

  pump(s, dt);
  const fast = length(v);
  const g = W.sample(base.x + v.x * dt, base.z + v.z * dt, _g);
  const step = g.y - base.y - v.y * dt; // how much higher the ground is than the wall would have it
  if (step > fast * dt * 0.6 + 0.07) return -1;
  if (step < -0.35 || s.leg > 1.06) {
    addScaled(v, n, Math.max(0, rise));
    return 1;
  }
  base.x += v.x * dt;
  base.z += v.z * dt;
  base.y = g.y;
  s.steep = steepness(g, base.x, base.z);
  copy(_n, n);
  tilt(n, set(_to, g.nx, g.ny, g.nz), TURNS * dt);
  set(_n, n.x - _n.x, n.y - _n.y, n.z - _n.z);
  s.bend += (-dot(_n, v) / dt - s.bend) * share(dt, 0.025);
  addScaled(v, n, -dot(v, n));
  scale(v, fast / Math.max(1e-6, length(v)));
  addScaled(v, n, rise);
  flatten(f, n);
  cross(r, f, n);
  copy(p, base);
  addScaled(p, n, s.leg);
  s.surface = g.surface;
  s.sand = g.surface.kind === 'sand';
  if (s.steep === 0 && !s.piped) s.bend = 0;
  return 0;
}

/**
 * Seconds until the edge at the top of this wall, or Infinity if you won't get there. Goes straight up it from the boots in
 * steps of a quarter of a meter, as fast as you climb, and gets slower on the way like you do. `ox, oz` points into the
 * wall, level.
 */
export function climb(s, ox, oz) {
  const { base, v } = s;
  let y = base.y;
  let far = 0;
  let slope = Math.max(0.05, Math.hypot(s.n.x, s.n.z) / s.n.y);
  // What counts is the speed toward the edge, up and in. Along it you could ride forever.
  const side = -v.x * oz + v.z * ox;
  const up2 = v.x * v.x + v.y * v.y + v.z * v.z - side * side;
  if (v.y < -0.3 || v.x * ox + v.z * oz < -0.5) return Infinity;
  let t = 0;
  for (let i = 0; i < 70; i++) {
    let step = clamp(0.25 / Math.sqrt(1 + slope * slope), 0.03, 0.25);
    let next = W.height(base.x + ox * (far + step), base.z + oz * (far + step));
    const over = (next - y) / step < slope - 0.9 && slope > 1.4;
    if (over) {
      // The edge is somewhere in this step. Halve it until it is known to the centimeter.
      let a = 0;
      let b = step;
      for (let k = 0; k < 7; k++) {
        const c = (a + b) / 2;
        const h = W.height(base.x + ox * (far + c), base.z + oz * (far + c));
        if (h > y + c * (slope - 0.6)) a = c;
        else b = c;
      }
      step = a;
      next = y + a * slope;
    }
    const speed2 = up2 - 2 * GRAVITY * (next - base.y);
    if (speed2 < 0.3) return Infinity;
    t += Math.hypot(step, next - y) / Math.sqrt(speed2);
    if (over) return t;
    if (t > 2.5) return Infinity;
    slope = (next - y) / step;
    far += step;
    y = next;
  }
  return Infinity;
}

/** The same, for somebody who is already on the wall. */
export function lipAbove(s) {
  const flat = Math.hypot(s.n.x, s.n.z);
  return climb(s, -s.n.x / flat, -s.n.z / flat);
}

/**
 * lip.js found an edge at (x, z), some way ahead. If a wall leads up to it you need longer than the flat way there, so count
 * again. Returns seconds, or -1 if there is no wall worth riding.
 */
export function wallAhead(s, x, z) {
  const { v } = s;
  if (W.height(x, z) - s.base.y < 1.2) return -1;
  const l = Math.hypot(v.x, v.z);
  for (let back = 0.36; back > 0.05; back -= 0.12) {
    W.sample(x - (v.x / l) * back, z - (v.z / l) * back, _g);
    if (_g.cut) return -1;
  }
  if (_g.ny > 0.64) return -1;
  const flat = Math.hypot(_g.nx, _g.nz);
  const ox = -_g.nx / flat;
  const oz = -_g.nz / flat;
  return v.x * ox + v.z * oz > 0.5 ? climb(s, ox, oz) : -1;
}
