// The points while you ski, on the left and under the line with the name of the trick. From top to bottom:
//
//   Stomped 1,900 × 6    the last thing you did, what it brought, and what everything in this combination is multiplied with
//   74,400 ×3            what is running, before flow. At 50,000 you are in flow, and beside it stands what flow makes of it
//   ------               its clock, which gets shorter. And under it a line that fills up until you are on the next level
//   Flow |||             only in flow: a stroke for every level, and a line that says how much of it is left
//   248,000              yours
//   Best here 310,000    the best combination that anybody made at this place on this computer
//
// Every level has its color (style.css): gray, blue, orange, and at the top all of them. Everything is made once and written
// only when it changes. A combination that is yours shoots up to what flow makes of it, and one that is lost falls apart
// letter by letter.

import { MOST } from './best.js';

const LETTERS = 12; // room for "+99,999,999" and a bit
const STEP = 0.07; // seconds between two notes of the counting (audio/points.js). The number jumps with them
const STAYS = 1.6; // seconds that the last thing you did can be read
const GONE = 1.1; // seconds that a lost combination takes to fall
const LOW = 0.3; // of the clock: now it is time to do something
const LEVELS = 4;

/** 1234567 as 1,234,567. */
export const nice = (n) => String(Math.min(MOST, Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ',');

/** How the landing of a jump was, in front of its points. Steel and links are told by their own names. */
const HOW = { stomped: 'Stomped', clean: 'Clean', 'hand drag': 'Hand down', sketchy: 'Sketchy' };

export function makePoints(root, { best = null } = {}) {
  const make = (tag, name, to = root) => to.appendChild(Object.assign(document.createElement(tag), { className: name }));
  const did = make('p', 'did');
  const what = make('span', '', did);
  const by = make('b', 'by', did);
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
  make('span', '', flowing).textContent = 'Flow';
  for (let i = 1; i <= LEVELS; i++) make('b', `l${i}`, flowing);
  const rest = make('i', 'rest', flowing);
  const total = make('p', 'total');
  const top = make('p', 'top');

  const shown = { did: '', by: '', run: '', total: '', top: '', clock: -1, fill: -1, rest: -1 };
  const was = { raw: -1, by: 1, flow: 1, level: 0, total: -1 }; // the numbers behind them, so that nothing is spelled out twice
  let place = '';
  let didLeft = 0;
  let stays = 0; // seconds that a banked or a lost one can still be seen
  let from = 0;
  let to = 0;
  let notes = 0; // of the counting that goes on right now
  let gone = 0;
  let sum = 0; // the total as it is written
  let raw = 0; // what was banked, before flow...
  let worth = 0; // ...and after it

  function write(key, el, text) {
    if (shown[key] === text) return;
    shown[key] = text;
    el.textContent = text;
  }
  function spell(text) {
    if (shown.run === text) return;
    shown.run = text;
    was.raw = -1;
    for (let i = 0; i < LETTERS; i++) letters[i].textContent = text[i] ?? '';
  }
  function bump(el, name) {
    el.classList.remove(name);
    void el.offsetWidth; // so that the same movement can begin again
    el.classList.add(name);
  }
  function line(key, el, part) {
    const now = Math.round(part * 500) / 500;
    if (shown[key] === now) return;
    shown[key] = now;
    el.style.transform = `scaleX(${now})`;
  }
  /** What flow makes of it. */
  function multiply(many) {
    if (was.flow === many) return;
    was.flow = many;
    times.textContent = many > 1 ? `×${many}` : '';
  }
  /** The color of everything. */
  function paint(level) {
    if (was.level === level) return;
    was.level = level;
    root.dataset.level = level;
    root.classList.toggle('flow', level > 0);
  }
  function forget() {
    write('did', what, '');
    write('by', by, '');
  }

  /** What is yours on its way up to what flow makes of it, `k` of the way. It starts slowly and shoots. */
  const climbs = (k) => spell(`+${nice(k >= 1 ? worth : raw * (worth / raw) ** k)}`);

  return {
    /** From play.count. `seconds` is how long the sound of counting takes. */
    tell(type, item, score, seconds = 0) {
      if (type === 'scored') {
        const name = item.kind === 'air' || item.kind === 'wall' ? HOW[item.grade] ?? '' : item.name;
        write('did', what, `${name} ${nice(item.base)}`.trim());
        write('by', by, score.combo.times > 1 ? ` × ${score.combo.times}` : '');
        didLeft = STAYS;
        bump(did, 'new');
        if (score.combo.times > was.by) bump(by, 'up');
        was.by = score.combo.times;
      } else if (type === 'flow') {
        paint(item);
        multiply(score.flow.times);
        bump(times, 'up');
      } else if (type === 'bank') {
        from = sum;
        to = score.total;
        notes = Math.max(1, Math.round((seconds - 0.1) / STEP));
        gone = 0;
        stays = notes * STEP + 1;
        raw = Math.max(1, item.raw);
        worth = item.points;
        climbs(0);
        multiply(1);
        was.by = 1;
        root.classList.add('yours');
        const record = best?.try(place, item.points) ?? false;
        if (record) write('top', top, `Best here ${nice(item.points)}`);
        root.classList.toggle('record', record);
      } else if (type === 'lost') {
        stays = GONE;
        forget();
        was.by = 1;
        root.classList.remove('yours');
        bump(root, 'lost');
      }
    },

    /** Nothing of it is over there any more: you left, or a speed test begins. */
    clear() {
      stays = didLeft = from = to = sum = 0;
      forget();
      spell('');
      multiply(1);
      write('total', total, '');
      was.by = 1;
      was.total = -1;
      line('clock', clock, 0);
      line('fill', fill, 0);
      paint(0);
      root.classList.remove('lost', 'yours', 'record');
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
      if (didLeft > 0 && (didLeft -= dt) <= 0) forget();
      if (score.total < to) sum = from = to = score.total; // a new run
      if (sum !== to) {
        gone += dt;
        const step = Math.min(notes, 1 + Math.floor(gone / STEP));
        sum = step >= notes ? to : Math.round(from + ((to - from) * step) / notes);
        if (!combo.on && stays > 0 && worth > raw) climbs(step / notes);
      }
      if (combo.on) {
        if (stays > 0) {
          stays = 0;
          root.classList.remove('lost', 'yours');
        }
        if (combo.raw !== was.raw) {
          spell(nice(combo.raw));
          was.raw = combo.raw;
        }
        multiply(flow.times);
      } else if (stays > 0 && (stays -= dt) <= 0) {
        root.classList.remove('lost', 'yours', 'record');
        spell('');
        multiply(1);
      }
      if (sum !== was.total) {
        write('total', total, sum > 0 ? nice(sum) : '');
        was.total = sum;
      }
      const left = combo.on ? combo.left : 0;
      line('clock', clock, left);
      clock.classList.toggle('low', left < LOW);
      line('fill', fill, combo.on && flow.next > 0 ? Math.min(1, combo.raw / flow.next) : 0);
      line('rest', rest, flow.left);
      if (stays <= 0) paint(flow.level); // what is yours or lost keeps the color it had
      else if (flow.level > was.level) paint(flow.level);
    },
  };
}
