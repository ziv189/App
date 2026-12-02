# Red Rising: the 3D build (Chapter 1 and the world)

Started 2026-12-02. The user asked: build the world precisely, with physics that fit it, make it feel massive, then build Chapter 1; use agents; make 3D assets in Tripo (unlimited, model **HD v3.5**, `family: hd`, `model_version: v3.5-20261108`); up to **30 Higgsfield credits** (Soul Cinema only, for characters); up to **30,000 ElevenLabs credits**.

## Decisions

- **Engine:** three.js in the browser (ES modules from cdn.jsdelivr.net, import map), no build step. The old 2D canvas game stays in `../game/` as the valley prototype.
- **Look:** 3D environments (Tripo) with hand-drawn 2D characters (Soul Cinema) standing in them as camera-facing sprites. The 3D parts are drawn like the approved art: cel-shaded toon materials, ink outlines from depth and normals, halftone dots in the shadows, a slight magenta/cyan misprint on edges, paper grain. Everything goes through one post-process so models, terrain and painted textures match.
- **Camera:** high three-quarter camera that follows the player (the game's top-down view), with a film-like cutscene camera. In the mine shaft the "top-down" camera looks straight down the shaft.
- **Scale:** 1 unit = 1 metre. Darrow at 16 is 1.75 m tall.
- **Physics (Mars):** gravity 3.71 m/s² (0.38 g). Own kinematic character controller: capsule against planes, boxes, cylinders and heightfields. Jumps are long, floaty arcs; falls are slow at first but a 100 m drop still reaches about 27 m/s, which kills.
- **Cutscenes play out in the engine:** actors (rigged models) with animations, camera moves, dialogue box with portrait, voice and subtitles. Never comic panels.

## Chapter 1 (book: Prologue and Chapter 1, "Helldiver")

1. **Prologue, the marble hall.** Cutscene. A vast hall of marble columns, 1,200 young Golds (instanced low-poly crowd), the Gold speaker (Augustus model) on a rostrum, Darrow (Gold) in the crowd. Voice-over, ending on Darrow's quiet vow. Hard cut to the title.
2. **Flashback, the hanging (Darrow aged 6).** Cutscene in the Common. Little Eo tucks a haemanthus into his father's boot; Kieran sobs; Leanna sings; Darrow doesn't cry. The hanging itself stays off-screen (only the boots, from a child's height). The foot-pulling custom is narrated.
3. **The shaft (playable).** A shaft about 1 km deep and about 18 m across. Darrow sits in the holster seat at the "elbow" of the clawDrill, about 100 m above its ten white-hot drill fingers; yellow sulfur lights ring the seat; helium-3 veins glint silver above; the crew hangs on lines 500 m up (tiny lamps).
   - **Drill game:** ten fingers on ten keys (A S D F G H J K L ;). Melt rock around the silver veins without hitting them; the heat gauge rises. Quota HUD: kg/h against Gamma's pace of 156.5 kg/h, 8 hours left (shift time runs fast).
   - **Pitvipers** climb the drill toward the heat; swat them.
   - **Radio:** Narol, Barlow, Kieran, Loran (voiced). Gas pocket ahead; Narol says stop; the argument; Darrow calls Narol a coward; the math (156.5 kg/h now, 227.6 kg/h after a 2.5 h scan delay).
   - **The leap:** jump down the 100 m gap between the shaft wall and the drill's body. Kick between wall and drill to bleed speed, dodge a pitviper nest, catch the gear above the fingers. Arrive too fast and you fall into the fingers (retry).
   - **The scan:** lower yourself feet-first between the white-hot drills toward the gas pocket; heat climbs; the suit bubbles and smells of burnt syrup. Cut to black: end of Chapter 1.

Dialogue: all original, written for the game. Nothing is quoted from the novel (12 early lines that did were rewritten and re-recorded).

## The world (open valley, Acts 3 and 4)

A 3D Institute valley built from `../game/src/data.js` (castle positions, rivers, roads, regions) and `../story/world.md`: a canyon in the Valles Marineris with walls 6 to 8 km high, gravity 0.37, two moons, Olympus floating overhead. Castles from the building art via Tripo, instanced trees and rocks, Gold Darrow (approved design) walking, running and jumping in Mars gravity.

## Asset pipeline

- **Tripo is only for the environment** (user, 2026-12-02): machines, buildings, props, terrain pieces. Text or image → Tripo HD v3.5 (`face_limit` kept low, about 20k to 60k) → GLB (meshopt) → engine.
- **Characters are 2D, from Soul Cinema** (Higgsfield, 30-credit budget): three-view A-pose sheets give the front, side and back sprites; animation and pose frames come from Soul Cinema sprite sheets; cut out from the off-white page. In the engine they are camera-facing billboards with blob shadows.
- **Crowds:** many instanced sprite billboards.
- **Textures:** GPT Image 2.5 (ElevenLabs), seamless.
- **Audio (ElevenLabs):** voices for every speaking part, sound effects, ambience loops and music.

## Folders

- `src/`: engine modules (`engine/…`) and scenes (`scenes/…`).
- `assets/models/`, `assets/anims/`, `assets/tex/`, `assets/audio/`, `assets/ui/`.
- `data/chapter1-script.json`: every line, who says it and the audio file.
- `tools/`: crop, convert and build scripts.

## Budgets and spend (update as you go)

| Service | Budget | Spent |
|---|---|---|
| Tripo | unlimited (HD v3.5) | see `assets/models/README.md` |
| Higgsfield (Soul Cinema) | 30 credits | about 2.4 (reference sheets and sprite sheets, 0.12 each) |
| ElevenLabs | 30,000 credits | about 14,112 charged: 1,344 for textures and skies, 12,768 for audio (including 1,445 to re-record 12 rewritten lines). Account usage could not be read through the connector, so check the ElevenLabs usage page. |

Charged rates seen on this account: `eleven_v4` speech 1 credit per character (direction tags count); sound effects about 3.3 credits a second; music about 15 credits a second; audio effects (radio filter, hall reverb) free. The pre-run estimates were higher (11 and 27.5 a second).

## Log

- 2026-12-02: Tripo test on Red Darrow (multiview, rig, walk retarget) worked, then the user said Tripo is only for the environment; that test model is not used. Tripo models face +X and are about 1 unit tall; scale and rotate them in the engine.
- 10 three-view A-pose reference sheets made in Soul Cinema: red-darrow-helmet, gold-darrow, augustus, gold-student, little-darrow, little-eo, kieran-boy, leanna-girl, darrow-mother, red-miner (`assets/chars/refs/`).
- 2026-12-02: Chapter 1 audio done (`assets/audio/`, 50 voice lines, 34 effects, 6 music tracks; cast in `manifest.json`). Radio lines use the `old_radio` filter; the Gold speaker has hall reverb.
- 2026-12-02: the 12 lines that quoted the novel were rewritten as original dialogue and re-recorded; the quote lists were removed from `red-rising/story/`.
- 2026-12-02: F03, F04 and F05 followed the novel's sentences too closely. They were rewritten in original words and play as captions with no voice, because the user chose not to spend credits on new recordings. Their old recordings were removed.
