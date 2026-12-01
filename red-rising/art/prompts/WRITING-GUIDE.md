# Writing Prompt Entries

The prompts are generated from JSON entries in `data/*.json` by `build.py`. The script adds the house style to every entry: the opening line, the Style paragraph, the Lighting paragraph and the closing line about what to avoid. So an entry only describes **what is in the picture**.

## Entry format

Each data file is a JSON list of entries:

```json
{
  "id": "CH-058",
  "title": "Cassius au Bellona",
  "type": "character_sheet",
  "model": "Soul Cinema",
  "aspect": "21:9",
  "reference": "",
  "notes": "",
  "pronoun": "his",
  "subject": "a tall, broad-shouldered young man in his late teens ...",
  "colors": "golden hair, white smile, black and gold cloth"
}
```

| Field | Needed for | What to write |
|---|---|---|
| `id` | all | Two letters, a dash, three digits, from your range in [REGISTRY.md](REGISTRY.md). |
| `title` | all | A short name for the heading. |
| `type` | all | One of the types below. |
| `model`, `aspect` | all | See the defaults table. The aspect ratio must be one the model accepts. |
| `background` | optional | `"transparent"`, only with GPT Image 2.6 or Seedream 5.5. |
| `reference` | optional | Images to attach, as IDs with names: `"CH-001 (Darrow)"`. Soul Cinema takes at most one. Use an empty string for none. |
| `notes` | optional | One short sentence for the user, such as "Not described in the book; designed to fit the world." |
| `subject` | all | What's in the picture (rules below). |
| `colors` | all | A short comma-separated list of the main colors, with no period at the end. |
| `light` | environment, topdown, panel, promo | The scene's light, in one or two sentences. |
| `framing` | panel | For example "wide establishing", "medium", "close-up", "low-angle medium", "over-the-shoulder". |
| `pronoun` | character_sheet | `"his"` or `"her"`. |
| `pose` | character_sheet, creature_sheet | Optional, one sentence. The default is "Relaxed but confident standing pose." |
| `expressions` | expression_sheet | Optional: six expressions separated by commas. |
| `text` | only when lettering is needed | Exactly what text appears, for example: `"The only text is the title RED RISING in bold hand-lettered capitals."` |
| `allow_masks` | when masks are needed | `true` for the Sons of Ares, Octobernacht masks, Harmony, and the Passage enforcers' skull masks. |
| `allow_silk` | when silk threads are needed | `true` for the silk works (the Webbery). |

## Types: what the template already says, and what the subject adds

- **character_sheet.** The template already asks for five views in a row (front, three-quarter, side, back, head close-up), plus the pose and the style.
  - The subject starts with "a" or "an" and describes the person: age, build, height, face, hair, eyes, skin, marks and sigils, clothes and gear. Follow the approved example in `data/approved.json`.
  - Aim for 50–110 words.
- **lineup.** The template gives only the opening.
  - Say how many people there are and how they stand, then describe each one.
  - For example: "Three different Gray guards stand side by side, full body, front view, evenly spaced, each a different age and build: ..."
- **expression_sheet.** The template already asks for six heads in a 3×2 grid. Describe the character's head and shoulders: hair, eyes, face and collar.
- **creature_sheet.** The template already asks for four views plus a head close-up.
  - Start with "a" or "an". Give its size compared to a man or a horse, then its body, coat or skin, eyes, teeth, and how it moves.
- **environment.** A wide concept painting of the place.
  - Say where the camera is and what's in the foreground, middle and background. Give scale, materials and mood.
  - Add "No people." unless people belong in the picture.
- **topdown.** The template already adds the game camera (about 60° overhead).
  - Describe what's on screen from top to bottom: terrain, buildings, props and paths.
  - Say where the small player character stands.
- **building.** The template isolates one building at the game's angle. Describe its shape, materials, size, damage and details.
- **tileset.** The template already says the tiles repeat in a grid. Give the grid and what each row holds.
  - For example: "Sixteen tiles in a 4 by 4 grid: row one plain grass, row two grass with small stones, ..."
- **prop_sheet.** Give the layout and the items, up to 9 per sheet.
  - For example: "Six mining tools in a grid of three columns and two rows, each shown whole from a three-quarter view: ..."
  - For one important object: "The same object shown four times: front, side, top and a close-up of ...".
