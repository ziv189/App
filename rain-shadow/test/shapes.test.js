// The shapes that were measured in the nine later clips, held against what is on the screen: the throw, a cork leaving the
// lip, the touch, which hand carries you, and where the camera flies. Written by a reviewer who had broken all of them one
// by one without a single test noticing.
import { test } from 'node:test';
import { AIR, DEG, GROUND, over, ride, rolling, startAt, under } from './coach.js';
import { hit } from './bots.js';
import { meadow } from './meadow.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { height } from '../src/sim/world.js';
import { makePose } from '../src/view/body/pose.js';
import { fitLens, makeGlide } from '../src/view/glide.js';

const at = (list, t) => list.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const course = (v) => Math.atan2(-v.z, -v.x) * DEG;
const plumb = (f) => Math.acos(f.u.y) * DEG;
const triple = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } });

function film(o, seconds = 5.5) {
  const shot = makeShot();
  const b = makePose();
  const camera = { fov: 60, aspect: 1, position: triple(), rotation: triple(), updateMatrixWorld() {}, updateProjectionMatrix() {} };
  fitLens(camera, 1600, 1000);
  const glide = makeGlide(camera);
  const pictures = [];
  let n = 0;
  ride({ seconds, ...o, watch: (s, t) => {
    if (n++ % 4 !== 0) return;
    takeShot(shot, s);
    b.update(shot, n === 1 ? 0 : 1 / 60);
    glide.update(shot, s.mode === AIR ? s.flight.spot : null, 1 / 60);
    const mid = { x: (b.feet[0].at.x + b.feet[1].at.x) / 2, y: (b.feet[0].at.y + b.feet[1].at.y) / 2, z: (b.feet[0].at.z + b.feet[1].at.z) / 2 };
    pictures.push({
      t, mode: s.mode, big: s.mode === AIR && s.flight.lands > 1, hand: s.mode === AIR ? s.flight.hand : 0, air: s.airTime,
      chest: plumb(b.f.chest), twist: wrap(course(b.f.hips.a) - course(b.f.chest.a)), long: apart(b.at.hips, mid), boots: apart(b.feet[0].at, b.feet[1].at),
      fists: Math.max(b.arms[0].fist.y, b.arms[1].fist.y) - b.at.head.y, gloves: b.arms.map((a) => a.fist.y - height(a.fist.x, a.fist.z)),
      askew: wrap(course(b.feet[0].ski.a) - course(s.v)), tips: -b.body.u.z,
      away: apart(camera.position, s.p), lower: s.p.y - camera.position.y,
    });
  } });
  return pictures;
}
const off = (o) => {
  const bot = hit({ pushes: 0, crouchAt: 0.1, ...o });
  const memory = {};
  return { setup: (s) => startAt(s, rolling('pour', 2)), player: (pad, t, s) => bot(pad, s, memory, t) };
};

test('a hand plant goes over the hand that is down, and that glove stays on the snow', () => {
  for (const side of [-1, 1]) {
    const on = film({ setup: (s) => startAt(s, { ...meadow(), speed: 10 }), player: (pad, t) => {
      if (t > 0.3 && t < 1.5) Object.assign(pad, { lx: 0.9 * side, rx: 0.9 * side, [side < 0 ? 'lt' : 'rt']: 1 });
      if (t > 1.1 && t < 1.2) pad.push = 1;
    } }, 3).filter((p) => p.hand === side && p.air > 0.05 && p.air < 0.42);
    over(on.length, 20, 'pictures of it');
    under(Math.max(...on.map((p) => p.gloves[side < 0 ? 0 : 1])), 0.12, 'meters between that glove and the snow');
    const early = on.find((p) => p.air > 0.15);
    over(early.tips * side, 0.3, 'the body tips to that side');
  }
});

test('the numbers from the clips that are on the screen: throw, cork, touch', () => {
  const spin = film(off({ hold: 0.4, tuck: [0.2, 0.9, 0.8] }));
  const cork = film(off({ hold: 0.9, x: -0.35, y: -0.55, tuck: [0.25, 1.35, 0.8] }));
  const lip = spin.find((p) => p.big).t;
  const end = spin.findIndex((p) => p.t > lip + 0.5 && p.mode === GROUND);
  over(Math.max(...spin.filter((p) => p.t >= lip && p.t < lip + 0.25).map((p) => p.twist)), 50, '720: degrees the chest is ahead of the hips');
  over(spin[end - 5].fists, 0, '720: meters one fist is over the head just before the touch');
  const askew = Math.abs(spin[end - 1].askew) % 180;
  over(Math.min(askew, 180 - askew), 8, '720: degrees the skis still have to skid');
  const go = cork.find((p) => p.big).t;
  over(at(cork, go - 0.25).long, 0.75, 'cork: braced and tall, meters from the boots to the hips');
  under(at(cork, go).boots, 0.85, 'cork: meters between the boots at the lip');
  over(at(cork, go).chest, 62, 'cork: degrees the chest has dropped at the lip');
  under(at(cork, go + 0.2).long, 0.75, 'cork: knees up, meters from the boots to the hips after 0.2 s');
});

test('p.7 the camera films a jump from close by, rises with you, and drops back for the landing', () => {
  const p = film(off({}));
  const lip = p.find((q) => q.big).t;
  const end = p.find((q) => q.t > lip + 0.5 && q.mode === GROUND).t - lip;
  under(at(p, lip + 0.3 * end).away, 4.55, 'meters away after a third');
  over(at(p, lip + 0.95 * end).away, 5.3, 'meters away at the touch');
  under(at(p, lip + 0.5 * end).lower, 1, 'meters under you half way');
});
