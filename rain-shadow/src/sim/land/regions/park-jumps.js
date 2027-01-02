// The jumps of Salt Lick Park: Pinch, Shake, The Spill, Second Helping and The Bag (p.36, p.47). Pour is older than all
// of them and stands in first.js.

import { RAD } from '../../numbers.js';
import { drawProfile } from '../../profile.js';
import { gx, gz } from '../map.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const sin = (a) => Math.sin(a * RAD);

/**
 * A jump with its lip at (x, z): kicker, clean cut, flat deck, round knuckle, landing. Like `jump` in the kit, but the
 * big ones here need a shorter `flat` and a `round` with a wider bend, so that somebody who forgets to pop comes down
 * on a slope and not on a table. `gap` is from the lip to where the landing is as steep as it gets, `fade` how long it goes on,
 * `side` how many meters its sides take to come down: cut square they are a wall, and from 2.5 on you can ride
 * over them. The deck grows wider bit by bit, and nobody who comes past the kicker runs into its corner.
 */
export function kicker(k, { name, x, z, faces, gap, lip, r, half, deck = half + 1.8, land = half + 5, flat, round, down, fade, drop = 0.2, side = 0.35 }) {
  // The kicker ends at the lip, so first find out where it has to begin.
  let back = r * (sin(lip) + 0.08);
  for (let i = 0; i < 5; i++) {
    const a = k.from(x, z, faces, -back - 0.5);
    const b = k.from(x, z, faces, -back + 0.5);
    back = r * (sin(lip) - Math.sin(Math.atan(k.sea(b.x, b.z) - k.sea(a.x, a.z))));
  }
  const foot = k.from(x, z, faces, -back);
  const wider = (s) => smooth((s - back - flat * 0.7) / (side < 1 ? Math.max(11, gap * 0.6) : gap * 0.6));
  const grows = side < 1 ? Math.max(16, gap * 1.2) : 9; // so slowly that whoever passes close beside the kicker slides along its deck and doesn't run into it
  const deckAt = (s) => half + (deck - half) * smooth((s - back) / grows);
  const p = k.ramp({
    name, x: foot.x, z: foot.z, faces, square: side < 1,
    // Salt makes the lip hard. Where people come down it is raked every evening, and stays soft.
    made: (s) => (s < back + flat ? 'salted' : 'groomed'),
    half: (s) => (s <= back ? half + Math.max(0, 1 - s / back) * 1.6 : deckAt(s) + (land - deck) * wider(s)),
    wall: (s) => (s <= back ? side : side < 1 ? side + 3.2 * wider(s) : 1.5 + (side - 1.5) * (1 - smooth((s - back) / 6))),
    draw(pen) {
      pen.arc(lip, r).mark('lip').drop(drop).mark('deck').line(flat, -2);
      return (round ? pen.arc(-down, round) : pen).mark('landing').line(fade);
    },
  });
  p.kind = 'jump';
  p.gap = gap;
  p.lip = { x: gx(x), z: gz(z), y: p.y + p.marks.lip.y, s: p.marks.lip.s };
  p.knuckle = p.marks.lip.s + gap;
  p.soft = p.marks.lip.s + 2 * gap;
  // Blue dye across the lip, and where the landing begins.
  const mark = (s, t, wide) => {
    const a = k.from(x, z, faces, s, -t);
    const b = k.from(x, z, faces, s, t);
    k.dye({ points: [[a.x, a.z], [b.x, b.z]], wide });
  };
  mark(-0.35, half, 0.3);
  mark(p.marks.landing.s - p.marks.lip.s, land - 1, 0.2);
  return p;
}

export function shape(k) {
  // Small steps, so that three little jumps follow each other at the same speed.
  k.line({
    name: 'under Pinch', x: 1765, z: 3020, faces: 270, half: 13, blend: 24, fit: false,
    draw(p) {
      p.line(6, -6).arc(-11, 30).line(12).arc(-5, 30).line(5);
      for (let i = 0; i < 3; i++) p.line(13, -5).arc(-21, 16).line(4).arc(-5, 16).line(1.5);
      return p.arc(-25, 30).line(22).arc(-17, 60).line(14);
    },
  });
  k.line({
    name: 'under Shake', x: 1795, z: 3160, faces: 270, half: 15, blend: 18, fit: false,
    draw: (p) => p.line(26, 0).arc(-16, 20).line(10).arc(-3, 25).line(43).arc(-32, 18).line(27).arc(-5, 30).line(14),
  });
  // The Spill and Second Helping stand on one long drawing, because the second lives on the speed of the first.
  k.line({
    name: 'under The Spill', x: 2125, z: 3390, faces: 270, half: 17, blend: 26, fit: false,
    draw: (p) => p.line(66, -2).arc(-25, 24).line(48).arc(-4, 45).line(34).arc(-31, 34).line(11).arc(-2, 46).line(59)
      .arc(-34, 42).line(46).arc(-12, 46).line(4),
  });
  k.line({
    name: 'under The Bag', x: 1742, z: 3452, faces: 270, half: 13, blend: 20, fit: false,
    draw: (p) => p.line(32, -6).arc(-20, 14).line(44).arc(-4, 26).line(22).arc(-23, 16).line(25).arc(-16, 40).line(24),
  });
}

