// A sound machine that makes no sound and writes down what it is told. Enough of one for the music and the radio to run on
// in Node. Time goes on when a test says so.

class Param {
  constructor(ctx, value = 0) {
    this.ctx = ctx;
    this.base = value;
    this.events = [];
  }

  get value() {
    return this.at(this.ctx.currentTime);
  }

  set value(v) {
    this.base = v;
    this.events = [];
  }

  #add(e) {
    if (!Number.isFinite(e.v) || !Number.isFinite(e.t) || e.t < 0) throw new TypeError(`a knob was sent to ${e.v} at ${e.t}`);
    if (e.k === 't' && !(e.c >= 0)) throw new RangeError('a glide of no length');
    let i = this.events.length;
    while (i > 0 && this.events[i - 1].t > e.t) i--;
    this.events.splice(i, 0, e);
    return this;
  }

  setValueAtTime(v, t) {
    return this.#add({ k: 'v', v, t });
  }

  linearRampToValueAtTime(v, t) {
    return this.#add({ k: 'r', v, t });
  }

  setTargetAtTime(v, t, c) {
    return this.#add({ k: 't', v, t, c });
  }

  cancelScheduledValues(t) {
    this.events = this.events.filter((e) => e.t < t);
    return this;
  }

  /** What it stands at, at a moment, as the standard says. */
  at(t) {
    let v = this.base;
    let glide = null;
    let last = 0;
    for (const e of this.events) {
      if (e.t > t) {
        if (e.k !== 'r') break;
        const from = glide ? glide.v + (glide.from - glide.v) * Math.exp(-(last - glide.t) / (glide.c || 1e-9)) : v;
        return from + ((e.v - from) * (t - last)) / (e.t - last);
      }
      if (glide) v = glide.v + (glide.from - glide.v) * Math.exp(-(e.t - glide.t) / (glide.c || 1e-9));
      glide = null;
      if (e.k === 't') glide = { ...e, from: v };
      else v = e.v;
      last = e.t;
    }
    return glide ? glide.v + (glide.from - glide.v) * Math.exp(-(t - glide.t) / (glide.c || 1e-9)) : v;
  }
}

class Node {
  constructor(ctx, params = {}) {
    this.ctx = ctx;
    this.to = [];
    for (const k in params) this[k] = new Param(ctx, params[k]);
  }

  connect(to) {
    this.to.push(to);
    return to;
  }

  disconnect() {
    this.to = [];
  }
}

export class Ears extends EventTarget {
  constructor() {
    super();
    this.currentTime = 0;
    this.sampleRate = 48000;
    this.state = 'running';
    this.destination = new Node(this);
    this.sources = []; // every source that was ever started
    this.made = 0; // nodes
  }

  #node(params, more = {}) {
    this.made++;
    return Object.assign(new Node(this, params), more);
  }

  createGain() {
    return this.#node({ gain: 1 });
  }

  createStereoPanner() {
    return this.#node({ pan: 0 });
  }

  createBiquadFilter() {
    return this.#node({ frequency: 350, Q: 1, gain: 0, detune: 0 });
  }

  createDynamicsCompressor() {
    return this.#node({ threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 });
  }

  createWaveShaper() {
    return this.#node({});
  }

  createConstantSource() {
    return this.#node({ offset: 1 }, { start() {}, stop() {} });
  }

  createOscillator() {
    return this.#node({ frequency: 440 }, { start() {}, stop() {}, setPeriodicWave() {} });
  }

  createPeriodicWave() {
    return {};
  }

  createBuffer(channels, length, rate) {
    return new Sound(channels, length, rate);
  }

  createBufferSource() {
    const ctx = this;
    return this.#node({ playbackRate: 1 }, {
      start(when = 0, at = 0) {
        if (this.began !== undefined) throw new Error('a source can start only once');
        if (!this.buffer) throw new Error('a source without a buffer');
        if (!(when >= 0) || !(at >= 0)) throw new RangeError(`started at ${when} from ${at}`);
        if (at > this.buffer.duration) throw new RangeError('started behind the end');
        this.began = Math.max(when, ctx.currentTime);
        this.from = at;
        this.ends = Infinity;
        ctx.sources.push(this);
      },
      stop(when = 0) {
        if (this.began === undefined) throw new Error('stopped before it started');
        this.ends = when;
      },
    });
  }

  createMediaElementSource(el) {
    if (this.strict) throw new DOMException('not from there', 'InvalidAccessError');
    return this.#node({}, { el });
  }

  async decodeAudioData(bytes) {
    if (bytes.byteLength === 0) throw new Error('detached');
    const words = new TextDecoder().decode(bytes.slice(0, 40));
    const m = words.match(/^song (\d+(\.\d+)?)/); // a test's own kind of file: "song 12.5" lasts that long
    if (!m) throw new DOMException('no', 'EncodingError');
    return new Sound(2, Math.round(Number(m[1]) * 8000), 8000);
  }

  async resume() {
    this.state = 'running';
  }

  async suspend() {
    this.state = 'suspended';
  }

  async close() {
    this.state = 'closed';
  }

  /** What is heard right now: sources that run and whose way out is open. [name of the buffer, where it is, how loud]. */
  heard(out = 0.2) {
    const loud = (node, seen = 0) => {
      if (seen > 20) return 0;
      if (node === this.destination) return 1;
      const own = node.gain && !node.frequency ? node.gain.value : 1;
      return own * Math.max(0, ...node.to.map((n) => loud(n, seen + 1)));
    };
    const t = this.currentTime;
    return this.sources.filter((s) => s.began <= t && s.ends > t && s.loop && s.buffer.name).map((s) => {
      let p = s.from + t - s.began;
      if (p > s.loopEnd) p = s.loopStart + ((p - s.loopStart) % (s.loopEnd - s.loopStart));
      return { name: s.buffer.name, at: p, loud: loud(s) };
    }).filter((s) => s.loud > out * 1e-3);
  }
}

