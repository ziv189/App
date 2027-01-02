// Skis on walls: pipes, quarter pipes, curved walls, everything too steep to stand on (p.34, p.35, p.36).
//
// On a slope the skis decide where you go. On a wall gravity does, and the skis follow. So four things are added here to
// what snow.js does anyway. One stick says which wall you want, not how hard you turn. The skis swing round quickly to
// where you are going. Legs that work in the bend keep your speed. And the edge at the top is found in time.
//
// Nothing in this file happens on ground that is less steep than 40 degrees, except on the floor of a pipe. And a wall is
// something that stands on the hill: on a chute, a dune or a boulder, however steep, you ski like on any slope.

import { FOLDED, LEG_B, LEG_K, LEG_MOST } from './legs.js';
import { DRAG_CROUCHED, DRAG_STANDING, GRAVITY, HELP, legsOf, RAD } from './numbers.js';
import {
  addScaled, clamp, copy, cross, dot, flatten, length, mix, ramp, scale, set, share, tilt, toward, vec,
} from './vec.js';
import * as W from './world.js';

// How much the ground faces up, as the height of its normal.
export const STEEP = 0.77; // steeper than 40 degrees: it begins to feel like a wall
export const WALL = 0.5; // steeper than 60 degrees: it is one

const LONGER = 0.25;
const LINE = 62 * RAD; // as steep as one stick takes you up, seen from the way along the pipe
const SLIDE = 26 * RAD; // the skis never point further up than this from where you are really going
const OUT = 25 * RAD; // and at the end of a pipe they come down from its walls like this
const LETS_BACK = 1.7; // meters up for every meter in, 60 degrees: from there on an edge throws you straight up (vert.js)
const UNDER = 0.5; // meters below any other edge you stay
const FOLLOW = 4.5; // how eagerly loose skis turn to where you are going, on top of what they do on a slope
const TURNS = 9; // rad/s: how fast you can follow a bend that is built to be ridden
const NEAR = 0.02; // meters
const ENOUGH = 0.8; // m/s: slower than this at the edge nothing throws you, and you slide back in...
const OVER = 2.5; // ...and than this where it would not bring you back into the pipe

const _hill = { dx: 0, dz: 0 };

/** Which way a wall rises, seen from above, how its edge falls, and how much of it is left over the boots (`lookUp`). */
export const makeWall = () => ({ x: 0, z: 0, dx: 0, dz: 0, left: 0, rim: 0 });

/** A wall that rises toward (x, z), seen from above, at a place where the hill under it is `hill`. Its edge runs along the hill and falls with it. */
function face(wall, x, z, hill) {
  const falls = hill.dz * x - hill.dx * z; // for every meter along the edge, which runs toward (-z, x)
  wall.x = x;
  wall.z = z;
  wall.dx = -z * falls;
  wall.dz = x * falls;
}

/** How fast you gain height on the edge, in m/s. A pipe runs down a hill, so what counts is the edge next to you, not the sea. */
export const rising = (v, wall) => v.y - v.x * wall.dx - v.z * wall.dz;

/**
 * How much of a wall the boots stand on, 0 to 1. Writes into `s.wall` which way it rises. The square cut sides of a jump don't
 * count, nobody rides those, and neither does a step that is over after half a meter.
 */
export function steepness(s, g) {
  if (g.cut || g.ny >= STEEP) return 0;
  const { x, z } = s.base;
  W.ground(x, z, _hill);
  const dx = -g.nx / g.ny - _hill.dx; // how much steeper it is than the hill it stands on
  const dz = -g.nz / g.ny - _hill.dz;
  const rise = Math.hypot(dx, dz);
  const up = 1 / Math.sqrt(1 + rise * rise);
  if (up >= STEEP || !W.wallAt(x, z)) return 0;
  const k = 0.5 / Math.hypot(g.nx, g.nz);
  if (W.height(x - g.nx * k, z - g.nz * k) - W.height(x + g.nx * k, z + g.nz * k) < 0.7) return 0;
  W.sample(x + g.nx * k * 0.2, z + g.nz * k * 0.2, _g); // right at its top edge a cut side doesn't know yet that it is one
  if (_g.cut) return 0;
  face(s.wall, dx / rise, dz / rise, _hill);
  return ramp(up, STEEP, WALL);
}

