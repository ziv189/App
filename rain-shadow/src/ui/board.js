// What the big board at the finish says. This only finds the words. Whoever draws the board asks for them:
//
//   play.board.read()       { title, big, rows: [{ left, right, you }], turn }, always the same object
//
// `turn` is one higher whenever something else is written there, so nothing has to be drawn twice. Ask as often as you
// like: it looks for something new five times a second at most, and while nothing happens it makes nothing new.
//
// Most of the time these are your points. During a competition it is the run, the marks and the five judges, and when it is
// over the table of eight, for a minute.

import { nice } from './points.js';
import { mark, nth, tableOf } from './runs.js';

export const ROWS = 8;
const running = (points, times) => (times > 1 ? `${nice(points)} ×${times}` : nice(points));
const WAIT = 200; // ms
const STAYS = 60000;

export function makeBoard(score, event, { name = 'The Bake-Off', now = () => performance.now() } = {}) {
  const board = { title: name, big: '', rows: Array.from({ length: ROWS }, () => ({ left: '', right: '', you: false })), turn: 0 };
  let looked = -Infinity;
  let endedAt = -Infinity;
  let was = '';

  function put(key, title, big, rows) {
    was = key;
    board.title = title;
    board.big = big;
    for (let i = 0; i < ROWS; i++) {
      const r = rows[i];
      board.rows[i].left = r?.[0] ?? '';
      board.rows[i].right = r?.[1] ?? '';
      board.rows[i].you = r?.[2] ?? false;
    }
    board.turn++;
  }

  return {
    /** From event.on. */
    tell(type) {
      if (type === 'end' && event.last.marks[0] !== null) endedAt = now();
      else if (type === 'start') endedAt = -Infinity;
      looked = -Infinity;
    },
    read() {
      const t = now();
      if (t - looked < WAIT) return board;
      looked = t;
      const e = event.now;
      // What is running is written as on the screen: before flow, and beside it what flow makes of it.
      const points = Math.round(score.combo.on ? score.combo.raw : 0);
      const times = points > 0 ? score.flow.times : 1;
      if (e) {
        const key = `${e.key} ${e.run} ${e.going} ${e.marks} ${e.going ? points : ''} ${times}`;
        if (key === was) return board;
        const done = e.marks[e.run - 1] !== null && e.marks[e.run - 1] !== undefined;
        const rows = e.marks.map((m, i) => [`Run ${i + 1}`, mark(m), i === e.run - 1]);
        if (done) rows.push(['The judges', e.parts.judges.join('  '), false]);
        if (e.marks[0] !== null) rows.push(['Best', `${mark(e.best)}, ${nth(e.place)}`, false]);
        put(key, `${e.name}, run ${e.run} of 3`, e.going ? running(points, times) : done ? mark(e.marks[e.run - 1]) : 'The judges think', rows);
      } else if (t - endedAt < STAYS) {
        const { last } = event;
        const key = `end ${last.key} ${endedAt}`;
        if (key !== was) put(key, last.name, last.place === 1 ? 'You won it' : `${nth(last.place)} of eight`, tableOf(last).map((r) => [`${r.place}  ${r.name}`, mark(r.best), r.you]));
      } else {
        const key = `free ${points} ${times} ${score.total} ${score.best}`;
        if (key !== was) put(key, name, running(points || score.total, times), [['Your best combination', nice(score.best), false]]);
      }
      return board;
    },
  };
}
