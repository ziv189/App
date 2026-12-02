// Cutscene helpers driven by game time: waits, tweens, camera moves and spoken lines.
// Holding Space skips: every wait resolves at once and voice stops.
import * as THREE from 'three';

export const ease = {
  linear: t => t,
  inOut: t => t * t * (3 - 2 * t),
  out: t => 1 - (1 - t) * (1 - t),
  in: t => t * t,
  inOut3: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
};

export class Director {
  constructor(game) {
    this.g = game; this.timers = []; this.tweens = []; this.now = 0; this.skipping = false; this.active = false;
    this.lines = {};
  }
  setLines(list) { for (const l of list) this.lines[l.id] = l; }
  update(dt) {
    this.now += dt;
    const skipHeld = this.active && this.g.input.down('Space');
    this._skipHold = skipHeld ? (this._skipHold || 0) + dt : 0;
    if (this._skipHold > 0.6 && !this.skipping) { this.skipping = true; this.g.audio.stopVoice(); }
    this.g.ui.skipHint.hidden = !this.active;
    for (const tw of this.tweens.slice()) {
      tw.t += dt; const k = this.skipping ? 1 : Math.min(1, tw.t / tw.dur);
      tw.fn(tw.ease(k));
      if (k >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.done(); }
    }
    for (const tm of this.timers.slice()) {
      if (this.skipping || this.now >= tm.at) { this.timers.splice(this.timers.indexOf(tm), 1); tm.done(); }
    }
  }
  begin() { this.active = true; this.skipping = false; this._skipHold = 0; }
  end() { this.active = false; this.skipping = false; this.g.ui.skipHint.hidden = true; this.g.ui.unsay(); }
  wait(sec) { return new Promise(done => this.timers.push({ at: this.now + sec, done })); }
  tween(fn, dur, e = ease.inOut) { return new Promise(done => { fn(0); this.tweens.push({ fn, dur: Math.max(0.0001, dur), ease: e, t: 0, done }); }); }
  // move the camera from where it is to (pos, look) over dur seconds
  cam(pos, look, dur = 0, e = ease.inOut, cam = this.g.camera) {
    const p0 = cam.position.clone(), l0 = this.g.camLook.clone(), p1 = new THREE.Vector3(...pos), l1 = new THREE.Vector3(...look);
    if (dur <= 0) { cam.position.copy(p1); this.g.camLook.copy(l1); cam.lookAt(l1); return Promise.resolve(); }
    return this.tween(k => { cam.position.lerpVectors(p0, p1, k); this.g.camLook.lerpVectors(l0, l1, k); cam.lookAt(this.g.camLook); }, dur, e);
  }
  fov(f, dur = 0) { const c = this.g.camera, f0 = c.fov; return this.tween(k => { c.fov = f0 + (f - f0) * k; c.updateProjectionMatrix(); }, dur || 0.0001); }
  // speak a line from the script: subtitle + voice; waits until it ends (+gap)
  async say(id, { gap = 0.35, wait = true } = {}) {
    const l = this.lines[id]; if (!l) return;
    if (this.skipping) return;
    const narr = l.speaker === 'darrow' && !l.radio;
    this.g.ui.say(l.speaker, l.text, { narration: narr, radio: !!l.radio });
    if (l.radio) this.g.audio.sfx('radio_on', { volume: 0.6 });
    let dur = await this.g.audio.voice(id);
    if (!dur) dur = Math.max(1.6, l.text.length / 15);
    const done = this.wait(dur + gap).then(() => { if (this.g.ui.subText.textContent === l.text) this.g.ui.unsay(); if (l.radio) this.g.audio.sfx('radio_off', { volume: 0.5 }); });
    if (wait) await done;
    return dur;
  }
}
