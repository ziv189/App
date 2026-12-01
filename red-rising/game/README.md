# Red Rising: The Valley

A browser game prototype: the Institute's valley as a walkable top-down world, built from the art in `../art/generated/`. An unofficial fan project based on the novel by Pierce Brown.

## Play it

Any static web server works. From this folder:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000/`. Opening `index.html` straight from disk won't work, because browsers block the art from loading that way.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | WASD or arrow keys | Drag anywhere on the screen |
| Look at a place | E or Enter | The gold "Look at" button |
| Swing the slingBlade | Space | The Swing button |
| Map | M | The Map button |
| Close a panel | Esc | The Close button |

## What's in it

- **The valley:** Castle Mars and its bridge, Phobos and Deimos, the Northfort, Minerva, the Greatwoods and Diana's tree fortress, Ceres, Apollo, the western castles, the Northwoods cave and floating Olympus, laid out as in `../story/world.md`.
- **Places:** walk up to a landmark and look at it to see its paintings. Gold markers show places you haven't looked at yet.
- **Map:** shows the whole valley and names the places you've found. Progress is kept in the browser.
- **Atlas:** every painted place, including Lykos, Yorkton and the Institute, which aren't walkable yet.
- **Rivers** can be waded slowly. The bridge is the fast way across the Metas.

Not in yet: story, dialogue, other characters, fighting, sound.

## How it's built

- `src/data.js`: places and their text, landmark positions, ground regions, rivers and roads. Change the world here.
- `src/game.js`: the engine (terrain painter, movement, collisions, drawing, map, atlas).
- `src/page.html`, `src/style.css`: the page and its look.
- `tools/build_page.py`: joins `src/` into `index.html` (a full page) and `artifact.html` (for publishing as a Claude artifact).
- `tools/build_assets.py`: cuts the generated art into game sprites in `assets/` (cut-out buildings, Darrow's frames, trees and rocks, seamless ground textures, paintings).

After changing anything in `src/`, run `python3 tools/build_page.py`. After new art, run `python3 tools/build_assets.py` (needs Pillow, numpy and scipy).
