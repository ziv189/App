#!/bin/bash
cd /tmp/claude-0/s/186910648072/scratchpad/src; export R3D_THREADS=1 R3D_OUT=final OMP_NUM_THREADS=1; mkdir -p ../render/final/logs
xargs -P 4 -L1 sh -c 'l=../render/final/logs/$0_$(echo $1 | tr ":" "-").txt; nice -n 5 ../tools/vfx/bin/python shots.py $0 $1 $2 $3 > $l 2>&1 && echo "ok $0 $1 $(tail -1 $l)" || echo "FAIL $0 $1 $(tail -2 $l)"' < ../render/jobs.txt
echo ALLDONE