export function build(k) {
  // ---- 17. Pinch
  for (const x of [1732, 1705, 1678]) kicker(k, { name: 'Pinch', x, z: 3020, faces: 270, gap: 7, lip: 18, r: 11, half: 2.6, flat: 3.6, round: 11, down: 25, fade: 20 });
  k.start('pinch', {
    x: 1764, z: 3020, faces: 270, speed: 9, end: 110, lines: [
      'Three in a row, straight, to find out when to let go.',
      'One trick on each: 180, 180 back, 360.',
      'Around them on the left, if today is not the day.',
      'Keep your speed on the third and land all the way down the shelf.',
    ],
  });

  // ---- 18. Shake
  kicker(k, { name: 'Shake', x: 1704, z: 3160, faces: 270, gap: 14, lip: 25, r: 11, half: 3, flat: 7, round: 15, down: 33, fade: 40 });
  k.start('shake', {
    x: 1764, z: 3160, faces: 270, speed: 12.3, end: 60, lines: [
      'Straight over, 1.7 seconds, and remember to pop.',
      'A cork 720, lean back and wind up together.',
      'Left under the lift and into the pipe.',
      'Brake a little in the last bend: 45 km/h is plenty.',
    ],
  });

  // ---- 20. The Spill
  kicker(k, { name: 'The Spill', x: 1980, z: 3390, faces: 270, gap: 32, lip: 37, r: 23, half: 4.4, deck: 7, land: 12, flat: 17, round: 30, down: 37, fade: 60 });
  k.start('spill', {
    x: 2056, z: 3390, faces: 270, speed: 9.5, end: 120, lines: [
      'Do nothing at all and land in the next postcode.',
      'Pop, and stay up for 2.9 seconds.',
      'Straight on into Second Helping.',
      'Turn right behind the landing for Pour, then Deep Sink. That is Heavy Duty.',
    ],
  });

  // ---- Second Helping
  kicker(k, { name: 'Second Helping', x: 1845, z: 3390, faces: 270, gap: 24, lip: 7, r: 20, half: 5, deck: 8, land: 12, flat: 10, round: 28, down: 35, fade: 60, drop: 2 });
  k.extra({ key: 'second', name: 'Second Helping', x: 1845, z: 3390, text: 'A 24 m step-down in the run-out of The Spill, for anybody who is still hungry.' });
  k.start('second', {
    x: 1915, z: 3390, faces: 270, speed: 20, end: 130, lines: [
      'Flat off the step, no pop, on to the steep part.',
      'Pop, and come down 40 m away.',
      'Small grab, long look down the hill.',
      'Carry it into the Splashback and the pipe.',
    ],
  });

  // ---- 23. The Bag
  // Pour's kicker and the first meters of its deck, and then air in a bag instead of snow. It leans a little more than
  // your skis stick to it, so nobody ever has to climb out.
  const copy = kicker(k, { name: 'The Bag', x: 1640, z: 3452, faces: 270, gap: 22, lip: 31, r: 16, half: 3.2, land: 5, flat: 9, round: 0, down: 2, fade: 0.5 });
  const top = drawProfile(0, copy.lip.y - 0.55, -6).arc(-31, 14).line(29).done();
  const o = { y: 0, slope: 0 };
  const long = top.endS;
  const middle = k.from(1640, 3452, 270, 9.4 + long / 2);
  k.field({
    name: 'the airbag', x: middle.x, z: middle.z, faces: 270, long, wide: 16, made: 'bag', size: 1, sideCuts: [-8, 8], cuts: [-long / 2, long / 2],
    raise(s, t, y) {
      top.at(s + long / 2, o);
      return Math.max(y, o.y - 0.5 * (t / 8) ** 4);
    },
  });
  k.start('bag', {
    x: 1698, z: 3452, faces: 270, speed: 8.6, end: 90, lines: [
      'The trick you do not have yet.',
      'The same lip as Pour, so bring home what works.',
      'A double, then a triple, then an apology.',
      'Slide off the end and take the steps.',
    ],
  });
}
