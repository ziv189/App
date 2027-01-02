// Glide, the default camera (p.7 and p.8): a good skier following you with a small camera.
//
//   About 4 m behind and under a meter above the snow, with a 100 degree lens, so you fill about
//   a fifth of the picture's height. It follows your path, not your body, so the picture stays
//   the right way up when you flip. It leans into turns with you, usually about 10 degrees and
//   never more than 20: little sways, no shaking. On a big jump it stays low and looks up, so
//   you are a dark shape against the sky, then it drops back and climbs until it can see the
//   landing over the knuckle, before you touch down. It never cuts during a run and never lets
//   you leave the middle third.
//
// The trick is to decide where you should sit in the PICTURE, and aim to put you there.

import { makePlace, nearestOn } from '../sim/railline.js';
import * as W from '../sim/world.js';
import { clamp, mix, ramp, share } from '../sim/vec.js';

const RAD = Math.PI / 180;
const LENS = 100; // degrees, side to side

const FEEL = {
  behind: 4.2, fast: 0.6, flying: 0.7, closer: -0.8, crouched: -0.25, landed: -0.7, // meters back
  nearest: 2.8, // however you turn
  height: 0.85, side: 0.4, // meters above the snow, and off to one side
  railHeight: 1, railSide: 0.3, // and on a rail: above its top, and that much further off to the side
  // Further off your line as a jump goes on, so that you don't hide your own landing. Only a little: the filmers go one
  // to three meters, but from there half of you is a dark shape in front of dark trees.
  aside: 0.4,
  // In flow you leave yourself behind in the air (flow/echo.js). From right behind you they would fly into the lens, so there the
  // camera steps out to the side and back. For the landing it comes most of the way home.
  flowAside: 6.4, flowBack: 1, flowLong: -1.9, flowUp: 0.4, flowHome: 1.4, // on a long flight it comes nearly beside you
  flowOver: 2.4, // and out of the highest jumps you fall so steeply that it has to look down past you, from so much higher up
  rides: 0.52, // share of the jump the camera goes up with you
  // Where your middle sits in the picture: 0 is the top edge, 1 the bottom.
  flat: 0.53, slope: 0.62, rising: 0.45, falling: 0.38,
  skyMin: 0.12, skyMax: 0.83, // the horizon stays between these: always some sky, always some ground
  lead: 0.14, // seconds it looks ahead of you
  lean: 0.33, leanMost: 20 * RAD,
  knees: 0.1, kneesMost: 0.22, // how far the camera sinks on your landings, per meter of drop
};

// Meters to the side that are tried when a wall or a trunk is where the camera wants to go, the best one first.
const ASIDE = [0, -0.2, -0.4, 0.35, -0.6, -0.8, 0.7, -1.05];
const ROOM = 0.45; // meters it keeps from them
const JUMP = 0.06; // meters in one picture that nobody skis: a jump
const WALL = 1; // meters over your own way: what is higher than that is a wall, not a slope
const TRAIL = 200; // points of path to remember
const SPACING = 0.12; // meters between them

/** A value pulled to its target like a weight on a damped spring. Exact at any frame rate. */
function pull(o, target, speed, dt) {
  const x = o.x - target;
  const e = Math.exp(-speed * dt);
  const c = o.v + speed * x;
  o.x = target + (x + c * dt) * e;
  o.v = (o.v - speed * c * dt) * e;
  return o.x;
}

