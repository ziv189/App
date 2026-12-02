# Brief: build the open-world valley (the Institute valley in 3D)

You are building one scene of the user's Red Rising fan game, a browser game in three.js (no build step, ES modules, three@0.160.0 from jsdelivr via an import map). The user asked to "build the world precisely with physics that fit the world and make the world feel massive". Another session is writing Chapter 1's scenes (prologue, flashback, shaft) at the same time; **you own only the valley**.

Game folder: `/home/user/App/red-rising/game3d/`. Read first:
- `PLAN.md` (decisions), `src/main.js` (how scenes are loaded), and the engine you must use:
  `src/engine/renderer.js` (ComicRenderer, `toonify`, `toonGradient`, `LAYER_SPRITES`), `src/engine/physics.js` (Mars gravity 3.71 m/s², `PhysicsWorld`, `Body`, `HeightField`, `Box`, `Cylinder`), `src/engine/sprites.js` (`AtlasActor`, `SpriteActor`, `blobShadow`), `src/engine/assets.js` (`model(id, {size, yaw})`, `texture(path, {repeat})`, `json`), `src/engine/audio.js`, `src/engine/input.js`, `src/engine/ui.js`.
- Story and geography: `/home/user/App/red-rising/story/world.md` (the valley, castles, distances) and the 2D prototype's map data `/home/user/App/red-rising/game/src/data.js` (PLACES, LANDMARKS, REGIONS, RIVERS, ROADS, ZONE_NAMES, START; positions are in percent of the map, x east, y south).

**Don't edit existing files** in `src/engine/`, `src/main.js`, `src/page.html` or other scenes. You may add new files: `src/scenes/valley.js` (required), `src/data/valley-data.js`, and helpers like `src/engine/terrain.js` if useful.

## The scene contract
`src/scenes/valley.js` must `export default async function (game)` and return `{ scene, camera, update(dt, t), run(), dispose() }`:
- `scene`: a new `THREE.Scene` you build. `camera`: a `THREE.PerspectiveCamera` you control (near 0.5, far about 60000; set `game.camLook` too).
- `update(dt, t)` runs every frame (player, camera, physics via `game.physics`, streaming, HUD).
- `run()` returns a Promise: start the music and ambience, fade in (`game.ui.fade(0, 1)`), show help, and resolve with `'title'` when the player presses Escape.
- `dispose()` frees what you created (`game.physics` is cleared by main.js).
- `game.input` (`axis()`, `down(code)`, `pressed(code)`, `mouse.wheel`), `game.audio` (`music(id)`, `loop(name, id, vol, {bus:'amb'})`, `loopVolume`, `sfx(id)`), `game.ui` (`meter`, `toast`, `setHelp`, `showHud`, `setPrompt`), `game.renderer.fx` (post uniforms; leave defaults).

## Scale (real metres; 1 unit = 1 m)
The 2D map is 6000 x 7600 px; use **6 m per px**, so the valley is **36 km wide (x) and 45.6 km long (z)**. Map percent → world: `x = (px - 50) * 360`, `z = (py - 50) * 456`. Check: Castle Mars (46, 28.5) to Phobos Tower (38.5, 38.4) is about 5.3 km, matching the book's "about 5 km".

## Terrain (precise and massive)
Write one height function `h(x, z)` in metres from the map data:
- Valley floor near 0 m with gentle rolling noise (±15 m), river channels carved 8–14 m deep along RIVERS (width from `w` in px × 6 m), flat water surfaces (a toon water material) in them; the sea (south, py > 96) as water at y = -6.
- `highlands` region: plateau 120–300 m with rolling hills; Castle Mars sits on a crag about +60 m above the plateau.
- `foothills` (west): mountains rising to 1,500–2,500 m peaks; `north`: snowy pine country rising to 600–1,500 m toward the north wall.
- **The canyon walls** (`westwall`, `eastwall`, `north` edges): nearly vertical cliffs climbing to **6,000–8,000 m** within 2–4 km of their foot (this is the Valles Marineris; it is what makes the world feel massive: the walls fill the sky from everywhere). Layered rock strata, snow on top.
- Use deterministic fbm noise (write a small simplex or value noise).
- Smooth region borders (use distance to the polygon edges, not hard inside/outside).

Rendering: a static **far mesh** over the whole world (about 400 x 500 vertices) plus a **near mesh** (about 2–3 m spacing, about 600–900 m across) that re-centres on the player on a snapped grid and samples the same `h`. Lower the far mesh a few metres under the near mesh's footprint (e.g. in `onBeforeCompile`) so they don't fight. Colour by region and slope with the textures in `assets/tex/` when they exist (`grass`, `dirt_path`, `cliff_rock`, `snow`, `forest_floor`, `sand`; a texture helper is making them now, so fall back to flat colours if a file is missing), toon-shaded (use `toonGradient()` from the renderer). Exponential fog with a warm haze for distance, a sky (`assets/tex/sky_day.webp` equirectangular on a large sphere if present, else a gradient) and a sun.

