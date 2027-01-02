// The radio: two stations and nothing else. Hollis AM plays our six pieces, Yours plays files from the player's own computer.
// Those never leave the browser. This is only the logic, whoever draws the buttons asks it and hears about changes.
//
//   radio.station             'hollis', 'yours' or 'off', and it can be set
//   radio.list()              what is on this station: [{ name, seconds, state, playing, beats }], state is one of
//                             'waiting', 'listening', 'ready', 'refused'
//   await radio.add(files)    from a file button or dropped: { added, refused, word }
//   radio.drops(window)       from now on files can be dropped anywhere. Answers a function that ends it
//   radio.pick(i)             play this one now
//   radio.remove(i)           one of yours, out of the list and out of the browser
//   radio.move(i, to)         one of yours, to another place in the list
//   radio.next()              skip
//   radio.now                 the name of what plays, or ''
//   radio.word                the last thing it had to say, in one line for the player, or ''
//   radio.on(fn)              fn is called after everything that changes any of this. Answers a function that ends it
//
// A file is listened to once (hear.js, in a worker), for its speed, for the place where its bass comes in and for how loud it
// is. Until then, and if that is refused, it plays all the same, and only ducks and opens.

import { makeLines, onLine, onPlayer } from './program.js';
import { SHORT } from './hear.js';
import { soundOf } from './mp4.js';
import { hireWorker } from './tapes.js';

const SAVED = 'rain-shadow-radio'; // where the station is remembered
const STAY = 190; // seconds until another of our pieces may come...
const ROUND = 75; // ...or after a short song that goes round
const TAIL = 2.6; // seconds before the end of a long song that the next one comes in
const SMALL = 6e6; // bytes: a clip this small can be listened to even while you ski
const BIG = 200e6; // bytes: longer files are played without being listened to first
const EAR = 22050; // samples a second are enough to find a beat
const ENDS = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|mp4|m4v|mov|webm)$/i;
const TYPES = /^(audio\/|video\/(mp4|quicktime|webm|x-m4v))/;
const FILM = /\.(mp4|m4v|mov|m4a)$/i;
const STATIONS = ['off', 'hollis', 'yours'];
export const ACCEPT = 'audio/*,video/mp4,video/quicktime,.mp3,.m4a,.wav,.ogg,.flac,.mp4,.mov'; // for a file button

const NO_ROOM = 'No room to keep this one.';
const NOT_KEPT = 'This page can’t keep songs. They play until you close it.';
const NOT_THIS = 'Can’t play that one.';

