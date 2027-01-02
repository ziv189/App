// The bones of one normal body, 1.78 m tall (p.24: "One normal body, four outfits, and never a face").
//
// Everything is measured standing straight on the snow, skis on, arms hanging: x to the right,
// y up from the bottom of the skis, z backward. Lengths are the usual shares of a person's height.

export const SIZE = {
  hipHalf: 0.088, // the hip joints are this far from the middle
  thigh: 0.436,
  shin: 0.437,
  ankle: 0.135, // boot, binding and ski under the ankle
  waist: 0.11, // from the hip joints up to where the back bends
  shoulder: 0.372, // from there up to the shoulder joints
  shoulderHalf: 0.182,
  neck: 0.452, // and up to the bottom of the neck
  nape: 0.085, // from there to where the head turns
  crown: 0.082, // from there to the middle of the helmet
  upperArm: 0.3,
  forearm: 0.262,
  palm: 0.078, // wrist to the middle of the fist
  pole: 1.1, // fist to the tip
  footHalf: 0.15, // the skis are this far from the middle; tracks and spray count on it too
  tip: 0.94, // from under the ankle to the front end of the ski
  tail: 0.86,
};

const hip = SIZE.ankle + SIZE.shin + SIZE.thigh;
const back = hip + SIZE.waist;
const arm = back + SIZE.shoulder;
const elbow = arm - SIZE.upperArm;
const wrist = elbow - SIZE.forearm;

export const HIP_HEIGHT = hip;

/** Where each bone turns, standing straight. */
const places = [
  ['pelvis', 0, hip, 0],
  ['belly', 0, back, 0.005],
  ['chest', 0, back, 0.005],
  ['neck', 0, back + SIZE.neck, 0.02],
  ['head', 0, back + SIZE.neck + SIZE.nape, 0.01],
  ['hoodDown', 0, back + SIZE.neck, 0.09],
  ['chain', 0, back + SIZE.neck + 0.04, 0.09], // the chain round the neck swings about the nape
  // Four flaps make the hem of the jacket. They hang from the belt.
  ['hemFront', 0, hip + 0.09, -0.13],
  ['hemBack', 0, hip + 0.09, 0.13],
  ['hemL', -0.2, hip + 0.09, 0],
  ['hemR', 0.2, hip + 0.09, 0],
];
for (const [side, s] of [['L', -1], ['R', 1]]) {
  const x = s * SIZE.shoulderHalf;
  const h = s * SIZE.hipHalf;
  places.push(
    [`upperArm${side}`, x, arm, 0],
    [`elbow${side}`, x, elbow, 0],
    [`forearm${side}`, x, elbow, 0],
    [`hand${side}`, x, wrist, 0],
    [`pole${side}`, x, wrist - SIZE.palm, 0],
    [`thigh${side}`, h, hip, 0],
    [`knee${side}`, h, hip - SIZE.thigh, 0],
    [`shin${side}`, h, hip - SIZE.thigh, 0],
    [`cuff${side}`, h, SIZE.ankle + 0.2, 0],
    [`boot${side}`, h, 0, 0],
    [`ski${side}`, h, 0, 0],
    [`tip${side}`, h, 0.01, -0.2],
    [`tail${side}`, h, 0.01, 0.2],
  );
}

export const BONES = places.map(([name]) => name);
export const PLACES = places.map(([, x, y, z]) => ({ x, y, z }));
/** Number of a bone by its name. */
export const BONE = Object.fromEntries(BONES.map((name, i) => [name, i]));
