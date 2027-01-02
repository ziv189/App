// The sheet of paper, with two drawings on it: the park from close up, with its seven parts as headings, and the whole
// mountain behind it. The margin says what you are looking at, and one press takes you there. Q and E, or the bumpers, lead
// through the parts of the park first and then through the regions of the mountain.

import { drawMap } from './paper.js';
import { drawPark } from './parkpaper.js';
import { arrange } from './sheet/arrange.js';
import { makeChart } from './sheet/chart.js';
import { gather, ORDER } from './sheet/layout.js';
import { writeNote } from './sheet/note.js';
import { arrangePark, gatherPark, ZONE_ORDER } from './sheet/park.js';
import { ZONES } from './sheet/zones.js';

const $ = (q) => document.querySelector(q);
const SOON = 900; // ms in which a second digit still belongs to the first
/** In which order Q and E go: the snow first. */
const STEPS = [...ZONE_ORDER.map((key) => ['park', key]), ...['front', 'hollis', 'closet', 'cold', 'ridge', 'sock', 'shift', 'dry'].map((key) => ['whole', key])];

/**
 * `go(key)` is called with a place somebody picked, `hands()` says 'keys' or 'pad', `skier()` who is on the mountain.
 * `found(key)` tells whether somebody has found this secret, and `best(key)` the best combination of a part.
 */
export function makeSheet({ go, hands, skier, found, best }) {
  let on = 'park';
  let typed = '';
  let typedAt = 0;
  let stars = ''; // the secrets that are on the sheet of the park

  const seen = (name) => (p) => {
    if (name === on) writeNote(p, hands(), name === 'park' ? ZONES.find((z) => z.key === p.region) : null, best);
  };
  const park = () => {
    const places = gatherPark(found);
    stars = places.filter((p) => p.secret).map((p) => p.key).join();
    return makeChart({ sheet: $('#close'), go, skier, seen: seen('park'), picked: () => false, view: { places, order: ZONE_ORDER, plain: true, arrange: arrangePark, draw: drawPark } });
  };
  const charts = {
    park: park(),
    whole: makeChart({
      sheet: $('#sheet'), go, skier, seen: seen('whole'), view: { places: gather(), order: ORDER, arrange, draw: drawMap },
      picked: (region) => region === 'park' && (show('park'), true),
    }),
  };

  /** One of the two is on top now. */
  function show(name, key = '', group = '') {
    on = name;
    $('#paper').dataset.view = name;
    $('#closer').textContent = name === 'park' ? 'The whole mountain' : 'The park, close up';
    if (group) charts[name].enter(group);
    return charts[name].open(key);
  }

  /** Somebody may have found something since this was drawn. */
  function again() {
    const now = gatherPark(found).filter((p) => p.secret).map((p) => p.key).join();
    if (now === stars) return;
    const sheet = $('#close');
    sheet.replaceWith(sheet.cloneNode(true)); // without what hangs on the old one
    $('#close').querySelectorAll('.dot').forEach((d) => d.remove());
    $('#close .words').replaceChildren();
    charts.park = park();
  }

  return {
    /** Both of them, one after the other: most people who stop want the map next. */
    async prepare() {
      again();
      await charts[on].prepare();
    },
    /** Starts at the place you last went to. */
    open() {
      again();
      const home = skier()?.home;
      show(charts.park.has(home) ? 'park' : charts.whole.has(home) ? 'whole' : on, home);
    },
    other: () => show(on === 'park' ? 'whole' : 'park'),
    /** From the margin back to the map. */
    back: () => charts[on].back(),
    move: (dx, dy) => charts[on].move(dx, dy),

    /** One part or region on, or back. */
    step(by) {
      const at = STEPS.findIndex(([name, key]) => name === on && key === charts[on].group);
      const [name, key] = STEPS[((at < 0 ? (by > 0 ? 6 : 7) : at) + by + STEPS.length) % STEPS.length];
      if (name === on) charts[on].enter(key);
      else show(name, '', key);
    },

    /** A digit. Two of them soon after each other make one number. */
    type(digit) {
      const now = performance.now();
      typed = now - typedAt < SOON ? typed + digit : digit;
      typedAt = now;
      const find = (n) => {
        if (charts[on].number(n)) return true;
        if (n.length === 1 && charts[on].begins(n)) return true; // wait for the second one
        const other = on === 'park' ? 'whole' : 'park';
        if (!charts[other].number(n)) return false;
        show(other);
        return true;
      };
      find(typed) || find((typed = digit));
    },
  };
}

