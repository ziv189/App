# LOCK IN

A 56-second vertical launch film (1080x1920, 30 fps). Concept: you are already locked in, just to the wrong thing.
Plato's cave becomes the phone; the drop snaps the whole world onto one circle; the circle becomes the O in LOCK IN.

## How it is built

| File | What it does |
| --- | --- |
| `src/tl.py` | The beat map: 150 BPM, 12 frames per beat. Picture and sound both read from it. |
| `src/rast.c`, `src/r3d.py`, `src/shots.py` | CPU 3D renderer and every 3D shot |
| `src/drop.py`, `src/circ.py`, `src/feed.py` | Footage choices, crops and circle measurements |
| `src/fxlib.py`, `src/comp.py` | Compositor: grade, type, captions, transitions, title |
| `src/dsp.py`, `src/score.py`, `src/vo_mix.py`, `src/mix.py` | Synths, score, voice chain, mix and master |
| `src/final.sh` | Joins the segments and encodes |

Paths point at the scratch folder used for the build, and the source footage and rendered frames are not in this repo.
`CREDITS.md` lists every source and flags the clips that are personal use only.

## Put a brand name on the end card

`BRAND="YOUR NAME" ./run_comp.sh 1536:1584 1584:1632 1632:1680`, then run `./final.sh`. Only the last 5 seconds re-render.
