// The competitions, as they are told on the screen: one line at the start, the mark after each run, and a table of eight at
// the end. What goes on, and who else is there, is known by src/sim/event.js.

const STAYS = 11; // seconds that the table can be read
const AGAIN = 4; // seconds after the first mark
const STILL = 5; // seconds into the next run that it stays: whoever falls in the last one is at the gate again before reading it

const ENDS = ['th', 'st', 'nd', 'rd'];
/** 1 as 1st. */
export const nth = (n) => `${n}${(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 'th' : ENDS[n % 10]}`;
export const mark = (n) => (n === null || n === undefined ? '–' : n >= 1000 ? String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',') : n.toFixed(1));

/** All eight, the best one first: [{ name, best, you, place }]. */
export function tableOf({ best, place, others }) {
  const rows = others.map((o) => ({ name: o.name, best: o.best, you: false })).sort((a, b) => b.best - a.best);
  rows.splice(place - 1, 0, { name: 'You', best, you: true });
  return rows.map((r, i) => ({ ...r, place: i + 1 }));
}
const lastMark = (now) => now.marks.filter((m) => m !== null).at(-1);

/**
 * `say(text, seconds)` is the one line on the left. `back(key)` says with which words somebody gets to the gate of this
 * competition again, or '' if their marker stands somewhere else.
 */
export function makeRuns({ root, say, back = () => '' }) {
  let left = 0;
  let again = 0; // seconds until somebody who has done one run is told how to get to the next
  let key = '';

  function clear() {
    left = again = 0;
    root.hidden = true;
    delete document.body.dataset.table;
  }

  function write(now) {
    root.replaceChildren(...tableOf(now).map((r) => {
      const tr = document.createElement('tr');
      if (r.you) tr.className = 'you';
      for (const text of [r.place, r.name, mark(r.best)]) tr.append(Object.assign(document.createElement('td'), { textContent: text }));
      return tr;
    }));
    root.hidden = false;
    document.body.dataset.table = ''; // the points make room
    left = STAYS;
  }

  return {
    tell(type, now) {
      if (type === 'start') {
        if (left > STAYS - STILL) left = STILL;
        else clear();
        again = 0;
        say(`${now.name}, run ${now.run} of 3`, 2.4);
      } else if (type === 'mark') {
        say(`${mark(lastMark(now))}, ${nth(now.place)}`, 3.2);
        again = now.run === 1 ? AGAIN : 0;
        key = now.key;
      } else if (type === 'end' && now.marks[0] !== null) { // whoever leaves before the first mark has not been there
        write(now);
        say(now.place === 1 ? 'You won it' : `${nth(now.place)} of eight`, 3.2);
      }
    },
    update(dt) {
      if (again > 0 && (again -= dt) <= 0) say(back(key), 3.2);
      if (left > 0 && (left -= dt) <= 0) clear();
    },
    clear,
  };
}
