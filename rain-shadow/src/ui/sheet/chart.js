// One drawing with everything you can go to on it, as dots. One of them always has the focus. A mouse, the keys, a stick
// and a number typed in all do the same: they move the focus. There are two of these on the paper (sheet.js): the park from
// close up, and the whole mountain.
//
// What goes where is worked out in arrange.js.

import { gx, gz, mapX, mapZ } from '../../sim/land/map.js';
import { isSand, PLACES } from '../../sim/world.js';
import { ARROWS, makeWeb, next } from './ways.js';

const ICONS = {
  stove: '<svg viewBox="0 0 20 24"><path d="M10.4 1.2C11 6 16.8 8.6 16.8 15.4A6.7 6.7 0 0 1 3.3 15.4C3.3 11.9 5.4 10.2 6.1 7.4C7.6 8.4 8.2 9.8 8.2 11.2C10.2 8.8 11.2 5.2 10.4 1.2Z"/></svg>',
  sail: '<svg viewBox="0 0 22 24"><path class="pole" d="M4.6 23.4V1.4"/><path d="M5.4 2.2C10 4.4 15 7.2 20.4 9.2C14.6 10.8 10 13.2 5.4 16Z"/></svg>',
  extra: '<svg viewBox="0 0 24 24"><path d="M12.3 1.8L14.9 9L22.6 9.3L16.4 14L18.7 21.5L12.2 17L5.4 21.3L7.8 13.8L1.6 9.1L9.4 9Z"/></svg>',
};
const REACH = 15; // pixels around a dot where the pointer already means it
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const svg = (tag, more) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const a in more) e.setAttribute(a, more[a]);
  return e;
};
const paint = document.createElement('canvas').getContext('2d');
/** How much room a word takes up in Odile's hand, from where it begins. */
function measure(text, size) {
  paint.font = `${size}px Odile, cursive`;
  const m = paint.measureText(text);
  return { w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, left: m.actualBoundingBoxLeft, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent };
}

/**
 * `sheet` is the element it lives in, `view` what is on it: { places, order, arrange(places, wide, measure), draw(canvas, plan) },
 * where `order` are the names of the groups that the places are in (`region` of each). `go(key)` is called with a place
 * somebody picked, `skier()` is the one on the mountain, `seen(place)` hears where the focus is, `picked(group)` about a
 * click on one of the big names.
 */
