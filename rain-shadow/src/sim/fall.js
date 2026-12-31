// "When you crash, you should know exactly why." (p.2) One line, in plain words, always
// something you can do differently next time.

import * as W from './world.js';

const ms = (seconds) => Math.round((Math.abs(seconds) * 1000) / 10) * 10;
const deg = (d) => Math.round(Math.abs(d) / 5) * 5;

function popped(a) {
  if (Number.isNaN(a.popError)) return '';
  if (a.popError > 0.055) return `Popped ${ms(a.popError)} ms late`;
  if (a.popError < -0.055) return `Popped ${ms(a.popError)} ms early`;
  return '';
}

/** Two halves of a sentence, or whichever half there is. */
function because(cause, effect) {
  if (!cause) return `${effect.charAt(0).toUpperCase()}${effect.slice(1)}.`;
  return `${cause}, ${effect}.`;
}

export function whyYouFell(kind, s, a, m, takes) {
  const pour = !W.isSand(s.p.x);
  switch (kind) {
    case 'heading': {
      const how = m.short > 0 ? `${deg(m.heading)} degrees short` : m.short < 0 ? `${deg(m.heading)} degrees too far` : `${deg(m.heading)} degrees sideways`;
      if (m.short < 0 && s.tuck > 0.5) return because('', `stayed small too long, landed ${how}`);
      return because(popped(a), `landed ${how}`);
    }
    case 'tilt': {
      const flipping = Math.abs(a.dips) > 60;
      if (flipping && m.tilt > 100) return because(popped(a), 'still upside down');
      if (flipping && m.short > 0) return because(popped(a), s.tuck < 0.4 ? `opened up too soon, ${deg(m.tilt)} degrees short` : `ran out of air, ${deg(m.tilt)} degrees short`);
      if (flipping && m.short < 0) return because('', s.tuck > 0.5 ? `stayed small too long, ${deg(m.tilt)} degrees too far` : `went round ${deg(m.tilt)} degrees too far`);
      if (Math.abs(m.pitch) >= Math.abs(m.roll)) return because(popped(a), m.pitch > 0 ? 'landed over your tips' : 'landed in the back seat');
      return because(popped(a), 'landed on your side');
    }
    case 'drop': {
      const drop = m.drop.toFixed(1);
      if (pour && s.p.x > W.POUR.landingX && s.p.x < W.POUR.lipX) {
        return because(popped(a), `came up short at ${Math.round(a.lipSpeed * 3.6)} km/h, a ${drop} m drop onto the flat`);
      }
      if (pour && s.p.x < W.POUR.lipX - 44) return `Too fast. ${Math.round(a.lipSpeed * 3.6)} km/h flew you past the landing.`;
      if (s.tuck > 0.85) return `Landed curled up, with nothing left in the knees for a ${drop} m drop.`;
      return `A ${drop} m drop. Your legs had ${takes.toFixed(1)} in them.`;
    }
    case 'tree':
      return `Tree, at ${Math.round(s.speed * 3.6)} km/h.`;
    case 'wall':
      return 'Skied into the side of the jump.';
    case 'tips':
      return s.sand && s.weight < 0.3 ? 'Caught a tip where the sand goes flat. Weight back.' : 'Buried the tips.';
    case 'splits':
      return 'Did the splits.';
    case 'bail':
      return 'Bailed.';
    default:
      return 'Lost it.';
  }
}
