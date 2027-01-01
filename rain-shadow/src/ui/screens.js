// Everything that isn't skiing: the photo with one word, the three words, the paper map, and
// the report of a speed test. While you ski there is nothing here at all (p.7).

import { drawMap } from './paper.js';

const $ = (q) => document.querySelector(q);

export function makeScreens({ settings, on }) {
  drawMap($('#ink'));
  const ski = $('#ski');
  const line = $('#line');
  const numbers = $('#numbers');
  const veil = $('#veil');
  const margin = $('#margin');
  const report = $('#report');
  let screen = 'title';
  let lineLeft = 0;
  let veiled = 0;

  ski.addEventListener('click', () => on.ski());
  for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => on[b.dataset.do]());
  for (const b of document.querySelectorAll('[data-place]')) b.addEventListener('click', () => on.place(b.dataset.place));
  $('#test').addEventListener('click', () => on.test());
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
  // Arrows, and the keys under your left hand, walk through the words like a stick does.
  addEventListener('keydown', (e) => {
    if ((screen !== 'pause' && screen !== 'map') || document.activeElement?.tagName !== 'BUTTON') return;
    const way = { ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1, ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1 }[e.code];
    if (!way || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (!e.repeat) walk(way); // nor does a key you are still holding from skiing
  });
  margin.addEventListener('submit', (e) => e.preventDefault());
  margin.addEventListener('change', (e) => {
    const { name, type, checked, value } = e.target;
    on.setting(name, type === 'checkbox' ? checked : value);
  });

  function show(name) {
    screen = name;
    document.body.dataset.screen = name;
    if (name === 'pause') $('[data-do="go"]').focus({ preventScroll: true });
    else if (name === 'map') $('[data-place="pour"]').focus({ preventScroll: true });
    else if (name === 'title') ski.focus({ preventScroll: true });
    else if (name === 'results') $('#copy').focus({ preventScroll: true });
    else $('#game').focus({ preventScroll: true });
    if (name !== 'play') quiet();
  }

  function fill() {
    for (const input of margin.elements) {
      if (input.type === 'radio') input.checked = settings[input.name] === input.value;
      else if (input.type === 'checkbox') input.checked = Boolean(settings[input.name]);
      // Cruise always bends your knees when you wind up, and the box says so.
      if (input.name === 'autoCrouch') {
        input.disabled = settings.help === 'cruise';
        input.checked ||= input.disabled;
      }
    }
  }
  fill();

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

  /** With a controller in your hands, the stick walks through the words and A picks one. */
  function walk(step) {
    const places = [...document.querySelectorAll(`#${screen} button, #${screen} input`)].filter((e) => !e.disabled);
    if (!places.length) return;
    const at = places.indexOf(document.activeElement);
    places[(at + step + places.length) % places.length].focus();
  }

  return {
    show, fill, say, quiet, update, walk, scroll,
    get screen() {
      return screen;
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
