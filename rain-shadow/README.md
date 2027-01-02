# Rain Shadow

A freeski game that runs in the browser, built from the game bible of 31 December 2026. Page numbers in the code (p.44) are pages of that bible. Stage 1 was one jump and one dune. Now the whole mountain stands around them, 6 by 4 kilometers: all 64 spots of the bible's map, its 14 stops and 6 lifts, and 40 places that are not in the bible. Five of those are the south side of Salt Lick Park: an easy, a medium and a hard line of jumps, a spine, and one gap that is almost too far. No art yet on purpose. First it has to be right to ski.

## Run it

```
npm install
npm run dev        open the address it prints in Chrome, Edge, Safari 26 or a new Firefox
npm run build      writes dist/, which works from any folder on any free host
npm test           the rules of the bible as tests, and a test rider in every region. One to two minutes
```

It needs WebGPU. There is no fallback on purpose (p.23).

## Play it

Click **Ski**. You are already rolling at Pour.

| | Keys | Controller |
|---|---|---|
| Feet | WASD, arrows | Sticks |
| Get small, let go at the edge to pop | Space | Both triggers |
| One hand: on the snow, or on a ski | Z, X | One trigger |
| Tail press, nose press | S and Down, W and Up | Both sticks back, both forward |
| Slash | S and A or D, short | Stick back and to the side |
| Wind up your shoulders, let go to spin | Q, E | Bumpers |
| Push | Shift | A or Cross |
| Bail | B | B or Circle |
| Drop a marker (hold: it keeps your speed) | 1 | D-pad up |
| Back to the marker | 2 or R | D-pad down |
| Hold on: at the foot of a lift it takes you up | F | Y or Triangle |
| Go, Map, Quit | Esc or P | Menu or Options |
| The map | M | |

**Getting around.** The map has every place on it. Point at one and the margin says what there is to do, click it and you are there. `From above` shows the same places on the mountain itself. Ink is from the bible, pencil stars are ideas of ours.

**Rails.** Ski at one, hold Space and let go at the edge before it. You slide by yourself. Sideways keeps your balance (Cruise does that for you), the shoulders turn you around on it, and letting go of a crouch pops you off. Hold a shoulder and you keep turning until you let go, or until the end comes and the turn carries you off. Lean back or forward as you pop and you go over, if there is air behind it, and on a long tube you can come back down on the same one. Both sticks forward as you come down on something short is a tip tap, and back a tail tap.

**Between two jumps.** A combination lives five seconds on plain snow, and everything you do on purpose winds its clock up again. Press one end of the skis and wind up in it: a short wind-up is a butter 180, a full one throws you off the snow for a whole turn. Wind up and let go for half a turn, and tap the same shoulder while the skis come round for a 360, a 540, a 720. Slash for a moment and ride on. Crouch and let go for a hop. Drag a hand, lay back, go over your hand, ride backward, ski close to the trees. The same again helps only half as much, until the next jump. Slash until you stand still and what you have is yours, with a tenth on top.

**Walls and pipes.** Hold one side to carve up that wall, hold the other to come back down.

**Falling.** Near your marker you are back on it a second and a half later. Further than 260 m away you get up near where you fell and ski on. If your marker lies below a jump, go back to it twice in a row and you start above the jump again. On Cruise that happens by itself when you run out of hill.

**Cruise** is the level with the most help, and where keyboards start. It lands you, finds the gaps between trees, and brushes off speed in time when you would fly past a landing.

Lean back or forward as you let go and it is a flip. A flip to the side takes both sticks. Lean and wind up and it is a cork. Help level, legs, sound and the 60-second speed test are on the back of the map.

On flat ground (p.55): lean and squeeze that hand to drag it. While it drags, wind up for a hand spin, or tap Push and you go over the top of that arm. Tap Push as you pop for a pole vault. Pull everything back with both hands down for a layback, tips in the air. On the crest of the dune (p.51, p.52): come slowly, press forward and wind up to spin on your tips until it gives way, or lean and squeeze one hand just before the edge to swing over your arm. At the bottom of the face, push both tips in for a trip flip (not on Cruise, where pushing forward only means go).

## Find your way in the code

