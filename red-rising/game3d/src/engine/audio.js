// Web Audio: music with cross-fades, ambience loops, one-shot effects and voice lines that duck the rest.
import { json, url } from './assets.js';

export class AudioSystem {
  constructor() {
    this.ctx = null; this.buf = new Map(); this.man = { vo: {}, sfx: {}, music: {}, voices: {} };
    this.musicNow = null; this.amb = new Map(); this.loops = new Map(); this.voNow = null;
    this.muted = false;
  }
  async loadManifest() { this.man = await json('assets/audio/manifest.json', this.man) || this.man; for (const k of ['vo', 'sfx', 'music']) this.man[k] = this.man[k] || {}; }
  // must be called from a user gesture
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    const mk = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.master = mk(0.9); this.master.connect(ctx.destination);
    this.busMusic = mk(0.55); this.busAmb = mk(0.7); this.busSfx = mk(0.85); this.busVo = mk(1.0);
    for (const b of [this.busMusic, this.busAmb, this.busSfx, this.busVo]) b.connect(this.master);
  }
  has(kind, id) { return !!(this.man[kind] && this.man[kind][id]); }
  seconds(kind, id) { const e = this.man[kind] && this.man[kind][id]; return e ? e.seconds : 0; }
  async load(kind, id) {
    const e = this.man[kind] && this.man[kind][id];
    if (!e || !this.ctx) return null;
    const key = kind + ':' + id;
    if (!this.buf.has(key)) this.buf.set(key, (async () => {
      try { const r = await fetch(url('assets/audio/' + e.file)); const ab = await r.arrayBuffer(); return await this.ctx.decodeAudioData(ab); }
      catch (err) { return null; }
    })());
    return this.buf.get(key);
  }
  async preload(list) { await Promise.all(list.map(([k, id]) => this.load(k, id))); }

  _source(buffer, bus, { loop = false, volume = 1, rate = 1, pan = 0 } = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = buffer; s.loop = loop; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = volume;
    let out = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    s.connect(g); out.connect(bus); s.start();
    return { src: s, gain: g, stop: (fade = 0.15) => this._fadeStop(s, g, fade) };
  }
  _fadeStop(s, g, fade) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); s.stop(t + fade + 0.05); } catch (e) {}
  }
  _ramp(param, v, sec) { const t = this.ctx.currentTime; param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.linearRampToValueAtTime(v, t + Math.max(0.01, sec)); }

  async sfx(id, opts = {}) { const b = await this.load('sfx', id); if (!b) return null; return this._source(b, this.busSfx, opts); }

  // a named loop whose volume the game can steer (wind, drill, alarm…)
  async loop(name, id, volume = 1, { bus = 'sfx', fade = 0.4 } = {}) {
    if (!this.ctx) return null;
    const cur = this.loops.get(name);
    if (cur && cur.id === id) { this.loopVolume(name, volume, fade); return cur; }
    if (cur) { cur.h.stop(fade); this.loops.delete(name); }
    const b = await this.load('sfx', id); if (!b) return null;
    const h = this._source(b, bus === 'amb' ? this.busAmb : this.busSfx, { loop: true, volume: 0 });
    this._ramp(h.gain.gain, volume, fade);
    const L = { id, h }; this.loops.set(name, L); return L;
  }
  loopVolume(name, v, sec = 0.2) { const L = this.loops.get(name); if (L && this.ctx) this._ramp(L.h.gain.gain, v, sec); }
  stopLoop(name, fade = 0.5) { const L = this.loops.get(name); if (L) { L.h.stop(fade); this.loops.delete(name); } }
  stopAllLoops(fade = 0.6) { for (const k of [...this.loops.keys()]) this.stopLoop(k, fade); }

  async music(id, { volume = 1, fade = 2, loop = null } = {}) {
    if (!this.ctx) return;
    if (this.musicNow && this.musicNow.id === id) return;
    if (this.musicNow) { this.musicNow.h.stop(fade); this.musicNow = null; }
    if (!id) return;
    const b = await this.load('music', id); if (!b) return;
    const lp = loop == null ? !!(this.man.music[id] && this.man.music[id].loop) : loop;
    const h = this._source(b, this.busMusic, { loop: lp, volume: 0 });
    this._ramp(h.gain.gain, volume, fade);
    this.musicNow = { id, h };
  }
  stopMusic(fade = 2) { if (this.musicNow) { this.musicNow.h.stop(fade); this.musicNow = null; } }

  // play a voice line; resolves with its length in seconds (0 if missing)
  async voice(id, { duck = true } = {}) {
    const b = await this.load('vo', id);
    if (!b) return 0;
    if (this.voNow) this.voNow.stop(0.08);
    if (duck) { this._ramp(this.busMusic.gain, 0.22, 0.25); this._ramp(this.busAmb.gain, 0.4, 0.25); }
    const h = this._source(b, this.busVo, {});
    this.voNow = h;
    h.src.onended = () => { if (this.voNow === h) { this.voNow = null; if (duck) { this._ramp(this.busMusic.gain, 0.55, 0.8); this._ramp(this.busAmb.gain, 0.7, 0.8); } } };
    return b.duration;
  }
  stopVoice() { if (this.voNow) { this.voNow.stop(0.1); this.voNow = null; this._ramp(this.busMusic.gain, 0.55, 0.5); this._ramp(this.busAmb.gain, 0.7, 0.5); } }
  setMasterMuted(m) { this.muted = m; if (this.master) this._ramp(this.master.gain, m ? 0 : 0.9, 0.2); }
}
