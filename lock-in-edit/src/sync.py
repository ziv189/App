import numpy as np,soundfile as sf
from tl import *
y,_=sf.read('/tmp/claude-0/s/186910648072/scratchpad/audio/master.wav'); x=np.abs(y).max(1)
def onset(t,w=.05):
    a=int((t-w)*SR); b=int((t+w)*SR); e=np.convolve(x[a:b],np.ones(48)/48,'same'); d=e[96:]-e[:-96]; return (a+48+d.argmax()+48)/SR
for nm,f in [('crowd reveal',96),('cave wall',240),('swipe 1',SWIPES[0]),('swipe 5',SWIPES[4]),('DROP',672),('snare b14',672+24),('THE CAVE',720),('LOCKED',768),('YOU BUILD',864),('AGAIN 1',912),('break',1056),('shards lock',1176),('DROP 2',1200),('circle cut 5',1296),('SLAM',SLAM)]:
    t=f/FPS; o=onset(t); print(f'{nm:14s} frame {f:5d} = {t:7.3f}s  audio onset {o:7.3f}s  diff {1000*(o-t):+5.0f} ms ({(o-t)*FPS:+.1f} frames)')
print('pre-drop silence peak:',round(20*np.log10(x[int(22.34*SR):int(22.395*SR)].max()+1e-9),1),'dBFS; longest near-silence before drop ok')
j=np.abs(np.diff(y.mean(1))); k=np.argsort(j)[-5:]; print('largest sample jumps at',[(round(i/SR,3),round(float(j[i]),2)) for i in sorted(k)])