export function makeRadio({ music, tapes, shelf, hire = hireWorker, store = safeStore(), browser = globalThis }) {
  const saved = store.get();
  let station = STATIONS.includes(saved.station) ? saved.station : 'hollis';
  let piece = Number.isInteger(saved.piece) ? saved.piece + 1 : 0; // which of ours: every visit begins with another one
  let songs = []; // { id, name, file, blob, seconds, order, heard, state }
  let chosen = null; // the id of the song that plays or should
  let loaded = null; // the shelf has been looked through
  let warned = false; // that songs can't be kept: said once
  let mixer = null;
  let lines = null;
  let line = 0;
  let barred = false; // the page may not play files itself, so even long ones are taken apart
  let side = 0; // the player that is used next
  let air = null; // { program, id, url } what plays
  let coming = 0; // counts starts, so that a slow one knows when it is too late
  let busy = false; // listening to something
  let ear = null;
  let waiting = null; // one of ours that is still being drawn, and will be played as soon as it can be
  let skiing = false;
  const fns = new Set();
  const made = new Map(); // short songs, taken apart: id -> AudioBuffer. Two at most

  const change = () => fns.forEach((fn) => fn(radio));
  const save = () => store.set({ station, piece });
  const say = (word) => {
    radio.word = word;
  };
  const count = () => tapes.pieces.length;
  const songOf = (id) => songs.find((s) => s.id === id) || null;
  const playable = () => songs.filter((s) => s.state !== 'refused');

  // ------------------------------------------------------------------------------------------ our own pieces

  /** What should be on the shelf: the one that plays, the one that was asked for, and the one after it. */
  function order() {
    if (station !== 'hollis' || !count()) return tapes.want([]);
    const first = waiting ?? piece;
    const list = [first, (first + 1) % count()];
    if (waiting !== null && air?.piece !== undefined && !list.includes(air.piece)) list.splice(1, 1, air.piece);
    return tapes.want(list);
  }

  const enough = (i) => tapes.get(i)?.buffers.bed;

  function playPiece(i, options) {
    if (!mixer) return;
    if (!enough(i)) {
      waiting = i;
      order();
      return;
    }
    waiting = null;
    piece = i;
    save();
    const player = mixer.players[side];
    side = 1 - side;
    const program = onPlayer(player, tapes.get(i), tapes.pieces[i]);
    put({ program, piece: i }, options);
    order();
  }

  tapes.started = () => {
    piece %= count();
    order();
    change();
  };
  tapes.on = (i, track, buffer) => {
    if (air?.piece === i) air.program.arrive(track, buffer);
    else if (station === 'hollis' && (waiting === i || (!air && piece === i))) setTimeout(() => (waiting === i || !air) && station === 'hollis' && playPiece(i, { fast: air !== null }), 0);
    change();
  };

  // ------------------------------------------------------------------------------------------ their songs

  /** `apart`: take it apart, although it is long. */
  async function playSong(id, options, apart = barred) {
    const song = songOf(id);
    if (!song || !mixer) return;
    chosen = id;
    const mine = ++coming;
    const short = song.heard ? song.heard.seconds < SHORT : song.seconds !== null && song.seconds < SHORT;
    if (short || !lines || apart) {
      let buffer = made.get(id);
      if (!buffer) {
        try {
          buffer = await open(song, mixer.ctx);
        } catch {
          if (mine === coming) refuse(song);
          return;
        }
        if (apart && !short) barred = true; // so it was a good file, and the page that didn't let it play
        made.set(id, buffer);
        for (const old of made.keys()) if (made.size > (short ? 2 : 1) && old !== id) made.delete(old); // a long one fills 90 MB
      }
      if (mine !== coming || !mixer || station !== 'yours') return;
      song.seconds = buffer.duration;
      const player = mixer.players[side];
      side = 1 - side;
      const tape = { name: song.name, seconds: buffer.duration, buffers: { all: buffer } };
      put({ program: onPlayer(player, tape, null, song.heard || { bpm: 120, first: 0, sure: 0, drop: null, loud: [], level: -16, peak: 1, loop: null }), id, lasts: short ? 0 : Math.max(5, buffer.duration - TAIL) }, options);
      return;
    }
    const l = lines[line];
    line = 1 - line;
    const url = browser.URL.createObjectURL(song.blob);
    l.el.onerror = () => {
      if (air?.url !== url) return;
      // Either this file is broken, or the page's home forbids it to play any. Taking it apart finds out which.
      if (song.blob.size >= BIG) return refuse(song);
      playSong(id, options, true);
    };
    put({ program: onLine(l, song.name, url, song.heard), id, url }, options);
  }

  function refuse(song) {
    song.state = 'refused';
    say(NOT_THIS);
    if (air?.id === song.id || chosen === song.id) {
      chosen = null;
      if (playable().length) after(song);
      else silence();
    }
    change();
  }

  /** The song after this one, round and round. */
  function after(song, options) {
    const at = songs.indexOf(song);
    for (let k = 1; k <= songs.length; k++) {
      const s = songs[(at + k) % songs.length];
      if (s && s.state !== 'refused') return void playSong(s.id, options);
    }
  }

  /** Samples out of a file. A film may have to be helped. */
  async function open(song, ctx) {
    const bytes = await song.blob.arrayBuffer();
    try {
      return await ctx.decodeAudioData(bytes.slice(0));
    } catch (e) {
      const sound = FILM.test(song.file || '') || /mp4|quicktime|m4/.test(song.blob.type) ? soundOf(bytes) : null;
      if (!sound) throw e;
      return ctx.decodeAudioData(sound);
    }
  }

  /** Listen to the next one that hasn't been. One at a time, and a long one not while anybody is skiing. */
  async function attend() {
    if (busy) return;
    const song = songs.find((s) => s.state === 'waiting' && (!skiing || s.blob.size < SMALL));
    if (!song) return;
    busy = true;
    song.state = 'listening';
    change();
    try {
      if (song.blob.size < BIG) {
        const Offline = browser.OfflineAudioContext || browser.webkitOfflineAudioContext;
        const sound = await open(song, new Offline(1, 1, EAR));
        song.seconds = sound.duration;
        const channels = Array.from({ length: Math.min(2, sound.numberOfChannels) }, (_, i) => sound.getChannelData(i));
        song.heard = await listenTo(song.id, channels, sound.sampleRate);
        if (song.heard) await shelf.put(record(song));
      }
      song.state = 'ready';
    } catch {
      // It can't be taken apart. Perhaps the browser can still play it: that shows when somebody wants to hear it.
      if (song.state !== 'refused') song.state = 'ready'; // unless somebody has tried that in the meantime
    }
    busy = false;
    change();
    if (song.heard && air?.id === song.id) { // it plays already, and now it knows how
      if (song.heard.seconds < SHORT) playSong(song.id, { seconds: 0.8 });
      else air.program.learn?.(song.heard);
    }
    attend();
  }

  function listenTo(id, channels, rate) {
    return new Promise((done) => {
      try {
        ear ||= hire();
      } catch {
        done(null);
        return;
      }
      ear.onmessage = ({ data }) => data.heard === id && done(data.song);
      ear.onerror = () => {
        ear = null;
        done(null);
      };
      const copies = channels.map((c) => (c.byteOffset === 0 && c.byteLength === c.buffer.byteLength ? c : c.slice()));
      try {
        ear.postMessage({ listen: id, channels: copies, rate }, copies.map((c) => c.buffer));
      } catch {
        ear.postMessage({ listen: id, channels: channels.map((c) => c.slice()), rate });
      }
    });
  }

  const record = ({ id, name, file, blob, seconds, order: o, heard, added }) => ({ id, name, file, blob, seconds, order: o, heard, added });

  /** What was there last time. */
  function look() {
    loaded ||= shelf.load().then((list) => {
      for (const s of list) if (!songOf(s.id)) songs.push({ ...s, state: s.heard ? 'ready' : 'waiting' });
      songs.sort((a, b) => a.order - b.order);
      change();
      if (station === 'yours' && mixer && !air) begin();
      attend();
    });
    return loaded;
  }

  // ------------------------------------------------------------------------------------------ on the air

  function put(what, options = {}) {
    const old = air;
    air = what;
    music.play(what.program, options);
    if (old?.url) setTimeout(() => browser.URL.revokeObjectURL(old.url), 6000);
    change();
  }

  function silence() {
    coming++;
    waiting = null;
    if (air) music.off(0.8);
    air = null;
  }

  /** Play whatever this station has. */
  function begin(options) {
    if (!mixer) return;
    if (station === 'hollis') {
      if (count()) playPiece(piece, options);
    } else if (station === 'yours') {
      const first = songOf(chosen)?.state !== 'refused' && songOf(chosen) ? songOf(chosen) : playable()[0];
      if (first) playSong(first.id, options);
      else silence();
    } else silence();
  }

  const radio = {
    word: '',
    accept: ACCEPT,
    get station() {
      return station;
    },
    set station(name) {
      if (!STATIONS.includes(name) || name === station) return;
      station = name;
      save();
      if (name === 'yours') look();
      if (name !== 'hollis' || !enough(piece)) silence();
      begin({ fast: true });
      order();
      change();
    },
    get now() {
      return air ? air.program.name : '';
    },
    /** True if the songs will still be there next time, null while that isn't known. */
    get kept() {
      return shelf.kept;
    },

    list() {
      if (station !== 'yours') {
        return tapes.pieces.map((p, i) => ({ name: p.name, seconds: p.seconds, state: tapes.full(i) ? 'ready' : tapes.asked?.i === i ? 'listening' : 'waiting', playing: air?.piece === i, beats: p.bpm }));
      }
      return songs.map((s) => ({ name: s.name, seconds: s.seconds, state: s.state, playing: air?.id === s.id, beats: s.heard && s.heard.sure >= 0.25 ? s.heard.bpm : 0 }));
    },

    async add(given) {
      const files = Array.from(given || []); // before anything else: a browser empties its list when the event is over
      await look();
      let added = 0;
      let refused = 0;
      let word = '';
      let first = null;
      for (const file of files) {
        if (!file || !file.size || !(ENDS.test(file.name || '') || TYPES.test(file.type || ''))) {
          refused++;
          continue;
        }
        const id = `${file.name} ${file.size} ${file.lastModified || 0}`;
        if (songOf(id)) continue; // it is here already
        const song = {
          id, name: (file.name || 'A song').replace(/\.[a-z0-9]{2,4}$/i, ''), file: file.name || '', blob: file, seconds: null,
          order: (songs.at(-1)?.order ?? 0) + 1, added: Date.now(), heard: null, state: 'waiting',
        };
        songs.push(song);
        first ||= song;
        added++;
        change();
        const where = await shelf.put(record(song));
        if (where === 'full') word = NO_ROOM;
        else if (where === 'memory' && !warned) {
          warned = true;
          word = NOT_KEPT;
        }
      }
      if (refused && !added) word = NOT_THIS;
      else if (refused && !word) word = refused === 1 ? 'One of them is no music.' : `${refused} of them are no music.`;
      say(word);
      if (added) {
        attend();
        // Somebody who brings music wants to hear it.
        if (station !== 'yours') {
          chosen = first.id;
          radio.station = 'yours';
        } else if (!air) playSong(first.id, { fast: true });
      }
      change();
      return { added, refused, word };
    },

    pick(i) {
      say('');
      if (station === 'yours') {
        if (songs[i]) {
          if (songs[i].state === 'refused') songs[i].state = 'waiting'; // try once more
          playSong(songs[i].id, { fast: true });
        }
      } else if (station === 'hollis' && i >= 0 && i < count()) playPiece(i, { fast: true });
      change();
    },

    remove(i) {
      if (station !== 'yours' || !songs[i]) return;
      const [song] = songs.splice(i, 1);
      shelf.remove(song.id);
      made.delete(song.id);
      if (air?.id === song.id) {
        chosen = null;
        const s = songs[i % Math.max(1, songs.length)];
        if (playable().length && s) (s.state === 'refused' ? after(s, { fast: true }) : playSong(s.id, { fast: true }));
        else silence();
      }
      change();
    },

    move(i, to) {
      if (station !== 'yours' || !songs[i]) return;
      const [song] = songs.splice(i, 1);
      songs.splice(Math.max(0, Math.min(songs.length, to)), 0, song);
      songs.forEach((s, k) => {
        if (s.order === k + 1) return;
        s.order = k + 1;
        shelf.put(record(s));
      });
      change();
    },

    next(options = { fast: true }) {
      say('');
      if (station === 'hollis' && count()) playPiece(((waiting ?? piece) + 1) % count(), options);
      else if (station === 'yours') {
        const s = songOf(air?.id ?? chosen);
        if (playable().length) (s ? after(s, options) : playSong(playable()[0].id, options));
      }
      change();
    },

    on(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },

    drops(target) {
      const over = (e) => {
        if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
        e.preventDefault(); // or the browser opens the file and the game is gone
        e.dataTransfer.dropEffect = 'copy';
      };
      const drop = (e) => {
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();
        radio.add(e.dataTransfer.files);
      };
      target.addEventListener('dragover', over);
      target.addEventListener('drop', drop);
      return () => {
        target.removeEventListener('dragover', over);
        target.removeEventListener('drop', drop);
      };
    },

    /** There is a sound machine now, or there is none any more (null). */
    wire(m) {
      mixer = m;
      air = waiting = null;
      coming++;
      lines = null;
      if (!mixer) return;
      if (browser.Audio && mixer.ctx.createMediaElementSource) lines = makeLines(mixer.ctx, mixer.input, () => new browser.Audio());
      begin({ seconds: 1 });
      if (station === 'yours') look();
    },

    /** False while somebody skis: then nothing long is listened to. */
    calm(on) {
      skiing = !on;
      if (on) attend();
    },

    /** Once a frame: is it time for something else? Never in the middle of a good combination. */
    update() {
      if (!air) return;
      const { step, dive, t, flow } = music.state;
      const left = air.program.left();
      if (left < Infinity) {
        if (left > TAIL || air.over) return;
        air.over = true; // asked for once: taking a song apart takes longer than a frame
        if ((flow || dive || step >= 3) && air.program.drops.length) playSong(air.id, { seconds: 0.5, at: air.program.drops[0] }); // once more round the best part
        else after(songOf(air.id) || songs[0], { seconds: TAIL });
        return;
      }
      air.since ??= t;
      if (air.over || flow || dive || step > 1 || t - air.since < (air.lasts || (air.piece === undefined ? ROUND : STAY))) return;
      if (air.piece !== undefined ? tapes.full((piece + 1) % count()) : playable().length > 1) {
        air.over = true;
        radio.next({ seconds: 4 });
      }
    },

    /** Look through the shelf early, behind the photo, so that it isn't done while you ski. */
    look,
  };

  music.skip = () => radio.next();
  return radio;
}

/** A few words kept for next time. May be missing, or throw. */
function safeStore() {
  return {
    get() {
      try {
        return JSON.parse(localStorage.getItem(SAVED) || '{}') || {};
      } catch {
        return {};
      }
    },
    set(v) {
      try {
        localStorage.setItem(SAVED, JSON.stringify(v));
      } catch {}
    },
  };
}
