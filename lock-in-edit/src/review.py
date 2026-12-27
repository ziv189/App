"""review.py sheet a b step cols out   |  review.py flash"""
import cv2,sys,os,numpy as np,glob
P='/tmp/claude-0/s/186910648072/scratchpad/render/seg/'
SG=sorted((int(os.path.basename(f)[:4]),int(os.path.basename(f)[5:9]),f) for f in glob.glob(P+'*.mp4') if os.path.basename(f)[4]=='_')
def read(a,b,step,h):
    o={}
    for s,e,f in SG:
        if e<=a or s>=b: continue
        c=cv2.VideoCapture(f)
        for i in range(s,e):
            ok,im=c.read()
            if not ok: break
            if a<=i<b and (i-a)%step==0: o[i]=cv2.resize(im,(int(h*9/16),h),interpolation=cv2.INTER_AREA)
    return o
if sys.argv[1]=='sheet':
    a,b,st,cols,out=int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),sys.argv[6]; h=int(os.environ.get('HH','250')); o=read(a,b,st,h); L=[]
    for i in sorted(o): im=o[i].copy(); cv2.putText(im,str(i),(3,12),0,.38,(80,230,255),1); L.append(im)
    while len(L)%cols: L.append(np.zeros_like(L[0]))
    cv2.imwrite(out,np.vstack([np.hstack(L[k:k+cols]) for k in range(0,len(L),cols)]),[1,88]); print(len(o),'frames')
else:
    o=read(0,1680,1,96); k=sorted(o); y=np.array([((cv2.cvtColor(o[i],cv2.COLOR_BGR2GRAY)/255.)**2.2).mean() for i in k]); d=np.diff(y); ext=[]; cur=y[0]
    # general flashes: opposing luminance swings >=10% where the darker state is <0.8 (WCAG style, whole-frame mean)
    peaks=[(k[0],y[0])]; 
    for i in range(1,len(y)-1):
        if (y[i]-y[i-1])*(y[i+1]-y[i])<0: peaks.append((k[i],y[i]))
    sw=[(peaks[i][0],peaks[i][1]-peaks[i-1][1]) for i in range(1,len(peaks)) if abs(peaks[i][1]-peaks[i-1][1])>=.10]; f=np.array([s[0] for s in sw]); worst=max(((np.sum((f>=t)&(f<t+30))//2),t) for t in range(0,1650)) if len(f) else (0,0)
    print('missing frames:',[i for i in range(1680) if i not in o][:10],'| swings >=10%:',len(sw),'| worst 1s window: %d flashes from frame %d (%.1fs)'%(worst[0],worst[1],worst[1]/30))
    for t in range(0,1680,60): m=np.sum((f>=t)&(f<t+60)); print(t,m,end='  ')
    print(); print('mean luminance by section',[(n,round(float(y[[j for j,q in enumerate(k) if a<=q<b]].mean()),3)) for n,a,b in (('hook',0,96),('wall',240,336),('stolen',432,576),('turn',576,672),('drop',672,1056),('break',1056,1200),('circ',1200,1488),('title',1536,1680)) if any(a<=q<b for q in k)])
