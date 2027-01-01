// Two hundred sloppy tries on the rails of the test yard at each help level: how many get on, stay on, and ride away?
//
//   node tools/rails.mjs [lane] [--tries 200] [--help cruise]
//
// Aim up to 30 cm off and two degrees crooked, letting go up to 60 ms early or late, at any speed a run-in gives you.
// Everybody else but Cruise also has to keep their balance, and does it the way people do, a fifth of a second late.

import { balancer, slide } from '../test/railride.js';
import { LANES } from '../test/railyard.js';
import { makeRandom } from '../src/sim/random.js';

/** One try by somebody who is not very good at it. */
export function sloppy(lane, help, random, more = {}) {
  const between = (a, b) => a + (b - a) * random();
  const turned = between(-2, 2);
  const miss = between(-0.3, 0.3); // where the rail begins
  return slide({
    lane, help, speed: between(6, 9.5), off: miss - 13 * Math.tan((turned * Math.PI) / 180), turned, letGo: between(-0.06, 0.06),
    hands: help === 'cruise' ? null : balancer(random, { late: between(0.16, 0.26), gain: between(0.7, 1.3) }), ...more,
  });
}

/** Tries all lanes in turn. Returns how many got on, stayed on until its end, and rode away, and what went wrong. */
export function shares(help, tries, lanes = Object.keys(LANES), seed = 5) {
  const random = makeRandom(seed);
  const count = { tries, on: 0, stayed: 0, landed: 0, why: new Map() };
  const wrong = (what) => count.why.set(what, (count.why.get(what) || 0) + 1);
  for (let i = 0; i < tries; i++) {
    const lane = lanes[i % lanes.length];
    const r = sloppy(lane, help, random);
    if (!r.on) {
      wrong(`${lane}: never on, ${r.why || 'rode past'}`);
      continue;
    }
    count.on++;
    const left = r.offs.at(-1);
    const rail = r.ons.at(-1);
    if (left && Math.abs(r.s.slide.lastTip) < 1) count.stayed++;
    else if (left) wrong(`${lane}: lost balance after ${(left.t - rail.t).toFixed(1)} s`);
    if (r.landed && !r.fall) count.landed++;
    else wrong(`${lane}: ${r.why || 'never came down'}`);
  }
  return count;
}

if (process.argv[1]?.endsWith('rails.mjs')) {
  const args = process.argv.slice(2);
  const take = (name) => {
    const i = args.indexOf(`--${name}`);
    return i < 0 ? null : args.splice(i, 2)[1];
  };
  const tries = Number(take('tries') || 200);
  const only = take('help');
  const lanes = args.length ? args : Object.keys(LANES);
  for (const help of only ? [only] : ['cruise', 'session', 'feet']) {
    const c = shares(help, tries, lanes);
    const part = (n, of = tries) => `${Math.round((100 * n) / of)}%`;
    console.log(`${help.padEnd(8)} ${tries} tries: ${part(c.on)} got on, ${part(c.stayed, c.on)} of those stayed on to the end, ${part(c.landed)} of all rode away`);
    for (const [what, n] of [...c.why].sort((a, b) => b[1] - a[1])) console.log(`           ${String(n).padStart(3)}  ${what}`);
  }
}