const _e = vec(); // along the wall, or along the pipe, the way you are going
const _left = vec();
const _n = vec();
const _to = vec();
const _g = W.makeSample();
const _wall = makeWall();

/**
 * The line that steering counts from, written into _e: the way the pipe runs or, on a single wall, level along it. False
 * where there is none, or where you go straight up and no side is the right one yet.
 */
function findLine(s) {
  const { v, n } = s;
  if (s.piped) set(_e, s.flow.fx, 0, s.flow.fz);
  else if (s.steep > 0.2) set(_e, s.wall.z, 0, -s.wall.x);
  else return false;
  flatten(_e, n);
  const along = dot(v, _e);
  if (along < 0) scale(_e, -1);
  cross(_left, n, _e);
  return Math.abs(along) > 0.16 * length(v);
}

/** Meters of pipe still in front of you. */
export const pipeLeft = ({ v, flow }) => (v.x * flow.fx + v.z * flow.fz < 0 ? flow.s : flow.long - flow.s);

const COARSE = 0.25; // meters
/** How many meters up the edge of this wall is, and how steep the wall gets on the way there (`rim`, in meters for every meter). */
function lookUp({ base, wall }) {
  let y = base.y;
  wall.rim = 0;
  for (let i = 1; i < 40; i++) {
    const next = W.height(base.x + wall.x * COARSE * i, base.z + wall.z * COARSE * i);
    const slope = (next - y) / COARSE;
    if (slope < 0.8 && wall.rim > 0) break;
    wall.rim = Math.max(wall.rim, slope);
    y = next;
  }
  wall.left = y - base.y;
}

/**
 * Only an edge as steep as the one of a pipe lets you come back in. Over a lower bank a stick would throw you out into the
 * trees, so with help on the skis point no further up it than your speed lasts, and under its edge they turn along it. Crouch,
 * and you may leave. In radians up the wall.
 */
function highest(s) {
  const { wall } = s;
  if ((s.tick & 3) === 0) lookUp(s);
  if (wall.rim > LETS_BACK) return Infinity;
  const room = wall.left - UNDER;
  return room <= 0 ? -OUT : Math.asin(Math.min(1, Math.sqrt(2 * GRAVITY * room) / Math.max(1, length(s.v))));
}

/** Before snow.js reads the stick: hold it to one side and you carve up that wall, hold it to the other and you come back down. */
export function aimUp(s, h) {
  const help = HELP[s.help];
  const x = (h.rollL + h.rollR) / 2;
  const idle = Math.abs(x) < 0.12;
  if (help.groundSticks === 2 || s.speed < 2.5 || (idle && s.steep === 0) || !findLine(s)) return;
  const way = s.switched ? -1 : 1;
  const points = Math.atan2(dot(s.f, _left) * way, dot(s.f, _e) * way); // + is to the left of the line
  const goes = Math.atan2(dot(s.v, _left), dot(s.v, _e));
  let goal = idle ? goes : -clamp(x * 1.6, -1, 1) * LINE;
  let ends = false;
  if (s.piped && !idle) {
    // No more airs where there is no pipe left to come back to. From there on the way is down and out.
    const long = 1 + LONGER * s.rush; // in flow an air takes longer, and goes further along the pipe
    const room = ramp(pipeLeft(s), 26 * long, 38 * long);
    ends = room < 1 && goes * goal > 0;
    goal *= mix(0.3, 1, Math.min(room, ramp(s.flow.tall, 0.2, 0.9)));
    goal = mix(goal, -Math.sign(_left.y) * OUT, s.steep * (1 - room));
  }
  const up = Math.sign(_left.x * s.wall.x + _left.z * s.wall.z); // 1 if up the wall is to your left
  const most = s.steep > 0 && s.crouch < 0.3 ? highest(s) : Infinity;
  const held = goal * up > most; // somebody has to hold you back
  if (held) goal = most * up;
  else if (idle) return;
  // Up there your speed runs out, and what is left of it points along the wall and then down. So do the skis.
  goal += (clamp(goal, goes - SLIDE, goes + SLIDE) - goal) * s.steep;
  const need = (points - goal) / (18 * RAD); // as a stick: + to the right
  if (help.pickGrab || held || ends) h.rollL = h.rollR = clamp(need, -1, 1);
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
const FLOWS = 2; // in flow it is this much more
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
  if (s.pumped > 0 && n.y < 0.72 && s.steep > 0 && rising(v, s.wall) > 0.5 && (s.crouch < 0.45 || s.crouch < s.deepest - 0.3)) {
    standUp(s, dt * 7);
  }
}

