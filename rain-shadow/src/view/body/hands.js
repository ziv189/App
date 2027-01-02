// What the hands are busy with: a ski (p.53), the snow (p.55, "one glove combs the snow through the
// whole turn"), or a pole that is planted. When a hand has to be somewhere, it really gets there: a ski comes
// up to meet it, and for the snow the whole trunk comes down.

import { rideableAt, snowAt } from './here.js';
import { addScaled, clamp, copy, dot, length, mix, ramp, scale, set, tilt, vec } from '../../sim/vec.js';
import { reachArm, swingArm } from './arms.js';
import { fitFeet } from './balance.js';
import { moveFoot } from './feet.js';
import { step } from './frame.js';
import { HOLDS } from './grabs.js';
import { AT, COUNT } from './poses.js';
import { SIZE } from './skeleton.js';

const ARM = SIZE.upperArm + SIZE.forearm + SIZE.palm;
const GLOVE = 0.05; // from the middle of the fist to the snow under it
const IN = 0.13; // seconds into a push that the poles are in the snow, or more if they come from far back...
const OUT = 0.42; // ...and out again
const ROUNDS = 6; // guesses until a hand and a ski have met
const ROUND = 16; // radians a second, seen from the chest: how fast an elbow swings round
const FREE = 0, POLE = 1, SNOW = 2, CREST = 3; // what a hand is busy with

export function makeHands() {
  return {
    holding: new Float64Array(2), // how far each hand has closed round a ski, 0 to 1...
    closing: new Float64Array(2), // ...and how fast it is closing
    kept: [null, null], // what it is, or was a moment ago
    held: 0, // seconds since the fingers closed
    slide: new Float64Array(2), // and how far along the ski from the usual place
    goals: [vec(), vec()], // where on the ski the fingers go
    dip: new Float64Array(1), // how much further the trunk has to bend for a hand to reach the snow
    left: [vec(), vec()], // where a hand still is after it let go of something, fading
    was: [vec(), vec()],
    busy: [FREE, FREE],
    plants: [makePlant(), makePlant()],
    pushed: 0,
    crest: { k: 0, x: 0, y: 0, z: 0 }, // an arm punched into the edge of a dune, and where
  };
}

/** Where a pole goes into the snow, and how far on its way there it is: 1 is stuck. */
const makePlant = () => ({ on: false, in: 0, time: IN, x: 0, y: 0, z: 0, from: vec() });

export function emptyHands(b) {
  const { hands, m } = b;
  hands.holding.fill(0);
  hands.closing.fill(0);
  hands.dip[0] = hands.held = 0;
  hands.pushed = m.pushes;
  for (let i = 0; i < 2; i++) {
    hands.kept[i] = null;
    hands.plants[i].on = false;
    hands.busy[i] = FREE;
    set(hands.left[i], 0, 0, 0);
    b.arms[i].up = 0;
  }
}

// ------------------------------------------------------------------------------------- before the springs

/** Fold for a grab. The fingers close later, in placeHands(). */
export function takeHold(b, s, dt) {
  const { holding, closing, kept, slide } = b.hands;
  const { wish, m } = b;
  for (let i = 0; i < 2; i++) {
    const what = i === 0 ? s.grabL : s.grabR;
    const other = what && kept[i] && what !== kept[i] && holding[i] > 0.08; // a different grab: let go first (p.53)
    const goal = what && !other ? (i === 0 ? s.holdL : s.holdR) : 0;
    // A weight on a spring that never overshoots: hand and ski start toward each other gently.
    const w = goal > holding[i] ? 30 : 24;
    const off = holding[i] - goal;
    const r = closing[i] + w * off;
    const e = Math.exp(-w * dt);
    holding[i] = clamp(goal + (off + r * dt) * e, 0, 1);
    closing[i] = (closing[i] - r * w * dt) * e;
    if (goal === 0 && holding[i] < 0.002) holding[i] = closing[i] = 0;
    if (what && !other) {
      kept[i] = what;
      slide[i] = i === 0 ? s.slideL : s.slideR;
    }
  }
  const i = holding[1] >= holding[0] ? 1 : 0;
  const k = holding[i];
  b.deepK = k;
  if (k === 0) return;
  const hold = HOLDS[kept[i].name];
  // Bow and arrow: whichever foot is ahead.
  const right = (i === 1) !== (kept[i].on === 2 && s.feet.ry > s.feet.ly + 0.3);
  const p = right ? hold.right : hold.left;
  const q = right ? hold.rightUp : hold.leftUp;
  // First small. Then, each time the head is up and there is time for it, longer and looser.
  b.hands.held = holding[i] > 0.6 ? b.hands.held + dt : 0;
  const open = ramp(m.up, 0.1, 0.75) * ramp(b.hands.held, 0.05, 0.4) * ramp(m.air, 1.1, 1.6);
  for (let j = 0; j < COUNT; j++) wish[j] += (p[j] + (q[j] - p[j]) * open - wish[j]) * k;
  b.deep = mix(hold.deep, hold.deepUp, open);
  if (kept[i].on === 2) {
    // Both skis held: the knees take turns.
    const turns = 0.06 * k * ramp(b.hands.held, 0.05, 0.4) * Math.sin(m.clock * 4.3);
    wish[AT.footY[0]] += turns;
    wish[AT.footY[1]] -= turns;
    return;
  }
  // The other arm is never held the same way twice.
  const o = 1 - i;
  wish[AT.swing[o]] += (m.wide - 0.35) * 0.9 * k;
  wish[AT.out[o]] -= (m.wide - 0.35) * 0.35 * k;
  wish[AT.swing[o]] += 0.16 * k * Math.sin(m.clock * 4.3);
  wish[AT.out[o]] += 0.1 * k * Math.cos(m.clock * 4.3);
}

