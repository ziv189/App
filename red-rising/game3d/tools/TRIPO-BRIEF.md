# Brief: make the environment models in Tripo

You are making the 3D environment models for the user's Red Rising fan game (a browser game in three.js). The user approved unlimited Tripo use for this, with the model **HD v3.5**. **Tripo is only for the environment**: machines, buildings, props, rocks and trees. Never make a character or person in Tripo.

The list is `/home/user/App/red-rising/game3d/data/environment-models.json`: 40 items, each with `id`, `method` (`text` or `image`), `prompt` or `image`, `face_limit` and notes.

## Tools
Load with ToolSearch, in one call: `select:mcp__tripo__tripo_text_to_model,mcp__tripo__tripo_image_to_model,mcp__tripo__tripo_create_image_upload_grant,mcp__tripo__tripo_get_model_task,mcp__tripo__tripo_get_model_asset,mcp__tripo__tripo_get_model_task_by_idempotency_key`
Use only these Tripo tools, plus Bash/Read/Write. No Higgsfield, no ElevenLabs.

## Settings for every model
`family: "hd"`, `model_version: "v3.5-20261108"`, `texture: true`, `texture_quality: "standard"`, `face_limit` from the item, no `pbr`. Use a stable `idempotency_key` per item: `rr-env-<id>-v1`. The prompt goes in **exactly** as written in the file.

## Steps, per item
1. **Text items:** `tripo_text_to_model` with `prompt_text` = the item's prompt.
   **Image items:** the item's `image` is a transparent WebP cut-out of a building seen from a high three-quarter angle. Convert it to PNG on a plain white background, padded to a square, about 1024 px (Python + PIL). Get its byte size, call `tripo_create_image_upload_grant` (`image/png`, exact size), then PUT the bytes with curl to `upload_url` with **all** of the grant's `required_headers` (Content-Type, If-None-Match, X-Amz-Meta-Owner-User-Id; curl sets Content-Length). Then `tripo_image_to_model` with `image_key` = the grant's `object_key`.
2. Poll `tripo_get_model_task` until `success` (usually 1–2 minutes). On failure, record it and move on; don't retry more than once (a retry needs a new key, `-v2`).
3. `tripo_get_model_asset` with the result's `model_id`; download its `model_url` (a meshopt GLB) like this, without printing the URL:
   `printf 'url = "%s"\n' "$URL" | curl --disable --http2 --fail --silent --show-error --output <file> --config -`
   Save it as `/home/user/App/red-rising/game3d/assets/models/<id>.glb`.
4. Make a preview: `cd /tmp/claude-0/-home-user-App/0693f160-eded-57ce-bb64-cf767e46b4bf/scratchpad/g3 && node tools/shot.js <path relative to that g3 folder> <out.png>` renders four views (the GLB must be inside that g3 folder, so copy it to `g3/models/env/<id>.glb` first). Save previews as `g3/models/env/<id>.png`. Look at a few previews to check they are the right objects; note anything clearly wrong.
5. Submit the next item while you wait if Tripo allows it. If a submission is refused for concurrency, go one at a time.

## Output
- `/home/user/App/red-rising/game3d/assets/models/<id>.glb` for every item that worked.
- `/home/user/App/red-rising/game3d/assets/models/manifest.json`: `{id: {"file", "task_id", "model_id", "method", "face_limit", "real_size_m", "bytes", "bbox": [x,y,z], "note"}}` plus `"failed": [{id, reason}]`. Read `bbox` from the GLB's first POSITION accessor min/max (the GLB JSON chunk), or from the preview title.
- A contact sheet of all previews, 4 per row, labelled, at `g3/models/env/sheet.jpg`.

Tripo models face +X and are about 1 unit tall; the engine rescales them, so don't change them.

## Report back (short)
How many models were made, which failed and why, anything that looked wrong in the previews, and the manifest path.
