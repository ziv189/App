// The radio on the back of the map: which station, what plays and what comes next, your own songs, and how loud. What a
// radio is and can do is in src/audio/music/radio.js. This only draws it.

const $ = (q) => document.querySelector(q);
const EMPTY = { yours: 'Nothing here yet.', off: 'Silence.' };

/** 187 as 3:07. */
export const long = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

/** The one after the one that plays, as far as anybody can know. */
export function after(list) {
  const at = list.findIndex((s) => s.playing);
  if (at < 0) return '';
  for (let k = 1; k < list.length; k++) {
    const s = list[(at + k) % list.length];
    if (s.state !== 'refused') return s.name;
  }
  return '';
}

/** `radio` is sound.radio. `seen()` is true while somebody looks at it, `said(word)` hears what it has to say to the player. */
export function makeRadioPage({ radio, seen, said }) {
  const list = $('#songs');
  const files = $('#files');
  const tune = $('#tune span');
  let word = '';

  files.accept = radio.accept;
  $('#add').addEventListener('click', () => files.click());
  files.addEventListener('change', () => {
    const list = [...files.files]; // emptying the button empties its list as well
    files.value = ''; // the same file again is a change, too
    radio.add(list).catch(() => {});
  });
  $('#skip').addEventListener('click', () => radio.next());
  for (const input of document.querySelectorAll('[name="station"]')) {
    input.addEventListener('change', (e) => {
      e.stopPropagation(); // the radio remembers this itself
      radio.station = input.value;
    });
  }
  list.addEventListener('click', (e) => {
    const at = Number(e.target.closest('li')?.dataset.at ?? -1);
    if (at < 0) return;
    if (e.target.closest('.out')) radio.remove(at);
    else if (e.target.closest('.song')) radio.pick(at);
  });

  // While a file is over the page it says what will happen.
  let over = 0;
  const hide = () => {
    over = 0;
    delete document.body.dataset.drop;
  };
  const isFile = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
  addEventListener('dragenter', (e) => {
    if (!isFile(e)) return;
    over++;
    document.body.dataset.drop = '';
  });
  addEventListener('dragleave', () => --over <= 0 && hide());
  addEventListener('drop', hide);
  radio.drops(window);

  function draw() {
    const songs = radio.station === 'off' ? [] : radio.list();
    for (const input of document.querySelectorAll('[name="station"]')) input.checked = input.value === radio.station;
    const now = radio.now || songs.find((s) => s.playing)?.name || '';
    $('#playing').textContent = now || (songs.length ? 'In a moment' : EMPTY[radio.station] ?? '');
    const next = now ? after(songs) : '';
    $('#coming span').textContent = next ? `Then ${next}.` : '';
    $('#skip').hidden = songs.filter((s) => s.state !== 'refused').length < 2;
    $('#bring').hidden = false;
    $('#word').textContent = radio.word;
    // As many rows as there are songs, and the ones that are there already stay, or the focus would be lost.
    while (list.children.length > songs.length) list.lastChild.remove();
    while (list.children.length < songs.length) list.append(row());
    songs.forEach((s, i) => {
      const li = list.children[i];
      const [song, out] = li.children;
      li.dataset.at = i;
      li.className = `${s.playing ? 'on' : ''} ${s.state}`;
      song.firstChild.textContent = s.name;
      song.lastChild.textContent = s.state === 'refused' ? 'can’t be played' : s.state === 'listening' && radio.station === 'yours' ? 'listening to it' : s.seconds ? long(s.seconds) : '';
      song.setAttribute('aria-label', `Play ${s.name}`);
      out.hidden = radio.station !== 'yours';
      out.setAttribute('aria-label', `Remove ${s.name}`);
    });
  }

  function row() {
    const li = document.createElement('li');
    li.innerHTML = '<button type="button" class="song"><b></b><i></i></button><button type="button" class="out">Remove</button>';
    return li;
  }

  function changed() {
    tune.textContent = radio.now ? `Radio: ${radio.now}` : 'Radio';
    if (radio.word !== word) {
      word = radio.word;
      if (word) said(word);
    }
    if (seen()) draw();
  }
  radio.on(changed);
  changed();
  return { draw };
}
