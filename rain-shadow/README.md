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
| Push, a step as on skates | Shift | A or Cross |
| Bail | B | B or Circle |
| Drop a marker (hold: it keeps your speed) | 1 | D-pad up |
| Back to the marker | 2 or R | D-pad down |
| Hold on: at the foot of a lift it takes you up | F | Y or Triangle |
| Go, Map, Quit | Esc or P | Menu or Options |
| The map | M | |
| Next song | N | |

**Getting around.** The map is two drawings on one sheet: the park from close up, with its seven parts as headings, and the whole mountain behind it. Point at a place and the margin says what there is to do, click it and you are there. `From above` shows the same places on the mountain itself. Q and E lead through the parts of the park first, then through the rest of the snow, then the sand. A secret way gets its star when you have skied into it.

**Points.** On the left, under the name of the trick: what the last thing brought and what everything in this combination is multiplied with, then the big number, which is all of it together, and a black line that is your time. The line under it fills up, in the color of what comes next. When it is full you are in flow, or on its next level, and beside the big number stands what flow makes of it. When it is yours, the number shoots up to that. Then come what is already yours and the best combination anybody made in this part of the park on this computer. A new player is told eleven things in the first minutes, each once and a moment before it can be used.

**Radio.** On the back of the map. Hollis AM plays our own six pieces, Yours plays files from your computer: bring them with the button, or drop them anywhere on the page, also while you ski. They are kept in this browser and go nowhere else.

**Rails.** Ski at one, hold Space and let go at the edge before it. You slide by yourself. Sideways keeps your balance (Cruise does that for you), the shoulders turn you around on it, and letting go of a crouch pops you off. Hold a shoulder and you keep turning until you let go, or until the end comes and the turn carries you off. Lean back or forward as you pop and you go over, if there is air behind it, and on a long tube you can come back down on the same one. Both sticks forward as you come down on something short is a tip tap, and back a tail tap.

**Between two jumps.** A combination lives five seconds on plain snow, and everything you do on purpose winds its clock up again. Press one end of the skis and wind up in it: a short wind-up is a butter 180, a full one throws you off the snow for a whole turn. Wind up and let go for half a turn, and tap the same shoulder while the skis come round for a 360, a 540, a 720. Slash for a moment and ride on. Crouch and let go for a hop. Drag a hand, lay back, go over your hand, ride backward, ski close to the trees. The same again helps only half as much, until the next jump. Slash until you stand still and what you have is yours, with a tenth on top.

**When to let go.** Get small to turn faster. At some point the head of the skier snaps round to the snow and stays on it: that is where letting go lands the trick. The body does the rest. On Cruise a spin you threw ends on a half turn even if you never get small at all.

**Points.** From 100 for a half turn to over a million. What you do is worth how hard it is, times how well you held it, times how you came down, and everything new in a combination raises the number that all of it is multiplied with: hard things by one, easy ones and what you do on the snow by less. A big enough combination is flow (see below). A fall takes the combination, and so does going back to the marker in the air. The same trick again pays half, and it stays tired for about a dozen other tricks, so the same jump from the marker twenty times is worth next to nothing. About this much is in one run down one short line: 500 to 7,000 for somebody who has never done it, and 10,000 to 200,000 for a good one, who sees the first level there now and then. All of Seven Courses without a pause is two to four million for a good one, and up to forty for the best of our bots, who reaches the fourth level there in every second run and on a short line never (`node tools/links.mjs seven --who superb`).

**Flow** piles up, and what counts for it is the combination before flow multiplies it (`FLOW_AT` in `src/sim/score.js`). In every level you stay behind in the air, and every one throws you higher than the one before, rails and pipes as well. Flow runs out if you do nothing hard enough for the level you are on, and then what is running is yours.

| Level | From | Points | Faster | How it comes | What you see |
|---|---|---|---|---|---|
| 1 | 50,000 | x3 | 20% | at once | the world turns gray, and only you keep your color |
| 2 | 150,000 | x5 | 30% | a dive into your goggles: eye, brain, heart | the colors come back, and blue threads stand around the edge |
| 3 | 400,000 | x10 | 40% | a dive into the star on your chest: blood and lungs | embers beside the blue |
| 4 | 1,000,000 | x20 | 50% | a dive into the top of your head: the fibers of the brain | everything in all colors, and those who stay behind are a rainbow |

