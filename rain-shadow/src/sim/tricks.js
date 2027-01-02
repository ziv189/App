// What a trick is called and which grab a pair of hands and feet makes (p.52 to p.58).
// Nothing here changes the physics. It only looks at what the body did and says it the way
// skiers say it: takeoff, direction, flips, axis, degrees, grab.

/**
 * Grabs for the right hand, from p.53. `on` is which ski the hand takes (0 left, 1 right),
 * `at` is where along it (-1 tail, 0 boot, 1 tip). Feet are [x, y] offsets, right then forward.
 */
export const GRABS = {
  safety: { name: 'safety', on: 1, at: -0.12, left: [0, 0.05], right: [0, 0.05] },
  mute: { name: 'mute', on: 0, at: 0.28, left: [0.8, 0.25], right: [-0.7, -0.1] },
  japan: { name: 'japan', on: 0, at: -0.05, left: [0.35, -0.8], right: [0, 0.15] },
  critical: { name: 'critical', on: 0, at: 0.42, left: [0.1, 0.8], right: [0, -0.1] },
  tail: { name: 'tail', on: 1, at: -0.8, left: [0, -0.65], right: [0, -0.65] },
  blunt: { name: 'blunt', on: 1, at: -0.98, left: [0, -1], right: [0, -1] },
  nose: { name: 'nose', on: 1, at: 0.95, left: [0, -0.1], right: [0, 0.85] },
  stalefish: { name: 'stalefish', on: 0, at: -0.75, left: [0.7, -0.7], right: [0.7, -0.7] },
  truck: { name: 'truck driver', on: 2, at: 0.95, left: [0, 0.9], right: [0, 0.9] },
  bow: { name: 'bow and arrow', on: 2, at: 0.9, left: [0, 0.9], right: [0, -0.4] },
  double: { name: 'double safety', on: 2, at: -0.12, left: [0, 0.05], right: [0, 0.05] },
};

/** Which grab the feet are set up for. `side` 1 is the right hand, -1 the left, 0 both. */
export function readGrab(side, lx, ly, rx, ry) {
  if (side === 0) {
    if (ly > 0.35 && ry > 0.35) return GRABS.truck;
    if ((ly > 0.35 && ry < 0.2) || (ry > 0.35 && ly < 0.2)) return GRABS.bow;
    return GRABS.double;
  }
  // Mirror the left hand onto the right, then read one set of rules.
  const nearX = side > 0 ? rx : -lx;
  const nearY = side > 0 ? ry : ly;
  const farX = side > 0 ? lx : -rx;
  const farY = side > 0 ? ly : ry;
  if (farY < -0.35 && nearY < -0.35) {
    if (Math.abs(farX) > 0.4 && Math.abs(nearX) > 0.4 && farX * nearX > 0) return GRABS.stalefish;
    return farY < -0.86 && nearY < -0.86 ? GRABS.blunt : GRABS.tail;
  }
  if (farX > 0.35 && nearX < -0.35) return GRABS.mute;
  if (nearY > 0.35 && farY < 0.55) return GRABS.nose;
  if (farY > 0.35) return GRABS.critical;
  if (farY < -0.35) return GRABS.japan;
  return GRABS.safety;
}

/** Cruise picks a grab that suits what the body is already doing. */
export function pickGrab(side, spin, flip) {
  if (side === 0) return flip < -0.3 ? GRABS.double : GRABS.truck;
  if (Math.abs(spin) > 0.3) return spin * side > 0 ? GRABS.mute : GRABS.safety;
  if (flip < -0.3) return GRABS.tail;
  if (flip > 0.3) return GRABS.critical;
  return GRABS.safety;
}

// The diagram on p.53: how far you wound up, against how far you leaned (back is negative).
const AXES = [
  ['front flip', 0, 1],
  ['back flip', 0, -1],
  ['misty', 0.5, 0.9],
  ['flatspin', 0.5, -0.48],
  ['rodeo', 0.5, -0.87],
  ['bio', 1, 0.45],
  ['cork', 1, -0.45],
];

/** Leaning to the side you spin to is what makes a cork a cork (p.44, step 3). */
function axisName(t) {
  const wind = Math.min(1, t.wind + 0.3 * Math.max(0, -t.leanX * t.dir));
  const lean = t.leanY;
  let best = null;
  let near = Infinity;
  for (const [name, w, l] of AXES) {
    if (w === 0) continue;
    const d = (wind - w) ** 2 + (lean - l) ** 2;
    if (d < near) {
      near = d;
      best = name;
    }
  }
  return best;
}

