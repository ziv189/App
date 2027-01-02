# What was not made by us

All of it is free of any conditions (CC0), apart from the body in the dive, whose makers want to be named.

## The bones, the heart and the airways in the dives

**BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International** (https://creativecommons.org/licenses/by/4.0/). The scan of a real body, cut into its parts: https://lifesciencedb.jp/bp3d/ and https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html. It may be used and changed, also in something that is sold, as long as they are named. The game does that at the foot of the page with the keys, on the back of the map.

What we changed: parts put together, gaps closed, far fewer triangles, finer arteries added, and a second shape of the heart for when it beats. Of the airways the first forks are from the scan (95 pieces), and the thousands of thin ones behind them have grown in our own script. `art/chest.py`, `art/heart.py` and `art/blood_lungs.py` do that and say at the top which files they need. The files themselves are not in here.

## Everything else

- Clouds of the evening sky: "Glasshouse Sunset", a photo of the whole sky from Poly Haven, https://polyhaven.com/a/glasshouse_sunset (8K, because it is all of the sky)
- Heights of the far mountains: the Sangre de Cristo range beside the Great Sand Dunes, from the free terrain tiles at https://elevation-tiles-prod.s3.amazonaws.com (made from USGS 3DEP and SRTM, public domain)
- Bark of the spruces: "Knotted Pine Bark" from Poly Haven, https://polyhaven.com/a/knotted_pine_bark (1K)
- Boulders in the forest: "Lichen Rock" from Poly Haven, https://polyhaven.com/a/lichen_rock (1K)

## The surfaces of things

Downloaded at 1K. `art/things_textures.py` turns them into the two pictures the game uses. What is not in this list was drawn or modelled by the scripts in this folder.

| Sheet | Made of | From |
| --- | --- | --- |
| wood | Rough Wood (`rough_wood`) | polyhaven.com |
| boards | Brown Planks 03 (`brown_planks_03`) | polyhaven.com |
| bark | Pine Bark (`pine_bark`) | polyhaven.com |
| paint | Rust Coarse 01 (`rust_coarse_01`) under paint, chips from `PaintedMetal004` | polyhaven.com, ambientcg.com |
| slide | rust and chips as above, the scratches are our own | polyhaven.com, ambientcg.com |
| tin | Worn Corrugated Iron (`worn_corrugated_iron`) | polyhaven.com |
| weave | Hessian 380 (`hessian_380`) | polyhaven.com |
| stone | Rock 08 (`rock_08`) | polyhaven.com |
| snow | lumps from `Snow010A`, grains our own | ambientcg.com |
| zinc, plastic | our own | |

## The nerve fibers in the last dive

**BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International** (https://creativecommons.org/licenses/by/4.0/). The scan of a real body, cut into its parts: https://lifesciencedb.jp/bp3d/ and https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html. It may be used and changed as long as they are named.

What we took from it: the white matter, the chambers, the stem, the cerebellum and where each fold lies. What we made: every thread. `art/fibers.py` works out how something would flow through that white matter from the crowns of the folds to the stem, to the other half and to each other, and follows it. It is no measurement of anybody's fibers. Pictures of real ones (diffusion MRI) were only looked at.
