// Glide, the camera behind you (p.7 and p.8): you never leave the middle third, nothing jerks, it leans 20 degrees at
// the most, and the landing is in the picture well before you touch it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, DEG, DOWN, GROUND, over, ride, rolling, round, startAt, under } from './coach.js';
import { carve, hit } from './bots.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { height } from '../src/sim/world.js';
import { fitLens, makeGlide } from '../src/view/glide.js';

const triple = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } });

/** Where a point is in the picture, 0 to 1 from the left and from the top. */
function inPicture(c, p) {
  const { x: tip, y: yaw, z: roll } = c.rotation;
  const dx = p.x - c.position.x;
  const dy = p.y - c.position.y;
  const dz = p.z - c.position.z;
  const x1 = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const z1 = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const y2 = dy * Math.cos(tip) + z1 * Math.sin(tip);
  const ahead = dy * Math.sin(tip) - z1 * Math.cos(tip);
  const tall = 2 * Math.tan(c.fov / DEG / 2);
  return {
    x: 0.5 + (x1 * Math.cos(roll) + y2 * Math.sin(roll)) / ahead / (tall * c.aspect),
    y: 0.5 - (y2 * Math.cos(roll) - x1 * Math.sin(roll)) / ahead / tall,
    ahead,
  };
}

/** Is there snow between the lens and that point? */
function hidden(c, p) {
  for (let i = 1; i < 40; i++) {
    const k = i / 40;
    const x = c.position.x + (p.x - c.position.x) * k;
    const z = c.position.z + (p.z - c.position.z) * k;
    if (height(x, z) > c.position.y + (p.y - c.position.y) * k) return true;
  }
  return false;
}

/** A run through the lens, sixty pictures a second. */
function film({ seconds = 6, ...o }) {
  const camera = { fov: 60, aspect: 1, position: triple(), rotation: triple(), updateMatrixWorld() {}, updateProjectionMatrix() {} };
  fitLens(camera, 1600, 1000);
  const glide = makeGlide(camera);
  const shot = makeShot();
  const pictures = [];
  let step = 0;
  const r = ride({
    seconds,
    ...o,
    watch: (s, t) => {
      if (step++ % 4 !== 0) return;
      takeShot(shot, s);
      const spot = s.mode === AIR ? s.flight.spot : null;
      glide.update(shot, spot, 1 / 60);
      const you = inPicture(camera, s.p);
      pictures.push({
        t, mode: s.mode, cuts: s.cuts, you, away: Math.hypot(camera.position.x - s.p.x, camera.position.y - s.p.y, camera.position.z - s.p.z),
        over: camera.position.y - height(camera.position.x, camera.position.z), tip: camera.rotation.x * DEG, roll: camera.rotation.z * DEG,
        big: spot !== null && s.flight.lands > 1, left: s.landIn,
        spot: spot && { ...inPicture(camera, { x: spot.x, y: spot.y - 0.5, z: spot.z }), hidden: hidden(camera, { x: spot.x, y: spot.y - 0.5, z: spot.z }) },
      });
    },
  });
  return { r, pictures };
}

const off = (o) => {
  const bot = hit({ pushes: 0, crouchAt: 0.1, ...o });
  const memory = {};
  return { setup: (s) => startAt(s, rolling('pour', 2)), player: (pad, t, s) => bot(pad, s, memory, t) };
};
const turns = carve({ size: 1, period: 1.8, wait: 0.2 });
const RUNS = {
  'straight air': off({}),
  'double cork': off({ hold: 0.9, x: -0.35, y: -0.55, tuck: [0.25, 1.35, 0.8] }),
  'back flip': off({ y: -1, tuck: [0.3, 0.9, 1] }),
  'the dune': { place: 'shift', seconds: 9, player: ((bot, memory) => (pad, t, s) => bot(pad, s, memory, t))(hit({ pushes: 1 }), {}) },
  'hard turns': { setup: (s) => startAt(s, { x: -480, z: 0, speed: 14 }), player: (pad, t, s) => turns(pad, s, {}, t) },
  'hand plant': {
    setup: (s) => startAt(s, { x: -480, z: 0, speed: 12 }),
    player: (pad, t, s) => {
      if (s.mode !== GROUND || t < 0.3 || t > 2.2) return;
      pad.lx = pad.rx = -0.9;
      pad.lt = 1;
      if (t > 1.5 && t < 1.6) pad.push = 1;
    },
  },
};

describe('The camera', () => {
  for (const name in RUNS) {
    test(`p.8 ${name}: you stay in the middle third, close, and nothing jerks`, (t) => {
      const { pictures } = film(RUNS[name]);
      let fastest = 0;
      let out = 0;
      for (let i = 0; i < pictures.length; i++) {
        const p = pictures[i];
        assert.ok([p.you.x, p.you.y, p.away, p.tip, p.roll].every(Number.isFinite), `a picture that is not a picture at ${round(p.t)} s`);
        over(p.you.ahead, 1.5, `meters in front of the lens at ${round(p.t)} s`);
        over(p.over, 0.3, `meters from the lens to the snow at ${round(p.t)} s`);
        under(Math.abs(p.roll), 21, `degrees of lean at ${round(p.t)} s`);
        const was = pictures[i - 1];
        if (!was || was.cuts !== p.cuts || p.mode === DOWN) continue;
        fastest = Math.max(fastest, Math.abs(p.tip - was.tip) * 60);
        out = Math.max(out, Math.abs(p.you.y - 0.5), Math.abs(p.you.x - 0.5));
      }
      t.diagnostic(`at most ${round(out * 100, 0)}% of the picture away from its middle, tilting ${round(fastest, 0)} degrees a second`);
      under(out, 0.18, 'share of the picture away from its middle');
      under(fastest, 85, 'degrees of tilt a second');
      under(Math.max(...pictures.map((p) => p.away)), 8, 'meters away');
    });
  }

  test('p.7 the landing of Pour is in the picture, with nothing in the way, four fifths of a second before you touch it', (t) => {
    const { pictures } = film(RUNS['straight air']);
    const seen = pictures.filter((p) => p.big && p.spot && !p.spot.hidden && p.spot.y < 0.98 && p.spot.y > 0);
    const from = Math.max(...seen.map((p) => p.left));
    const gaps = pictures.filter((p) => p.big && p.left < from && p.left > 0.05 && !seen.includes(p));
    t.diagnostic(`in sight from ${round(from)} s before the touch`);
    over(from, 0.8, 'seconds the landing is in sight');
    assert.equal(gaps.length, 0, 'once in sight it stays there');
  });
});