const TIMES = ['', '', 'double', 'triple', 'quad', 'quint', 'sextuple', 'septuple'];

/**
 * @param t.switched took off backward   @param t.dir 1 spun left, -1 right
 * @param t.wind 0..1   @param t.leanX, t.leanY the lean in the body's own terms, back negative
 * @param t.dips degrees of tumbling   @param t.turns degrees of twisting about the long axis
 * @param t.dipsSeen times the feet really went over the head
 * @param t.trip a flip that came from burying the tips   @param t.vault went up on a pole
 * @param t.flat hopped off the snow with no lip anywhere near
 * @param t.butter spun off one end of the skis   @param t.tips which: 1 the tips, -1 the tails, 0 on the crest of a dune
 * @param t.plant over an arm in that crest
 * @param t.hand over one hand on the snow
 * @param t.wall up over the edge of a wall   @param t.natural the half turn that comes by itself there, 180 left or -180 right
 * @param t.fakie straight up and down again   @param t.deck came down next to the pipe, not in it
 * @param grabs names of the grabs held   @param shape seconds the feet spent in each shape
 */
export function nameTrick(t, grabs, shape) {
  const said = [];
  if (t.switched) said.push('switch');
  const flips = t.dipsSeen;
  const own = Math.round((Math.abs(t.dips) + Math.abs(t.turns)) / 180) * 180; // what you threw yourself
  // Up a wall forward and down forward is half a turn, and skiers count it once you add to it: your own 360 is a 540.
  // Turn against it, up the hill, and it is an alley-oop.
  const against = t.wall && own > 180 && t.turns * t.natural < 0;
  const total = t.wall && t.natural && own ? Math.abs(own + (t.turns * t.natural < 0 ? -180 : 180)) : own;
  const tumbled = flips > 0;
  let plain = false;

  if (t.hand) said.push('hand plant');
  else if (t.plant && tumbled) said.push('elbow plant');
  else if (t.butter) said.push(t.tips > 0 ? 'nose butter' : t.tips < 0 ? 'tail butter' : 'brink butter', t.dir > 0 ? 'left' : 'right', String(total));
  else if (tumbled && Math.abs(t.turns) < 90) {
    const sideways = Math.abs(t.leanX) > Math.abs(t.leanY) * 1.6;
    const kind = t.trip ? 'trip flip' : sideways ? 'lincoln loop' : t.leanY < 0 ? 'back flip' : 'front flip';
    if (flips > 1) said.push(TIMES[Math.min(flips, 7)]);
    said.push(kind);
  } else if (tumbled) {
    const late = t.wind < 0.12; // the twist was started in the air
    if (late) {
      const twists = Math.round(Math.abs(t.turns) / 180) / 2;
      if (flips > 1) said.push(TIMES[Math.min(flips, 7)]);
      said.push(t.leanY < 0 ? 'back flip' : 'front flip');
      said.push(twists === 0.5 ? 'late half' : twists === 1 ? 'late full' : `${twists} late twists`);
    } else {
      said.push(against ? 'alley-oop' : t.dir > 0 ? 'left' : 'right');
      if (flips > 1) said.push(TIMES[Math.min(flips, 7)]);
      said.push(axisName(t), String(total));
    }
  } else if (against) {
    said.push('alley-oop');
    if (total > 180) said.push(String(total));
  } else if (total >= 180) {
    said.push(t.dir > 0 ? 'left' : 'right', String(total));
  } else {
    plain = true;
  }

  const held = grabs.join(' to ');
  if (plain && t.wall) said.push(held ? `${held} air` : 'air', ...(t.deck ? ['onto the deck'] : t.fakie || own ? ['to fakie'] : []));
  else if (held) said.push(held);
  else if (plain) said.push(t.vault ? 'pole vault' : feetName(shape) || (t.flat ? 'hop' : 'straight air'));
  const line = said.join(' ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

const LONG_ENOUGH = 0.35; // seconds before a shape is something you meant

/** What two feet can say without a hand. These names are older than any grab. */
function feetName(shape) {
  if (shape) {
    const { shifty, spread, daffy } = shape;
    const most = Math.max(shifty, spread, daffy);
    if (most >= LONG_ENOUGH) return most === spread ? 'spread eagle' : most === daffy ? 'daffy' : 'shifty';
  }
  return '';
}
