#!/bin/bash
# joins the graded segments, lays the master under them (20 ms early so hits feel locked), two-pass encode
set -e
R=/tmp/claude-0/s/186910648072/scratchpad; cd $R/render/seg; OUT=${1:-$R/out/LOCK-IN.mp4}; BR=${2:-8500k}
ls [0-9][0-9][0-9][0-9]_[0-9][0-9][0-9][0-9].mp4 | sort | sed "s/^/file '/; s/$/'/" > list.txt
python3 - <<'P'
import re
s=[tuple(map(int,re.findall(r'\d+',l)[:2])) for l in open('list.txt')]; e=0
for a,b in s:
    assert a==e, f'gap or overlap at {e} -> {a}'
    e=b
assert e==1680, e; print(len(s),'segments, continuous 0-1680')
P
V="-c:v libx264 -preset medium -b:v $BR -maxrate 16M -bufsize 24M -profile:v high -level 4.2 -tune film -g 60 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
ffmpeg -y -v error -f concat -safe 0 -i list.txt -map 0:v $V -pass 1 -passlogfile p2 -an -f null /dev/null
ffmpeg -y -v error -f concat -safe 0 -i list.txt -ss 0.020 -i $R/audio/master.wav -map 0:v -map 1:a -af "apad=pad_dur=0.1" -t 56 $V -pass 2 -passlogfile p2 -c:a aac -b:a 320k -ar 48000 -movflags +faststart -metadata title="LOCK IN" "$OUT"
ls -la "$OUT"; ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,duration,bit_rate,color_space -of compact "$OUT"
