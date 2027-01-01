// The lower half of the Cold Wash: Popsicle (34), The Crisper, and Brain Freeze (37).

import { drawProfile } from '../../profile.js';
import { gx, gz } from '../map.js';
import { ground } from '../mountain.js';
import { LIP, NOSE } from './cold-ground.js';

export function build(k) {
  popsicle(k);
  crisper(k);
  freeze(k);
}

function popsicle(k) {
  const { x, z, faces } = NOSE;
  const at = (s, t = 0) => k.from(x, z, faces, s, t);
  // The natural lip: a wave of snow at the end of the nose.
  k.ramp({ name: 'the nose', ...at(-7), faces, half: 5, wall: 3, made: 'powder', draw: (p) => p.arc(3, 24).mark('lip').drop(0.1).line(0.3, -45) });
  const top = k.sea(at(-1).x, at(-1).z);
  const TOP = top - 2.1;
  const R = 2.9;
  const MID = 6.9;
  const over = (p) => TOP - 2260 - ground(gx(p.x), gz(p.z));
  // A saddle of snow between the lip and the pillar. Short of the gap you land on that, or slide off it to one side.
  const neck = at(-2.1);
  const saddle = (p) => p.arc(-40, 2).lineTo(3.1).arc(3, 3).mark('top').lineTo(7.6, -2);
  k.ramp({ name: 'the neck', ...neck, faces, level: true, lift: over(neck) - saddle(drawProfile(0, 0, 0)).done().marks.top.y, half: 1.7, wall: 6.5, calm: 0.02, made: 'powder', draw: saddle });
  // Round where you arrive, square where you leave, and snow on top.
  const foot = at(MID - R);
  k.ramp({
    name: 'Popsicle', ...foot, faces, level: true, lift: over(foot), wall: 0.12, calm: 0.02, made: 'powder',
    half: (s) => (s > R ? R : Math.sqrt(Math.max(2.9, R * R - (s - R) ** 2))),
    draw: (p) => p.lineTo(2 * R, -4),
  });
  const p = at(-44);
  const spot = k.start('popsicle', {
    x: p.x, z: p.z, faces, speed: 7, end: 75,
    lines: ['Off the lip, onto the top, and off the far side. 14 m.', 'A hand on top, and your whole body around it.', 'Off the neck to either side: half the height.', 'Keep right and stay high. The way around rejoins in The Crisper.'],
  });
  // The numbers on the map show where things really stand.
  Object.assign(spot, { X: Math.round(at(MID).x), Z: Math.round(at(MID).z) });
}

function crisper(k) {
  k.extra({ key: 'crisper', name: 'The Crisper', x: 2545, z: 1100, text: 'A long trough that keeps your speed fresh from Popsicle to Brain Freeze.' });
  k.start('crisper', {
    x: 2598, z: 1202, faces: 322, speed: 11, end: 250,
    lines: ['Stay low and small, and you arrive fast enough for Brain Freeze.', 'The left side is one long bank. Up, pop, and back in.', 'Drawer slide, on the right, is a box of 23 m.'],
  });
}

function freeze(k) {
  const { x, z, faces } = LIP;
  const at = (s, t = 0) => k.from(x, z, faces, s, t);
  const lip = (pen, angle, r) => pen.arc(angle, r).mark('lip').drop(0.2).line(1, -40);
  const back = (angle, r) => r * (Math.sin((angle * Math.PI) / 180) + Math.sin((9.6 * Math.PI) / 180));
  k.ramp({ name: 'Brain Freeze', ...at(1 - back(28, 12), -3), faces, half: 3, made: 'salted', draw: (p) => lip(p, 28, 12) });
  k.ramp({ name: 'Brain Freeze, the small side', ...at(1 - back(14, 9), 7), faces, half: 2.5, made: 'salted', draw: (p) => lip(p, 14, 9) });
  k.clear({ path: [[2420, 952], [2340, 906], [2270, 866], [2222, 812], [2212, 760]], half: 22 });
  const p = at(-76);
  const spot = k.start('brainfreeze', {
    x: p.x, z: p.z, faces, speed: 13.5, end: 95,
    lines: ['Left kicker, straight on, no brakes. 34 m out and 14 down.', 'The right one is the small side, 12 m out.', 'Around it on the left the snow goes down without a gap.'],
  });
  Object.assign(spot, { X: x, Z: z });
}
