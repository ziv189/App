// Everything that isn't skiing: the photo with one word, the three words, the paper map with the settings on its back,
// and the report of a speed test. While you ski there is nothing here at all (p.7).

import { makeSheet } from './sheet.js';

const $ = (q) => document.querySelector(q);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// The arrows, and the keys under your left hand, lead around like a stick does. Q and E are the bumpers.
const WAYS = { ArrowRight: [1, 0], KeyD: [1, 0], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowDown: [0, 1], KeyS: [0, 1], ArrowUp: [0, -1], KeyW: [0, -1] };

/**
 * `hands()` is 'keys' or 'pad', `skier()` the one on the mountain, `found(key)` whether a secret has been found, `best(key)`
 * the best combination of a part of the map. All of them are asked when the map opens.
 */
export function makeScreens({ settings, on, hands = () => 'keys', skier = () => null, found = () => false, best = () => 0 }) {
  const sheet = makeSheet({ go: (key) => on.place(key), hands, skier, found, best });
  const ski = $('#ski');
  const line = $('#line');
  const numbers = $('#numbers');
  const veil = $('#veil');
  const paper = $('#paper');
  const back = $('#back');
  const report = $('#report');
  let screen = 'title';
  let lineLeft = 0;
  let veiled = 0;

  ski.addEventListener('click', () => on.ski());
  for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => on[b.dataset.do]?.());
  $('#before').addEventListener('click', () => sheet.step(-1));
  $('#after').addEventListener('click', () => sheet.step(1));
  $('#over').addEventListener('click', () => turn('skiing'));
  $('#closer').addEventListener('click', () => sheet.other());
  $('#tune').addEventListener('click', () => turn('radio'));
  for (const b of document.querySelectorAll('#pages button')) b.addEventListener('click', () => open(b.dataset.page));
  $('#front').addEventListener('click', () => turn());
  $('#test').addEventListener('click', () => on.test());
  $('#whole').addEventListener('click', () => on.whole());
  $('#down').addEventListener('click', () => on.map());
  $('#done').addEventListener('click', () => on.quit());
  $('#copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(report.textContent);
      $('#copy').textContent = 'Copied';
    } catch {
      // Some frames forbid the clipboard. Select it instead, so one key copies it.
      getSelection().selectAllChildren(report);
      $('#copy').textContent = 'Selected, now copy';
    }
  });
  // Copy has the focus, so the keys that move a page have to be told what to move.
  $('#results').addEventListener('keydown', (e) => {
    const page = report.clientHeight * 0.85;
    const by = { ArrowDown: 60, ArrowUp: -60, PageDown: page, PageUp: -page, End: 1e6, Home: -1e6 }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    scroll(by);
  });
  addEventListener('keydown', (e) => {
    if ((screen !== 'pause' && screen !== 'map') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (screen === 'map' && turned() && (e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) leaf(e.code === 'KeyE' ? 1 : -1);
    if (document.activeElement?.tagName === 'INPUT') return; // a switch has keys of its own
    const way = WAYS[e.code];
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    const map = screen === 'map' && paper.dataset.side === 'front';
    if (way) {
      e.preventDefault();
      // A key you are still holding from skiing leads nowhere, but on the map holding one means: further.
      if (!e.repeat || map) steer(...way);
    } else if (map && digit) sheet.type(digit[1]);
    else if (map && (e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) sheet.step(e.code === 'KeyE' ? 1 : -1);
  });
  back.addEventListener('submit', (e) => e.preventDefault());
  back.addEventListener('change', (e) => {
    const { name, type, checked, value } = e.target;
    if (!(name in settings)) return; // files and stations belong to the radio
    on.setting(name, type === 'checkbox' ? checked : type === 'range' ? Number(value) : value);
  });
  back.addEventListener('input', (e) => {
    if (e.target.type === 'range') on.setting(e.target.name, Number(e.target.value)); // you hear it while you pull
  });
  const turned = () => paper.dataset.side === 'back';

  /** One of the three pages on the back. */
  function open(page) {
    back.dataset.page = page;
    for (const b of document.querySelectorAll('#pages button')) b.setAttribute('aria-pressed', b.dataset.page === page);
    if (page === 'radio') on.radio();
  }
  /** To the next page, or the one before. */
  function leaf(by) {
    const pages = [...document.querySelectorAll('#pages button')];
    const at = pages.findIndex((b) => b.dataset.page === back.dataset.page);
    const to = pages[(at + by + pages.length) % pages.length];
    open(to.dataset.page);
    to.focus({ preventScroll: true });
  }

  function show(name) {
    screen = name;
    document.body.dataset.screen = name;
    if (name === 'pause') {
      $('[data-do="go"]').focus({ preventScroll: true });
      setTimeout(sheet.prepare, 80); // most people who stop want the map next, so it is drawn by the time they ask
    } else if (name === 'map') {
      paper.dataset.side = 'front';
      sheet.open();
    } else if (name === 'title') ski.focus({ preventScroll: true });
    else if (name === 'results') $('#copy').focus({ preventScroll: true });
    else if (name === 'above') $('#down').focus({ preventScroll: true });
    else $('#game').focus({ preventScroll: true });
    if (name !== 'play') quiet();
  }

  /** The settings are on the back of the sheet, so they take nothing away from the map. */
  async function turn(page = '') {
    const to = turned() ? 'front' : 'back';
    if (page) open(page);
    const swing = (from, till, easing) => paper.animate(
      [{ transform: `perspective(2600px) rotateY(${from}deg)` }, { transform: `perspective(2600px) rotateY(${till}deg)` }],
      { duration: 130, easing },
    ).finished.catch(() => {});
    if (!calm.matches) await swing(0, to === 'back' ? 88 : -88, 'ease-in');
    paper.dataset.side = to;
    if (to === 'back') open(back.dataset.page); // and what is on it is as it is now
    if (to === 'back') $(`#pages [data-page="${back.dataset.page}"]`).focus({ preventScroll: true });
    else sheet.back();
    if (!calm.matches) swing(to === 'back' ? -88 : 88, 0, 'ease-out');
  }

  function fill() {
    for (const input of back.elements) {
      if (input.name === 'station') continue; // that one belongs to the radio
      if (input.type === 'radio') input.checked = settings[input.name] === input.value;
      else if (input.type === 'checkbox') input.checked = Boolean(settings[input.name]);
      else if (input.type === 'range' && document.activeElement !== input) input.value = settings[input.name];
      // Cruise always bends your knees when you wind up, and the box says so.
      if (input.name === 'autoCrouch') {
        input.disabled = settings.help === 'cruise';
        input.checked ||= input.disabled;
      }
    }
  }
  fill();
  open('radio');

  /** One line on the left, gone in a second and a half (p.6). */
  function say(text, seconds = 1.5) {
    if (!text) return;
    line.textContent = text;
    line.className = text.length > 32 ? 'on long' : 'on'; // a reason is longer than a name
    lineLeft = seconds;
  }

  function quiet() {
    line.classList.remove('on');
    lineLeft = 0;
  }

  /** Once per frame while skiing. */
  function update(dt, cover) {
    if (lineLeft > 0 && (lineLeft -= dt) <= 0) line.classList.remove('on');
    if (cover !== veiled) {
      veiled = cover;
      veil.style.opacity = cover;
    }
  }

  function scroll(by) {
    if (by !== 0) report.scrollTop += by;
  }

  /** One word or switch on, or back. */
  function walk(step) {
    const places = [...document.querySelectorAll(screen === 'map' ? '#back button, #back input' : `#${screen} button`)].filter((e) => !e.disabled && e.offsetParent !== null);
    if (!places.length) return;
    const at = places.indexOf(document.activeElement);
    places[(at + step + places.length) % places.length].focus();
  }

  /** A push on the stick or an arrow, y pointing down: to the next place, word or switch in that direction. */
  function steer(dx, dy) {
    const step = Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy);
    const bar = document.activeElement;
    if (bar?.type === 'range' && Math.abs(dx) > Math.abs(dy)) {
      dx > 0 ? bar.stepUp() : bar.stepDown();
      on.setting(bar.name, Number(bar.value));
      return;
    }
    if (screen !== 'map' || turned()) return walk(step);
    const words = [...document.querySelectorAll('#margin button')];
    const at = words.indexOf(document.activeElement);
    // Past the last place on the right, or at the bottom, comes the margin.
    if (at < 0) {
      if (!sheet.move(dx, dy) && step > 0) words[0].focus();
    } else if (dx < -0.5 || at + step < 0) sheet.back();
    else words[Math.min(words.length - 1, at + step)].focus();
  }

  return {
    show, fill, say, quiet, update, steer, scroll, turn,
    get screen() {
      return screen;
    },
    get turned() {
      return turned();
    },
    /** The page on the back that somebody is looking at, or ''. */
    get reading() {
      return screen === 'map' && turned() ? back.dataset.page : '';
    },
    page(by) {
      if (screen === 'map') turned() ? leaf(by) : sheet.step(by);
    },
    /** How far the mountain is, 0 to 1, while the photo is up. */
    progress(part) {
      ski.style.setProperty('--built', part.toFixed(3));
    },
    ready() {
      ski.disabled = false;
      if (screen === 'title') ski.focus({ preventScroll: true });
    },
    sorry(text) {
      ski.hidden = true;
      const p = $('#sorry');
      p.textContent = text;
      p.hidden = false;
    },
    pick: () => document.activeElement?.click?.(),
    setNumbers(text) {
      if (numbers.textContent !== text) numbers.textContent = text;
    },
    report(text) {
      report.textContent = text;
      report.scrollTop = 0;
      $('#copy').textContent = 'Copy';
    },
  };
}
