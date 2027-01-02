// Rain Shadow: the whole map at last light.
//
// This file is the front door: a photo and one word, then the skiing, then three words when
// you stop. What happens while you ski is in play.js, and how skiing works is in sim/.

import { makeStage } from './view/stage.js';
import { makePlay } from './play.js';
import { makeAbove } from './view/above.js';
import { makeDevices } from './input/devices.js';
import { makeScreens } from './ui/screens.js';
import { loadSettings, saveSettings } from './ui/settings.js';
import { makeHints } from './ui/hints.js';
import { makeNumbers } from './ui/numbers.js';
import { makePoints } from './ui/points.js';
import { makePace } from './perf/pace.js';
import { makeSpeedTest } from './perf/speedtest.js';
import { makeSound } from './audio/sound.js';
import { copyPad } from './sim/hands.js';
import { PLACES } from './sim/world.js';
import { arrived, fetchAll } from './view/real/files.js';

const lab = location.hash.startsWith('#lab'); // the filming tool drives the game itself
const settings = loadSettings();
const devices = makeDevices(window);
const sound = makeSound();
const screens = makeScreens({
  settings,
  hands: () => devices.using,
  skier: () => play?.skier,
  on: { ski, go, map: () => stop('map'), quit, place, above, whole: () => sky.whole(), test, setting },
});
let play = null;
let sky = null; // the view from above
let speed = null; // the 60-second test, while it runs
let left = false; // full screen ended while you were skiing
let here = 'pour'; // the place you last came to
let asked = false; // you picked the next one on the map

boot().catch((e) => {
  console.error(e);
  screens.sorry(e.missing ? 'A part of the mountain didn’t arrive. Check the connection and reload the page.' : 'The graphics chip didn’t start. Close a few tabs, reload the page and try again.');
});

async function boot() {
  if (!navigator.gpu || !(await navigator.gpu.requestAdapter().catch(() => null))) {
    screens.sorry('This needs WebGPU, so open it in Chrome, Edge, Safari 26 or a new Firefox.');
    return;
  }
  // The word on the photo fills up with all there is to wait for: files that come in, the mountain being built at the same
  // time, and the graphics chip getting ready.
  let built = 0;
  let drawn = 0;
  const say = () => screens.progress(arrived() * 0.3 + built * 0.45 + drawn * 0.25);
  const saying = setInterval(say, 100);
  fetchAll();
  const stage = await makeStage(document.querySelector('#game'), lost);
  const made = makePlay(stage);
  await made.build((part) => say((built = part)));
  play = made;
  sky = makeAbove({ stage, show: play.from, root: document.querySelector('#names'), pick: place });
  play.place('pour');
  document.body.dataset.side = play.side;
  play.fit();
  addEventListener('resize', () => {
    play.fit();
    sky.fit(innerWidth, innerHeight);
    if (screens.screen !== 'play') stage.draw();
  });
  sky.fit(innerWidth, innerHeight);
  obey();

  // "Draw everything once before the first run" (p.22), behind the photo, and wait for it.
  play.show(0);
  await stage.warmUp((part) => say((drawn = part)));
  clearInterval(saying);

  if (lab) {
    window.lab = Object.assign(play, { screens, ready: true });
    screens.show('play');
    return;
  }

  const numbers = makeNumbers(play.skier);
  const points = makePoints(document.querySelector('#points'));
  play.count((type, item, score) => {
    if (speed) return;
    points.tell(type, item, score, sound.points(type, item, score));
  });
  const hints = makeHints(play.skier, devices);
  const pace = makePace((smaller) => {
    play.scale = smaller;
    play.fit();
  }, play.calm);
  play.watch((type, a, b, c) => {
    devices.controller.tell(type, a, b, c);
    sound.tell(type, a, b, c, play.now);
    if (speed) return; // nobody is learning anything from a test
    if (type === 'place') {
      // Back up at the same place is another try, and nobody has to be told where that is.
      if (screens.screen === 'play' && (asked || a !== here)) screens.say(PLACES[a].name);
      here = a;
      asked = false;
    }
    numbers.tell(type, a, b, c);
    hints.tell(type, a, b);
    if (type === 'land') screens.say(c);
    else if (type === 'fall') screens.say(play.skier.why, 2.6); // the replay will say this one day
    else if (type === 'end') screens.say(play.skier.why, 3.2);
  });

  let last = performance.now();
  stage.renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    const late = t - last;
    last = t;
    devices.read(play.pad, dt);
    menus();
    const skiing = screens.screen === 'play';
    const still = Boolean(speed?.still); // the second part of the test: one moment, drawn over and over
    devices.controller.feel(play.now, dt, skiing && !still);
    if (sky.on) {
      sky.update(dt, play.pad);
      stage.draw();
    }
    if (!skiing) return; // the picture freezes
    if (speed) {
      if (speed.frame(t, dt)) measured();
      else {
        sound.hush(still);
        sound.update(play.now, dt);
      }
      screens.update(dt, play.now.veil);
      return;
    }
    if (!settings.helpChosen) follow();
    play.advance(dt);
    play.show(dt);
    if (document.body.dataset.side !== play.side) document.body.dataset.side = play.side;
    stage.draw();
    sound.update(play.now, dt);
    pace(late);
    screens.update(dt, play.now.veil);
    screens.say(hints.text(dt), 4);
    screens.setNumbers(settings.numbers ? numbers.text(dt) : '');
    points.update(dt, play.score);
  });
  screens.ready();
}

