// One wind for everything: trees, cloth, flags, cables, smoke and drifting snow. A calm evening: air that gets cold up here
// runs down the hill, and now and then a gust wanders over the place, as wide as a house and as long as the run.
//
//   windAt(position)           for the graphics chip: how fast the air goes there, a vec3 in m/s. `position` is in the world
//   gustAt(position)           only the gusts, 0 to 1
//   wind.at(x, z, out)         the same in JavaScript, into out.x, out.y, out.z. Answers how strong the gust is, 0 to 1
//   wind.time                  seconds. play.js moves it on. `wind.clock` is the same number for the graphics chip
//   wind.strong                1 is this evening, 0 no wind at all. `wind.power` is the same number for the graphics chip
//   WAY                        where it blows to on the whole: { x, z }, one meter long
//
// Both read the same few waves below, so a flag and the snow under it always agree.

import { Fn, cos, float, sin, smoothstep, uniform, vec3 } from 'three/tsl';

/** To the west-south-west: down the run, a little across it, and into the sun. */
export const WAY = { x: -0.955, z: 0.297 };
const CALM = 1.5; // m/s between the gusts
const GUST = 5.2; // m/s more in the middle of a hard one

/** Waves that run over the place: meters from one to the next, which way (radians off WAY), how fast (m/s), where they start. */
const wave = ([long, turn, fast, start]) => {
  const k = (2 * Math.PI) / long;
  const x = (WAY.x * Math.cos(turn) - WAY.z * Math.sin(turn)) * k;
  const z = (WAY.z * Math.cos(turn) + WAY.x * Math.sin(turn)) * k;
  return { x, z, t: -fast * k, start };
};
/** Where several of these are high at once, there is a gust. They go different ways, so it never comes back the same. */
const GUSTS = [[150, -0.5, 6.5, 0.4], [96, 0.12, 8, 2.1], [64, 0.62, 6, 4.4], [230, 0.9, 5, 1.2]].map(wave);
/** These turn the wind a little to one side and the other. */
const TURNS = [[120, 0.4, 4, 0], [47, -0.7, 5, 1.7]].map(wave);
/** And this one lifts it and lets it down. */
const LIFT = wave([38, 0.3, 5.5, 3]);

const FROM = 0.75; // the sum of GUSTS where one begins,
const FULL = 3.1; // and where it is as strong as it gets

const clock = uniform(0);
const power = uniform(1);

const read = (w, x, z, t) => Math.sin(x * w.x + z * w.z + t * w.t + w.start);
const readOnChip = (w, p) => sin(p.x.mul(w.x).add(p.z.mul(w.z)).add(clock.mul(w.t)).add(w.start));

function gust(x, z, t) {
  let sum = 0;
  for (let i = 0; i < GUSTS.length; i++) sum += read(GUSTS[i], x, z, t);
  const k = Math.min(1, Math.max(0, (sum - FROM) / (FULL - FROM)));
  return k * k * (3 - 2 * k);
}

export const wind = {
  clock,
  power,
  get time() {
    return clock.value;
  },
  set time(t) {
    clock.value = t;
  },
  get strong() {
    return power.value;
  },
  set strong(k) {
    power.value = k;
  },
  at(x, z, out) {
    const t = clock.value;
    const g = gust(x, z, t);
    const turn = 0.24 * read(TURNS[0], x, z, t) + 0.16 * read(TURNS[1], x, z, t);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const fast = (CALM + GUST * g) * power.value;
    out.x = (WAY.x * c - WAY.z * s) * fast;
    out.y = 0.07 * fast * read(LIFT, x, z, t);
    out.z = (WAY.z * c + WAY.x * s) * fast;
    return g;
  },
};

export const gustAt = /*@__PURE__*/ Fn(([p]) => {
  let sum = readOnChip(GUSTS[0], p);
  for (let i = 1; i < GUSTS.length; i++) sum = sum.add(readOnChip(GUSTS[i], p));
  return smoothstep(FROM, FULL, sum);
});

export const windAt = /*@__PURE__*/ Fn(([p]) => {
  const turn = readOnChip(TURNS[0], p).mul(0.24).add(readOnChip(TURNS[1], p).mul(0.16)).toVar();
  const c = cos(turn).toVar();
  const s = sin(turn).toVar();
  const fast = gustAt(p).mul(GUST).add(CALM).mul(power).toVar();
  return vec3(
    float(WAY.x).mul(c).sub(s.mul(WAY.z)).mul(fast),
    readOnChip(LIFT, p).mul(fast).mul(0.07),
    float(WAY.z).mul(c).add(s.mul(WAY.x)).mul(fast),
  );
});