export class Sound {
  constructor(channels, length, rate) {
    this.numberOfChannels = channels;
    this.length = length;
    this.sampleRate = rate;
    this.duration = length / rate;
    this.data = Array.from({ length: channels }, () => new Float32Array(Math.min(length, 64)));
  }

  copyToChannel(x, c, at = 0) {
    if (c >= this.numberOfChannels || at > this.length) throw new RangeError('outside');
  }

  getChannelData(c) {
    return this.data[c];
  }
}

/** A worker that has every piece ready, without drawing it: silence of the right length. */
export async function makeHand({ tracks = null } = {}) {
  const { PIECES } = await import('../src/audio/music/pieces.js');
  const { aboutOf } = await import('../src/audio/music/way.js');
  const { hear } = await import('../src/audio/music/hear.js');
  const hand = {
    asked: [],
    postMessage(d) {
      hand.asked.push(d);
      setTimeout(() => {
        if (d.track) {
          if (tracks && !tracks.includes(d.track)) return;
          const about = aboutOf(PIECES[d.draw]);
          const x = new Float32Array(Math.round(about.seconds * 1000));
          hand.onmessage({ data: { piece: d.draw, track: d.track, rate: 1000, channels: d.track === 'bass' ? [x] : [x, x] } });
        } else hand.onmessage({ data: { heard: d.listen, song: hand.song?.(d) ?? hear(d.channels, d.rate) } });
      }, 0);
    },
  };
  setTimeout(() => hand.onmessage?.({ data: { pieces: PIECES.map(aboutOf) } }), 0);
  return hand;
}

/** A shot of somebody on the snow. */
export const standing = { mode: 0, lipIn: Infinity, landIn: 0, airTime: 0, speed: 12 };
export const wait = (ms = 5) => new Promise((done) => setTimeout(done, ms));

/** An <audio> element. Time passes for it when a test says so. */
export function makeAudio() {
  const list = [];
  class Audio {
    constructor() {
      Object.assign(this, { currentTime: 0, duration: NaN, paused: true, ended: false, playbackRate: 1, src: '', plays: 0 });
      list.push(this);
    }

    play() {
      this.plays++;
      this.paused = false;
      this.ended = false;
      if (Number.isNaN(this.duration)) this.duration = files.get(this.src)?.seconds ?? NaN;
      if (files.has(this.src) && files.get(this.src).broken) this.onerror?.(new Event('error'));
      return Promise.resolve();
    }

    pause() {
      this.paused = true;
    }

    load() {
      this.duration = NaN;
      this.currentTime = 0;
    }

    removeAttribute() {
      this.src = '';
    }

    pass(seconds) {
      if (this.paused || !this.src) return;
      this.currentTime = Math.min(this.duration, this.currentTime + seconds * this.playbackRate);
      if (this.currentTime >= this.duration) this.ended = true;
    }
  }
  const files = new Map();
  let n = 0;
  const URL = {
    createObjectURL(blob) {
      const url = `blob:${++n}`;
      files.set(url, { seconds: blob.seconds, broken: blob.broken });
      return url;
    },
    revokeObjectURL: (url) => files.delete(url),
  };
  return { Audio, URL, list, files };
}

/**
 * As much of IndexedDB as the shelf uses. `how` is '' for one that works, or 'throws', 'silent' (never answers), 'refuses',
 * 'full' (no room), 'bytes' (can't keep a file as it is).
 */
export function makeStore(how = '', kept = new Map()) {
  const soon = (fn) => setTimeout(fn, 0);
  const request = (result, error = null) => {
    const r = { result, error };
    soon(() => (error ? r.onerror?.({ preventDefault() {} }) : r.onsuccess?.()));
    return r;
  };
  const base = {
    createObjectStore() {},
    close() {},
    transaction() {
      const act = {
        objectStore: () => ({
          getAll: () => request([...kept.values()].map((v) => ({ ...v }))),
          delete(id) {
            kept.delete(id);
            return request(undefined);
          },
          put(v) {
            if (how === 'bytes' && v.blob) throw new DOMException('no files', 'DataCloneError');
            if (how === 'full' && v.blob.size > 30) {
              act.error = new DOMException('full', 'QuotaExceededError');
              soon(() => act.onabort?.());
              return {};
            }
            kept.set(v.id, v);
            soon(() => act.oncomplete?.());
            return {};
          },
        }),
      };
      return act;
    },
  };
  return {
    kept,
    open() {
      if (how === 'throws') throw new DOMException('not in a frame', 'SecurityError');
      if (how === 'silent') return {};
      const r = request(base, how === 'refuses' ? new Error('no') : null);
      if (how !== 'refuses') soon(() => r.onupgradeneeded?.());
      return r;
    },
  };
}
