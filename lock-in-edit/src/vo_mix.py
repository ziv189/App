"""Cut the chosen take into phrases and give it a cinema chain: warmth, compression, air, plate."""
from dsp import *
TAKE='full_b1'
CUTS=dict(already=(.05,1.51),just=(2.76,3.28),wrong=(3.98,5.29),plato=(6.19,7.89),chained=(8.37,9.44),shadows=(10.42,12.06),life=(12.83,14.19),now=(15.15,15.61),pocket=(16.59,18.41),short=(19.64,21.02),stolen=(21.88,22.82),
 swipe=(23.47,24.96),so=(25.60,26.09),turn=(26.85,27.73),nomore=(28.60,29.80),become=(30.97,31.62),lockinto=(32.29,33.59),choose=(34.30,35.20),lockin=(36.14,36.82))
def clips():
    f=P+f'audio/vo/{TAKE}.wav'; g=P+f'audio/vo/{TAKE}_low.wav'
    # a touch deeper: -1.4 semitones, formants moved with it (bigger chest)
    subprocess.run(['ffmpeg','-y','-v','error','-i',f,'-af',f'rubberband=pitch={2**(-1.4/12)}:formant=shifted:pitchq=quality:transients=smooth','-ar',str(SR),'-ac','1',g],check=True)
    x=load(g)[:,0]; o={}
    for k,(a,b) in CUTS.items():
        y=fade(x[n(max(0,a-.05)):n(b+.16)].copy(),.012,.09); r=np.sqrt(np.mean(y[np.abs(y)>.02*np.abs(y).max()]**2)); o[k]=y*(.12/r)
    return o
def chain_(y):
    y=hp(y,58,2); y=shelf(y,130,3.5,False); y=peak(y,320,-2.5,1.1); y=peak(y,2900,2.8,.9); y=shelf(y,8200,3.5)
    y=comp(y,-22,3.4,.006,.11,5.5); y=.8*y+.2*drive(y,3.2); d=bp(y,5200,9500); y=y-d*np.clip((np.abs(sg.hilbert(d))-.045)*6,0,.55); return y
def build(reverbs=True):
    c=clips(); dry=Bus(); wet=Bus()
    for k,t in VO:
        y=chain_(c[k]); g=dict(nomore=1.08,choose=1.0,lockin=1.12,become=1.0,lockinto=1.05).get(k,1.)
        dry.add(y,t-.05,g); big=k in('nomore','turn','become','lockinto','choose','lockin','wrong')
        wet.add(verb(y,3.4 if big else 1.7,4200,.035,seed=3,lowcut=260),t-.05,(.050 if big else .030)*g*(.35 if k in('so','turn') else 1))
        if k=='lockin':
            for i in range(1,5): dry.add(pan(lp(hp(y,500),2600-300*i),(-1)**i*.6),t-.05+.4*i,.34*.55**i)
        if k=='life':
            for i in range(1,3): dry.add(pan(lp(hp(y[-n(.62):],400),2400),(-1)**i*.6),t-.05+len(y)/SR-.62+.4*i,.22*.5**i)
    return dry.x,wet.x
if __name__=='__main__':
    d,w=build(); np.save(P+'audio/stems/vo_dry.npy',d.astype(np.float32)); np.save(P+'audio/stems/vo_wet.npy',w.astype(np.float32)); sf.write(P+'audio/vo_only.wav',np.clip(d+w,-1,1),SR); print('vo',np.abs(d).max(),lufs(d+w))
