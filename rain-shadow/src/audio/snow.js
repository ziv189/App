// The sound of snow (p.47): "one long zip", "a zip, pitched higher" on salted snow, and in powder
// "nothing, then your own breathing".
//
// Each ski is heard on its own side, like in your hands (p.46). A carving ski zips. A ski that
// slides sideways scrapes. A ski about to lose its edge goes loose a moment before it happens:
// its zip drops away and it starts to skip, so you can catch it.

import { clamp, mix, ramp, share } from '../sim/vec.js';

const SALTED = 1.5; // how much higher salted snow zips

export function makeSnow(rig, r) {
  const m = { powder: 0.5, breath: 0.5 }; // seconds in powder, and where you are in a breath

  /** One ski, 0 left and 1 right. Returns how much snow it throws. */
  function ride(ski, s, i) {
    const { seen, snow, fast, run, load } = r;
    const edge = r.riding ? Math.abs(i ? s.edgeR : s.edgeL) : 0;
    const weight = r.riding ? 0.4 + 1.2 * (i ? s.loadR : s.loadL) : 1;
    const slip = r.riding ? Math.abs(i ? s.slipR : s.slipL) : 0;
    const loose = r.riding ? (i ? s.looseR : s.looseL) : 0;
    const hard = r.riding ? s.hard * ramp(r.v, 0.5, 4) : 0;
    const plow = r.riding ? s.plow : 0;
    const slips = r.riding ? ramp(s.windTime, 1.2, 1.7) : 0; // wound up too long, the edges go (p.44)
    const skid = ramp(slip, 0.5, 3) * ramp(r.v, 0.15, 1.8);
    const salted = r.on[1];
    const pitch = snow > 0.001 ? (r.on[0] + salted * SALTED) / snow : 1;

    // The zip: teeth going by. It climbs with speed, with the edge and with your weight, and in
    // the last half second before a lip. That makes the way in to a jump a count of three: heavy
    // where it flattens out, heavy again and climbing up the kicker, and on three the lip cuts
    // it off (p.72: "lip timing as a sound").
    const climbs = 1 + 0.24 * edge + 0.1 * Math.max(0, r.heavy - 1) + 0.36 * r.near + 0.02 * r.wobble;
    const holds = (1 - 0.8 * skid) * (1 - 0.85 * loose) * (1 - 0.6 * r.scrappy) * (1 - 0.5 * slips);
    const zip = 0.034 * snow * run * load * weight * (0.72 + 0.6 * edge) * holds;
    ski.zipSpeed.to(clamp(pitch * Math.pow(r.v / 11.1, 0.9) * climbs, 0.08, 3.4));
    ski.zip.set(zip * seen, Math.min(4600, 1700 + 1250 * fast * pitch + 800 * edge));

    // Under it the hiss of the base. When the ski slides sideways that turns into a scrape. But
    // skis that swing round flat only brush the snow: in a half turn, or coming round for a spin
    // on the last meters before a lip.
    const free = r.riding ? Math.max(ramp(Math.abs(s.pivot), 0, 0.3), s.setting * ramp(s.wind, 0, 0.2)) : 0;
    const wide = Math.pow(Math.min(1.3, slip / 8), 0.7) * (1 - 0.75 * free);
    const hiss = 0.01 * run * load * (r.on[0] + 1.35 * salted) * (1 - skid);
    const steady = (1 - 0.7 * hard) * (1 - 0.5 * plow); // these two tear and shudder instead, see below
    const scrape = 0.082 * snow * skid * wide * weight * Math.min(1.5, load) * steady;
    const hz = mix(1900 + 700 * fast + 900 * salted, 950 + 55 * slip + 200 * salted, skid);
    ski.scrape.set((hiss + scrape) * seen, hz * (1 + 0.06 * r.grain));

    // Skipping: about to let go, wound up too long, tearing sideways in a hard stop, the shudder
    // of a snowplow, or fighting for a landing. On sand it is the tips that grab.
    const skips =
      0.05 * loose * (snow + 0.12 * r.on[2] + 1.6 * r.sand) * Math.min(1.2, 0.4 + 0.7 * fast) +
      0.032 * snow * slips * run +
      0.13 * snow * hard * skid * Math.min(1, slip / 6) +
      0.06 * snow * plow * run +
      0.06 * r.scrappy * (snow + 0.5 * r.sand) * Math.min(1, 0.3 + fast);
    ski.loose.set(skips * seen, mix(1200, 420, r.sand) + 500 * hard - 350 * plow);
    ski.looseSpeed.to((0.7 + 0.45 * fast + 0.35 * hard) * (1 - 0.4 * r.sand));
    return skid * slip * weight * 0.5;
  }

  function update(s) {
    const { seen, snow, dt } = r;
    const deep = r.on[2];
    const thrown = ride(rig.skis[0], s, 0) + ride(rig.skis[1], s, 1);

    // Snow in the air: up quickly, and a long tail after a hard stop.
    const hard = r.riding ? s.hard * ramp(r.v, 0.5, 4) : 0;
    const flung = snow * Math.min(1, thrown * 0.11) * (0.35 + 0.65 * hard) + deep * 0.25 * Math.min(1, thrown * 0.2);
    r.spray += (flung - r.spray) * share(dt, flung > r.spray ? 0.08 : 0.62);
    rig.spray.set(0.042 * r.spray * seen, 2300 + 900 * r.spray);

    // In powder there is nothing. And after a second of nothing, you hear yourself breathe.
    rig.powder.set(0.008 * deep * r.run * r.load * seen, 170 + 60 * r.fast);
    m.powder = r.riding && deep > 0.6 && r.v > 1.2 ? m.powder + dt : Math.max(0, m.powder - dt * 3);
    m.breath = (m.breath + dt / (2.5 + 0.35 * r.gust)) % 1; // two and a half seconds each
    const b = m.breath;
    const inward = b < 0.36 ? Math.sin((b / 0.36) * Math.PI) : 0;
    const outward = b > 0.45 && b < 0.95 ? Math.sin(Math.pow((b - 0.45) / 0.5, 0.7) * Math.PI) : 0;
    const mouth = inward > 0 ? 1500 + 450 * inward : 1050 - 350 * ramp(b, 0.5, 0.9);
    rig.breath.set((0.01 * inward + 0.015 * outward) * ramp(m.powder, 0.7, 1.8) * seen, mouth);
  }

  function forget() {
    m.powder = 0;
  }

  return { update, forget };
}
