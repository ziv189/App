"""Shot list for drop 1. (frame, frames, source, start s, speed, centre x, centre y, zoom, grade, mirror)"""
import cv2, numpy as np
A='/tmp/claude-0/s/186910648072/scratchpad/assets/'
CVR='cv/coverr-'
DROP=[
 (720,12,'mkr/46653.mp4',3.0,1.3,.475,.50,1.05,'bw'),(732,12,'mkr/45874.mp4',5.2,1.4,.475,.42,1.25,'bw'),(744,12,'mkr/14899.mp4',10.3,1.0,.58,.30,1.35,'bw'),(756,12,'3d:J3',0,1,0,0,0,'raw'),
 (768,12,'mkr/47947.mp4',.75,1.0,.50,.55,1.0,'bw'),(780,12,'3d:J1',0,1,0,0,0,'raw'),(792,24,'mkr/6736.mp4',.5,1.0,.485,.42,1.12,'bw'),
 (816,12,CVR+'walking-through-the-subway-9363.mp4',2.0,1.6,.50,.52,1.0,'cold'),(828,12,'mkr/31413.mp4',2.0,1.0,.40,.42,1.15,'cold'),(840,12,CVR+'timelapse-using-social-media-1556.mp4',3.0,1.6,.50,.55,1.12,'cold'),(852,12,'mkr/14771.mp4',2.2,1.0,.66,.52,1.0,'cold'),
 (864,12,'mkr/47291.mp4',4.0,1.0,.30,.62,1.1,'emb'),(876,12,'mk/4596.mp4',2.0,1.4,.46,.42,1.2,'bw'),(888,12,'3d:J2',0,1,0,0,0,'raw'),(900,12,'mkr/16139.mp4',3.0,1.2,.36,.62,1.25,'bw'),
 (912,12,'mk/52079.mp4',1.0,1.5,.50,.42,1.1,'bw'),(924,12,'mk/52080.mp4',13.2,1.4,.50,.36,1.15,'bw'),(936,12,'mkr/23450.mp4',4.2,1.6,.51,.50,1.0,'bw'),(948,12,'mk/40948.mp4',14.0,1.25,.44,.45,1.05,'bw'),
 (960,6,'mkr/40248.mp4',.8,1.5,.30,.50,1.15,'emb'),(966,6,'mkr/23646.mp4',8.30,1.5,.47,.52,1.05,'bw'),(972,6,'mkr/23056.mp4',12.6,1.5,.50,.50,1.4,'bw'),(978,6,'mk/40765.mp4',3.15,1.5,.67,.55,1.15,'bw'),
 (984,6,'mk/40246.mp4',.9,1.6,.50,.38,1.1,'emb'),(990,6,'mk/41045.mp4',3.1,1.5,.60,.42,1.15,'bw'),(996,6,'mk/40969.mp4',.45,1.0,.34,.42,1.1,'bw'),(1002,6,'mk/609.mp4',4.35,1.6,.41,.52,1.05,'bw'),
 (1008,12,'nasa/artemis_slowmo.mp4',33.0,4.0,.485,.66,1.45,'emb'),(1020,12,'nasa/booster_dm1.mp4',60.0,1.0,.45,.52,1.2,'emb'),(1032,24,'nasa/artemis_slowmo.mp4',42.0,9.0,.485,.52,1.12,'emb')]
def grab(path,t,cx,cy,z,W=1080,H=1920):
    c=cv2.VideoCapture(A+path); c.set(0,t*1000); ok,im=c.read()
    if not ok: return np.zeros((H,W,3),np.uint8)
    h,w=im.shape[:2]; ch=min(h,w*H/W)/z; cw=ch*W/H; x0=np.clip(cx*w-cw/2,0,w-cw); y0=np.clip(cy*h-ch/2,0,h-ch); return cv2.warpAffine(im,np.float32([[W/cw,0,-x0*W/cw],[0,H/ch,-y0*H/ch]]),(W,H),flags=cv2.INTER_LINEAR)
if __name__=='__main__':
    cells=[]
    for f,n,src,t,sp,cx,cy,z,g in DROP:
        if src.startswith('3d'): continue
        for q in (0,n/30*sp):
            o=grab(src,t+q,cx,cy,z,270,480); cv2.circle(o,(135,225),100,(255,255,0),1); cv2.putText(o,f"{f} {src.split('/')[-1][:16]} {t+q:.1f}",(3,474),0,.36,(100,230,255),1); cells.append(cv2.resize(o,(180,320),interpolation=cv2.INTER_AREA))
    while len(cells)%14: cells.append(np.zeros_like(cells[0]))
    cv2.imwrite(A+'drop.jpg',np.vstack([np.hstack(cells[i:i+14]) for i in range(0,len(cells),14)]),[1,86]); print(len(cells))
