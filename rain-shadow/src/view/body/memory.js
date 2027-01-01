// What the body remembers from one picture to the next: how long ago it landed and how hard, how
// fast it is turning, which arm led last time. The moment itself (shot) knows none of that.

import { clamp, copy, dot, qconj, qcopy, qmul, quat, ramp, share, toward, vec } from '../../sim/vec.js';
import { makeRandom } from '../../sim/random.js';

export function makeMemory() {
  return {
    clock: 0, // seconds, never goes back
    mode: 0, cuts: -1,
    touched: false, // true for the one picture in which the skis meet the snow
    left: false, // and the one in which they leave it
    landed: 9, // seconds since touchdown
    hit: 0, // how hard that was: 1 is a drop of about two meters
    offPitch: 0, offSway: 0, bad: 0, // how crooked it was, and how much of a fight that will be, 0 to 1
    pop: 9, popSize: 0, // seconds since the legs were let go, and how much of a jump that was
    early: 0, late: 0, // let go too soon or too late for the lip, 0 to 1
    whip: 9, whipSize: 0, whipDir: 1, // the same for the shoulders
    loose: 0, // how far they have come unwound already, still on the lip
    tall: 0, set: 0, // standing tall and wide on the way up a jump, braced for a spin, 0 to 1
    crouch: 0, peak: 0, wind: 0, windDir: 1,
    sand: 0,
    hard: 0, slipTo: 0, // sliding sideways: how much, and which way it really goes, + to the left
    over: 0, overDir: 1, // riding backward, and over which shoulder to look (1 the left one)
    combL: 0, combR: 0, save: 0, // hand on its way to the snow, and how long it has to stay there
    push: 9, pushes: 0, // seconds since the last push, and how many there were
    flip: 0, spin: 0, // turning in the air, rad/s: backward, to the left
    tumble: 0, // and head over heels, whichever way
    turned: 1, // which way the last turn went
    back: 0, // how far the whole body is tipped back from upright
    air: 0, // length of this flight
    fold: 0, // knees drawn up by themselves, 0 to 1
    lead: 0, wide: 0, windows: 0, shifty: 1, // how this jump is flown, see takeOff()
    uneven: 0, second: 0, // coming down on one ski first, and which one is late
    round: [0, 0], // how far round the arms have gone, rolling the windows down
    calm: 1, // 0 while something holds the eyes
    v: vec(), q: quat(),
    random: makeRandom(8848),
  };
}

const _q = quat();
const _d = quat();