/** This much of what is in your legs turns into speed. Letting go right at the edge lets out all that is left. */
export function standUp(s, most = 1) {
  const gives = Math.min(s.pumped, most);
  s.pumped -= gives;
  scale(s.v, Math.sqrt(1 + (2 * WORK[s.limit] * (1 + (FLOWS - 1) * s.rush) * gives) / Math.max(1, dot(s.v, s.v))));
}

// ------------------------------------------------------------------------------------------------ the edge at the top

/**
 * The boots are at the top of a wall when it stops climbing two centimeters further in. 1 if you have the speed to fly, -1 if
 * you only just got there and slide back, 0 if there is more wall.
 */
export function atTheEdge(s) {
  const { v, base, wall } = s;
  if (s.steep < 1 || rising(v, wall) < -0.2) return 0;
  const here = W.height(base.x + wall.x * NEAR, base.z + wall.z * NEAR);
  if (W.height(base.x + wall.x * 2 * NEAR, base.z + wall.z * 2 * NEAR) - here > NEAR) return 0;
  return rising(v, wall) > (s.n.y > WALL ? OVER : ENOUGH) ? 1 : -1;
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
  const up = rising(v, s.wall);
  if (edge < 0) v.y -= up + 0.2; // too slow to get over: back down, and gravity does the rest
  if (up < 0 && s.steep > 0) s.popReady = s.popError = 0;

  const own = GRAVITY * n.y;
  const press = clamp(own + LEG_K * (s.legGoal - s.leg) - LEG_B * rise, 0, LEG_MOST * legsOf(s));
  rise += (press - own - s.bend) * dt;
  s.leg += rise * dt;
  s.press = press;
  if (s.leg < FOLDED) {
    // Knees in your chest. Now the bones carry you.
    s.leg = FOLDED;
    rise = Math.max(0, rise);
    s.press = Math.max(press, own + s.bend);
  }

  const k = length(v) * (mix(DRAG_STANDING, DRAG_CROUCHED, s.crouch) + (s.surface.deep || 0));
  v.x += (n.x * own + out.x - v.x * k) * dt;
  v.y += (n.y * own + out.y - v.y * k - GRAVITY) * dt;
  v.z += (n.z * own + out.z - v.z * k) * dt;
  addScaled(v, n, -dot(v, n));

  pump(s, dt);
  const fast = length(v);
  const g = W.sample(base.x + v.x * dt, base.z + v.z * dt, _g);
  const step = g.y - base.y - v.y * dt; // how much higher the ground is than the wall would have it
  if (step > fast * dt * 0.6 + 0.07) {
    s.met = W.standsAt(base.x + v.x * dt, base.z + v.z * dt, base.y);
    return -1;
  }
  if (step < -0.35 || s.leg > 1.06) {
    addScaled(v, n, Math.max(0, rise));
    return 1;
  }
  base.x += v.x * dt;
  base.z += v.z * dt;
  base.y = g.y;
  s.steep = steepness(s, g);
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
 * steps of a quarter of a meter, as fast as you climb, and gets slower on the way like you do.
 */
export function climb(s, wall) {
  const { base, v } = s;
  const { x: ox, z: oz } = wall;
  let y = base.y;
  let far = 0;
  let slope = Math.max(0.05, -(s.n.x * ox + s.n.z * oz) / s.n.y);
  // What counts is the speed toward the edge, up and in. Along it you could ride forever.
  const into = v.x * ox + v.z * oz;
  const up = rising(v, wall);
  const up2 = into * into + up * up;
  if (up < -0.3 || into < -0.5) return Infinity;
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
  W.ground(x, z, _hill);
  const dx = -_g.nx / _g.ny - _hill.dx;
  const dz = -_g.nz / _g.ny - _hill.dz;
  const rise = Math.hypot(dx, dz);
  if (rise < 1.2 || !W.wallAt(x - (v.x / l) * 0.2, z - (v.z / l) * 0.2)) return -1;
  face(_wall, dx / rise, dz / rise, _hill);
  return v.x * _wall.x + v.z * _wall.z > 0.5 ? climb(s, _wall) : -1;
}