/** Bend down until the hand gets to the snow, and no further than that. */
export function bendDown(b, s, dt) {
  const { m, hands, arms, wish } = b;
  const right = m.combR >= m.combL;
  // With both hands down there is no side to bend to. That is the layback in layers.js.
  const k = (right ? m.combR : m.combL) - Math.min(m.combL, m.combR);
  if (k < 0.01) {
    hands.dip[0] *= Math.exp(-dt * 6);
    return;
  }
  const shoulder = arms[right ? 1 : 0].root;
  const high = shoulder.y - snowAt(shoulder.x, shoulder.z);
  // A little over half a meter up, the arm hangs into the snow nearly straight.
  const off = high - 0.6;
  hands.dip[0] = clamp(hands.dip[0] + off * dt * (off > 0 ? 17 : 8), -1.1, 2);
  const dip = clamp(hands.dip[0] + off * 1.8, -1.2, 2.2) * k;
  const more = Math.max(0, dip);
  const side = right ? 1 : -1;
  // Sit down to it, don't bow to it: the legs fold and lie over, and the trunk stays nearly upright (the later clips).
  wish[AT.roll] += side * dip * 0.2;
  wish[AT.hipRoll] += side * dip * 0.2;
  wish[AT.pitch] += more * 0.03;
  wish[AT.sink] += more * 0.3;
}

// -------------------------------------------------------------------------------------- after the hips

const _p = vec();
const _touch = vec();
const _from = vec();

/** The place on the ski the fingers go round: this far along it, on that edge. */
function gripAt(o, foot, at, edge) {
  const t = at > 0 ? at * SIZE.tip : at * SIZE.tail;
  const wide = 0.077 + 0.02 * Math.min(1, Math.abs(at) * 1.15); // half the width of the ski there, and half a finger
  const up = at > 0.75 ? (at - 0.75) * 0.3 : at < -0.75 ? (-0.75 - at) * 0.26 : 0;
  copy(o, foot.at);
  return step(o, foot.ski, edge * wide, up + 0.012, t);
}

/** Whatever the arm can't reach, the leg makes up: the ski comes to the hand. */
export function grabSkis(b) {
  const { hands, arms, feet } = b;
  const { holding, kept, goals, slide } = hands;
  if (holding[0] === 0 && holding[1] === 0) return;
  for (let n = 0; n < ROUNDS; n++) {
    let most = 0;
    for (let i = 0; i < 2; i++) {
      const k = holding[i];
      if (k === 0) continue;
      const what = kept[i];
      // Grabs are written for the right hand. The left one takes the other ski by its other edge.
      const on = what.on === 2 ? i : i === 1 ? what.on : 1 - what.on;
      const { edge } = HOLDS[what.name];
      const goal = gripAt(goals[i], feet[on], what.at + slide[i], i === 1 ? edge : -edge);
      const { root } = arms[i];
      set(_p, root.x - goal.x, root.y - goal.y, root.z - goal.z);
      const far = length(_p);
      const over = far - ARM * 0.985;
      if (over <= 0) continue;
      const by = (over / far) * (1 - Math.pow(1 - k * k * (3 - 2 * k), 1 / ROUNDS)); // all rounds together: eased
      moveFoot(feet[on], _p.x * by, _p.y * by, _p.z * by);
      addScaled(goal, _p, by);
      most = Math.max(most, over);
    }
    if (most < 5e-4) return;
    fitFeet(b);
  }
}

