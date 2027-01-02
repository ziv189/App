// The whole game without a browser: main.js and play.js as they are, the real skiing, points, competitions, words, controller
// and sound, and instead of the page, the pictures and the sound machine something that only writes down what it is told.
//
//   const page = await open({ saved, refuse, silent });
//   page.frames(60);  page.press('Space', 0.2);  page.click('#ski');  page.hands = (pad, s) => {...}
//
// `hands` sits between the game and the skier, 240 times a second, like the pilot of the speed test.

import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { Ears, makeHand, Sound } from './ears.js';
import { LONG, SHORT } from '../src/view/flow/when.js';

const nothing = () => {};

// ------------------------------------------------------------------------------------------------ the page

class Thing {
  constructor(tag) {
    Object.assign(this, { tagName: tag.toUpperCase(), children: [], parent: null, words: '', attributes: {}, dataset: {}, heard: {}, hidden: false, disabled: false, type: '', name: '', value: '', checked: false, scrollTop: 0, clientHeight: 400, offsetWidth: 1, files: [] });
    this.style = { setProperty: (k, v) => { this.style[k] = String(v); } };
    const names = (this.names = new Set());
    this.classList = {
      add: (...n) => n.forEach((x) => names.add(x)), remove: (...n) => n.forEach((x) => names.delete(x)), contains: (n) => names.has(n),
      toggle: (n, on = !names.has(n)) => (on ? names.add(n) : names.delete(n), on),
    };
  }
  get className() { return [...this.names].join(' '); }
  set className(v) { this.names.clear(); for (const n of String(v).split(/\s+/)) if (n) this.names.add(n); }
  get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this.words; }
  set textContent(v) { this.children = []; this.words = String(v); page.written++; }
  get firstChild() { return this.children[0] ?? null; }
  get lastChild() { return this.children.at(-1) ?? null; }
  get elements() { return [...this.all()].filter((e) => e.tagName === 'INPUT'); }
  get offsetParent() { for (let e = this; e; e = e.parent) if (e.hidden) return null; return document.body; }
  set innerHTML(html) { this.children = []; grow(html, this); }
  * all() { for (const c of this.children) { yield c; yield* c.all(); } }
  append(...list) { for (const c of list) { c.parent?.children.splice(c.parent.children.indexOf(c), 1); c.parent = this; this.children.push(c); } }
  appendChild(c) { this.append(c); return c; }
  replaceChildren(...list) { this.children = []; this.append(...list); }
  remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  toggleAttribute(k, on) { if (on) this.attributes[k] = ''; else delete this.attributes[k]; if (k.startsWith('data-')) { if (on) this.dataset[k.slice(5)] = ''; else delete this.dataset[k.slice(5)]; } }
  addEventListener(type, fn) { (this.heard[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.heard[type] = (this.heard[type] || []).filter((f) => f !== fn); }
  tell(type, more = {}) { const e = { type, target: this, preventDefault: nothing, stopPropagation: nothing, ...more }; for (let t = this; t; t = t.parent) for (const f of t.heard[type] || []) f(e); }
  click() { if (!this.disabled) this.tell('click'); }
  focus() { document.activeElement = this; }
  animate() { return { finished: Promise.resolve() }; }
  matches(q) {
    const m = /^([a-z]*)((?:#[\w-]+|\.[\w-]+|\[[^\]]+\])*)$/.exec(q);
    if (!m) throw new Error(`what is ${q}`);
    if (m[1] && this.tagName !== m[1].toUpperCase()) return false;
    return (m[2].match(/#[\w-]+|\.[\w-]+|\[[^\]]+\]/g) || []).every((p) => {
      if (p[0] === '#') return this.id === p.slice(1);
      if (p[0] === '.') return this.names.has(p.slice(1));
      const [, k, v] = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(p);
      const has = k.startsWith('data-') ? this.dataset[k.slice(5)] : k === 'name' ? this.name : this.attributes[k];
      return v === undefined ? has !== undefined : has === v;
    });
  }
  closest(q) { for (let e = this; e; e = e.parent) if (e.matches(q)) return e; return null; }
  querySelectorAll(list) {
    return [...this.all()].filter((e) => list.split(',').some((q) => {
      const parts = q.trim().split(/\s+/);
      if (!e.matches(parts.pop())) return false;
      let up = e.parent;
      while (parts.length) {
        const part = parts.pop();
        while (up && !up.matches(part)) up = up.parent;
        if (!up) return false;
        up = up.parent;
      }
      return true;
    }));
  }
  querySelector(q) { return this.querySelectorAll(q)[0] ?? null; }
}

/** As much of HTML as we write ourselves. */
function grow(html, root) {
  let at = root;
  for (const [, shut, tag, rest, words] of html.replace(/<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, '').matchAll(/<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g)) {
    if (words !== undefined) {
      if (words.trim() && !at.children.length) at.words = words.trim();
    } else if (shut) at = at.parent;
    else {
      const e = new Thing(tag);
      for (const [, k, v = ''] of rest.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) {
        if (k === 'class') e.className = v;
        else if (k.startsWith('data-')) e.dataset[k.slice(5)] = v;
        else if (['id', 'name', 'type', 'value'].includes(k)) e[k] = v;
        else if (k === 'hidden' || k === 'disabled') e[k] = true;
        e.attributes[k] = v;
      }
      at.append(e);
      if (!/^(meta|link|input|img|br)$|\/$/.test(tag) && !rest.endsWith('/')) at = e;
    }
  }
}

// ------------------------------------------------------------------------------------ what is not there in Node

const page = {
  written: 0, // how often a word on the page was set
  dives: [], diving: 9, // where the camera flew before each of them
  clock: 1000, loop: null, play: null, drawn: 0, warned: [], stage: null, sound: null, pads: [], shaken: [],
  hands: null, // (pad, skier) => {}
  store: new Map(),
};

const scene = { children: [], add(...o) { this.children.push(...o); } };
const made = {
  async makeStage(canvas) {
    const { PerspectiveCamera } = await import('three/webgpu');
    const value = () => ({ value: 0 });
    return (page.stage = {
      scene, camera: new PerspectiveCamera(88, 1.6, 0.08, 12000), also: [], shadows: { every: 1 }, cover: null, mood: 0,
      film: { threads: value(), shutter: { off: false }, flow: { on: value(), level: value(), time: value(), beat: value(), threads: value(), jolt: value(), seed: value(), broken: value(), dark: value() } },
      renderer: {
        domElement: canvas, info: { render: { drawCalls: 1, triangles: 1 }, memory: { total: 1 } }, backend: { device: { adapterInfo: {} } },
        setAnimationLoop: (fn) => { page.loop = fn; }, setDrawingBufferSize: nothing, hasFeature: () => false, compute: nothing,
      },
      keepSharp: nothing, setMood(k) { this.mood = k; }, follow: nothing, asMap: nothing, warmUp: async (tell) => tell(1),
      draw() { page.drawn++; page.stage.cover?.draw(); },
    });
  },
  makeGround: () => ({ group: {}, grow: () => true, load: async () => {}, follow: nothing, look: nothing, update: nothing }),
  makeForest: () => ({ group: {}, woods: { most: {} }, grow: () => true, tell: nothing, update: nothing }),
  makeThings: () => ({ group: {}, grow: () => true, words: async () => {}, update: (at, camera, level, read) => { page.board = read?.(); } }),
  makeMovers: () => ({ group: {}, update: nothing }),
  makeTracks: () => ({ clear: nothing, update: nothing }),
  makeSpray: () => ({ load: async () => {}, clear: nothing, tell: nothing, update: nothing }),
  makeWeather: () => ({ load: async () => {}, clear: nothing, tell: nothing, update: nothing }),
  makeMarker: () => ({ tell: nothing, update: nothing }),
  makeFloods: nothing,
  makeBody: () => ({
    group: { position: { x: 0, y: 0, z: 0 } }, all: [], pose: { bones: new Float64Array(16 * 40).map((_, i) => (i % 16 % 5 === 0 ? 1 : 0)) }, load: async () => {}, setPoles(on) { page.poles = on; },
    echo: { beat: { value: 0 }, level: { value: 1 }, left: 0, clear() { this.left = 0; }, leave: nothing, update(...a) { if (a[4]) this.left++; }, hide: nothing, warmUp: nothing },
    update(shot) { Object.assign(this.group.position, shot.p); },
  }),
  makeBlocks: () => ({ mesh: {}, level: { value: 1 }, clear: nothing, land: nothing, update: nothing }),
  makeDives: () => {
    const dive = (into) => ({ into, LONG, SHORT, hides: (t, shots) => t > shots.iris && t < shots.out, draw: (t) => { if (t < page.diving) page.dives.push(into); page.diving = t; } });
    return { fan: null, of: [null, null, dive('goggles'), dive('star'), dive('crown')], load: async () => {}, warmUp: nothing };
  },
  makeAbove: ({ show, pick }) => (page.above = { on: false, pick, whole: nothing, fit: nothing, start() { this.on = true; }, stop() { this.on = false; }, update() { show(0, 0, 900); } }),
  makeSheet: ({ go, skier, found, best }) => (page.sheet = { go, open: () => { page.home = skier()?.home; found('sleeve'); best('lanes'); }, prepare: () => skier(), step: nothing, other: nothing, back: nothing, move: () => true, type: nothing }),
  makeChip: () => ({ tells: false, waiting: 0, answers: () => true, time: (draw) => draw() }),
  makeStills: () => ({ steps: () => [] }),
  meetMachine: async () => {}, askChipName: nothing,
  arrived: () => 1, fetchAll: nothing,
};
const STANDS = {
  'view/stage.js': ['makeStage'], 'view/ground.js': ['makeGround'], 'view/forest.js': ['makeForest'], 'view/things.js': ['makeThings'], 'view/movers.js': ['makeMovers'],
  'view/tracks.js': ['makeTracks'], 'view/spray.js': ['makeSpray'], 'view/marker.js': ['makeMarker'], 'view/body.js': ['makeBody'], 'view/above.js': ['makeAbove'],
  'view/real/air.js': ['makeWeather'], 'view/real/floods.js': ['makeFloods'], 'view/real/files.js': ['arrived', 'fetchAll'], 'view/flow/blocks.js': ['makeBlocks'],
  'view/flow/dives.js': ['makeDives'], 'ui/sheet.js': ['makeSheet'], 'perf/stills.js': ['makeChip', 'makeStills'], 'perf/machine.js': ['meetMachine', 'askChipName'],
};

/** What a few of our own files would tell nobody else. */
const PEEK = { 'src/play.js': ['return play;\n}', 'return (globalThis.page.play = play);\n}'], 'src/audio/sound.js': ['  return {\n    music, radio,', '  return globalThis.page.sound = {\n    music, radio,'] };

function standIn() {
  globalThis.page = page;
  globalThis.made = made;
  registerHooks({
    load(url, context, next) {
      const file = Object.keys(STANDS).find((f) => url.endsWith(`/src/${f}`));
      if (file) {
        const more = file === 'perf/stills.js' ? 'export const SHOWN = { w: 1920, h: 1200 };' : '';
        return { format: 'module', shortCircuit: true, source: more + STANDS[file].map((n) => `export const ${n} = globalThis.made.${n};`).join('\n') };
      }
      const peek = Object.keys(PEEK).find((f) => url.endsWith(`/${f}`));
      const got = next(url, context);
      if (!peek) return got;
      const source = String(got.source);
      if (!source.includes(PEEK[peek][0])) throw new Error(`${peek} looks different now`);
      return { ...got, source: source.replace(...PEEK[peek]) };
    },
  });
}

/** What the browser has, as far as the game asks for it. `refuse` and `silent` take some of it away. */
function makeBrowser({ saved, refuse, silent }) {
  const world = new Thing('window');
  const doc = new Thing('document');
  grow(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), doc);
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const no = () => { throw new DOMException('not in here', 'SecurityError'); };
  for (const k in saved) page.store.set(k, typeof saved[k] === 'string' ? saved[k] : JSON.stringify(saved[k]));
  set('window', globalThis);
  Object.assign(doc, {
    body: doc.querySelector('body'), documentElement: doc.querySelector('html'), createElement: (tag) => new Thing(tag), hidden: false, fullscreenElement: null, hasFocus: () => true,
    exitFullscreen: async () => { doc.fullscreenElement = null; },
  });
  set('document', doc);
  doc.documentElement.requestFullscreen = async () => { if (refuse) no(); doc.fullscreenElement = doc.documentElement; };
  doc.activeElement = doc.body;
  for (const k of ['addEventListener', 'removeEventListener']) set(k, world[k].bind(world));
  page.tell = (type, more) => world.tell(type, more);
  set('innerWidth', 1600);
  set('innerHeight', 1000);
  set('devicePixelRatio', 1);
  set('screen', { width: 1600, height: 1000 });
  set('location', { hash: '' });
  set('matchMedia', () => ({ matches: false }));
  set('requestAnimationFrame', (fn) => page.soon.push(fn));
  page.soon = [];
  if (refuse) for (const name of ['localStorage', 'indexedDB']) Object.defineProperty(globalThis, name, { get: no, configurable: true });
  else set('localStorage', { getItem: (k) => page.store.get(k) ?? null, setItem: (k, v) => page.store.set(k, String(v)) });
  const pads = () => (refuse ? no() : page.pads);
  set('navigator', { userAgent: 'Chrome/150 Linux', gpu: { requestAdapter: async () => ({}) }, getGamepads: pads });
  if (!silent) {
    set('AudioContext', class extends Ears { constructor() { super(); page.ears = this; } });
    set('AudioBuffer', class extends Sound { constructor(o) { super(o.numberOfChannels, o.length, o.sampleRate); } });
    set('Worker', class {
      constructor() {
        const ready = makeHand();
        this.postMessage = (d) => ready.then((hand) => { hand.onmessage = (m) => this.onmessage?.(m); hand.postMessage(d); });
        ready.then((hand) => { hand.onmessage = (m) => this.onmessage?.(m); });
      }
    });
  }
  performance.now = () => page.clock;
  const { warn, error } = console;
  console.warn = (...a) => { page.warned.push(a.map(String).join(' ')); };
  console.error = (...a) => { page.warned.push(a.map((e) => e?.stack || String(e)).join(' ')); };
  page.quietly = () => Object.assign(console, { warn, error });
}

// ------------------------------------------------------------------------------------------------- playing it

/** A controller, as the browser shows one. */
export function makePadOf() {
  const g = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
  g.press = (i, on = true) => { g.buttons[i].value = on ? 1 : 0; g.buttons[i].pressed = on; };
  g.vibrationActuator = { effects: [], playEffect: async (kind, e) => { page.shaken.push({ at: page.clock, hard: Math.max(e.strongMagnitude, e.weakMagnitude) }); } };
  return g;
}

const more = {
  $: (q) => document.querySelector(q),
  get screen() { return document.body.dataset.screen; },
  /** What the one line on the left says, or ''. */
  get line() { const e = page.$('#line'); return e.classList.contains('on') ? e.textContent : ''; },
  /** The big number: 12,400 x6 */
  get run() { return page.$('#points .run').children.filter((b) => !b.classList.contains('times')).map((b) => b.textContent).join(''); },
  click: (q) => page.$(q).click(),
  down(code) { page.tell('keydown', { code, key: code, timeStamp: page.clock }); },
  up(code) { page.tell('keyup', { code, key: code, timeStamp: page.clock }); },
  /** One picture. */
  frame(dt = 1 / 60) {
    page.clock += dt * 1000;
    if (page.ears) page.ears.currentTime += dt;
    for (const fn of page.soon.splice(0)) fn(page.clock);
    page.loop(page.clock);
    page.every?.(dt);
  },
  frames(n, dt) { for (let i = 0; i < n; i++) page.frame(dt); },
  seconds(t, dt = 1 / 60) { page.frames(Math.round(t / dt), dt); },
  /** Until something is so. Answers how many seconds that took, or NaN. */
  until(fn, most = 60, dt = 1 / 60) {
    for (let t = 0; t < most; t += dt) {
      if (fn()) return t;
      page.frame(dt);
    }
    return fn() ? most : NaN;
  },
  press(code, seconds = 0.05) { page.down(code); page.seconds(seconds); page.up(code); },
};
Object.defineProperties(page, Object.getOwnPropertyDescriptors(more));

export async function open({ saved = {}, refuse = false, silent = false, start = true } = {}) {
  makeBrowser({ saved, refuse, silent });
  standIn();
  await import('../src/main.js');
  for (let i = 0; i < 4000 && page.$('#ski').disabled; i++) await new Promise((done) => setTimeout(done, 2));
  if (page.$('#ski').disabled) throw new Error(`It never got ready. ${page.warned.join('\n')}`);
  const { skier } = page.play;
  const step = skier.constructor.prototype.step;
  skier.constructor.prototype.step = function (pad) {
    page.hands?.(pad, this);
    step.call(this, pad);
  };
  if (start) {
    page.click('#ski');
    page.frames(2);
  }
  return page;
}