```
index.html, src/main.js    the front door: photo, three words, map, and the loop
src/play.js                one skier, 240 steps a second, drawn between the last two, and everything that watches them
src/sim/                   the skiing. No three.js, no browser: it runs in Node and always gives the same answer
  numbers.js               every number the bible gives, in one place. Tune here first
  hands.js                 thumbs to body: what the three help levels really do
  skier.js                 one skier, and which of four things is going on: riding, flying, sliding on a rail or tumbling
  ride.js, snow.js, sand.js   skis on the ground. Nothing in sand.js is borrowed from snow
  steep.js, vert.js        walls and pipes: carving up, pumping, over the edge and back in
  rail.js, rail*.js        getting on, staying on, turning, getting off, and what it was called
  care.js                  what Cruise does for you: it looks ahead and brakes in time
  setup.js, lip.js         crouching, winding up, leaning, and letting go at the right moment
  throw.js, air.js         the trick you throw, and the one law that turns it into flips, corks and twists
  jump.js, feet.js, land.js   leaving the ground, two feet and two hands up there, and what a landing costs
  tumble.js, marker.js     falling over, being back for another try, or getting up where you fell
  tricks.js, fall.js       names for what you did, reasons for what went wrong
  press.js, brink.js, handplant.js   up on one end of the skis and round on it, a dune's crest, and over one hand
  links.js                 what you do between two jumps and on steel, and what it is worth to a combination (score.js)
  lift.js, traffic.js      holding on to a lift, and meeting something that moves
  world.js                 one height for everything: what the skis ride on and what you see
src/sim/land/              the mountain
  mountain.js, map.js      its natural shape, read off the contour lines of the bible's map. noise.js roughens it
  jobs.js, shapes.js       big jobs on the ground itself, and everything that stands on it. profile.js is the pen they are drawn with
  rails.js, things.js      rails as lines in space, and posts, boxes, wires, signs
  forest.js, hits.js       where the trees are, and small natural kickers
  movers.js, wind.js       what moves by itself, and the gusts at Loudmouth
  places.js                every place on the map. kit.js is what a region gets to build with
  regions/                 who builds what: one file or a few for every region. Change a jump here
src/view/                  everything you see
  ground.js, rings.js      the mountain in ten rings around you, fine in the middle
  nets.js, weave.js        everything that was built, as triangles that follow its real shape
  forest.js, woods.js      near, middle and far trees. things.js and things/: rails, lamps, signs, huts, lifts
  glide.js, above.js       the camera behind you, and the one in the sky
  spray.js, tracks.js      what the skis throw and leave
  body.js, body/           the skier. poses.js holds every pose, most of them measured joint by joint in the clips;
                           layers.js says when each one is used, and springs take the body there
src/audio/                 every sound, made on the spot from noise and waves
src/input/                 keys, controller, rumble
src/ui/                    the few words, Odile's map (sheet.js, paper.js), settings
src/perf/                  the 60-second run, its four numbers, and what happens when frames run late: a smaller picture, then
                           fewer things (`calm` in play.js)
test/                      the bible as tests, one file for each topic, and one for each region (land.*.test.js).
                           coach.js tells the skier what to do, bots.js plays
tools/                     chart.mjs    a gray picture of any place from above, in a second, without a browser
                           try.mjs      a test rider skis any line and says what happened
                           links.mjs    riders who never stop doing something: how long does a combination live, and who falls
                           check.mjs    every start, every rail, and tourists all over the mountain
                           see.mjs      a picture from any camera. shoot.mjs films a bot, speed.mjs runs the speed test
```

`skier.on(type, a, b, c)` hears everything the moment it happens:
`push(gain)`, `pop(strength, error)`, `takeoff(popped, error)`, `land(drop, grade, name)`, `knees`, `fall(impact, kind, skis that came off)`, `thump(speed)`, `grab`, `trip`, `pivot`, `slab(1 or 0)`, `crumble(amount)`, `kick(1 right hand, -1 left: pushing off to go over it)`, `plant(1 right arm, -1 left)`, `rail(drop, material, name)`, `swap(1 or -1, what it is called)`, `offrail(popped)`, `spot(how many turns)` opening up now lands the trick, `brush(x, y, z)` a tree, `shed(speed)` a roof or a cornice, `gust(strength)`, `marker(1 if it keeps your speed)`, `back(1 if nobody asked for it)`, `arrive`, `place(name)`. A pop error under 0.05 is perfect, late is positive.

## How it looks, and how to make it again

It is the last light of the day. The sun stands still, so most of the light is worked out ahead of time. Everything in `public/real/` comes out of a script in `art/`, run with Blender as a Python module (`pip install bpy`): the sky and the light (`sky.py`, `light_up.py`, `light.py`), the color of the film (`grade.py`), the snow (`snow*.py`), the spruces (`spruce*.py`), the park (`things_*.py`), the skier (`skier*.py`) and the clouds of snow (`powder*.py`). The first lines of each file say what it needs. `art/SOURCES.md` lists the free photos behind it. What the game does with them is in `src/view/real/`. Their numbers are packed (`tight.py`), and `python art/tight.py public/real/*.json` does that for files written by an older script. Everything in the folder is fetched as soon as the page is open, while the mountain is being built (`files.js`), and large pictures are packed once more on the graphics chip, to a quarter of their size there (`press.js`).

If you change the ground, trees or poles in Salt Lick Park, run `node tools/place.mjs`, then `art/light_up.py` and `art/light.py`, or the shadows stay where they were.

## Build something

Open the file of a region in `src/sim/land/regions/`. Everything is in meters from the north-west corner of the map, x to the east and z to the south, the same numbers as on the bible's map. `k.jump`, `k.ramp`, `k.pipe`, `k.ridge`, `k.cliff`, `k.house`, `k.rail` and the others are explained in `land/shapes.js` and `land/rails.js`. Look at it with `node tools/chart.mjs 1740 3300 120`, ski it with `node tools/try.mjs pour --pop`, and run `node --test test/land.park.test.js`.

## Rules for whoever builds the next stage

1. Stop after each stage so Ziv can play it (p.73).
2. `three/webgpu` and `three/tsl` only. No WebGLRenderer, ShaderMaterial or EffectComposer (p.23).
3. No credits: no paid generators, no paid packs, no Higgsfield. Reference videos never go into the game (p.4).
4. The skiing lives in `src/sim` and never knows about drawing. If a test and the game disagree, fix the game.
5. Make nothing new while skiing: no objects, no closures, no strings in a frame (p.22).
6. Nothing on the screen while skiing except one line on the left (p.7).
7. After every change run `npm test`, then the 60-second test on a real computer, and look at pictures (p.23).

## Fonts

Overpass and La Belle Aurore, both under the SIL Open Font License. The licences are next to the files in `src/ui/fonts/`.
