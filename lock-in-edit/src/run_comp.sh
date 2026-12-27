#!/bin/bash
# run_comp.sh a:b a:b ...   -> render/seg/a_b.mp4 (4 at a time)
cd /tmp/claude-0/s/186910648072/scratchpad/src; export CVT=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
printf "%s\n" "$@" | xargs -P 4 -I{} sh -c 'a=$(echo {}|cut -d: -f1); b=$(echo {}|cut -d: -f2); f=$(printf "%04d_%04d" $a $b); ../tools/vfx/bin/python comp.py $a $b ../render/seg/$f.mp4 > ../render/seg/$f.log 2>&1 && echo "ok $f" || echo "FAIL $f $(tail -2 ../render/seg/$f.log)"'