export function makeGlide(camera) {
  const trail = new Float64Array(TRAIL * 2);
  let head = 0;
  let count = 0;

  const dir = { x: -1, z: 0 }; // the way you are going, level and smoothed
  const at = { x: 0, y: 0, z: 0 };
  const back = { x: FEEL.behind, v: 0 };
  const above = { x: 0, v: 0 }; // height over where the camera wants to be
  const pitch = { x: 0, v: 0 };
  const roll = { x: 0, v: 0 };
  const knees = { x: 0, v: 0 };
  const aside = { x: 0, v: 0 };
  const dodge = { x: 0, v: 0 }; // to the side, around walls and trunks
  const slipX = { x: 0, v: 0 }; // what is left of a sudden jump of the place behind you
  const slipZ = { x: 0, v: 0 };
  const want = { x: 0, z: 0, vx: 0, vz: 0 };
  let wantY = 0;
  let wantRise = 0;
  let y = 0;
  let settle = 0; // 1 right after a real landing, fading
  let way = 1; // the side it drifts to in a jump: the one you spin to
  let clock = 0;
  let cuts = -1;
  let mode = 0;
  let airTime = 0;
  let rail = null; // the one you are on, or the camera still is
  const onRail = { x: 0, v: 0 }; // 0 on the snow, 1 on a rail
  const spot = makePlace();

  const glide = { camera, update, steady: false, flow: 0 }; // flow: how much of it, 0 to 1

  function remember(x, z) {
    if (count > 0) {
      const l = ((head - 1 + TRAIL) % TRAIL) * 2;
      const dx = x - trail[l];
      const dz = z - trail[l + 1];
      if (dx * dx + dz * dz < SPACING * SPACING) return;
    }
    trail[head * 2] = x;
    trail[head * 2 + 1] = z;
    head = (head + 1) % TRAIL;
    if (count < TRAIL) count++;
  }

  /** The point on your path this many meters back from where you are now. */
  function behind(x, z, distance) {
    let left = distance;
    for (let i = 0; i < count; i++) {
      const o = ((head - 1 - i + TRAIL * 2) % TRAIL) * 2;
      const dx = trail[o] - x;
      const dz = trail[o + 1] - z;
      const l = Math.sqrt(dx * dx + dz * dz);
      if (l >= left && l > 1e-6) {
        at.x = x + (dx * left) / l;
        at.z = z + (dz * left) / l;
        return;
      }
      left -= l;
      x = trail[o];
      z = trail[o + 1];
    }
    at.x = x - dir.x * left; // the path runs out: carry straight on backward
    at.z = z - dir.z * left;
  }

  /**
   * The snow under the camera, averaged over its own width so ruts don't shake the picture. The side of a kicker next to it
   * is not the floor.
   */
  function floor(x, z) {
    const most = W.height(x, z) + WALL;
    let sum = 0;
    for (let i = -1.5; i <= 1.5; i++) sum += Math.min(most, W.height(x - dir.z * i * 0.8, z + dir.x * i * 0.8));
    return sum / 4;
  }

  /** Is there a wall or a trunk this far to the side of your way, so many meters behind you? */
  function blocked(x, z, side) {
    const way = Math.max(W.height(x, z) + WALL, y - ROOM);
    for (let i = -1; i <= 1; i += 2) if (W.height(x - dir.z * (side + i * ROOM), z + dir.x * (side + i * ROOM)) > way) return true;
    return W.treeAt(x - dir.z * side, z + dir.x * side, ROOM) !== null;
  }

  /** How far the camera has to go to the side, seen early: it looks along the way it is going to take, and a little past you. */
  function around(s, distance, side) {
    for (let k = 0; k < ASIDE.length; k++) {
      let free = !blocked(s.p.x + s.v.x * 0.25, s.p.z + s.v.z * 0.25, side + ASIDE[k]);
      for (let i = 0; i < 4 && free; i++) {
        behind(s.p.x, s.p.z, distance * (1 - i * 0.25));
        free = !blocked(at.x, at.z, side + ASIDE[k]);
      }
      if (free) return ASIDE[k];
    }
    return 0;
  }

  /** Does a tree stand between you and a camera so far off to the side? */
  function hides(s, distance, side) {
    behind(s.p.x, s.p.z, distance);
    const x = at.x - dir.z * side;
    const z = at.z + dir.x * side;
    for (let k = 0.25; k <= 1; k += 0.25) {
      const tree = W.treeAt(s.p.x + (x - s.p.x) * k, s.p.z + (z - s.p.z) * k, 1.1);
      if (tree && tree.y + tree.height > s.p.y - 1.5) return true;
    }
    return false;
  }

  /** A rail is ground too, for whoever films somebody on it: a camera under its top edge would see nothing but the rail. */
  function steel(x, z) {
    if (rail === null) return -Infinity;
    nearestOn(rail, x, z, spot);
    if (mode !== 3 && (spot.past !== 0 || Math.abs(spot.t) > 2.5)) rail = null; // past its end
    return rail === null || Math.abs(spot.t) > 2.5 ? -Infinity : spot.y;
  }

  /** The lowest the camera can be and still see a point over the ground, with room to spare. */
  function clears(px, py, pz, cx, cz, room) {
    const far = Math.hypot(px - cx, pz - cz);
    let steepest = -1e9;
    for (let i = 1; i <= 10; i++) {
      const k = i / 11;
      const s = (W.height(px + (cx - px) * k, pz + (cz - pz) * k) + room * k - py) / (far * k);
      if (s > steepest) steepest = s;
    }
    return py + steepest * far;
  }

  function restart(s) {
    count = head = 0;
    const l = Math.hypot(s.f.x, s.f.z) || 1;
    const way = s.switched ? -1 : 1;
    dir.x = (s.f.x / l) * way;
    dir.z = (s.f.z / l) * way;
    for (let i = 60; i > 0; i--) remember(s.p.x - dir.x * i * SPACING, s.p.z - dir.z * i * SPACING);
    back.x = FEEL.behind;
    rail = null;
    onRail.x = onRail.v = 0;
    back.v = above.x = above.v = pitch.v = roll.x = roll.v = knees.x = knees.v = aside.x = aside.v = settle = airTime = 0;
    dodge.x = dodge.v = slipX.x = slipX.v = slipZ.x = slipZ.v = 0;
    cuts = s.cuts;
    mode = s.mode;
  }

  /** `s` is the skier between two steps, `landing` where the flight is heading (or null). */
  function update(s, landing, dt) {
    const fresh = cuts !== s.cuts;
    if (fresh) restart(s);
    clock += dt;
    const flying = s.mode === 1;
    if (mode === 1 && s.mode === 0 && airTime > 0.35) {
      settle = 1;
      knees.v -= Math.min(FEEL.kneesMost, FEEL.knees * Math.max(0.3, (s.press - 9.8) / 14)) * 24;
    }
    mode = s.mode;
    if (mode === 3) rail = s.rail;
    airTime = flying ? s.airTime : 0;
    settle = Math.max(0, settle - dt / 1.1);

    // Which way you are going, and the path you took to get here.
    // Always the middle of your body: on a steep landing your boots are half a meter away from it.
    const px = s.p.x;
    const pz = s.p.z;
    remember(px, pz);
    const flat = Math.hypot(s.v.x, s.v.z);
    if (flat > 1.2) {
      const k = share(dt, flying ? 0.5 : s.mode === 2 ? 0.9 : 0.2); // whoever tumbles is thrown this way and that
      dir.x += (s.v.x / flat - dir.x) * k;
      dir.z += (s.v.z / flat - dir.z) * k;
      const l = 1 / (Math.hypot(dir.x, dir.z) || 1);
      dir.x *= l;
      dir.z *= l;
    }

    // How far back. Short hops barely move the camera, a real jump sends it back for the view.
    const flight = flying ? s.airTime + s.landIn : 0;
    const big = flying && s.hand === 0 ? ramp(flight, 0.45, 1.2) : 0; // over one hand you rise, and the camera just watches
    const sees = big * (flying && landing ? ramp(s.landIn, 0.62 * flight + 0.35, 0.55) : 0);
    const level = flying ? 1 : Math.sqrt(Math.max(0.3, s.n.y));
    // A jump is filmed from closer, and only when the landing comes the camera drops back (five of the later clips).
    const part = flying ? airTime / Math.max(0.1, flight) : 0;
    const wide = glide.steady ? 0 : glide.flow * big * ramp(flight, 1, 1.9);
    const jump = flying ? mix(big * (FEEL.closer * (1 - ramp(part, 0.35, 0.6)) + FEEL.flying * ramp(part, 0.45, 0.85)), mix(FEEL.flowBack, FEEL.flowLong, ramp(flight, 1.6, 2.6) * ramp(s.landIn, 1.1, 1.6)), wide) : FEEL.closer * ramp(s.lipIn, 0.7, 0.25) * ramp(s.speed, 7, 11);
    const distance = (FEEL.behind + FEEL.fast * ramp(s.speed, 8, 17) + FEEL.crouched * s.crouch + FEEL.landed * ramp(settle, 0, 0.5)) * level + jump;
    pull(back, distance, settle > 0 ? 5.5 : 3.4, dt);

    const calm = glide.steady ? 0 : ramp(s.speed, 1, 12);
    const w1 = Math.sin(clock * 2.7) * calm;
    const w2 = Math.sin(clock * 4.46 + 1.3) * calm;
    if (!flying) way = s.windDir < 0 ? -1 : 1;
    const usual = FEEL.aside * ramp(part, 0.3, 0.75);
    const out = wide > 0 ? mix(usual, s.landIn < clamp(0.42 * flight, 0.6, 1.5) || hides(s, back.x, FEEL.flowAside * way) ? FEEL.flowHome : FEEL.flowAside, wide) : usual;
    pull(aside, glide.steady ? 0 : way * big * out, flying ? 3.2 + 0.8 * wide : 2, dt);
    pull(onRail, rail !== null ? 1 : 0, 4, dt);
    const side = FEEL.side + FEEL.railSide * onRail.x + aside.x + 0.07 * w1 + 0.03 * w2;
    pull(dodge, around(s, back.x, side), 7, dt);
    behind(px, pz, back.x);
    let cx = at.x - dir.z * (side + dodge.x);
    let cz = at.z + dir.x * (side + dodge.x);
    const fell = s.mode === 2 ? ramp(s.downTime, 0, 0.4) : 0;
    // Turn back up the hill, or get thrown back by a tree, and the camera waits. It never skis into you.
    const away = Math.hypot(cx - px, cz - pz) || 1;
    const room = FEEL.nearest + 0.4 * fell;
    if (away < room) {
      cx = px + ((cx - px) / away) * room;
      cz = pz + ((cz - pz) / away) * room;
    }
    // Thrown back by a wall you are suddenly somewhere else on your own way. The camera comes after you, it doesn't jump.
    const offX = cx - want.x - want.vx * dt;
    const offZ = cz - want.z - want.vz * dt;
    if (fresh || dt <= 0) want.vx = want.vz = 0;
    else {
      const jumps = offX * offX + offZ * offZ > JUMP * JUMP;
      if (jumps) {
        slipX.x -= offX;
        slipZ.x -= offZ;
      }
      const vx = (cx - want.x) / dt;
      const vz = (cz - want.z) / dt;
      const k = jumps ? 0.25 * Math.min(1, (flat + 3) / Math.hypot(vx, vz)) : 1;
      want.vx += (vx - want.vx) * k;
      want.vz += (vz - want.vz) * k;
    }
    want.x = cx;
    want.z = cz;
    cx += pull(slipX, 0, 7, dt);
    cz += pull(slipZ, 0, 7, dt);
    const trunk = W.treeAt(cx, cz, ROOM);
    if (trunk) {
      const l = Math.hypot(cx - trunk.x, cz - trunk.z) || 1;
      const out = Math.max(0, ROOM + 0.2 - l);
      cx += ((cx - trunk.x) / l) * out;
      cz += ((cz - trunk.z) / l) * out;
    }

    // How high. Low over the snow, a share of the jump, and at the end whatever it takes to see
    // the landing over the knuckle.
    const f = Math.max(floor(cx, cz), steel(cx, cz) + FEEL.railHeight - FEEL.height);
    let yT = f + FEEL.height;
    if (mode === 3) yT = Math.max(yT, s.base.y + FEEL.railHeight); // up there before the camera gets to where it begins
    if (flying) {
      yT = Math.max(yT, mix(yT, s.p.y, FEEL.rides * big)) + FEEL.flowUp * wide;
      if (sees > 0) {
        const need = clears(landing.x, landing.y - 0.8, landing.z, cx, cz, 0.55);
        const over = FEEL.flowOver * glide.flow * ramp(-s.v.y, 11, 20);
        yT = mix(yT, clamp(Math.max(need, s.p.y + over), yT, Math.max(yT, s.p.y + 0.5 + over)), sees);
      }
    } else {
      // Never lose your feet behind a knuckle or the crest of a dune.
      // Tumbling, the boots can point into the snow, so there it is the body that has to stay in sight. From a little higher, over the spray.
      const see = s.mode === 2 ? s.p : s.base;
      yT = Math.max(yT, Math.min(clears(see.x, see.y + 0.05, see.z, cx, cz, 0.5), f + 2.6)) + 0.9 * fell;
    }
    if (fresh) {
      wantY = y = yT;
      wantRise = above.x = above.v = 0;
    }
    // Follow slopes without lagging behind them, but ignore sudden edges.
    const jumpy = (yT - wantY) / Math.max(1e-4, dt);
    if (Math.abs(jumpy) < flat + 2) wantRise = mix(wantRise, jumpy, share(dt, flying ? 0.08 : 0.025));
    wantY = yT;
    above.x = y - yT + wantRise * dt;
    pull(above, 0, flying ? 4.6 : settle > 0 ? 5.5 : 9, dt);
    y = yT + above.x;
    const lowest = W.height(cx, cz) + 0.42;
    if (y < lowest) y = lowest;
    pull(knees, 0, 9, dt);
    const eyeY = Math.max(lowest - 0.05, y + knees.x + 0.02 * w2);

    // Aim: put you where you belong in the picture.
    const tan = Math.tan((camera.fov * RAD) / 2);
    const place = (h) => Math.atan((h - 0.5) * 2 * tan);
    const reach = Math.max(0.5, Math.hypot(px - cx, pz - cz));
    const middle = Math.atan2(s.p.y - eyeY, reach);
    const soon = s.p.y + s.v.y * FEEL.lead - (flying ? 4.9 * FEEL.lead * FEEL.lead : 0) - wantRise * FEEL.lead;
    const ahead = Math.atan2(soon - eyeY, reach);
    const steep = ramp(-middle, 6 * RAD, 26 * RAD);
    let aim = ahead + place(flying ? mix(mix(FEEL.flat, FEEL.rising, big), FEEL.falling, sees) : mix(FEEL.flat, FEEL.slope, steep));
    aim = Math.min(aim, place(FEEL.skyMax));
    if (sees > 0) {
      // Tip down until the landing is in the picture too, as far as keeping you in it allows.
      const spot = Math.atan2(landing.y - 0.9 - eyeY, Math.hypot(landing.x - cx, landing.z - cz));
      const most = ahead + place(0.36);
      aim = mix(aim, clamp(aim, most, Math.max(most, spot + place(0.86))), sees * ramp(s.landIn, 0.08, 0.45));
    }
    aim = Math.max(aim, Math.min(place(FEEL.skyMin), ahead + place(0.64)));
    if (fresh) pitch.x = aim;
    pull(pitch, aim, 7.5, dt);
    // Whatever happens, you stay in the middle third.
    const inside = clamp(pitch.x, middle + place(0.36), middle + place(0.655));
    if (inside !== pitch.x) pitch.x = mix(pitch.x, inside, share(dt, 0.03));

    const lean = s.mode === 0 && !glide.steady ? (s.switched ? -s.lean : s.lean) * FEEL.lean : 0;
    pull(roll, clamp(lean, -FEEL.leanMost, FEEL.leanMost) + 0.018 * w1, 4.6, dt);

    // Toed in toward you, so you sit a little off center and what comes next has room.
    const beyond = 1.6 * (1 - fell) - 2.6 * clamp((Math.abs(aside.x) - FEEL.flowHome) / FEEL.flowAside, 0, 1); // in flow those behind you get some room too
    const yaw = Math.atan2(-(px - cx + dir.x * beyond), -(pz - cz + dir.z * beyond));
    camera.position.set(cx, eyeY, cz);
    camera.rotation.set(pitch.x, yaw, -roll.x, 'YXZ');
    camera.updateMatrixWorld();
  }

  return glide;
}

/** The lens. On a wide window it is 100 degrees across; a tall one gets the angle up and down. */
export function fitLens(camera, width, height) {
  camera.aspect = width / height;
  const half = Math.tan((LENS * RAD) / 2);
  camera.fov = (2 * Math.atan(camera.aspect >= 1.35 ? half / camera.aspect : half / 1.35)) / RAD;
  camera.updateProjectionMatrix();
}