A dive waits for a calm moment and costs nothing: the mountain nearly stands still meanwhile. The first one of each level in a run is long, after that it is short, and any key ends it. Two levels at once are one dive, the higher one. With a steady horizon (back of the map) all of them are short and calm.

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
  score.js, rush.js        points, combinations and the four levels of flow, and what flow does to your speed and to a lip
  links.js                 what you do between two jumps and on steel, and what it is worth to a combination (score.js)
  event.js                 the Bake-Off: three runs, judges and seven others. Where it begins and ends is in regions/park-contests.js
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
  flow/                    what flow looks like. flow.js flies the camera and sets the numbers, when.js knows when, dives.js says what a dive has
                           to answer (dive.js into the eye, blood.js, fibers.js), plate.js is what they are drawn with, echo.js are those
                           who stay behind, blocks.js the landing. The edge of the picture is in real/film.js
  body.js, body/           the skier. poses.js holds every pose, most of them measured joint by joint in the clips;
                           layers.js says when each one is used, and springs take the body there
src/audio/                 every sound, made on the spot from noise and waves
src/input/                 keys, controller, rumble
src/ui/                    the few words, the points (points.js, best.js), the radio on the back of the map (radio.js), settings
  hints.js, learned.js     what a new player is told, and when
  sheet.js, sheet/         the map: chart.js is one drawing with its dots, park.js and zones.js the seven parts of the park
  paper.js, parkpaper.js   the two drawings. Both ask the ground, the jumps and the rails, so what you build is on them
  runs.js, board.js        competitions: a few words, the table of eight, and what the board at the finish says
src/perf/                  the 60-second run, its four numbers, and what happens when frames run late: a smaller picture, then
                           fewer things (`calm` in play.js)
test/                      the bible as tests, one file for each topic, and one for each region (land.*.test.js).
                           coach.js tells the skier what to do, bots.js plays. page.js opens the whole game without a browser.
                           play.test.js and bare.test.js play stories in it, and levels.test.js skis Seven Courses through
                           all four levels of flow
tools/                     chart.mjs    a gray picture of any place from above, in a second, without a browser
                           try.mjs      a test rider skis any line and says what happened
                           links.mjs    riders who never stop doing something: how long does a combination live, and who falls
                           flow.mjs     any moment of any dive, and a jump in every level of flow, without the mountain
                           check.mjs    every start, every rail, and tourists all over the mountain
                           see.mjs      a picture from any camera. shoot.mjs films a bot, speed.mjs runs the speed test
