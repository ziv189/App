// What a slide is called, in the words skiers use (p.54 and p.58): "Right 270 on, front swap, pretzel 270 off". The words
// are collected on the way and said once, when you are back on the snow.

import { nameTrick } from './tricks.js';

const quarters = (degrees) => Math.round(Math.abs(degrees) / 90) * 90;
const small = (line) => line.charAt(0).toLowerCase() + line.slice(1);
const hand = (degrees) => (degrees > 0 ? 'left' : 'right');

function say(o, word) {
  o.said.push(word);
  o.spoke = true;
  o.word = word;
}

/** Skis on a rail, after turning so many degrees since they left the snow or the last rail, left positive. */
export function gotOn(s, o, a, r, turned, flew) {
  const spun = quarters(turned);
  o.word = '';
  if (!o.line) {
    o.line = true;
    o.said.length = 0;
    o.spoke = false;
    o.spun = 0;
    o.back = flew ? a.switched : s.switched;
    if (flew && a.dipsSeen > 0) say(o, `${small(nameTrick(a, s.grabs, s.shape))} on`);
    else if (spun >= 180) say(o, `${o.back ? 'switch ' : ''}${hand(turned)} ${spun}${held(s)} on`);
  } else if (flew && a.dipsSeen > 0) {
    // Over, and down on steel again: on the same one, or on the one behind it.
    if (!o.spoke) say(o, plain(o));
    say(o, `${small(nameTrick(a, s.grabs, s.shape))} ${r === o.last ? 'back on' : 'to the next'}`);
  } else if (r === o.last && spun === 180) swapped(o, Math.sign(turned), o.from);
  else {
    if (!o.spoke) say(o, plain(o));
    say(o, `${spun >= 180 ? `${spun} ` : ''}${r === o.last ? 'hop' : 'gap'}`);
    o.spoke = r === o.last;
  }
  if (spun >= 180) o.spun = Math.sign(turned);
  if (o.tap !== 0) say(o, o.tap > 0 ? 'tip tap' : 'tail tap');
}

/** Half a turn on the rail. Your chest goes round the front, or your back does. Answers what it is called. */
export function swapped(o, dir, from = o.turn) {
  const across = Math.abs(Math.sin(from)) > 0.5;
  const word = !across ? `${hand(dir)} 180 on it` : Math.sin(from) * dir < 0 ? 'front swap' : 'back swap';
  say(o, word);
  o.spun = dir;
  return word;
}

/** On it, and nothing else. Off it again at once and you have only tapped it. */
const plain = (o) => (o.lasted < 0.3 ? 'tap' : 'slide');

const held = (s) => (s.grabs.length ? ` ${s.grabs.join(' to ')}` : '');

/** Back on the snow: all of it, in one line. `a` is the last flight, off the rail. */
export function nameSlide(s, a, switched) {
  const o = s.slide;
  const spun = quarters(a.turns);
  o.word = '';
  if (a.dipsSeen > 0) say(o, `${small(nameTrick(a, s.grabs, s.shape))} off`);
  else if (spun >= 180) {
    // Keep turning the same way, or stop and spin back the way you came, which is a pretzel (p.54).
    const way = o.spun === 0 ? `${hand(a.turns)} ` : Math.sign(a.turns) === o.spun ? '' : 'pretzel ';
    say(o, `${way}${spun}${held(s)} off`);
  } else if (s.grabs.length) say(o, `${s.grabs.join(' to ')} off`);
  else if (switched && !o.back && Math.abs(Math.sin(o.from)) > 0.5) o.said.push(o.spoke ? 'to switch' : `${plain(o)} to switch`);
  else if (!o.spoke) o.said.push(plain(o));
  const line = (o.back && !o.said[0].startsWith('switch') ? 'switch ' : '') + fewer(o.said).join(', ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** Nobody counts more than three swaps on their way down a rail. */
function fewer(said) {
  const swaps = said.filter((word) => word.endsWith('swap')).length;
  if (swaps <= 3) return said;
  const first = said.findIndex((word) => word.endsWith('swap'));
  return said.filter((word, i) => i === first || !word.endsWith('swap')).map((word) => (word.endsWith('swap') ? `${swaps} swaps` : word));
}
