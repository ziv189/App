// The points while you ski, on the left and under the line with the name of the trick. From top to bottom:
//
//   Stomped 1,900        the last thing you did and what it brought
//   12,400 × 6           what is running, and what all of it is multiplied with
//   ------               its clock, which gets shorter. And under it a blue line that fills up until you are in flow
//   Flow                 only in flow: three times the points, and how much of it is left
//   248,000              yours
//   Best here 310,000    the best combination that anybody made at this place on this computer
//
// Everything is made once and written only when it changes. A combination that is lost falls apart letter by letter.

import { MOST } from './best.js';

const LETTERS = 24; // room for "+9,999,999 × 99" and a bit
const STEP = 0.07; // seconds between two notes of the counting (audio/points.js). The number jumps with them
const STAYS = 1.6; // seconds that the last thing you did can be read
const GONE = 1.1; // seconds that a lost combination takes to fall
const LOW = 0.3; // of the clock: now it is time to do something

/** 1234567 as 1,234,567. */
export const nice = (n) => String(Math.min(MOST, Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ',');

/** How the landing of a jump was, in front of its points. Steel and links are told by their own names. */
const HOW = { stomped: 'Stomped', clean: 'Clean', 'hand drag': 'Hand down', sketchy: 'Sketchy' };

export function makePoints(root, { best = null } = {}) {
  const make = (tag, name, to = root) => to.appendChild(Object.assign(document.createElement(tag), { className: name }));
  const did = make('p', 'did');
  const run = make('p', 'run');
  const letters = Array.from({ length: LETTERS }, (_, i) => {
    const b = make('b', '', run);
    // How each of them falls: to one side or the other, a little later than its neighbor.
    b.style.setProperty('--n', i);
    b.style.setProperty('--turn', `${(i * 47) % 61 - 30}deg`);
    b.style.setProperty('--down', `${1.1 + ((i * 29) % 17) / 14}em`);
    return b;
  });
  const times = make('b', 'times', run);
  const clock = make('i', 'clock');
  const fill = make('i', 'fill');
  const flowing = make('p', 'flowing');
  flowing.textContent = 'Flow';
  const total = make('p', 'total');
  const top = make('p', 'top');

  const shown = { did: '', run: '', times: '', total: '', top: '', clock: -1, fill: -1 };
  const was = { sum: -1, by: -1, total: -1 }; // the numbers behind them, so that nothing is spelled out twice
  let place = '';
  let didLeft = 0;
  let stays = 0; // seconds that a banked or a lost one can still be seen
  let from = 0;
  let to = 0;
  let notes = 0; // of the counting that goes on right now
  let gone = 0;
  let sum = 0; // the total as it is written

  function write(what, el, text) {
    if (shown[what] === text) return;
    shown[what] = text;
    el.textContent = text;
  }
  function spell(text) {
    if (shown.run === text) return;
    shown.run = text;
    was.sum = -1;
    for (let i = 0; i < LETTERS; i++) letters[i].textContent = text[i] ?? '';
  }
  function bump(el, name) {
    el.classList.remove(name);
    void el.offsetWidth; // so that the same movement can begin again
    el.classList.add(name);
  }
  function line(what, el, part) {
    const now = Math.round(part * 500) / 500;
    if (shown[what] === now) return;
    shown[what] = now;
    el.style.transform = `scaleX(${now})`;
  }

  return {
    /** From play.count. `seconds` is how long the sound of counting takes. */
    tell(type, item, score, seconds = 0) {
      if (type === 'scored') {
        const name = item.kind === 'air' || item.kind === 'wall' ? HOW[item.grade] ?? '' : item.name;
        write('did', did, `${name} ${nice(item.base)}`.trim());
        didLeft = STAYS;
        bump(did, 'new');
      } else if (type === 'bank') {
        from = sum;
        to = score.total;
        notes = Math.max(1, Math.round((seconds - 0.1) / STEP));
        gone = 0;
        stays = notes * STEP + 1;
        spell(`+${nice(item.points)}`);
        write('times', times, '');
        root.classList.add('yours');
        const record = best?.try(place, item.points) ?? false;
        if (record) write('top', top, `Best here ${nice(item.points)}`);
        root.classList.toggle('record', record);
      } else if (type === 'lost') {
        stays = GONE;
        write('did', did, '');
        root.classList.remove('yours', 'flow');
        bump(root, 'lost');
      }
    },

    /** Nothing of it is over there any more: you left, or a speed test begins. */
    clear() {
      stays = didLeft = from = to = sum = 0;
      write('did', did, '');
      spell('');
      write('times', times, '');
      write('total', total, '');
      was.by = was.total = -1;
      line('clock', clock, 0);
      line('fill', fill, 0);
      root.classList.remove('lost', 'yours', 'record', 'flow');
    },

    /** Where you are: which best result is shown. Not in the middle of a combination. */
    at(name) {
      if (name === place) return;
      place = name;
      root.classList.remove('record');
      const most = best?.of(place) ?? 0;
      write('top', top, most > 0 ? `Best here ${nice(most)}` : '');
    },

    update(dt, score) {
      const { combo, flow } = score;
      if (didLeft > 0 && (didLeft -= dt) <= 0) write('did', did, '');
      if (score.total < to) sum = from = to = score.total; // a new run
      if (sum !== to) {
        gone += dt;
        const step = Math.min(notes, 1 + Math.floor(gone / STEP));
        sum = step >= notes ? to : Math.round(from + ((to - from) * step) / notes);
      }
      if (combo.on) {
        if (stays > 0) {
          stays = 0;
          root.classList.remove('lost', 'yours');
        }
        if (combo.sum !== was.sum) {
          spell(nice(combo.sum));
          was.sum = combo.sum;
        }
        const by = combo.times * flow.times;
        if (by !== was.by) {
          write('times', times, by > 1 ? `×${by}` : '');
          if (by > was.by && by > 1) bump(times, 'up');
          was.by = by;
        }
      } else if (stays > 0 && (stays -= dt) <= 0) {
        root.classList.remove('lost', 'yours', 'record');
        spell('');
        write('times', times, '');
      }
      if (!combo.on) was.by = -1;
      if (sum !== was.total) {
        write('total', total, sum > 0 ? nice(sum) : '');
        was.total = sum;
      }
      const left = combo.on ? combo.left : 0;
      line('clock', clock, left);
      clock.classList.toggle('low', left < LOW);
      line('fill', fill, flow.on ? flow.left : combo.on ? Math.min(1, (combo.sum * combo.times) / flow.due) : 0);
      root.classList.toggle('flow', flow.on);
    },
  };
}
