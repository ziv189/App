# Art Prompt Library

{{TOTAL}} ready-to-paste Higgsfield prompts covering the whole game:
- characters, expressions and creatures
- places, top-down game views, buildings, terrain tiles and maps
- weapons, armor, gadgets, vehicles, props and inventory icons
- emblems and banners, cutscene panels, interface, effects, animation frames and key art

Every prompt uses the approved house style from Darrow's sheet ([../README.md](../README.md)).

## How to use a prompt

1. Open a file from the table below and find the prompt.
2. Set Higgsfield to what the settings line under the heading says: the **model**, the **aspect ratio**, and the **background** if it says transparent.
3. **Attach** the image or images it lists. `CH-001` means Darrow's approved sheet, `../darrow-gold-turnaround.webp`. Any other ID means the image you made from that prompt.
4. Copy the whole gray block and paste it as the prompt.
5. When you like a result, save it as the ID plus a short name, for example `CH-079-mustang.webp`, and tick it off in [checklist.csv](checklist.csv).

## What to make first

1. **The main cast**, from `characters.md`: Eo, Mustang, Sevro, Cassius, Roque, Pax, Fitchner, the Jackal and Augustus. Their sheets become the references for every scene they appear in.
2. **One image of each kind that you love**: an environment, a prop sheet, a building, a tile sheet. Attach it as a style reference when you make the rest of that kind, so everything matches.
3. **The world:** environments, top-down mockups, buildings, tiles and maps.
4. **Things:** weapons, armor, gadgets, vehicles, props, icons and emblems.
5. **Cutscene panels last**, since they need the character sheets as references.

## Keeping everything consistent

- **Reuse what you approve.** Approve the first image of each kind, then attach it as a reference for the rest of that kind.
- **Models and references:**
  - Soul Cinema takes one reference image. GPT Image 2.6, Nano Banana Pro and Seedream 5.5 take many.
  - So scenes with two or more main characters use Nano Banana Pro, which lets you attach every character's sheet.
- **Don't edit the Style, Lighting or closing lines.** They are the same in every prompt on purpose. If the house style ever changes, change it once in `build.py` and rebuild.

## Good to know

- **AI images are a starting point for game art.** Tiles may need touching up so they repeat cleanly, animation frames usually need cleanup, and maps get their place names added in the game.
- **Text:** most prompts ask for no text, because image models garble lettering. Titles, dialogue and interface text get added in the game.
- **Hard moments from the book** (hangings, deaths, wounds) are shown through faces, silhouettes and aftermath rather than gore. People are always clothed in images. Image generators refuse graphic prompts, and restraint suits the comic style anyway.

## Files

{{TABLE}}

## Editing or adding prompts

The prompts are generated from `data/*.json` by `build.py`. Edit the JSON, not the Markdown, then run:

```
python3 build.py
```

[WRITING-GUIDE.md](WRITING-GUIDE.md) explains the entry format, and [REGISTRY.md](REGISTRY.md) lists every character's ID.