- **icon_sheet.** Give the grid and the items, up to 16 per sheet.
  - For example: "Twelve inventory icons in a grid of four columns and three rows, each centered in its own square: ..."
- **map.** Say what area it covers and what kind of map it is (game map, carved stone, painted parchment). Put north at the top and say where the key features sit. Leave out labels; the game adds them.
- **emblem.** The symbol's shapes and layout, and what it's on (a shield, banner, flag or ring).
- **panel.** One moment only.
  - Who is in it: describe each person visually, and list whom to attach in `reference`.
  - What they're doing, their expressions, the setting, and the camera.
- **ui.** The element and its layout. Leave text areas blank unless `text` says otherwise.
- **fx.** Which effects, in what grid, and their shapes and motion.
- **animation.** How many frames sit in a row, which action, and which direction: toward the camera, away from it, or facing right. Everything is seen at the game's high three-quarter angle. Include the character's description.
- **promo.** The composition of a poster, title screen, loading screen or color script.

## Writing the subject

- **Write plain, concrete description in full sentences.** Name shapes, materials, colors, size, wear and damage.
- **Leave out style and lighting words.** Don't write "ink", "halftone", "comic", "Spider-Verse", "pixel art" or "photorealistic". Don't describe lighting on sheets. The template adds all of that.
- **Base everything on the story bible** in `../../story/`. Where the book doesn't describe something, design it to fit the world and say so in `notes`.
- **Use Darrow's approved Gold design whenever he appears as a Gold:**
  - messy golden hair, bright golden eyes, sharp handsome features
  - a dark gray wolf-pelt cloak with the wolf's head draped over his chest
  - a battered rust-brown tunic, dark trousers and tall brown leather boots
  - a long curved sickle-shaped blade
  - In `reference`, attach `CH-001 (Darrow)`.
- **Some words pull in the wrong things.** Never write "spider", "web", "Spider-Man", "Red Rising" or "Pierce Brown" in a subject.
  - Call spiderworms "furry silk worms" and the Webbery "the silk works".
  - The check refuses these words unless the entry has a `text` field.
- **Don't list things to avoid in the subject.** Image models tend to draw whatever you name.
- **Keep subjects 30–150 words.**

## Content rules

Image generators refuse graphic prompts, and restraint suits the comic style.

- **No gore.** Show violence through poses, faces, silhouettes, impact effects and aftermath.
- **People are always clothed.** Where the book has someone naked (the Flush, the Passage, the Jackal's capture), show them from the shoulders up, in shadow, or wrapped in cloth.
- **Nothing sexual.** Eo and Darrow are 16 in Act 1, and they appear only in innocent poses. So do all children.
- **Hangings:** show the gallows, the crowd, faces and hands. Never a body hanging.
- **Kept out of images entirely:** the book's assault, abuse and self-harm.

## Model and aspect defaults

| Type | Model | Aspect | Background |
|---|---|---|---|
| character_sheet | Soul Cinema | 21:9 | off-white |
| lineup | Soul Cinema | 16:9 | off-white |
| expression_sheet | Soul Cinema | 3:2 | off-white |
| creature_sheet | Soul Cinema | 21:9 | off-white |
| environment | Soul Cinema | 21:9 or 16:9 | — |
| topdown | Soul Cinema | 16:9 | — |
| building | GPT Image 2.6 | 1:1 | transparent |
| tileset | GPT Image 2.6 | 1:1 | off-white |
| prop_sheet | Soul Cinema | 16:9 | off-white |
| icon_sheet | GPT Image 2.6 | 4:3 or 1:1 | off-white |
| map | GPT Image 2.6 | 16:9 or 1:1 | — |
| emblem | GPT Image 2.6 | 1:1 | off-white |
| panel | Soul Cinema with one main character; Nano Banana Pro with two or more | 16:9 or 21:9 | — |
| ui | GPT Image 2.6 | depends | off-white or transparent |
| fx | GPT Image 2.6 | 16:9 | dark gray |
| animation | GPT Image 2.6 | 21:9 | off-white |
| promo | Soul Cinema | posters 2:3, screens 16:9 | — |

Soul Cinema takes one reference image. GPT Image 2.6 takes up to 16, Nano Banana Pro 14 and Seedream 5.5 10.

## Checking a data file

Run this from this folder, then fix every ERROR and read the warnings:

```
python3 build.py --check data/<your-file>.json
```
