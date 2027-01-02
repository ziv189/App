// The whole mountain from above, to look at it instead of skiing it: drag the ground, turn, get closer, pick a name and
// you are there. It is the same gray world, only the camera has left the skier.
//
// The camera looks at a point on the ground (`x`, `z`) from `far` meters away, turned by `yaw` and tilted by `tilt`
// (90 degrees is straight down). Names stand where their places are, and the ones behind a mountain are left out.

import * as THREE from 'three/webgpu';
import * as W from '../sim/world.js';
import { gx, gz } from '../sim/land/map.js';
import { extras, hidden, lifts, REGIONS, spots, stops } from '../sim/land/places.js';
import { clamp, share } from '../sim/vec.js';

const RAD = Math.PI / 180;
const NEAREST = 35;
const FURTHEST = 7200;
const LENS = 50; // degrees from top to bottom: calmer than the lens you ski with

/** Names show when the camera is closer than this. The big ones always do. */
const SHOWS = { region: [1300, Infinity], stop: [0, 3400], lift: [0, 1500], spot: [0, 2600], extra: [0, 2600] };

/** `show(x, z, far)` draws the mountain for a camera that far from this place, `root` holds the names, `pick(key)` goes there. */
export function makeAbove({ stage, show, root, pick }) {
  const { camera } = stage;
  const goal = { x: 0, z: 0, far: 2600, yaw: 0, tilt: 48 * RAD };
  const now = { ...goal, y: 0 };
  const names = [];
  const stars = new Set(); // the small places that have a name up here already
  const spot = new THREE.Vector3();
  const look = new THREE.Vector3();
  const keys = new Set();
  let on = false;
  let lens = 0;
  let wide = 1;
  let high = 1;

  function name(look, text, number, x, z, key) {
    const [kind] = look.split(' ');
    const tag = document.createElement('button');
    tag.type = 'button';
    tag.className = `tag ${look}`;
    tag.innerHTML = '<i></i><b></b>';
    tag.firstChild.textContent = number || '';
    tag.lastChild.textContent = text;
    if (key) tag.addEventListener('click', () => pick(key));
    else tag.disabled = true;
    root.append(tag);
    names.push({ tag, kind, x, z, y: W.height(x, z) + (kind === 'region' ? 60 : 6), w: 0, shown: false, left: 0, top: 0 });
  }

  function star(p) {
    stars.add(p.key);
    name('extra', p.name, '', gx(p.X), gz(p.Z), W.PLACES[p.key] ? p.key : '');
  }

  function label() {
    if (names.length) {
      for (const p of extras) if (!hidden.has(p.key) && !stars.has(p.key)) star(p); // found since the last look
      return;
    }
    const middles = {};
    for (const p of spots) (middles[p.region] ||= []).push(p);
    for (const r in middles) {
      const list = middles[r];
      name('region', REGIONS[r], '', gx(list.reduce((a, p) => a + p.X, 0) / list.length), gz(list.reduce((a, p) => a + p.Z, 0) / list.length - 90));
    }
    for (const p of stops) if (W.PLACES[p.key]) name(p.what === 'sail' ? 'stop sand' : 'stop', p.name, '', W.PLACES[p.key].x, W.PLACES[p.key].z, p.key);
    for (const p of spots) name('spot', p.name, p.number, gx(p.X), gz(p.Z), W.PLACES[p.key] ? p.key : '');
    for (const p of extras) if (!hidden.has(p.key)) star(p);
    for (const p of lifts) if (W.PLACES[p.key]) name('lift', p.name, '', W.PLACES[p.key].x, W.PLACES[p.key].z, p.key);
  }

  // --------------------------------------------------------------------------------------- hands

  let held = null; // the pointer that is down: where it went down, and what it is doing
  const canvas = stage.renderer.domElement;

  /** The point of the ground under the pointer. */
  function under(px, py, out) {
    spot.set((px / wide) * 2 - 1, 1 - (py / high) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    let far = 0;
    const step = now.far / 160;
    for (let i = 0; i < 900; i++) {
      far += step;
      out.x = camera.position.x + spot.x * far;
      out.z = camera.position.z + spot.z * far;
      if (camera.position.y + spot.y * far < W.height(out.x, out.z)) return true;
    }
    return false;
  }
  const grip = { x: 0, z: 0 };
  const there = { x: 0, z: 0 };

  function down(e) {
    if (!on || e.target !== canvas) return;
    canvas.setPointerCapture?.(e.pointerId);
    const turning = e.button === 2 || e.shiftKey;
    held = { id: e.pointerId, turning, x: e.clientX, y: e.clientY };
    if (!turning && !under(e.clientX, e.clientY, grip)) held.turning = true;
  }
  function move(e) {
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.x;
    const dy = e.clientY - held.y;
    held.x = e.clientX;
    held.y = e.clientY;
    if (held.turning) {
      goal.yaw -= dx * 0.005;
      goal.tilt = clamp(goal.tilt + dy * 0.004, 12 * RAD, 89 * RAD);
    } else if (under(e.clientX, e.clientY, there)) {
      // What you took hold of stays under your finger.
      goal.x += grip.x - there.x;
      goal.z += grip.z - there.z;
    }
  }
  const up = (e) => {
    if (held && e.pointerId === held.id) held = null;
  };
  function wheel(e) {
    if (!on) return;
    e.preventDefault();
    const closer = Math.exp(clamp(e.deltaY, -120, 120) * 0.0022);
    const before = goal.far;
    goal.far = clamp(goal.far * closer, NEAREST, FURTHEST);
    // Toward what is under the pointer, not toward the middle.
    if (under(e.clientX, e.clientY, there)) {
      const k = 1 - goal.far / before;
      goal.x += (there.x - goal.x) * k;
      goal.z += (there.z - goal.z) * k;
    }
  }
  const key = (e) => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.type === 'keydown') keys.add(e.code);
    else keys.delete(e.code);
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  addEventListener('wheel', wheel, { passive: false });
  addEventListener('keydown', key);
  addEventListener('keyup', key);
  addEventListener('blur', () => keys.clear());

  function steer(pad, dt) {
    const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + pad.lx;
    const y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + pad.ly;
    const pace = goal.far * 0.9 * dt;
    goal.x += (Math.cos(goal.yaw) * x - Math.sin(goal.yaw) * y) * pace;
    goal.z += (-Math.sin(goal.yaw) * x - Math.cos(goal.yaw) * y) * pace;
    goal.yaw += ((keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0) - pad.rx) * 1.4 * dt;
    goal.tilt = clamp(goal.tilt + pad.ry * dt, 12 * RAD, 89 * RAD);
    goal.far = clamp(goal.far * Math.exp((pad.lt - pad.rt + (keys.has('KeyZ') ? 1 : 0) - (keys.has('KeyX') ? 1 : 0)) * 1.3 * dt), NEAREST, FURTHEST);
    goal.x = clamp(goal.x, gx(-100), gx(6100));
    goal.z = clamp(goal.z, gz(-100), gz(4100));
  }

  // --------------------------------------------------------------------------------------- the picture

  function place(dt) {
    const k = dt > 0 ? share(dt, 0.11) : 1;
    now.x += (goal.x - now.x) * k;
    now.z += (goal.z - now.z) * k;
    now.far *= (goal.far / now.far) ** k;
    now.yaw += (goal.yaw - now.yaw) * k;
    now.tilt += (goal.tilt - now.tilt) * k;
    const floor = W.height(now.x, now.z);
    now.y += (floor - now.y) * (dt > 0 ? share(dt, 0.25) : 1);
    const level = Math.cos(now.tilt) * now.far;
    const cx = now.x + Math.sin(now.yaw) * level;
    const cz = now.z + Math.cos(now.yaw) * level;
    const cy = Math.max(now.y + Math.sin(now.tilt) * now.far, W.height(cx, cz) + 4);
    camera.position.set(cx, cy, cz);
    camera.lookAt(look.set(now.x, now.y, now.z));
    camera.updateMatrixWorld();
  }

  /** Is there a mountain between the camera and this place? */
  function hidden(n) {
    const { x, y, z } = camera.position;
    for (let i = 1; i < 16; i++) {
      const k = i / 16;
      if (W.height(x + (n.x - x) * k, z + (n.z - z) * k) > y + (n.y - y) * k + 3) return true;
    }
    return false;
  }

  const taken = [];
  function write() {
    taken.length = 0;
    for (let i = 0; i < names.length; i++) {
      const n = names[i];
      const [from, to] = SHOWS[n.kind];
      spot.set(n.x, n.y, n.z).project(camera);
      let show = now.far > from && now.far < to && spot.z < 1 && Math.abs(spot.x) < 1.02 && Math.abs(spot.y) < 1.02;
      if (show) {
        n.w ||= n.tag.offsetWidth;
        n.left = Math.round(((spot.x + 1) / 2) * wide - (n.kind === 'region' ? n.w / 2 : 0));
        n.top = Math.round(((1 - spot.y) / 2) * high);
        // First come, first served: a name that would lie on another one keeps only its dot.
        let free = true;
        for (let j = 0; j < taken.length && free; j++) {
          const o = taken[j];
          free = Math.abs(o.top - n.top) > 19 || n.left > o.left + o.w + 6 || o.left > n.left + n.w + 6;
        }
        show = !hidden(n);
        if (show) {
          if (free) taken.push(n);
          n.tag.classList.toggle('bare', !free);
          n.tag.style.transform = `translate(${n.left}px, ${n.top}px)`;
        }
      }
      if (show !== n.shown) {
        n.shown = show;
        n.tag.style.visibility = show ? 'visible' : 'hidden';
      }
    }
  }

  return {
    get on() {
      return on;
    },
    /** Take the camera off the skier, starting where they are. */
    start(p) {
      label();
      on = true;
      lens = camera.fov;
      camera.fov = LENS;
      camera.updateProjectionMatrix();
      Object.assign(goal, { x: p.x, z: p.z, far: 900, yaw: 90 * RAD, tilt: 40 * RAD });
      Object.assign(now, goal, { y: W.height(p.x, p.z), far: 260, tilt: 22 * RAD });
      keys.clear();
    },
    stop() {
      on = false;
      held = null;
      camera.fov = lens;
      camera.updateProjectionMatrix();
    },
    /** Fly so that all of it is in the picture. */
    whole() {
      Object.assign(goal, { x: gx(3000), z: gz(2150), far: 5200, yaw: 0, tilt: 52 * RAD });
    },
    fit(w, h) {
      wide = w;
      high = h;
      for (const n of names) n.w = 0;
    },
    update(dt, pad) {
      steer(pad, dt);
      place(dt);
      show(now.x, now.z, now.far);
      write();
    },
  };
}