/** Arms last: swing them where the pose says, then send them where they are needed. */
export function placeHands(b, s, dt, fresh) {
  const { x, m, f, arms, hands } = b;
  const { holding, goals, plants, left, was, busy } = hands;
  plantPoles(b, s);
  for (let i = 0; i < 2; i++) {
    const arm = arms[i];
    swingArm(arm, f.swing, x, m.round);
    const k = holding[i];
    if (k > 0) go(arm, goals[i], k * k * (3 - 2 * k));
    const comb = i === 0 ? m.combL : m.combR;
    if (comb > 0) combSnow(b, s, arm, comb);
    const planted = plants[i].on; // leaning on it can pull it out of the snow
    if (planted) leanOnPole(s, arm, plants[i]);
    const now = planted ? POLE : comb > (s.hand !== 0 ? 0 : 0.3) ? SNOW : crestArm(b, s, arm, dt) ? CREST : FREE;
    if (busy[i] !== now && busy[i] !== FREE && !fresh) {
      // Just let go. Carry on from there and swing over to whatever is next.
      set(left[i], was[i].x + s.v.x * dt - arm.fist.x, was[i].y + s.v.y * dt - arm.fist.y, was[i].z + s.v.z * dt - arm.fist.z);
      if (length(left[i]) > 1.2) set(left[i], 0, 0, 0);
    }
    busy[i] = now;
    if (Math.abs(left[i].x) + Math.abs(left[i].y) + Math.abs(left[i].z) > 1e-3) {
      copy(_touch, arm.fist);
      addScaled(_touch, left[i], 1);
      reachArm(arm, _touch);
      scale(left[i], Math.exp(-dt * 11));
    }
    outOfTheSnow(s, arm, dt);
    // The elbow comes round, it never flips to the other side. A hand that lets go close to the shoulder would do that.
    const { r, u, a } = f.chest;
    const { points } = arm;
    const { out } = arm.limb;
    set(_from, r.x * points.x + u.x * points.y + a.x * points.z, r.y * points.x + u.y * points.y + a.y * points.z, r.z * points.x + u.z * points.y + a.z * points.z);
    const near = dot(out, _from); // both are one long
    if (!fresh && 2 - 2 * near > ROUND * dt * ROUND * dt) {
      copy(_touch, arm.fist);
      reachArm(arm, _touch, tilt(_from, out, ROUND * dt));
    }
    set(points, dot(out, r), dot(out, u), dot(out, a));
    copy(was[i], arm.fist);
  }
}

function go(arm, goal, k) {
  const { fist } = arm;
  set(_touch, fist.x + (goal.x - fist.x) * k, fist.y + (goal.y - fist.y) * k, fist.z + (goal.z - fist.z) * k);
  reachArm(arm, _touch);
}

/** Glove on the snow, a bit outside and behind the shoulder. */
function combSnow(b, s, arm, k) {
  copy(_p, arm.root);
  step(_p, b.body, 0, 0, -0.05);
  // Straight down is too close when the body is lying in the turn already. Then the hand goes further out.
  const high = Math.max(0.05, _p.y - snowAt(_p.x, _p.z));
  const out = Math.sqrt(Math.max(0.01, 0.34 - high * high));
  const { r } = b.body;
  const flat = Math.hypot(r.x, r.z) || 1;
  _p.x += (r.x / flat) * arm.side * out;
  _p.z += (r.z / flat) * arm.side * out;
  if (s.hand !== 0) {
    // Going over it: from there the hand glides in ahead of you, to the side, and the body swings past above it.
    const l = Math.hypot(s.v.x, s.v.z) || 1;
    const off = (0.4 - s.airTime) * arm.side * (s.switched ? -1 : 1);
    const over = ramp(s.airTime, 0, 0.18);
    _p.x = mix(_p.x, arm.root.x - (s.v.z / l) * off, over);
    _p.z = mix(_p.z, arm.root.z + (s.v.x / l) * off, over);
  }
  _p.y = under(s, _p) + GLOVE;
  go(arm, _p, k * k * (3 - 2 * k));
}

/** "Sand lets you in up to the elbow" (p.52). The hand stays where it went in until the body has swung past. */
function crestArm(b, s, arm, dt) {
  const { crest } = b.hands;
  if (s.plant !== arm.side) return false;
  if (b.m.left) {
    crest.k = 1;
    copy(crest, s.base);
    addScaled(crest, s.f, 0.45);
    addScaled(crest, s.r, arm.side * 0.5);
    crest.y = snowAt(crest.x, crest.z) - 0.2;
  } else crest.k = Math.max(0, crest.k - (s.airTime > 0.3 ? dt / 0.12 : 0));
  if (crest.k === 0) return false;
  go(arm, crest, crest.k * crest.k * (3 - 2 * crest.k));
  return true;
}

const _hint = vec();
const _out = vec();

/** The snow under a hand or an elbow. While you ride, the foot of a wall is no snow to lift them onto. */
const under = (s, p) => (s.mode === 0 ? rideableAt(p.x, p.z) : snowAt(p.x, p.z));

