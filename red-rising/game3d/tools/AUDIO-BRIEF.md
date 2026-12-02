# Brief: make all of Chapter 1's audio with ElevenLabs

You are making the voices, sound effects and music for Chapter 1 of the user's Red Rising fan game (a browser game). The user approved spending ElevenLabs credits on this. **Your cap is 17,000 ElevenLabs credits**; keep a running total and stop before you would pass it.

Everything to make is in `/home/user/App/red-rising/game3d/data/chapter1-script.json`: `voices` (casting notes), `lines` (voice lines), `sfx`, `music`.

## Tools
Load with ToolSearch, in one call: `select:mcp__ElevenLabs__creative_create_flow,mcp__ElevenLabs__creative_list_voices,mcp__ElevenLabs__creative_generate_speech,mcp__ElevenLabs__creative_add_flow_node,mcp__ElevenLabs__creative_update_node,mcp__ElevenLabs__creative_run_flow_nodes,mcp__ElevenLabs__creative_get_flow_run_status,mcp__ElevenLabs__creative_connect_flow_nodes,mcp__ElevenLabs__creative_get_model_schema`
Use only ElevenLabs tools, plus Bash/Read/Write for files. No Higgsfield, no Tripo.

## Prices (measured)
- Speech, `eleven_v4`: about 1 credit per character.
- Sound effect, `eleven_text_to_sound_v3`: about 55 credits each.
- Music, `eleven_music_v2_5`: about 27 credits per second.
- Audio effects node (radio filter, reverb): free.
Use `estimate_only: true` before each music run and before any batch. Always `generations_count: 1` (speech defaults to 2, other nodes to 4). Never run a node twice, never retry by calling again.

## Steps
1. Create one flow named "Red Rising: Chapter 1 audio" and use it for everything.
2. **Casting.** For each of the 6 speakers, search `creative_list_voices` (languages `["en"]`, gender, age, descriptives) and pick the best fit for the casting notes. Darrow: young man, intense, low; Irish or British accent preferred if a good one exists. Augustus: older, cold, aristocratic British. Narol: gruff, rough, older-sounding. Barlow: old, raspy. Kieran: young, warm. Loran: young, eager. Make the 6 voices clearly different from each other. Don't audition more than one short line per voice.
3. **Voice lines.** Generate every line in `lines` with `eleven_v4`, the chosen voice, `generations_count: 1`. Keep the words exactly as written. You may put one short v4 direction tag in square brackets at the very start, taken from the line's `delivery` (for example `[quietly]`, `[shouting]`, `[drunk, slurring]`, `[whispering]`). Many lines can be generated in parallel.
   - Lines with `"radio": true`: wire the speech node into an Audio Effects node (`eleven_audio_effects`, `filter_preset_id: "old_radio"` or `"cheap_microphone"`, whichever sounds more like a helmet radio) and use that output.
   - Augustus's lines: Audio Effects with `environment_id: "hall"` and `distance: 0.4`.
   - Narration (Darrow, `radio: false`): dry, no effects.
4. **Sound effects.** For each `sfx` entry: an `sfx` node, model `eleven_text_to_sound_v3`, prompt as written, `model_parameters` `{duration_seconds: <seconds>, loop: <loop or false>, prompt_influence: 0.5}`. Run with `generations_count: 1`.
5. **Music.** For each `music` entry: a `music` node, model `eleven_music_v2_5`, `duration_seconds` as given, `instrumental: true`, except `mus_lament`, which is wordless humming: `instrumental: false`, `lyrics_type: "custom"`, `lyrics: "(humming) Mmm... mmm... mmm..."`. Check the estimate first. If the total would push you past the cap, shorten `mus_valley` and `mus_leap` first.
6. **Download** every result's `content_url` (single-quoted, curl -sf) and convert with ffmpeg into the game folder `/home/user/App/red-rising/game3d/assets/audio/`:
   - voice lines → `vo/<id>.mp3`: mono, 96 kbps, silence trimmed from both ends (`silenceremove`), loudness about -16 LUFS (`loudnorm`).
   - sound effects → `sfx/<id>.mp3`: 128 kbps, about -18 LUFS; for loops keep the exact length (no trimming).
   - music → `music/<id>.mp3`: stereo, 160 kbps, about -20 LUFS.
7. Write `/home/user/App/red-rising/game3d/assets/audio/manifest.json`:
   `{"voices": {speaker: {"voice_id", "name"}}, "vo": {id: {"file", "seconds", "speaker"}}, "sfx": {id: {"file", "seconds", "loop"}}, "music": {id: {"file", "seconds", "loop"}}, "credits_spent": N, "failed": [{id, reason}]}`. Get `seconds` with ffprobe.

## Report back (short)
How many lines, effects and tracks were made, which voices you cast (name and id), any failures, and total credits spent.
