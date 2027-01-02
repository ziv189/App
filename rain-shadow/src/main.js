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
import { makeLearned } from './ui/learned.js';
import { makeNumbers } from './ui/numbers.js';
import { makePoints } from './ui/points.js';
import { makeBest } from './ui/best.js';
import { makeBoard } from './ui/board.js';
import { remembered } from './ui/found.js';
import { after, makeRadioPage } from './ui/radio.js';
import { makeRuns } from './ui/runs.js';
import { whereAt } from './ui/sheet/zones.js';
import { makePace } from './perf/pace.js';
import { makeSpeedTest } from './perf/speedtest.js';
import { stepOf } from './audio/points.js';
import { makeSound } from './audio/sound.js';
import { copyPad, makePad, PAD_FIELDS } from './sim/hands.js';
import { PLACES } from './sim/world.js';
import { arrived, fetchAll } from './view/real/files.js';

const BUTTONS = PAD_FIELDS.filter((k) => !/^[lr][xy]$|^lag$/.test(k)); // everything but the sticks
const lab = location.hash.startsWith('#lab'); // the filming tool drives the game itself
const settings = loadSettings();
const devices = makeDevices(window);
const sound = makeSound();
const best = makeBest();
let tuner = null; // the radio on the back of the map
let play = null; // the map already asks for it while it is drawn for the first time
const screens = makeScreens({
  settings,
  hands: () => devices.using,
  skier: () => play?.skier,
  found: (key) => (play?.secrets.found ?? remembered()).includes(key),
  best: (key) => best.of(key),
  on: { ski, go, map: () => stop('map'), quit, place, above, whole: () => sky.whole(), test, setting, radio: () => tuner?.draw() },
});
// Their songs are looked for behind the photo. Without any, or if the browser kept none, it is our own music again.
sound.radio.look().then(() => {
  if (sound.radio.station === 'yours' && !sound.radio.list().length) sound.radio.station = 'hollis';
});
tuner = makeRadioPage({ radio: sound.radio, seen: () => screens.reading === 'radio', said: (word) => screens.screen === 'play' && screens.say(word, 3.2) });
let sky = null; // the view from above
let speed = null; // the 60-second test, while it runs
let left = false; // full screen ended while you were skiing
let here = 'pour'; // the place you last came to
let asked = false; // you picked the next one on the map
let wipe = () => {}; // takes the points and the table off the screen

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
  sound.follow(made.cheer);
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
  const points = makePoints(document.querySelector('#points'), { best });
  const runs = makeRuns({
    root: document.querySelector('#table'), say: screens.say,
    back: (key) => {
      const { home, going, time, cameAt } = play.skier;
      if (home !== key || going > 0 || time - cameAt < 10) return ''; // somewhere else, or back up already
      return devices.using === 'pad' ? 'D-pad down for the next run.' : 'Press 2 for the next run.';
    },
  });
  wipe = () => {
    points.clear();
    runs.clear();
  };
  const board = (play.board = makeBoard(play.score, play.event));
  play.judge((type, now) => {
    if (speed) return;
    if (screens.screen === 'title') runs.clear(); // you left
    else runs.tell(type, now);
    board.tell(type);
  });
  play.count((type, item, score) => {
    if (speed || type === 'through') return;
    if (type === 'found') return screens.say(`You found ${item.name}. Here everything counts three times.`, 3.4); // a secret way (sim/secrets.js). Its star is on the map now
    points.tell(type, item, score, sound.points(type, item, score));
  });
  const hints = makeHints(play.skier, devices, { score: play.score, ...makeLearned() });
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
  play.flow.sound = sound.music;
  play.flow.late = () => sound.music.step(stepOf(play.score)); // no good moment for the dive: that level begins all the same
  const held = makePad();
  const spent = makePad();
  let skipped = false;
  let away = false; // in the dive there is nothing to read
  addEventListener('keydown', (e) => {
    if (!e.repeat && screens.screen === 'play' && play.flow.skip()) skipped = true;
  });

  /** Any key gets you out of the dive. It was for the dive, so for as long as it is down it is no push and no throw as well. */
  function skips(pad) {
    for (let i = 0; i < BUTTONS.length; i++) if (pad[BUTTONS[i]] > 0.5 && held[BUTTONS[i]] < 0.3 && play.flow.skip()) skipped = true;
    for (let i = 0; i < BUTTONS.length; i++) {
      const k = BUTTONS[i];
      if (pad[k] === 0) spent[k] = 0;
      else if (skipped && pad[k] > held[k]) spent[k] = 1;
      held[k] = pad[k];
      if (spent[k] === 1) pad[k] = 0;
    }
    skipped = false;
  }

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
    skips(play.pad);
    play.advance(dt);
    play.show(dt);
    if (play.flow.thump > 0) devices.controller.beat(play.flow.thump);
    if (away !== play.flow.away) document.body.toggleAttribute('data-dive', (away = play.flow.away));
    if (document.body.dataset.side !== play.side) document.body.dataset.side = play.side;
    stage.draw();
    sound.update(play.now, dt);
    pace(late);
    screens.update(dt, play.now.veil);
    if (settings.hints && !away) screens.say(hints.text(dt), 4);
    screens.setNumbers(settings.numbers ? numbers.text(dt) : '');
    points.update(dt, play.score);
    runs.update(dt);
    if (!play.score.combo.on) points.at(whereAt(play.now.p.x, play.now.p.z));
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
  play.flow.off = false;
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
  screens.quiet(); // whatever that ended has nothing to say any more
  wipe();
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
  play.score.tell('back'); // what you had is yours, and the music hears that it is over
  play.score.reset();
  wipe();
  screens.setNumbers('');
  speed = makeSpeedTest(play);
  play.flow.off = true; // the test is the same every time, whatever the points say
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
  play.glide.steady = play.flow.steady = settings.steady;
  play.body.setPoles(settings.poles);
  sound.setVolume(settings.sound ? 1 : 0);
  sound.setLoud(settings.game, settings.music);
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

/** N is the next song, wherever you are. */
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyN' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || screens.screen === 'title') return;
  const { radio } = sound;
  if (radio.station === 'off') {
    if (screens.screen === 'play') screens.say('The radio is off. Its switch is on the back of the map.', 3);
    return;
  }
  const name = after(radio.list());
  radio.next();
  if (screens.screen === 'play') screens.say(name, 1.8);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screens.screen === 'play') stop('pause'); // hidden tabs stop (p.23)
});
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement || screens.screen !== 'play') return;
  left = true;
  stop('pause');
});