export function makeChart({ sheet, view, go, skier, seen, picked }) {
  const canvas = sheet.querySelector('.ink');
  const words = sheet.querySelector('.words');
  const [ring, arrow] = sheet.querySelector('.ring').children;
  const { order } = view;
  const fonts = Promise.all([document.fonts.load('20px Odile'), document.fonts.load('600 20px Overpass')]).catch(() => {});
  const { places } = view;
  const big = Object.fromEntries(order.map((r) => [r, svg('text', { class: 'title' })]));
  const you = svg('text', { class: 'name you on' });
  let at = places.find((p) => p.key === 'pour') ?? places[0];
  let region = '';
  let made = ''; // the size it was last made for
  let plan = null; // where everything is, from arrange.js
  let web = null; // and where the arrows lead
  let me = null; // and the word "you"
  const laid = new Set(); // regions whose names have found their places
  let last = null; // the last step: { from, to, dx, dy }

  words.append(...order.map((r) => big[r]));
  for (const p of places) {
    p.sand = isSand(gx(p.X), gz(p.Z));
    const side = p.sand ? ' sand' : '';
    p.line = svg('g', { class: `leader${side}` });
    p.line.append(svg('path'), svg('path')); // the lower one keeps the drawing away from it
    p.word = svg('text', { class: `name ${p.kind}${side}` });
    words.append(p.line, p.word);
    p.dot = document.createElement('button');
    p.dot.type = 'button';
    p.dot.className = `dot ${p.kind} ${p.what}${side}${p.level ? ` ${p.level}` : ''}${p.secret ? ' secret' : ''}`;
    p.dot.dataset.place = p.key;
    p.dot.tabIndex = -1;
    p.dot.innerHTML = view.plain && p.kind !== 'stop' && !p.secret ? '' : p.number || ICONS[p.what] || '';
    p.dot.setAttribute('aria-label', `${p.number ? `${p.number} ` : ''}${p.name}${p.kind === 'lift' ? ', lift' : ''}`);
    sheet.append(p.dot);
  }
  words.append(you);

  // ----------------------------------------------------------------------------- once for every size of window

  /** Lays everything out and draws it, unless that has been done for this size already. */
  async function prepare() {
    await fonts;
    const wide = sheet.clientWidth;
    const sharp = Math.min(2, devicePixelRatio || 1);
    if (!wide || made === `${wide} ${sharp}`) return;
    made = `${wide} ${sharp}`;
    plan = view.arrange(places, wide, measure);
    web = makeWeb(places);
    sheet.classList.toggle('small', wide < 700); // nobody can read the small print any more
    sheet.style.setProperty('--r', `${plan.r.toFixed(2)}px`);
    sheet.style.setProperty('--name', `${plan.size.toFixed(1)}px`);
    sheet.style.setProperty('--bold', plan.bold.toFixed(3));
    for (const p of places) {
      p.dot.style.left = `${p.x.toFixed(1)}px`;
      p.dot.style.top = `${p.y.toFixed(1)}px`;
    }
    for (const t of plan.titles) {
      big[t.region].setAttribute('transform', `translate(${t.x.toFixed(1)} ${t.y.toFixed(1)}) rotate(${t.turn})`);
      big[t.region].setAttribute('text-anchor', t.left ? 'start' : 'middle');
      big[t.region].replaceChildren(...t.rows.map((r) => row(r.text, 0, r.lower, r.size, r.plain ? 'plain' : '')));
    }
    plan.always.forEach(write);
    view.draw(canvas, { wide, sharp, letters: plan.letters, corner: plan.corner });
    region = '';
    pointOut();
    look(at);
  }

  function row(text, x, y, size, look) {
    const e = svg('tspan', { x: x.toFixed(1), y: y.toFixed(1), ...(size && { 'font-size': size.toFixed(1) }), ...(look && { class: look }) });
    e.textContent = text;
    return e;
  }

  function write({ p, box, rows, leader }) {
    p.box = box;
    p.word.replaceChildren(...rows.map((r) => row(r.text, r.x, r.y)));
    for (const path of p.line.children) path.setAttribute('d', leader ? `M${leader.map((v) => v.toFixed(1)).join(' ')}` : '');
  }

  /** "You draw on it" (p.71): a note to yourself with an arrow, where you stand right now. */
  function pointOut() {
    const s = skier();
    laid.clear();
    me = null;
    arrow.setAttribute('d', '');
    you.replaceChildren();
    if (!s || !plan || !plan.has(mapX(s.p.x), mapZ(s.p.z))) return;
    me = plan.point(mapX(s.p.x), mapZ(s.p.z));
    you.replaceChildren(...me.rows.map((r) => row(r.text, r.x, r.y)));
    const [ax, ay, bx, by] = me.leader;
    const turn = Math.atan2(by - ay, bx - ax);
    const barb = (off) => `${(ax + Math.cos(turn + off) * 7 * plan.bold).toFixed(1)} ${(ay + Math.sin(turn + off) * 7 * plan.bold).toFixed(1)}`;
    arrow.setAttribute('d', `M${bx.toFixed(1)} ${by.toFixed(1)}L${ax.toFixed(1)} ${ay.toFixed(1)}M${barb(-0.5)}L${ax.toFixed(1)} ${ay.toFixed(1)}L${barb(0.5)}`);
  }

  // ------------------------------------------------------------------------------------------- the focus

  /** This one now: circled, written out in the margin, and the names of its region around it. */
  function look(p) {
    at.dot.classList.remove('at');
    at.word.classList.remove('at');
    at.dot.tabIndex = -1;
    at = p;
    p.dot.classList.add('at');
    p.word.classList.add('at');
    p.dot.tabIndex = 0;
    if (!plan) return; // it isn't drawn yet, and asks again when it is
    if (region !== p.region || !laid.has(region)) {
      region = p.region;
      if (!laid.has(region)) plan.names(region, me).forEach(write);
      laid.add(region);
      for (const q of places) {
        const here = q.region === region;
        q.dot.classList.toggle('here', here);
        q.word.classList.toggle('on', here || q.always);
        q.line.classList.toggle('on', here || q.always);
      }
      for (const r of order) big[r].classList.toggle('here', r === region);
    }
    circle(p);
    seen(p);
  }

  function focus(p) {
    if (!p) return;
    if (document.activeElement === p.dot) look(p);
    else p.dot.focus({ preventScroll: true }); // and that looks
  }
  const enter = (key) => focus(places.find((p) => p.region === key && p.main) ?? places.find((p) => p.region === key));

  sheet.addEventListener('focusin', (e) => {
    const p = places.find((q) => q.dot === e.target);
    if (p) look(p);
  });

  /** Around the dot, once and a bit, as somebody does who has made up their mind. */
  function circle(p) {
    const r = p.r + 6.5 * plan.bold;
    let d = '';
    for (let i = 0; i <= 34; i++) {
      const a = -2.5 + i * 0.226;
      const far = r * (1 + 0.05 * Math.sin(a * 2 + 1)) + i * 0.07 * plan.bold;
      d += `${i ? 'L' : 'M'}${(p.x + Math.cos(a) * far * 1.06).toFixed(1)} ${(p.y + Math.sin(a) * far).toFixed(1)}`;
    }
    ring.setAttribute('d', d);
    ring.classList.toggle('sand', p.sand);
    if (!calm.matches) ring.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 190, easing: 'ease-out' });
  }

  // ------------------------------------------------------------------------------------------- the mouse

  const inside = (b, x, y, by = 0) => b && x > b[0] - by && x < b[2] + by && y > b[1] - by && y < b[3] + by;

  /** What the pointer means: the nearest dot within reach, a name, or the name of a whole region. */
  function under(e) {
    const r = sheet.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    let best = null;
    let least = REACH;
    for (const p of places) {
      const far = Math.hypot(p.x - x, p.y - y) - p.r;
      if (far < least) {
        least = far;
        best = p;
      }
    }
    if (least > 0) best = places.find((p) => (p.always || p.region === region) && inside(p.box, x, y, 2)) ?? best;
    return best ?? plan?.titles.find((t) => inside(t.box, x, y))?.region ?? null;
  }

  let wasX = -1;
  let wasY = -1;
  sheet.addEventListener('pointermove', (e) => {
    if (e.clientX === wasX && e.clientY === wasY) return; // the page moved, not the mouse
    wasX = e.clientX;
    wasY = e.clientY;
    const p = under(e);
    sheet.style.cursor = p ? 'pointer' : '';
    if (p?.dot && p !== at) focus(p);
  });
  sheet.addEventListener('mousedown', (e) => e.preventDefault()); // a click beside everything takes the focus from nobody
  sheet.addEventListener('click', (e) => {
    const p = e.detail ? under(e) : places.find((q) => q.dot === e.target);
    if (typeof p === 'string') picked(p) || enter(p);
    else if (p) {
      focus(p);
      if (PLACES[p.key]) go(p.key);
    }
  });

  let waiting = 0;
  addEventListener('resize', () => {
    clearTimeout(waiting);
    waiting = setTimeout(() => document.body.dataset.screen === 'map' && sheet.clientWidth && prepare(), 120);
  });

  return {
    prepare,
    /** Is this place on it? */
    has: (key) => places.some((p) => p.key === key),
    get group() {
      return at.region;
    },
    /** Starts at this place, or where it was last. */
    async open(key) {
      focus(places.find((p) => p.key === key) ?? at);
      last = null;
      if (plan) {
        pointOut();
        look(at);
      }
      await prepare();
    },
    back: () => focus(at),
    enter,

    /** To the next place in this direction, y pointing down. False if there is none. */
    move(dx, dy) {
      if (!plan) return false;
      const l = Math.hypot(dx, dy);
      const arrow = ARROWS.findIndex(([x, y]) => x === dx && y === dy);
      // Straight back leads to where you came from. A stick may point anywhere, an arrow only four ways.
      const back = last?.to === at && dx * last.dx + dy * last.dy < -0.9 * l;
      const p = back ? last.from : arrow >= 0 ? web.get(at)[arrow] : next(places, at, dx, dy);
      if (!p) return false;
      last = { from: at, to: p, dx: dx / l, dy: dy / l };
      focus(p);
      return true;
    },

    /** Could this digit be the first of two? */
    begins: (digit) => places.some((p) => p.number > 9 && String(p.number)[0] === digit),

    /** The place with this number has the focus now. False if it isn't here. */
    number(n) {
      const p = places.find((q) => q.number && q.number === Number(n));
      focus(p);
      return Boolean(p);
    },
  };
}
