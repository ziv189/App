// Red Rising 3D: boot, the game loop and the flow between scenes.
import * as THREE from 'three';
import { ComicRenderer } from './engine/renderer.js';
import { PhysicsWorld } from './engine/physics.js';
import { Input } from './engine/input.js';
import { AudioSystem } from './engine/audio.js';
import { UI } from './engine/ui.js';
import { Director } from './engine/director.js';
import * as assets from './engine/assets.js';

const $ = id => document.getElementById(id);
const canvas = $('view');
const renderer = new ComicRenderer(canvas);
assets.setAnisotropy(renderer.r.capabilities.getMaxAnisotropy());

const game = {
  THREE, renderer, assets,
  camera: new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 2000),
  camLook: new THREE.Vector3(),
  scene: new THREE.Scene(),
  input: new Input(canvas), audio: new AudioSystem(), ui: new UI(),
  physics: new PhysicsWorld(),
  t: 0, dt: 0, current: null, script: null, stats: {},
};
game.director = new Director(game);
window.__game = game;   // for debugging and automated checks

addEventListener('resize', () => {
  renderer.resize(); game.camera.aspect = innerWidth / innerHeight; game.camera.updateProjectionMatrix();
  if (game.current && game.current.resize) game.current.resize();
});

// ---- loop ----------------------------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  // test mode (#fast=N): run N fixed 50 ms steps per drawn frame, for slow headless browsers
  const steps = game.fast || 1, sdt = game.fast ? 0.05 : dt;
  for (let i = 0; i < steps; i++) {
    game.dt = sdt; game.t += sdt;
    game.director.update(sdt);
    if (game.current && game.current.update) game.current.update(sdt, game.t);
    if (i < steps - 1) game.input.endFrame();
  }
  renderer.render(game.scene, game.camera, game.t);
  game.input.endFrame();
}
requestAnimationFrame(frame);

// ---- scenes ----------------------------------------------------------------------------------------
const ORDER = ['prologue', 'flashback', 'shaft'];
let switching = false;
async function play(name) {
  if (switching) return; switching = true;
  await game.ui.fade(1, 0.5);
  $('title').hidden = true; $('endScreen').hidden = true;
  game.ui.unsay(); game.ui.hideCard(); game.ui.setPrompt(null); game.ui.clearMeters(); game.ui.showPanel(false); game.ui.setHelp(null); game.ui.showHud(false);
  game.audio.stopAllLoops(0.5); game.director.end();
  renderer.fx.heat.value = 0; renderer.fx.blurEdge.value = 0; renderer.fx.fade.value = 0;
  if (game.current && game.current.dispose) game.current.dispose();
  game.current = null; game.physics.clear();
  const mod = await import(`./scenes/${name}.js`);
  const S = await mod.default(game);
  game.current = S; game.scene = S.scene;
  game.camera = S.camera || game.camera;
  game.camera.aspect = innerWidth / innerHeight; game.camera.updateProjectionMatrix();
  switching = false;
  const next = await S.run();
  if (next === 'end') return showEnd();
  if (next === 'title') return showTitle();
  if (next) return play(next);
}

function showTitle() {
  game.audio.stopAllLoops(1); game.audio.music('mus_title', { fade: 2 });
  $('title').hidden = false; $('endScreen').hidden = true; game.ui.fade(0, 0.8);
}
function showEnd() {
  const s = game.stats;
  $('endStats').textContent = `Helium-3: ${(s.kg || 0).toFixed(1)} kg · best rate ${Math.round(s.bestRate || 0)} kg/h · vipers cut down: ${s.vipers || 0} · wall kicks: ${s.kicks || 0}`;
  $('endScreen').hidden = false; game.ui.fade(0, 1.2);
  game.audio.music('mus_title', { fade: 3 });
}

// ---- title screen ------------------------------------------------------------------------------------
function begin(fn) { return () => { game.audio.start(); fn(); }; }
$('btnPlay').onclick = begin(() => play('prologue'));
$('btnValley').onclick = begin(() => play('valley'));
$('btnNext').onclick = begin(() => play('valley'));
$('btnAgain').onclick = begin(() => play('prologue'));
for (const b of document.querySelectorAll('.chapter-pick [data-scene]')) b.onclick = begin(() => play(b.dataset.scene));
addEventListener('keydown', e => { if (e.code === 'KeyM') game.audio.setMasterMuted(!game.audio.muted); });

(async () => {
  game.ui.fade(0, 0.8);
  game.script = await assets.json('data/chapter1-script.json', { lines: [] });
  game.director.setLines(game.script.lines || []);
  await game.audio.loadManifest();
  $('btnPlay').disabled = false; $('btnPlay').textContent = 'Play Chapter 1';
  $('btnValley').disabled = false;
  $('loadNote').textContent = 'Move with WASD or the arrow keys · M mutes · hold Space to skip a cutscene';
  // deep links for testing: #scene=shaft
  const f = location.hash.match(/fast=(\d+)/); if (f) game.fast = +f[1];
  const m = location.hash.match(/scene=(\w+)/);
  if (m) { game.audio.start(); play(m[1]); }
})();

export { game, play, ORDER };