/** The graphics chip stopped answering. Rare, and nothing but a reload brings it back. */
function lost() {
  stop('title');
  screens.sorry('The graphics chip stopped answering. Reload the page and ski on.');
}

// ------------------------------------------------------------------------------ the few words

/** The click that starts the sound and fills the screen (p.23). */
function ski() {
  if (!play) return;
  fillScreen();
  sound.start();
  go();
}

function fillScreen() {
  left = false;
  // Both can be refused, inside somebody else's page for example. The game doesn't mind.
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(
    () => navigator.keyboard?.lock?.(['Escape']).catch(() => {}),
    () => {},
  );
}

function go() {
  land();
  // The button that closed the menu is still down. It has done its job, so it isn't a push or a bail as well.
  copyPad(play.skier.prev, play.pad);
  if (play.pad.push > 0.5) play.skier.lastPush = play.skier.time;
  if (left && !document.fullscreenElement) fillScreen(); // Escape took it away in the middle of a run
  screens.show('play');
  devices.playing = true;
  sound.hush(false);
}

function stop(screen) {
  if (screens.screen === 'title') return;
  land();
  if (speed) {
    speed.stop(); // half a test is worth nothing
    speed = null;
  }
  screens.show(screen);
  devices.playing = false;
  sound.hush(true);
}

function quit() {
  land();
  screens.show('title');
  devices.playing = false;
  sound.hush(true);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  play.place('pour'); // the next click on Ski starts where the first one did
  play.show(0);
  play.stage.draw();
}

function place(name) {
  asked = true;
  play.skier.travel(name);
  go();
}

/** The whole mountain from the sky, starting above the skier. The skiing waits. */
function above() {
  stop('above');
  sky.start(play.now.p);
}

/** Put the camera back behind the skier. */
function land() {
  if (!sky?.on) return;
  sky.stop();
  play.fit();
  play.show(0);
  play.stage.draw();
}

/** "One test run, every time" (p.23): the same minute of skiing, then four numbers to read. */
function test() {
  if (!play || speed) return;
  go();
  screens.setNumbers('');
  speed = makeSpeedTest(play);
  speed.start();
}

function measured() {
  screens.report(speed.report());
  stop('results');
}

function menus() {
  const { menu, step, pick, page } = devices;
  const at = screens.screen;
  const reading = at === 'results' && Math.abs(play.pad.ly) > 0.3; // that stick scrolls, it doesn't choose
  if (at === 'results') {
    screens.scroll(-(play.pad.ry || play.pad.ly) * 24);
    if (menu) quit();
  } else if (at === 'above') {
    if (menu) stop('map');
    return; // the sticks fly
  } else if (menu === 'map' && at !== 'title') {
    if (at === 'map') go();
    else stop('map');
  } else if (menu === 'toggle') {
    if (at === 'play') stop('pause');
    else if (at === 'pause' || at === 'map') go();
  } else if (menu === 'back' && (at === 'pause' || at === 'map')) {
    if (at === 'pause') go();
    else if (screens.turned) screens.turn();
    else stop('pause');
  }
  if (at === 'play') return;
  if (step !== 0 && !reading) screens.steer(devices.wayX, devices.wayY);
  if (page !== 0) screens.page(page);
  if (devices.turn && at === 'map') screens.turn();
  if (pick) screens.pick();
}

function setting(name, value) {
  settings[name] = value;
  if (name === 'help') settings.helpChosen = true;
  saveSettings(settings);
  screens.fill();
  obey();
}

function obey() {
  if (!play) return;
  play.skier.help = settings.help;
  play.skier.limit = settings.limit;
  play.skier.autoCrouch = settings.autoCrouch;
  play.glide.steady = settings.steady;
  sound.setVolume(settings.sound ? 1 : 0);
  document.querySelector('#points').hidden = !settings.points;
}

/** Until you pick a help level yourself, it goes by what is in your hands (p.45). */
function follow() {
  const help = devices.using === 'pad' ? 'session' : 'cruise';
  if (help === settings.help) return;
  settings.help = help;
  play.skier.help = help;
  screens.fill();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screens.screen === 'play') stop('pause'); // hidden tabs stop (p.23)
});
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement || screens.screen !== 'play') return;
  left = true;
  stop('pause');
});
