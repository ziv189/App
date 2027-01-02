// What the body wants to do on a rail (p.54), on its way onto one, and coming off it: which of the poses in
// railposes.js there is how much of. As in layers.js the result is only a wish, and springs take the body there.

import { clamp, mix, ramp } from '../../sim/vec.js';
import { add, alive, both, copyIn, mixIn, mixUpper, wave, windingUp } from './layers.js';
import * as P from './poses.js';
import * as R from './railposes.js';
import { steel } from './steel.js';

const { AT } = P;
const RAD = Math.PI / 180;
const PRESSED = both(P.PRESSED);
const ON_NOSE = both(P.ON_NOSE);
const TOUCHED = both(R.TOUCHED);
const ACROSS = both(R.ACROSS);
const TALL = both(R.TALL);
const SETTLED = both(R.SETTLED);
const READY = both(R.READY);
const SWAPPING = both(R.SWAPPING);
const SMALL = both(R.SMALL);
const OVER_TOES = both(R.OVER_TOES);
const OVER_HEELS = both(R.OVER_HEELS);
const OVER_SIDE = [R.OVER_RIGHT, both(R.OVER_RIGHT)[1]];
const DROPPED_OFF = both(R.DROPPED_OFF);

export function onRail(g, s, m) {
  const t = s.railTime;
  const i = m.lies > 0 ? 0 : 1; // which foot goes first
  const lies = ramp(Math.abs(m.lies), 0.3, 0.8); // 1 across it, 0 straight along a box

  copyIn(g, R.ALONG);
  mixIn(g, ACROSS[i], lies);
  // The arm behind never stays up there. It comes round to the front and goes back again, and the knees share the load
  // in turns. Nobody does that in time, so on a long rail every time takes a little longer or shorter.
  const beat = 0.5 - 0.5 * Math.cos(Math.max(0, t - 0.3) * 4.6 + 0.9 * wave(m.clock, 0.9, 1.7, 2));
  mixIn(g, SETTLED[i], lies * beat);
  // Down for a third of a second after the touch, and then up again, tall. Every kink and every wobble brings it back down.
  const tall = lies * ramp(t, 0.35, 0.7) * (1 - 0.35 * beat) * (1 - 0.6 * Math.min(1, Math.abs(m.press))) * (1 - ramp(Math.abs(s.railTip), 0.3, 0.7));
  mixIn(g, TALL[i], tall);
  // Touching down you are still tall. It takes a third of a second to sink into it.
  if (m.landed < 1) mixIn(g, TOUCHED[i], lies * (1 - ramp(t, 0.05, 0.3)));
  const small = Math.max(s.crouch, 0.4 * ramp(s.leg, 0.66, 0.5));
  mixIn(g, SMALL[i], small * lies);
  mixUpper(g, SMALL[i], small * (1 - lies) * 0.8);

  // Its end is coming.
  mixIn(g, READY[i], lies * ramp(steel.ends, 0.42, 0.16) * (1 - small) * (m.landed < 1 ? ramp(t, 0.15, 0.3) : 1));

  // Half round: first as narrow as it gets, and for the touch the arms open again.
  if (m.hop > 0.005) {
    const quick = Math.min(1, m.hop / 0.08);
    const first = m.before ? 1 : 0.35;
    mixIn(g, SWAPPING[i], quick * first);
    g[AT.yaw] += Math.sign(s.swing) * 14 * RAD * quick * first; // the shoulders go first
  }
  // Up on one end of the skis, as far as they lie along it.
  const end = s.pressing * (1 - lies); // - on the tails, + on the tips. Lying across it there is no end to get up on
  mixUpper(g, PRESSED[i], 0.8 * Math.max(0, -end));
  mixUpper(g, ON_NOSE[i], 0.8 * Math.max(0, end));
  windingUp(g, s, m);
  losing(g, s, m, lies);
  kinks(g, m);

  const shaky = Math.abs(s.railTip);
  alive(g, m, 0.8 + 0.9 * shaky, 1, 1.5);
  // Knees in the chest is as low as anybody sits.
  g[AT.sink] = Math.min(g[AT.sink], Math.max(0, s.leg - 0.47));
}

/** Your balance goes. Which way that is for the body depends on how the skis lie. */
function losing(g, s, m, lies) {
  const tip = s.railTip;
  if (Math.abs(tip) < 0.02) return;
  const toes = -tip * m.lies;
  const aside = tip * Math.cos(s.railTurn) * (1 - lies);
  const i = m.lies > 0 ? 0 : 1;
  const k = ramp(Math.abs(toes), 0.12, 0.85);
  mixIn(g, (toes > 0 ? OVER_TOES : OVER_HEELS)[i], k * 0.92);
  mixIn(g, OVER_SIDE[aside > 0 ? 0 : 1], ramp(Math.abs(aside), 0.1, 0.8) * 0.92);
  // The last bit is a fight: arms going round, faster and faster.
  const fight = ramp(Math.abs(tip), 0.35, 0.95);
  if (fight > 0) {
    const w = m.clock * 13;
    add(g, AT.swing, 46 * RAD * fight * Math.sin(w), 46 * RAD * fight * Math.sin(w + 2.3));
    add(g, AT.out, 20 * RAD * fight * Math.cos(w), 20 * RAD * fight * Math.cos(w + 2.3));
    g[AT.hipYaw] += 7 * RAD * fight * Math.sin(w * 0.7);
  }
}

/** A kink: the legs take it, one after the other, and the chest hardly knows. The arms do. */
function kinks(g, m) {
  const k = clamp(m.press, -1, 1); // + it bends up and presses you down, - it falls away under you
  if (Math.abs(k) < 0.02) return;
  add(g, AT.out, -16 * RAD * k, -16 * RAD * k);
  add(g, AT.bend, 10 * RAD * Math.max(0, k), 10 * RAD * Math.max(0, k));
  g[AT.pitch] += 7 * RAD * k;
  g[AT.nod] -= 5 * RAD * k;
}

/** In the air, coming down on one, or just off one. `g` is already what somebody in a jump would do. */
export function nearRail(g, s, m) {
  if (m.rail <= 0) return;
  const t = s.airTime;
  const spins = ramp(Math.abs(m.spin), 2, 6);
  const i = m.lies > 0 ? 0 : 1;
  if (s.rail !== null) {
    // Arms come out to the sides, legs get long and soft, and the hips begin to turn with the skis.
    const k = ramp(s.landIn, 0.36, 0.08) * (1 - 0.5 * spins);
    const lies = ramp(Math.abs(m.lies), 0.3, 0.8);
    mixIn(g, TOUCHED[i], k * lies);
    mixUpper(g, R.ALONG, k * (1 - lies));
    g[AT.hipYaw] += 0.45 * m.pre;
    g[AT.yaw] += 0.22 * m.pre;
  }
  if (m.off) {
    // Off the end you stay small. If it was a real jump, or a spin, that says what you do next.
    const own = Math.max(m.popSize, m.whipSize * ramp(0.5, m.whip, m.whip + 0.01), 0);
    const k = (1 - ramp(t, 0.14, mix(0.3, 0.5, ramp(m.air, 0.7, 0.4)))) * (1 - 0.85 * own);
    mixIn(g, DROPPED_OFF[i], k);
  }
}
