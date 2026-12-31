// The sound of sand (p.49 to p.51). Nothing here is borrowed from snow: no zip, no scrape, no edge.
//
//   Loose sand is rain on a tent. Ripples are a washboard, one bump for every ripple you cross.
//   Sand drags, so there is always something low and heavy under it.
//   A turn throws a sheet: you lean, you wait, and only then the hiss comes, wide of you.
//   Snow stops when you stop. Sand goes on sliding for a while, and you hear it settle.
//   A wide sheet on a steep face hums, 82 Hz, the low E string on a guitar.

import { clamp, mix, ramp, share } from '../sim/vec.js';

const RIPPLE = 0.12; // meters from one ripple to the next

export function makeSand(rig, r) {
  const m = {
    gathering: 0.5, // sand on its way to becoming a sheet
    settling: 0.5, // sand you set moving, still finding its place
    side: 0.5, // where the sheet is, left -1 to right 1
  };

  function update(s) {
    const { dt, seen, fast, run, load, sand } = r;
    const loose = r.on[3]; // how much of each kind is under you, 0 to 1
    const rippled = r.on[4];
    const lean = r.riding ? s.lean : 0;
    const slip = r.riding ? s.slipL : 0;

    // Rain on a tent. Faster means more drops, not only louder ones.
    rig.rain.set(0.048 * run * load * (loose + 0.1 * rippled) * seen, 2600 + 1200 * fast);
    rig.rainSpeed.to(0.8 + 0.3 * fast + 0.03 * r.wobble);
    rig.pour.set(0.022 * run * Math.min(1.4, fast) * load * (loose + 0.1 * rippled) * seen, 1100 + 500 * fast);

    // The washboard.
    rig.ripples.to(Math.max(3, (r.v / RIPPLE) * (1 + 0.05 * r.wobble)));
    rig.board.to(0.56 * rippled * run * load * seen);
    rig.judder.to(0.045 * rippled * run * load * seen);

    // Your weight. All the time on sand; on snow only where the ground pushes back.
    const drags = (0.018 * loose + 0.005 * rippled) * load * (1 + 0.8 * Math.abs(lean));
    const pushes = 0.05 * r.snow * ramp(r.heavy, 1.25, 3);
    rig.load.set((drags + pushes) * run * seen, 210 + 90 * fast + 60 * r.snow);

    // The sheet. It has to gather first, and it goes on sliding after you have stopped turning.
    const turning = sand * ramp(Math.abs(slip) + 2.4 * Math.abs(lean) * fast, 0.35, 4.5) * ramp(r.v, 2, 8);
    m.gathering += (turning - m.gathering) * share(dt, 0.17);
    r.sheet += (m.gathering - r.sheet) * share(dt, m.gathering > r.sheet ? 0.16 : 0.55);
    m.settling += (sand * Math.min(1, run * 1.6) - m.settling) * share(dt, r.riding && r.v > 1 ? 0.4 : 0.8);
    m.side += (clamp(slip * 0.35 - lean * 0.8, -0.7, 0.7) - m.side) * share(dt, 0.25);
    rig.sheet.set((0.042 * r.sheet + 0.009 * m.settling) * (1 + 0.2 * r.grain) * seen, 2000 + 500 * r.sheet);
    rig.sheetSide.to(m.side);

    // The hum, and whatever is crumbling.
    const slab = r.riding ? ramp(s.slab, 0, 0.5) * ramp(r.v, 2.5, 7) : 0;
    rig.hum.set(0.027 * slab * seen);
    rig.crumble.set((0.04 * r.crumbling + 0.022 * slab) * sand * seen, 1100 + 500 * r.crumbling);

    // A glove combing the ground, on snow as well. Sitting right back it is both of them (p.55).
    const hands = Math.max(s.dragL, s.dragR) + 0.4 * Math.min(s.dragL, s.dragR);
    const comb = r.riding ? hands * ramp(r.v, 1, 7) : 0;
    rig.comb.set(0.03 * comb * (r.snow + 0.7 * sand + 0.25 * r.on[2]) * seen, mix(1700, 750, sand) + 500 * fast);
    if (comb > 0.02) rig.combSide.to(0.7 * (s.dragR - s.dragL));
  }

  function forget() {
    m.gathering = m.settling = m.side = 0;
  }

  return { update, forget };
}