```

`skier.on(type, a, b, c)` hears everything the moment it happens:
`push(gain)`, `pop(strength, error)`, `takeoff(popped, error)`, `land(drop, grade, name)`, `knees`, `fall(impact, kind, skis that came off)`, `thump(speed)`, `grab`, `trip`, `pivot`, `slab(1 or 0)`, `crumble(amount)`, `kick(1 right hand, -1 left: pushing off to go over it)`, `plant(1 right arm, -1 left)`, `rail(drop, material, name)`, `swap(1 or -1, what it is called)`, `offrail(popped)`, `spot(how many turns)` opening up now lands the trick, `brush(x, y, z)` a tree, `shed(speed)` a roof or a cornice, `gust(strength)`, `marker(1 if it keeps your speed)`, `back(1 if nobody asked for it)`, `arrive`, `place(name)`. A pop error under 0.05 is perfect, late is positive.

`play.judge(fn)` hears about the competitions: `start`, `finish` (under the arch, or after a fall), `mark` a moment later, and `end`. What it gets is `play.event.now`: `key`, `name`, `run` (1 to 3), `going`, `time`, `marks`, `best`, `place` (1 to 8), `others` with their names and marks, and `parts`, what the last mark is made of. Between two runs `skier.travel(now.key)` brings you back up to the gate. When it is over, `play.event.last` keeps it.

## How it looks, and how to make it again

It is the last light of the day. The sun stands still, so most of the light is worked out ahead of time. Everything in `public/real/` comes out of a script in `art/`, run with Blender as a Python module (`pip install bpy`): the sky and the light (`sky.py`, `light_up.py`, `light.py`), the color of the film (`grade.py`), the snow (`snow*.py`), the spruces (`spruce*.py`), the park (`things_*.py`), the skier (`skier*.py`) the clouds of snow (`powder*.py`), and the bones, the heart, the lungs and the fibers of the brain you dive through (`chest.py`, `heart.py`, `blood_lungs.py`, `fibers.py`, from the scan of a real body whose makers want to be named: `art/SOURCES.md`) and the artery between them (`blood_vessel.py`). The first lines of each file say what it needs. `art/SOURCES.md` lists the free photos and the scan behind it. What the game does with them is in `src/view/real/`. Their numbers are packed (`tight.py`), and `python art/tight.py public/real/*.json` does that for files written by an older script. Everything in the folder is fetched as soon as the page is open, while the mountain is being built (`files.js`), and large pictures are packed once more on the graphics chip, to a quarter of their size there (`press.js`).

The skier wears what is on the owner's sheet: blue hockey jersey, white hoodie, wide jeans, silver chain. `skier_cut.py` and `skier_fit.py` are the patterns, `skier_hang.py` hangs them on the body in three poses (a quarter of an hour, and only needed after the patterns or the skeleton have changed), `skier_sew.py` draws everything on them, and `skier.py` puts it all together in three minutes. The number on the jersey is `NUMBER` in `skier_marks.py`. The colors of the cloth are at the top of `src/view/real/skierlook.js`, those of helmet, gloves and skis at the top of `skier_gear_*.py`. What isn't cloth has files of its own: `skier_gear_make.py` writes them in a minute, `node tools/gear.mjs` shows them from near. `node tools/skier.mjs` makes close pictures in seconds. `node tools/sheet.mjs` puts the skier beside the sheet: same pose, same cameras, same size, with a table of what differs. The shapes of the sheet, traced and in meters, are in `art/sheet_shapes.json`. There are no poles unless you ask for them on the back of the map.
The big things of the seven zones, the stadium, the giant tap, The Kitchen, the marten and the rest, come out of `things_arena.py`, `things_marks.py`, `things_street.py` and `things_wood.py`. `src/view/things/zones.js` finds their places by the names they have in the simulation. What has a model for every distance is marked `unseen` there, so the ground does not draw it a second time. The people on the stands are eight bodies from `crowd.py`; `src/sim/cheer.js` says how excited they are, and both `src/view/things/crowd.js` and `src/audio/crowd.js` listen to it. The light of the four towers is `src/view/real/floods.js`. The big board asks `play.board.read()` what to say (`src/view/things/screen.js`).

If you change the ground, trees or poles in Salt Lick Park, run `node tools/place.mjs`, then `art/light_up.py` and `art/light.py`, or the shadows stay where they were.

## Build something

Open the file of a region in `src/sim/land/regions/`. Everything is in meters from the north-west corner of the map, x to the east and z to the south, the same numbers as on the bible's map. `k.jump`, `k.ramp`, `k.pipe`, `k.ridge`, `k.cliff`, `k.house`, `k.rail` and the others are explained in `land/shapes.js` and `land/rails.js`. Look at it with `node tools/chart.mjs 1740 3300 120`, ski it with `node tools/try.mjs pour --pop`, and run `node --test test/land.park.test.js`.

## Rules for whoever builds the next stage

1. Stop after each stage so Ziv can play it (p.73).
2. `three/webgpu` and `three/tsl` only. No WebGLRenderer, ShaderMaterial or EffectComposer (p.23).
3. No credits: no paid generators, no paid packs, no Higgsfield. Reference videos never go into the game (p.4).
4. The skiing lives in `src/sim` and never knows about drawing. If a test and the game disagree, fix the game.
5. Make nothing new while skiing: no objects, no closures, no strings in a frame (p.22).
6. Nothing on the screen while skiing except one column on the left: one line, and the points (p.7).
7. After every change run `npm test`, then the 60-second test on a real computer, and look at pictures (p.23).

## Fonts

Overpass and La Belle Aurore, both under the SIL Open Font License. The licences are next to the files in `src/ui/fonts/`.
