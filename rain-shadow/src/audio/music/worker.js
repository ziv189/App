// The one who draws the music and listens to songs, away from the game: a worker. It is asked for one track at a time, so
// that what is needed first can come first.
//
//   in   { draw: number of the piece, track }         out  { piece, track, rate, channels }
//   in   { listen: id, channels, rate }               out  { heard: id, song }
//
// The first thing it says is { pieces }: everything about them but the notes.

import { draw } from './draw.js';
import { hear } from './hear.js';
import { PIECES } from './pieces.js';
import { aboutOf } from './way.js';

self.postMessage({ pieces: PIECES.map(aboutOf) });

self.onmessage = ({ data }) => {
  if (data.track) {
    const { rate, channels } = draw(PIECES[data.draw], data.track);
    self.postMessage({ piece: data.draw, track: data.track, rate, channels }, channels.map((c) => c.buffer));
  } else {
    let song = null;
    try {
      song = hear(data.channels, data.rate);
    } catch {} // it can be played all the same
    self.postMessage({ heard: data.listen, song });
  }
};
