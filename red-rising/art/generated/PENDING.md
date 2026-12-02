# Notes and What's Next

## Cutscenes are no longer comic panels (2026-12-02)

The user wants cutscenes to play out in the game, not as comic panels (see "How cutscenes play" in [../../story/game-structure.md](../../story/game-structure.md)). So the 135 cutscene-panel prompts (CS-001 to CS-135) won't be made as panels. They can still serve as a shot list for staging each scene. CS-001, the only one made, stays as concept art for the marble hall. What cutscenes need instead is art for the characters to act with: top-down sprites with walk, idle and gesture animations, and portraits for the dialogue boxes, which the expression sheets already give for 15 of the cast.

## GPT Image 2.5 run on ElevenLabs (2026-12-02)

The user chose GPT Image 2.5 (Sunburst) on ElevenLabs for everything that isn't a character, and for fixing the Soul Cinema sheets, with a budget of up to 25,000 ElevenLabs credits. About 23,902 were used (that figure counts blocked images as charged; ElevenLabs may have refunded them).

- **Made:** 352 new images at low quality, 2K (low quality looked clean, and cost 39 credits for 21:9, 47 for 16:9, 90 for a square image; a 1K square image costs 54, so 2K is the better buy).
- **Fixed:** 16 Soul Cinema character sheets, by editing each sheet with it attached (about 282 credits per edit).
- **Still need a fix:** CH-019, CH-062. ElevenLabs refused CH-019's sheet as a reference (it shows small children), and the edit only half fixed CH-062's full-body views.
- **Blocked by the safety filter (13):** AN-012, PR-037, TD-012, UI-030, WP-001, WP-006, WP-010, WP-014, WP-016, WP-017, WP-021, WP-028, WP-033. Mostly weapons; also Mickey's club (TD-012), the traps sheet (PR-037), the end-credits card that names the book and author (UI-030), and Darrow galloping (AN-012).
- **Not made yet (189):** the cutscene panels (now dropped, see above), armor and clothing, vehicles and the promo art: AR 22, CH 1, CS 134, PM 20, VH 12. At about 40 to 47 credits each they need roughly 8,600 more ElevenLabs credits.
- **Look:** GPT Image 2.5 comes out a bit more painterly and less "printed comic" than Soul Cinema, but clean and consistent across sheets.

## Character run (2026-12-02)

All 110 character sheets and lineups and all 15 expression sheets were made in Soul Cinema (2k), shown in the [Characters](README.md#characters) and [Expression sheets](README.md#expression-sheets) sections of the gallery.

- **No reference images.** Attaching Darrow's sheet (or Eo's) made Soul Cinema redraw that sheet, so every character is described in text only.
- **Caricatures.** Without help, Soul Cinema drew some of the cast as cartoon caricatures. The prompt builder now adds a sentence asking for realistic human proportions and natural faces to every character, lineup and expression prompt, and Sevro's and Mustang's prompts were reworded; both were made again that way.
- **Spider emblems.** Some uniforms came out with a spider emblem instead of the House symbol (Cipio, June, Novas, the Olympus servants). The light-touch style line names the Spider-Verse films; for people in uniform, use "a light touch of printed-comic texture" instead.
- **Still needs a fix (18):** listed with the reason in the gallery and in manifest.json (`needs_fix`). Each has had one try, so each can have one more.
- **Blocked:** CH-053 (Mickey's Carved dancers) was blocked by Soul Cinema's safety filter.
- **Not made:** everything that isn't a character. The user wants those made outside Higgsfield (only Soul Cinema is used on Higgsfield). The connected Tripo Studio MCP can't make 2D images from text and can't pick an image model, so that part is waiting on a decision.

## World-art run (2026-12-01)

The 30-credit world-art run is finished: 211 images, 26.52 credits. The gallery is in [README.md](README.md).

## How these were made (keep doing it this way)

- **Prompts:** taken word for word from the prompt library (`../prompts/`), switched to Soul Cinema at 2k.
- **Backgrounds:** Soul Cinema can't make transparent backgrounds, so buildings, tiles, interface and emblems come out on off-white. Cut them out before putting them in the game.
- **No reference images in Soul Cinema.** With Darrow's sheet attached, it draws a character sheet instead of the scene. Darrow is described in the text instead, and he still comes out looking like himself.
- **Crowds and eye icons:** these can pull in Spider-Man figures, because the style line names the Spider-Verse films. For those prompts, swap "with a light touch of the Spider-Verse films' texture" for "with a light touch of printed-comic texture". The red stripe, the penthouse, the Common, the street scenes and the composure meter were made this way.
- **Text in images:** Soul Cinema letters text unreliably. The title logo came out right, but the sound-effect sheet (FX-003) has some garbled words. Leave House and place names out of prompts unless you want lettering.

## What's still only a prompt

Everything else in the library, which can be made the same way:
- the characters and the cutscene panels, which need the character sheets first
- the creatures
- the weapons, armor, gadgets and vehicles
- the props and inventory icons
- the posters and loading screens
- the places, top-down views, interface pieces, tiles and emblems that were left out of this run

That's about 680 prompts.
