"""Builds the 'feed' that plays on Plato's phone (and lights his face), plus the swipe reel of stolen moments."""
import cv2,numpy as np,os,sys
sys.path.insert(0,'/tmp/claude-0/s/186910648072/scratchpad/src')
P='/tmp/claude-0/s/186910648072/scratchpad/'
def clip(path,t0,nf,W,H,fps=30,cx=.5,cy=.5,zoom=1.,speed=1.):
    """nf frames at `fps` from t0 s, cropped to WxH around (cx,cy); blends neighbours so speed changes stay smooth"""
    c=cv2.VideoCapture(path); sf_=c.get(5) or 30; w,h=int(c.get(3)),int(c.get(4)); a=W/H
    ch=min(h,w/a)/zoom; cw=ch*a; x0=np.clip(cx*w-cw/2,0,w-cw) if cw<=w else (w-cw)/2; y0=np.clip(cy*h-ch/2,0,h-ch) if ch<=h else (h-ch)/2
    first=int(t0*sf_); c.set(1,first); cache={}; idx=first; out=np.empty((nf,H,W,3),np.uint8); N=int(c.get(7))
    M=np.float32([[W/cw,0,-x0*W/cw],[0,H/ch,-y0*H/ch]])
    def get(i):
        nonlocal idx
        i=min(max(i,first),N-2)
        while idx<=i:
            ok,f=c.read()
            if not ok: break
            cache[idx]=cv2.warpAffine(f,M,(W,H),flags=cv2.INTER_AREA if W/cw<1 else cv2.INTER_CUBIC); idx+=1
            for k in [k for k in cache if k<i-3]: del cache[k]
        return cache.get(i,cache[max(cache)])
    for k in range(nf):
        s=first+k/fps*sf_*speed; i=int(s); f=s-i; a_=get(i); 
        out[k]=a_ if f<.02 else cv2.addWeighted(a_,1-f,get(i+1),f,0)
    return out