/** Neither a fist nor an elbow goes into the ground. The elbow remembers how far it was lifted, so it doesn't jump. */
function outOfTheSnow(s, arm, dt) {
  const { fist, elbow } = arm;
  const low = under(s, fist) + 0.04 - fist.y;
  if (low > 0) {
    copy(_touch, fist);
    _touch.y += low;
    reachArm(arm, _touch);
  }
  arm.up *= Math.exp(-dt * 6);
  copy(_out, arm.limb.out);
  copy(_touch, fist);
  for (let n = 0; n < 12; n++) {
    if (arm.up > 0.02) {
      copy(_hint, _out);
      addScaled(_hint, s.n, arm.up);
      reachArm(arm, _touch, _hint);
    }
    if (elbow.y - under(s, elbow) > 0.05) return;
    arm.up += 0.14;
    if (n > 5) _touch.y += 0.03;
  }
}

// ---------------------------------------------------------------------------------------------- pushing

/** Whoever has poles swings both forward. They stick in the snow and stay there while the body goes past them. */
function plantPoles(b, s) {
  const { m, hands, feet, cloth } = b;
  const { plants } = hands;
  const again = m.pushes !== hands.pushed;
  hands.pushed = m.pushes;
  if (!m.poles) {
    plants[0].on = plants[1].on = false;
    return;
  }
  // "Both skis leave the snow while you hang on one pole" (p.55). It goes in well ahead, and you swing past it.
  const vaulting = m.left && s.vault;
  for (let i = 0; i < 2; i++) {
    const p = plants[i];
    if (vaulting && i === 1) {
      p.on = true;
      p.in = 0;
      copy(p.from, cloth.poles[i].dir);
      p.time = 0.08;
    }
    if (s.vault && i === 1) {
      if (s.airTime > 0.55) p.on = false;
      if (!p.on || p.in === 1) continue;
      p.in = Math.min(1, s.airTime / p.time);
      if (vaulting) {
        copy(_touch, s.base);
        addScaled(_touch, s.f, 0.75 + 0.08 * s.speed);
        addScaled(_touch, s.r, 0.34);
        p.x = _touch.x;
        p.z = _touch.z;
        p.y = snowAt(p.x, p.z);
      }
      continue;
    }
    // A glove that is on the snow already stays there and pushes from there.
    if (again && s.mode === 0 && (i === 0 ? m.combL : m.combR) < 0.3) {
      p.on = true;
      p.in = 0;
      copy(p.from, cloth.poles[i].dir);
      p.time = IN + 0.07 * clamp(dot(p.from, s.n) + 0.5, 0, 1);
    }
    if (s.mode !== 0 || m.push > OUT) p.on = false;
    if (!p.on || p.in === 1) continue;
    // Next to where the boots will be by the time it gets there.
    p.in = Math.min(1, m.push / p.time);
    copy(_touch, s.base);
    addScaled(_touch, s.f, 0.12 + 0.03 * i);
    addScaled(_touch, s.r, feet[i].side * 0.36);
    addScaled(_touch, s.v, Math.max(0, p.time - m.push));
    p.x = _touch.x;
    p.z = _touch.z;
    p.y = snowAt(p.x, p.z);
  }
}

/** The fist is always one pole away from the tip. Pushed together, the tip scrapes back. Pulled apart, it holds. */
function leanOnPole(s, arm, p) {
  const { fist, root } = arm;
  const k = p.in * p.in * (3 - 2 * p.in);
  if (s.vault) {
    // Hanging on it: the hand is on the straight line from the shoulder to the tip, the arm pushes down along the pole.
    const l = SIZE.pole / Math.hypot(root.x - p.x, root.y - p.y, root.z - p.z);
    set(_touch, p.x + (root.x - p.x) * l, p.y + (root.y - p.y) * l, p.z + (root.z - p.z) * l);
    set(_touch, fist.x + (_touch.x - fist.x) * k, fist.y + (_touch.y - fist.y) * k, fist.z + (_touch.z - fist.z) * k);
    if (reachArm(arm, _touch) > 0.03 && p.in === 1) p.on = false;
    return;
  }
  let far = Math.hypot(fist.x - p.x, fist.y - p.y, fist.z - p.z);
  for (let n = 0; n < 3 && far < SIZE.pole - 0.002; n++) {
    const by = (SIZE.pole - far) * 1.3;
    p.x -= s.f.x * by;
    p.z -= s.f.z * by;
    p.y = snowAt(p.x, p.z);
    far = Math.hypot(fist.x - p.x, fist.y - p.y, fist.z - p.z);
  }
  const l = (SIZE.pole / far - 1) * k;
  set(_touch, fist.x + (fist.x - p.x) * l, fist.y + (fist.y - p.y) * l, fist.z + (fist.z - p.z) * l);
  if (reachArm(arm, _touch) > 0.03 && p.in === 1) p.on = false; // out of reach: it comes out of the snow
}
