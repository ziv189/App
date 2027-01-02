// What the body remembers from one picture to the next: how long ago it landed and how hard, how
// fast it is turning, which arm led last time. The moment itself (shot) knows none of that.

import { HAND } from '../../sim/handplant.js';
import { clamp, copy, dot, mix, qconj, qcopy, qmul, quat, ramp, share, toward, vec } from '../../sim/vec.js';
import { makeRandom } from '../../sim/random.js';
import { restFrom, restInTheAir, steel } from './steel.js';

export function makeMemory() {
  return {
    clock: 0, // seconds, never goes back
    mode: 0, cuts: -1,
    touched: false, // true for the one picture in which the skis meet the snow, or a rail
    left: false, // and the one in which they leave it
    stepped: false, // and the one in which they change from one to the other
    landed: 9, // seconds since touchdown
    hit: 0, // how hard that was: 1 is a drop of about two meters
    offPitch: 0, offSway: 0, bad: 0, // how crooked it was, and how much of a fight that will be, 0 to 1
    pop: 9, popSize: 0, // seconds since the legs were let go, and how much of a jump that was
    early: 0, late: 0, // let go too soon or too late for the lip, 0 to 1
    whip: 9, whipSize: 0, whipDir: 1, // the same for the shoulders
    loose: 0, // how far they have come unwound already, still on the lip
    tall: 0, set: 0, toe: 0, // standing tall and wide on the way up a jump, braced for a spin, 0 to 1
    dive: 0, // going over as well: the chest drops level right at the lip
    folds: 0, // knees pulled up whatever the triggers say, in the first and the last part of a cork
    crouch: 0, peak: 0, wind: 0, windDir: 1,
    sand: 0,
    hard: 0, slipTo: 0, // sliding sideways: how much, and which way it really goes, + to the left
    over: 0, overDir: 1, // riding backward, and over which shoulder to look (1 the left one)
    sways: 0, // the beat of balancing up on one end of the skis
    low: 0, seat: 0, // how low a slash is sat, and whether it came right out of a landing
    held: 0, sit: 0, // seconds in a crouch with nothing ahead, and how far that has become a full squat
    quiet: 0, style: 0, easy: 0, // seconds of rolling without doing anything, how this one spends them, and how much of that there is
    backs: 0, loll: 0, // seconds backward, and how calm that has become
    cheer: 0, cheers: 0, cheersAt: 1, cheersFor: 1, // a fist (1) or both hands at the helmet (2), how much of it, when after the touch, for how long
    finds: 0, // how far the head has found the landing
    combL: 0, combR: 0, save: 0, // hand on its way to the snow, and how long it has to stay there
    push: 9, pushes: 0, // seconds since the last push, and how many there were
    poles: false, // without them a push is a step as on skates
    flip: 0, spin: 0, // turning in the air, rad/s: backward, to the left
    tumble: 0, // and head over heels, whichever way
    up: 1, // how upright the body is: 1 standing, -1 upside down
    turned: 1, // which way the last turn went
    back: 0, // how far the whole body is tipped back from upright
    bows: 0, // how much of a landing the chest is taking
    waits: 0, // knees still bent, on the way down to the snow
    air: 0, // length of this flight
    fold: 0, // knees drawn up by themselves, 0 to 1
    lead: 0, wide: 0, windows: 0, shifty: 1, limp: 1, // how this jump is flown, see takeOff()
    uneven: 0, second: 0, // coming down on one ski first, and which one is late
    corked: 0, // coming down folded over, out of a cork
    short: 0, // radians the skis still have to come round when they touch
    miss: 0, // and how far from straight, forward or backward, this landing will be judged
    rail: 0, // coming down on a rail, sliding, and for a moment after it: 0 to 1
    twists: 0, pre: 0, lay: 0, // the skis turn across before the body does: how much of it they have taken, how far that is, and how they lie then
    lies: 1, // which way they lie across it: 1 turned to the left, -1 to the right, in between on their way round
    first: 1, // and the foot that goes first because of that: 1 the right one
    hop: 0, before: true, side: 1, // meters the feet are off the steel in a swap, whether that is still its first half, and the side it began on
    bent: vec(0, 0, -1), press: 0, // the way the rail ran a moment ago, and how hard its last bend presses, fading: + down, - up
    off: false, // in the air because a rail has ended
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
  const stood = was === 0 || was === 3;
  const stands = s.mode === 0 || s.mode === 3;
  m.left = stood && !stands;
  m.stepped = stood && stands && s.mode !== was;
  m.up = body.u.y;
  m.touched = stands && was === 1;
  if (m.left) m.off = was === 3;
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
  if (stands) m.flip = m.tumble = 0;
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
  else m.fold = m.folds = 0;
  if (s.mode !== 1) m.round[0] = m.round[1] = 0;
  if (m.touched) {
    m.landed = 0;
    m.hit = clamp(-dot(m.v, s.n) / 6.3, 0, 1.4);
    m.offPitch = s.pitch;
    m.offSway = s.sway;
    const aside = Math.atan2(Math.abs(dot(s.v, s.r)), Math.abs(dot(s.v, s.f)));
    m.bad = ramp(Math.max(Math.abs(s.pitch), Math.abs(s.sway), s.speed > 2 && s.mode === 0 ? aside : 0), 0.06, 0.3) * ramp(m.hit, 0.15, 0.5);
  }
  onSteel(m, s, body, dt);
  if (s.wind > 0) m.windDir = s.windDir;
  // Winding up on the way to a lip you first stand up tall, and only then the feet part: a little for a small
  // spin, more than a meter for a big one. On the last meters they come together again.
  const big = ramp(s.wind, 0.2, 0.68);
  m.tall = s.mode === 0 ? ramp(s.wind, 0.03, 0.35) * ramp(s.lipIn, 1.2, 0.75) : 0;
  m.set = m.tall * big * ramp(s.lipIn, 0.06, 0.19);
  m.toe = m.tall * big * ramp(s.lipIn, 0.32, 0.08); // only now the skis begin to turn in
  // On the last meters of the lip the skis already swing round. The shoulders go first.
  const early = mix(0.6, 1, big);
  m.loose = s.mode === 0 && s.wind > 0.05 ? Math.max(ramp(m.spin * m.windDir, 1.2, 4), m.tall > 0 ? ramp(s.lipIn, 0.3 * early, 0.14 * early) : 0) : 0;
  if (m.loose > 0.5) {
    if (m.whip > 0.6) startWhip(m, s.wind);
    else m.whipSize = Math.max(m.whipSize, Math.min(1, 0.35 + s.wind));
  }
  m.wind = s.wind;
  if (s.mode === 0) m.dive = ramp(s.leans, 0.3, 0.6) * ramp(s.wind, 0.3, 0.6) * ramp(s.lipIn, 0.16, 0.05);

  // Sideways. The way it really goes, seen from the skis.
  const way = s.switched ? -1 : 1;
  const across = dot(s.v, s.r) * way;
  const ahead = dot(s.v, s.f) * way;
  const slip = s.mode === 0 && s.speed > 0.5 ? Math.atan2(-across, Math.max(0.1, ahead)) : 0;
  m.slipTo += (slip - m.slipTo) * share(dt, 0.07);
  m.hard = ramp(Math.abs(m.slipTo), 0.35, 1.0) * ramp(s.speed, 1, 3.5) * (s.pivot === 0 ? 1 : 0);

  m.sand = toward(m.sand, s.sand ? 1 : 0, dt * 4);
  idling(m, s, dt);
  // Swinging round on the snow the eyes stay on the hill, over the other shoulder. Out of a spin in the air the chest
  // goes on the way it was going, and so does the look (four clips, and none against it).
  let backward = s.switched && s.mode === 0;
  if (s.mode === 1 && s.landIn < 0.55 && body.u.y > 0.5) {
    // Will the skis point uphill by the time they touch? Then look round already.
    const end = Math.atan2(-dot(s.v, body.r), dot(s.v, body.a)) - m.spin * s.landIn;
    backward = Math.cos(end) < -0.35;
    m.miss = Math.abs(Math.asin(Math.sin(end)));
  }
  if (backward && m.over < 0.02) m.overDir = s.mode === 1 || m.landed < 1 ? m.turned : -m.turned;
  m.over = toward(m.over, backward ? 1 : 0, dt * 4.5);
  // A hand that saves a landing stays down for a moment, although physics is done with it at once.
  if (m.touched && Math.max(s.dragL, s.dragR) > 0.5) m.save = 0.6;
  m.save = Math.max(0, m.save - dt);
  const wantL = s.dragL > 0.02 || (m.save > 0 && m.combL > m.combR);
  const wantR = s.dragR > 0.02 || (m.save > 0 && m.combR > m.combL);
  m.combL = toward(m.combL, wantL ? 1 : 0, dt * (wantL ? 7 : 2.6));
  m.combR = toward(m.combR, wantR ? 1 : 0, dt * (wantR ? 7 : 2.6));
  if (!stands) m.combL = m.combR = 0;
  else if (s.kick !== 0) m[s.kick < 0 ? 'combL' : 'combR'] = 1;
  if (s.hand !== 0) {
    // The hand you are going over stays down until you are past it.
    const down = 1 - ramp(s.airTime, HAND - 0.1, HAND + 0.26);
    if (s.hand < 0) m.combL = down;
    else m.combR = down;
  }
  m.calm = ramp(s.speed, 2.5, 0.5);
  copy(m.v, s.v);
  qcopy(m.q, s.q);
}

/** What a body does when its hands have nothing to do, and how a slash is sat. */
function idling(m, s, dt) {
  const ground = s.mode === 0 && !s.sand;
  m.sways = Math.sin(m.clock * 6.9); // 1.1 a second
  // A slash begins low and ends tall (two clips), and one right out of a landing is sat down into.
  if (m.hard > 0.3 && s.slashed < 0.25 && m.landed < 0.6 && m.hit > 0.2) m.seat = 1;
  else if (m.hard < 0.15 || !ground) m.seat = toward(m.seat, 0, dt * 4);
  m.low = ground ? m.hard * (1 - ramp(s.slashed, 0.45, 1.3)) : 0;
  const still = ground && Math.abs(s.lean) < 0.15 && s.wind === 0 && s.pivot === 0 && s.pressed === 0 && m.hard < 0.05 && Math.max(m.combL, m.combR) < 0.05;
  m.held = still && s.crouch > 0.55 ? m.held + dt : 0;
  m.sit = toward(m.sit, m.held > 0.5 && s.lipIn > (m.sit > 0 ? 1.1 : 1.6) ? 1 : 0, dt * (m.held > 0 ? 2 : 3));
  m.quiet = still && s.crouch < 0.12 && s.speed > 3 ? m.quiet + dt : 0;
  if (m.touched) m.style = Math.floor(m.random() * 3);
  m.easy = toward(m.easy, m.quiet > 0.6 && s.speed > 5 && !s.switched && s.lipIn > 1.6 && m.landed > 1.3 ? 1 : 0, dt * (m.quiet > 0 ? 1.8 : 5));
  m.backs = ground && s.switched ? m.backs + dt : 0;
  m.loll = toward(m.loll, m.backs > 1 && s.lipIn > 1.2 && s.crouch < 0.2 && s.wind === 0 ? 1 : 0, dt * 2);
  // Something to be proud of. Only with hands that have nothing else to do, and gone at once when they have.
  if (m.touched && m.cheer === 1) m.cheer = 0;
  if (m.touched && s.proud > 0) {
    m.cheer = 1;
    m.cheersAt = 0.8 + 0.4 * m.random();
    m.cheersFor = 1.2 + 1.1 * m.random();
  }
  const won = s.time - s.wonAt;
  if (won >= 0 && won < 0.3 && m.cheers < 0.1) m.cheer = 2;
  const now = m.cheer === 2 ? won < (s.speed < 3 ? 9 : 2.4) : m.cheer === 1 && m.landed > m.cheersAt && m.landed < m.cheersAt + m.cheersFor;
  m.cheers = toward(m.cheers, now && m.quiet > (s.speed > 3 ? 0.15 : -1) && s.crouch < 0.12 && s.lipIn > 1.3 && ground ? 1 : 0, dt * (now ? 3.4 : 5));
  m.finds = toward(m.finds, s.mode === 1 && s.finds ? 1 : 0, dt * (s.mode === 1 && s.finds ? 10 : 4));
}

/** Everything about a rail: getting on it, which way you lie across it, swaps, and its kinks. */
function onSteel(m, s, body, dt) {
  const sliding = s.mode === 3;
  const coming = s.mode === 1 && s.rail !== null ? ramp(s.landIn, 0.4, 0.1) : 0;
  m.rail = sliding ? 1 : Math.max(coming, toward(m.rail, 0, dt * 3.5));
  m.press *= 1 - share(dt, 0.12);
  if (!sliding) {
    // The legs turn the skis across in the last moment before they touch. The body comes round after them.
    m.twists = coming > 0 ? ramp(s.landIn, 0.24, 0.03) : 0;
    m.pre = toward(m.pre, coming > 0 ? m.twists * clamp(restInTheAir(s, body.a, m.spin), -TWIST, TWIST) : 0, WHIRLS * dt);
    if (coming > 0) m.lies = Math.sin(steel.goal);
    m.hop = 0;
    m.before = true;
    return;
  }
  if (m.twists > 0) {
    // The body turns under them now. What counts is how the skis lie, and those never whirl round faster than legs can.
    const to = s.railTurn + m.twists * clamp(restFrom(steel.rail, s.railTurn, s.railSide), -TWIST, TWIST);
    m.pre = toward(m.touched ? s.railTurn + m.pre : m.lay, to, WHIRLS * dt) - s.railTurn;
    if (Math.abs(m.pre) < 0.02 || s.railTime > 0.5) m.twists = m.pre = 0;
  }
  m.lay = s.railTurn + m.pre;
  m.lies = Math.sin(s.railTurn + m.pre);
  if (m.touched || m.stepped) m.first = Math.abs(Math.sin(steel.goal)) > 0.5 && m.touched ? Math.sign(Math.sin(steel.goal)) : s.railSide;
  else if (Math.abs(m.lies) > 0.35) m.first = Math.sign(m.lies);
  // Half round in a third of a second: nobody does that with the skis on the steel. Turning across at the start they stay.
  // And turning straight for the end they stay on it as well: nobody begins a swap this late.
  const quick = s.railTime > 0.3 && (m.hop > 0.004 || steel.ends > 0.3) ? ramp(Math.abs(s.swing), 3, 11) : 0;
  m.hop += (0.12 * quick - m.hop) * share(dt, 0.02);
  if (quick === 0) m.side = m.lies;
  m.before = m.side * m.lies > 0;
  // Where it bends, the body goes on the way it went, and the legs take the difference.
  if (!m.touched && !m.stepped) m.press += 0.9 * (dot(steel.d, s.n) - dot(m.bent, s.n)) * s.speed;
  copy(m.bent, steel.d);
}
const TWIST = 1.35; // radians that legs and hips turn against the chest, at the very most
const WHIRLS = 16; // and how many of them in a second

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
  m.limp = random() < 0.35 ? 1 : 0.25; // out of most spins both skis touch within a picture or two, out of some a tenth of a second apart
  m.uneven = m.corked = m.short = m.waits = 0;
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
  m.rail = m.twists = m.pre = m.hop = m.press = 0;
  m.off = false;
  m.peak = m.wind = m.hard = m.slipTo = m.over = m.tall = m.set = m.toe = m.dive = m.folds = m.combL = m.combR = m.flip = m.spin = m.tumble = m.fold = m.uneven = m.corked = m.short = m.waits = m.bows = 0;
  m.low = m.seat = m.held = m.sit = m.quiet = m.easy = m.backs = m.loll = m.cheers = m.cheer = m.finds = 0;
  m.style = Math.floor(m.random() * 3);
  m.sand = s.sand ? 1 : 0;
  m.round[0] = m.round[1] = 0;
  copy(m.v, s.v);
  qcopy(m.q, s.q);
}
