# Art Prompt Library

890 ready-to-paste Higgsfield prompts covering the whole game:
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

| File | What's in it | Prompts | IDs |
|---|---|---|---|
| [characters.md](characters.md) | Characters | 112 | CH-001–CH-112 |
| [expressions.md](expressions.md) | Expression sheets | 15 | EX-001–EX-015 |
| [creatures.md](creatures.md) | Creatures | 24 | CR-001–CR-024 |
| [environments-1.md](environments-1.md) | Environments: Lykos, the Sons, the surface and the Institute halls | 60 | EN-001–EN-060 |
| [environments-2.md](environments-2.md) | Environments: the Institute valley and Olympus | 80 | EN-061–EN-140 |
| [topdown-mockups.md](topdown-mockups.md) | Top-down in-game mockups | 55 | TD-001–TD-055 |
| [buildings.md](buildings.md) | Buildings (game assets) | 40 | BL-001–BL-040 |
| [tiles.md](tiles.md) | Tilesets and terrain | 45 | TL-001–TL-045 |
| [maps.md](maps.md) | Maps | 15 | MP-001–MP-015 |
| [weapons.md](weapons.md) | Weapons | 35 | WP-001–WP-035 |
| [armor-clothing.md](armor-clothing.md) | Armor and clothing | 22 | AR-001–AR-022 |
| [gadgets.md](gadgets.md) | Gadgets and tech | 28 | GD-001–GD-028 |
| [vehicles.md](vehicles.md) | Vehicles | 12 | VH-001–VH-012 |
| [props.md](props.md) | Props | 70 | PR-001–PR-070 |
| [icons.md](icons.md) | Inventory icons | 24 | IC-001–IC-024 |
| [cutscenes-1.md](cutscenes-1.md) | Cutscene panels: Prologue to Chapter 19 | 60 | CS-001–CS-060 |
| [cutscenes-2.md](cutscenes-2.md) | Cutscene panels: Chapters 20 to 44 | 75 | CS-061–CS-135 |
| [emblems.md](emblems.md) | Emblems, sigils and banners | 40 | EM-001–EM-040 |
| [ui.md](ui.md) | Interface | 30 | UI-001–UI-030 |
| [effects.md](effects.md) | Visual effects | 16 | FX-001–FX-016 |
| [animation.md](animation.md) | Animation sheets | 12 | AN-001–AN-012 |
| [promo.md](promo.md) | Key art, title, loading screens and color scripts | 20 | PM-001–PM-020 |

## Editing or adding prompts

The prompts are generated from `data/*.json` by `build.py`. Edit the JSON, not the Markdown, then run:

```
python3 build.py
```

[WRITING-GUIDE.md](WRITING-GUIDE.md) explains the entry format, and [REGISTRY.md](REGISTRY.md) lists every character's ID.