export function remember(m, s, body, dt) {
  m.clock += dt;
  const was = m.mode;
  m.left = s.mode !== 0 && was === 0;
  m.touched = s.mode === 0 && was === 1;
  m.mode = s.mode;
  m.landed += dt;
  m.pop += dt;
  m.whip += dt;
  const push = s.time - s.stroke;
  if (push < m.push) m.pushes++;
  m.push = push;
  m.back = Math.atan2(body.a.y, body.u.y);

  // How fast the body turns, seen from inside it.
  if (dt > 0) {
    qmul(_d, qconj(_q, m.q), s.q);
    const w = _d.w < 0 ? -1 : 1;
    const l = Math.sqrt(_d.x * _d.x + _d.y * _d.y + _d.z * _d.z);
    const k = l > 1e-7 ? (w * 2 * Math.atan2(l, Math.abs(_d.w))) / (l * dt) : 0;
    const quick = share(dt, 0.045);
    m.flip += (clamp(_d.x * k, -20, 20) - m.flip) * quick;
    m.spin += (clamp(_d.y * k, -20, 20) - m.spin) * quick;
    m.tumble += (Math.min(20, Math.hypot(_d.x, _d.z) * Math.abs(k)) - m.tumble) * quick;
  }
  if (s.mode === 0) m.flip = m.tumble = 0;
  if (Math.abs(m.spin) > 1.5) m.turned = Math.sign(m.spin);

  // Legs let go. Only counts near a take-off; standing up slowly is not a jump.
  const opening = dt > 0 ? (m.crouch - s.crouch) / dt : 0;
  m.peak = Math.max(s.crouch, m.peak - dt * 1.5);
  if (opening > 1.5 && m.peak > 0.2 && m.pop > 0.6 && (s.mode === 1 ? s.airTime < 0.3 : s.lipIn < 0.5)) {
    m.pop = 0;
    m.late = s.mode === 1 ? ramp(s.airTime, 0.06, 0.22) : 0;
    m.popSize = ramp(m.peak, 0.1, 0.8) * (1 - 0.6 * m.late);
  }
  m.crouch = s.crouch;

  if (m.left && s.mode === 1) takeOff(m, s);
  // The very first moment in the air nobody has worked out yet where it ends.
  if (s.mode === 1) m.air = s.landIn > 0.002 || !m.left ? Math.max(0.25, s.airTime + s.landIn) : 0.8;
  else m.fold = 0;
  if (s.mode !== 1) m.round[0] = m.round[1] = 0;
  if (m.touched) {
    m.landed = 0;
    m.hit = clamp(-dot(m.v, s.n) / 6.3, 0, 1.4);
    m.offPitch = s.pitch;
    m.offSway = s.sway;
    const aside = Math.atan2(Math.abs(dot(s.v, s.r)), Math.abs(dot(s.v, s.f)));
    m.bad = ramp(Math.max(Math.abs(s.pitch), Math.abs(s.sway), s.speed > 2 ? aside : 0), 0.06, 0.3) * ramp(m.hit, 0.15, 0.5);
  }
  if (s.wind > 0) m.windDir = s.windDir;
  // On the last meters of the lip the skis already swing round. The shoulders go first.
  m.loose = s.mode === 0 && s.wind > 0.05 ? Math.max(ramp(m.spin * m.windDir, 1.2, 4), m.set > 0 ? ramp(s.lipIn, 0.3, 0.14) : 0) : 0;
  if (m.loose > 0.5 && m.whip > 0.6) startWhip(m, s.wind);
  m.wind = s.wind;
  // The feet come together right at the lip.
  m.tall = s.mode === 0 ? ramp(s.wind, 0.05, 0.75) * ramp(s.lipIn, 1.2, 0.75) : 0;
  m.set = m.tall * ramp(s.lipIn, 0.01, 0.12);

  // Sideways. The way it really goes, seen from the skis.
  const way = s.switched ? -1 : 1;
  const across = dot(s.v, s.r) * way;
  const ahead = dot(s.v, s.f) * way;
  const slip = s.mode === 0 && s.speed > 0.5 ? Math.atan2(-across, Math.max(0.1, ahead)) : 0;
  m.slipTo += (slip - m.slipTo) * share(dt, 0.07);
  m.hard = ramp(Math.abs(m.slipTo), 0.35, 1.0) * ramp(s.speed, 1, 3.5) * (s.pivot === 0 ? 1 : 0);

  m.sand = toward(m.sand, s.sand ? 1 : 0, dt * 4);
  // Landing backward out of a left turn the eyes stay on the hill over the right shoulder.
  let backward = s.switched && s.mode === 0;
  if (s.mode === 1 && s.landIn < 0.55 && body.u.y > 0.5) {
    // Will the skis point uphill by the time they touch? Then look round already.
    const end = Math.atan2(-dot(s.v, body.r), dot(s.v, body.a)) - m.spin * s.landIn;
    backward = Math.cos(end) < -0.35;
  }
  if (backward && m.over < 0.02) m.overDir = -m.turned;
  m.over = toward(m.over, backward ? 1 : 0, dt * 4.5);
  // A hand that saves a landing stays down for a moment, although physics is done with it at once.
  if (m.touched && Math.max(s.dragL, s.dragR) > 0.5) m.save = 0.6;
  m.save = Math.max(0, m.save - dt);
  const wantL = s.dragL > 0.02 || (m.save > 0 && m.combL > m.combR);
  const wantR = s.dragR > 0.02 || (m.save > 0 && m.combR > m.combL);
  m.combL = toward(m.combL, wantL ? 1 : 0, dt * (wantL ? 7 : 2.6));
  m.combR = toward(m.combR, wantR ? 1 : 0, dt * (wantR ? 7 : 2.6));
  if (s.mode !== 0) m.combL = m.combR = 0;
  if (s.hand !== 0) {
    // The hand you are going over stays down until you are past it.
    const down = 1 - ramp(s.airTime, 0.56, 0.68);
    if (s.hand < 0) m.combL = down;
    else m.combR = down;
  }
  m.calm = ramp(s.speed, 2.5, 0.5);
  copy(m.v, s.v);
  qcopy(m.q, s.q);
}

/** Every jump is flown a little differently, or ten minutes of straight airs would look like one. */
function takeOff(m, s) {
  const { random } = m;
  m.lead = random() < 0.5 ? 0 : 1;
  m.wide = random();
  m.wide = m.wide * m.wide;
  m.shifty = 0.4 + 1.1 * random();
  // Legs straight before the lip came: nothing left to push with, and the skis throw you back.
  m.early = m.pop < 0.6 ? ramp(m.pop, 0.06, 0.2) : 0;
  if (m.pop > 0.6) m.late = 0;
  m.uneven = 0;
  m.windows = random() < (s.sand ? 0.55 : 0.2) || m.early > 0.4 ? 1 : 0;
  if (m.wind > 0.06 && m.whip > 0.6) startWhip(m, m.wind);
}

function startWhip(m, wind) {
  m.whip = 0;
  m.whipSize = Math.min(1, 0.35 + wind);
  m.whipDir = m.windDir;
}

/** Put somewhere else: nothing that happened before counts any more. */
export function forget(m, s) {
  m.cuts = s.cuts;
  m.mode = s.mode;
  m.landed = m.pop = m.whip = 9;
  m.hit = m.offPitch = m.offSway = m.bad = m.early = m.late = m.popSize = m.whipSize = 0;
  m.crouch = s.crouch;
  m.save = 0;
  m.peak = m.wind = m.hard = m.slipTo = m.over = m.tall = m.set = m.combL = m.combR = m.flip = m.spin = m.tumble = m.fold = m.uneven = 0;
  m.sand = s.sand ? 1 : 0;
  m.round[0] = m.round[1] = 0;
  copy(m.v, s.v);
  qcopy(m.q, s.q);
}
