# Rain Shadow, stage 1

One jump, one dune, gray boxes. A freeski game that runs in the browser, built from the game bible of 31 December 2026. Page numbers in the code (p.44) are pages of that bible.

The question stage 1 has to answer: is a straight air still fun after ten minutes? (p.73)

## Run it

```
npm install
npm run dev        open the address it prints in Chrome, Edge, Safari 26 or a new Firefox
npm run build      writes dist/, which works from any folder on any free host
npm test           the rules of the bible as tests, about half a minute
```

It needs WebGPU. There is no fallback on purpose (p.23).

## Play it

Click **Ski**. You are already rolling at Pour.

| | Keys | Controller |
|---|---|---|
| Feet | WASD, arrows | Sticks |
| Get small, let go at the edge to pop | Space | Both triggers |
| One hand: on the snow, or on a ski | Z, X | One trigger |
| Wind up your shoulders, let go to spin | Q, E | Bumpers |
| Push | Shift | A or Cross |
| Bail | B | B or Circle |
| Drop a marker (hold: it keeps your speed) | 1 | D-pad up |
| Back to the marker | 2 or R | D-pad down |
| Go, Map, Quit | Esc or P | Menu or Options |

If your marker lies below the jump, go back to it twice in a row and you start above the jump again. On Cruise that happens by itself when you run out of hill.

Lean back or forward as you let go and it is a flip. A flip to the side takes both sticks. Lean and wind up and it is a cork. Help level, legs, sound and the 60-second speed test are in the margin of the map.

On flat ground (p.55): lean and squeeze that hand to drag it. While it drags, wind up for a hand spin, or tap Push and you go over the top of that arm. Tap Push as you pop for a pole vault. Pull everything back with both hands down for a layback, tips in the air. On the crest of the dune (p.51, p.52): come slowly, press forward and wind up to spin on your tips until it gives way, or lean and squeeze one hand just before the edge to swing over your arm. At the bottom of the face, push both tips in for a trip flip (not on Cruise, where pushing forward only means go).

## Find your way in the code

```
index.html, src/main.js    the front door: photo, three words, map, and the loop
src/play.js                one skier, 240 steps a second, drawn between the last two
src/sim/                   the skiing. No three.js, no browser: it runs in Node and always gives the same answer
  numbers.js               every number the bible gives, in one place. Tune here first
  hands.js                 thumbs to body: what the three help levels really do
  skier.js                 one skier, and which of three things is going on: riding, flying or tumbling
  ride.js, snow.js, sand.js   skis on the ground. Nothing in sand.js is borrowed from snow
  setup.js, lip.js         crouching, winding up, leaning, and letting go at the right moment
  throw.js, air.js         the trick you throw, and the one law that turns it into flips, corks and twists
  jump.js, feet.js, land.js   leaving the ground, two feet and two hands up there, and what a landing costs
  tumble.js, marker.js     falling over, and being back for another try a second and a half later
  tricks.js, fall.js       names for what you did, reasons for what went wrong
  brink.js                 two tricks that only a dune's crest can do
  handplant.js             over one hand on flat snow
  pour.js, shortshift.js   the shape of the jump and the dune. world.js puts them side by side
src/view/                  everything you see. ground.js draws the same height the skis ride on, slump.js sinks it with the crest
  glide.js                 the camera. spray.js and tracks.js are what the skis throw and leave
  body.js, body/           the skier. poses.js holds every pose, most of them measured joint by joint in the clips;
                           layers.js says when each one is used, and springs take the body there
src/audio/                 every sound, made on the spot from noise and waves
src/input/                 keys, controller, rumble
src/ui/                    the few words, Odile's map, settings
src/perf/                  the 60-second run, its four numbers, and drawing smaller when frames run late
test/                      the bible as tests, one file for each topic. coach.js tells the skier what to do, bots.js plays.
                           body.test.js and camera.test.js look at what you see: nothing snaps, nothing is out of the picture
tools/                     shoot.mjs films a bot, photo.mjs takes the opening photo, speed.mjs runs the speed test
```

`skier.on(type, a, b, c)` hears everything the moment it happens:
`push(gain)`, `pop(strength, error)`, `takeoff(popped, error)`, `land(drop, grade, name)`, `knees`, `fall(impact, kind, skis that came off)`, `thump(speed)`, `grab`, `trip`, `pivot`, `slab(1 or 0)`, `crumble(amount)`, `kick(1 right hand, -1 left: pushing off to go over it)`, `plant(1 right arm, -1 left)`, `marker(1 if it keeps your speed)`, `back(1 if nobody asked for it)`, `arrive`, `place(name)`. A pop error under 0.05 is perfect, late is positive.

## Rules for whoever builds stage 2

1. Stop after each stage so Ziv can play it (p.73).
2. `three/webgpu` and `three/tsl` only. No WebGLRenderer, ShaderMaterial or EffectComposer (p.23).
3. No credits: no paid generators, no paid packs, no Higgsfield. Reference videos never go into the game (p.4).
4. The skiing lives in `src/sim` and never knows about drawing. If a test and the game disagree, fix the game.
5. Make nothing new while skiing: no objects, no closures, no strings in a frame (p.22).
6. Nothing on the screen while skiing except one line on the left (p.7).
7. After every change run `npm test`, then the 60-second test on a real computer, and look at pictures (p.23).

## Fonts

Overpass and La Belle Aurore, both under the SIL Open Font License. The licences are next to the files in `src/ui/fonts/`.
