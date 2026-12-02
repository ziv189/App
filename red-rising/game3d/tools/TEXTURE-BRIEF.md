# Brief: make the game's textures with GPT Image 2.5 on ElevenLabs

You are making seamless textures and two sky images for the user's Red Rising fan game (three.js, comic-book look). The user approved this spending. **Cap: 3,500 ElevenLabs credits.**

## Tools
Load with ToolSearch, in one call: `select:mcp__ElevenLabs__creative_create_flow,mcp__ElevenLabs__creative_add_flow_node,mcp__ElevenLabs__creative_run_flow_nodes,mcp__ElevenLabs__creative_get_flow_run_status`
Only these, plus Bash/Read/Write. No Higgsfield, no Tripo.

## Settings
Model `gpt-image-2.5-sunburst`, `quality: "low"`, `resolution: "2K"`, `background: "opaque"`. Square textures use `aspect_ratio: "1:1"` (about 90 credits each); the skies use `"2:1"` (about 45). Always run with `generations_count: 1`; check the price with `estimate_only: true` before each run of a group, and keep a running total. Never run a node twice. Create one flow, "Red Rising: textures", for everything.

## The style line (end every texture prompt with it)
"Seamless tileable texture filling the whole square, seen straight on, flat and evenly lit with no shadows, no vignette, no perspective, no objects, no text. Hand-painted comic-book texture: clean ink line accents on cracks and edges, fine halftone dots in the darker areas, slight paper grain."

## Textures (id: what it shows)
1. `shaft_rock`: rough rust-red rock wall cut by a giant drill, with shallow melted ridges, small cracks and a few thin glinting silver veins of ore.
2. `shaft_rock_hot`: the same rock glowing from heat, dark red cooling to orange and yellow in the cracks.
3. `he3_vein`: a dense band of glittering silver-white crystalline ore set in dark red rock.
4. `red_dirt`: packed rust-red dirt and grit underfoot in an underground colony, small pebbles and boot prints.
5. `worn_metal`: heavy steel plates painted rust-red, the paint chipped and worn to bare grey steel at the edges, rivets, soot and oil stains.
6. `concrete`: rough grey concrete with water stains, hairline cracks and rust streaks.
7. `marble_white`: polished white marble with soft grey veins and thin gold veins.
8. `marble_floor`: a floor of large polished white marble tiles with thin dark seams and a few gold inlay lines, seen from above.
9. `grass`: short wild grass and clover in a high valley, seen from above.
10. `dirt_path`: a dry trodden dirt path with small stones, seen from above.
11. `cliff_rock`: weathered layered sandstone and granite cliff face, reddish-brown and grey layers.
12. `snow`: wind-packed snow with soft drifts and a few ice crystals, seen from above.
13. `forest_floor`: fallen leaves, pine needles, moss and twigs, seen from above.
14. `sand`: pale river sand with ripples and small pebbles, seen from above.

## Skies (2:1, not seamless; replace the style line with: "A full 360-degree equirectangular panorama of the sky only, horizon across the middle, no ground, no text. Hand-painted comic-book style with soft halftone dots.")
15. `sky_day`: the sky inside an enormous terraformed canyon on Mars: a pale butterscotch-and-blue sky under a faint shimmering dome, thin high clouds, a small bright sun.
16. `sky_night`: the same sky at night: deep blue-black with many stars, the band of a galaxy, and two small moons, one larger and one smaller.

## Download and save
Download each result's `content_url` (single-quoted, curl -sf) and save as WebP (PIL, quality 88) at `/home/user/App/red-rising/game3d/assets/tex/<id>.webp`, keeping the 2048 px size. Then make each square texture tile better: blend its edges with a cross-fade from the opposite side (offset the image by half in both directions, then feather a 128 px seam back in from the original). Write `/home/user/App/red-rising/game3d/assets/tex/manifest.json`: `{id: {"file", "size": [w, h], "credits"}}` plus `"credits_spent"`.

## Report back (short)
What was made, any failures, credits spent.