**Olympus**, the floating mountain, hangs about 2,000 m up over (52.3, 54): `assets.model('olympus')` (Tripo model, scale to about 1,600 m) or a fallback (an upside-down rocky cone with white buildings on top).

## Places
Put the castles and landmarks from LANDMARKS at their map positions, on the terrain, scaled real-size, using the Tripo models (ids in `data/environment-models.json`: `castle_mars`, `castle_minerva`, `castle_diana`, `castle_ceres`, `castle_apollo`, `castle_jupiter`, `castle_pluto`, `castle_juno`, `castle_vulcan`, `castle_venus`, `castle_mercury`, `castle_bacchus`, `phobos_tower`, `deimos`, `northfort`, `hillfort`, `bridge`, `camp`). Another helper is making these GLBs right now into `assets/models/` with `assets/models/manifest.json`; `assets.model(id)` returns null for any that don't exist yet, so give every place a simple procedural fallback (walls, towers) and keep the code working either way. Castles need colliders (boxes/cylinders from their size) so the player can't walk through them, but leave the gate side open.

Trees and rocks: Tripo models `tree_pine`, `tree_giant`, `tree_olive`, `boulder` (fallbacks: cones/cylinders/icosahedrons). Scatter them deterministically per 200 m cell, by region (Greatwoods: dense giant trees; north: pines; highlands: sparse pines and boulders; Minerva's hills east: olives), with instancing, only within about 2.5 km of the player, re-populating as the player moves. Add tree trunks near the player as `Cylinder` colliders.

## The player (Gold Darrow)
`AtlasActor` with `assets/chars/player.webp` and `assets/chars/player.json` (anims: walk_down, walk_up, walk_side, idle_down, attack_side, attack_down; drawn for a high three-quarter camera, so they look right with yours). Pick the animation from the movement direction relative to the camera (side frames flipped for left). Height 1.85 m.

Movement with **Mars physics** (`game.physics` gravity 3.71): walk 3.2 m/s, run (Shift) 7 m/s, long low-gravity leaps: Space launches at about 4.6 m/s (about 2.9 m apex, about 2.5 s in the air), sprint-jumps carry far. Acceleration-based so it feels weighty, with little air control. Slopes steeper than about 50° slide you down. Water slows you to wading speed. Use a `Body` with a `HeightField` collider sampling `h` (or the near mesh) so the feet sit exactly on the drawn ground. Start at START (46, 30.6) near Castle Mars.

Camera: high three-quarter follow camera (pitch about 50–60°, distance 12–16 m), smooth; mouse wheel zooms from 6 m to 400 m; Q/E (or right-mouse drag) turn it. **Tab** toggles a "map" camera that rises to about 6,000 m over the player and looks down the whole valley (press Tab again to drop back). Never let the camera go under the terrain.

## HUD and sound
`game.ui.meter('zone', 'Zone', name)` from ZONE_NAMES by region, and the nearest landmark's name and distance (`Castle Mars · 1.2 km`). `game.ui.setHelp(...)` with the controls. Audio ids (an audio helper is making them into `assets/audio/` now; missing ones are skipped by the audio system): music `mus_valley`; ambience `amb_valley` (`loop('amb', 'amb_valley', 0.7, {bus:'amb'})`), `amb_forest` in the Greatwoods, `water_river` by distance to rivers; footsteps `step_grass` every stride on the ground; `jump_land` on hard landings.

## Performance
The renderer draws the scene twice (normals, then colour), then a post pass. Keep total triangles drawn under about 1.5 M, use instancing, `frustumCulled` where it helps, no shadows maps (the toon look doesn't need them; use blob shadows for sprites).

## Testing
Serve the folder and screenshot with the preinstalled Playwright + Chromium (SwiftShader WebGL, slow; use a small viewport like 960x540):
```
cd /home/user/App/red-rising/game3d && python3 tools/build_page.py && (python3 -m http.server 8123 >/dev/null 2>&1 &)
```
then a Node script with `require('playwright')` that opens `http://localhost:8123/index.html#scene=valley`, waits for `window.__game.current` and a few seconds, simulates keys (`page.keyboard.down('KeyW')`), and takes screenshots; also read `window.__game` state and the console errors. Look at your screenshots and fix problems. Take at least: start view, walking, a jump mid-air, the map view (Tab), and a view toward the canyon walls.

## Report back (short)
What you built, how to control it, what fell back because models or textures were missing, the frame-time you measured in the headless browser if any, and the screenshot paths.
