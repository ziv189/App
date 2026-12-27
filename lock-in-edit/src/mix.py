"""Balance by measured loudness, duck for voice and kick, glue, limit. Prints a section-by-section report."""
import sys
from dsp import *
S=lambda k: np.load(P+f'audio/stems/{k}.npy').astype(np.float64)
D1,D2=(sec(DROP1),sec(BREAK)),(sec(DROP2),sec(END))
def loud(x,a,b): return lufs(x[n(a):n(b)])
# stem: (target LUFS, measured over window)
T=dict(in_drone=(-29,6,18),in_piano=(-25.5,1,14),in_orch=(-26,8,18),in_pulse=(-28,4,18),in_fx=(-25,3,14),in_rise=(-18.5,16,19.1),silence=(-28,19.3,22.3),
 dr_kick=(-15.0,*D1),dr_click=(-20,*D1),bass=(-15.2,*D1),midbass=(-16.5,*D1),dr_snare=(-14.2,*D1),dr_hat=(-20,*D1),strings=(-15.8,*D1),choir=(-16.6,*D1),brass=(-14.2,*D1),cowbell=(-22,*D2),dr_fx=(-16.0,*D1),circ_fx=(-16,*D2),
 br_music=(-20,35.4,40),br_fx=(-20.5,35.4,40),end=(-11.5,52,55),vo_dry=(-17.2,0.1,18.8),vo_wet=(-31,0.1,18.8))
T.update({k:tuple([float(v)]+list(T[k][1:])) for k,v in (a.split('=') for a in sys.argv[1:])})
G={k:db(t-loud(S(k),a,b)) for k,(t,a,b) in T.items()}
X={k:S(k)*G[k] for k in T}
N_=max(len(v) for v in X.values()); X={k:np.pad(v,((0,N_-len(v)),(0,0))) for k,v in X.items()}
t=np.arange(N_)/SR
# --- 'the wall in our pocket': the whole score shrinks into a phone speaker, then opens up again
mus=X['in_drone']+X['in_piano']+X['in_orch']+X['in_pulse']
m=np.clip((t-12.26)/.05,0,1)*np.clip((14.40-t)/.02,0,1); ph=bp(mus.mean(1),520,3300,3); ph=drive(ph*5,1.6); ph=ph*db(loud(mus,12.4,14.3)-lufs(np.stack([ph,ph],1)[n(12.4):n(14.3)]))
mus=mus*(1-m*.93)[:,None]+(np.stack([ph,ph],1)*.95)*m[:,None]
# --- ducking
vk=np.abs(X['vo_dry']).max(1); ve=lp(np.clip(sg.fftconvolve(vk,np.ones(n(.12))/n(.12),'same')*14,0,1),6,1); duck=lambda amt: (1-(1-db(-amt))*np.clip(ve,0,1))[:,None]
kk=np.abs(X['dr_kick']).max(1); from dsp import _env; ke=np.clip(_env(kk,np.exp(-1/(.001*SR)),np.exp(-1/(.10*SR)))/np.percentile(kk[kk>.05],95),0,1); kd=lambda amt: (1-(1-db(-amt))*ke)[:,None]
intro=mus*duck(5)+X['in_fx']*duck(3.5)+X['in_rise']*duck(6)
bass=X['bass']*kd(8); low=shelf(drive((X['dr_kick']+bass)*.9,1.15),62,-2.0,False)+X['dr_click']+X['midbass']*kd(5)
band=(X['strings']+X['choir']+X['brass']+X['cowbell'])*kd(4.5); band=shelf(peak(comp(band,-15,2.2,.012,.15,1.),2600,2.5,.7),5200,4.5)
dr=low+X['dr_snare']+X['dr_hat']+band+X['dr_fx']*kd(1.5)+X['circ_fx']*kd(1.5)
# 'they scroll': one bar of the drop trapped in a phone, then it breaks out
pm=np.clip((t-sec(17))/.004,0,1)*np.clip((sec(18)-t)/.004,0,1); pf=bp(dr.mean(1),480,3600,3); pf=drive(pf*4,1.5); pf*=db(loud(dr,sec(17),sec(18))-4.5-lufs(np.stack([pf,pf],1)[n(sec(17)):n(sec(18))])); dr=dr*(1-pm*.96)[:,None]+(np.stack([pf,pf],1)+hp(X['dr_fx'],400)*.6)*pm[:,None]
cv=np.clip((t-36.30)/.12,0,1)*np.clip((37.80-t)/.25,0,1); X['br_fx']*=(1-.80*cv)[:,None]; X['br_music']*=(1-.42*cv)[:,None]; X['vo_dry']+=(bp(X['vo_dry'],1800,7500)*.55)*cv[:,None]
rest=X['silence']*duck(3)+X['br_music']*duck(5)+X['br_fx']*duck(10)+shelf(peak(X['end'],2200,2.5,.7),75,-3,False)*duck(3.0)
vo=X['vo_dry']+X['vo_wet']; vg=np.ones(N_); 
for a,b,g in ((15.9,18.9,2.2),(19.2,22.35,-1.5),(35.3,40,2.8),(49.8,51.1,-.5),(51.1,52.0,1.0)): vg[n(a):n(b)]*=db(g)
mixd=intro+dr+rest+vo*vg[:,None]
# hard silence where the picture goes black
def gate(a,b): 
    i,j=n(a),n(b); mixd[i:j]*=0
mixd=hp(mixd,24,2); mid=mixd.mean(1,keepdims=True); side=mixd-mid; side=hp(side,130); mixd=mid+side*1.12                       # mono lows, wider tops
mixd=shelf(mixd,9500,1.2); mixd=comp(mixd,-11,1.8,.02,.18,.8); mixd=np.tanh(mixd*1.05)/np.tanh(1.05)*1.0
pre=db(float(-11.6-lufs(mixd[:n(56)]))); y=mixd*pre
over=np.abs(y)>.8; y=np.where(over,np.sign(y)*(.8+.22*np.tanh((np.abs(y)-.8)/.22)),y)                                             # soft clip shoulder
for a_,b_,c_ in ((22.300,22.330,22.3985),(39.955,39.968,39.9985)):      # a held breath before each drop: true zero
    i0,i1,i2=n(a_),n(b_),n(c_); y[i0:i1]*=np.linspace(1,0,i1-i0)[:,None]; y[i1:i2]=0
y=limiter(y,.88)
for b_,c_ in ((22.330,22.3985),(39.968,39.9985)): y[n(b_):n(c_)]=0
e=n(TOTAL/FPS); y=y[:e]; y[-n(.5):]*=np.linspace(1,0,n(.5))[:,None]**1.5
sf.write(P+'audio/master.wav',y,SR,subtype='PCM_24')
up=sg.resample_poly(y,4,1,axis=0); print(f'integrated {lufs(y):.1f} LUFS | true peak {20*np.log10(np.abs(up).max()):.2f} dBTP')
for nm,a,b in (('hook',0,3.2),('crowd/plato',3.2,8),('wall',8,11.2),('pocket',11.2,14.4),('stolen',14.4,19.2),('silence',19.2,22.35),('DROP1a',22.4,28.8),('DROP1b',28.8,35.2),('break',35.2,40),('DROP2a',40,44.8),('DROP2b',44.8,49.6),('choose',49.6,51.2),('title',51.9,54)):
    z=y[n(a):n(b)]; F=np.abs(np.fft.rfft(z.mean(1)))**2; fr=np.fft.rfftfreq(len(z),1/SR); T_=F.sum(); bnd=[10*np.log10(F[(fr>=lo)&(fr<hi)].sum()/T_+1e-12) for lo,hi in ((20,60),(60,120),(120,300),(300,1000),(1000,3000),(3000,8000),(8000,18000))]
    c=np.corrcoef(z[:,0],z[:,1])[0,1]; print(f'{nm:12s} {lufs(z):6.1f} LUFS  crest {20*np.log10(np.abs(z).max()/np.sqrt((z**2).mean())):4.1f}  corr {c:.2f} | sub {bnd[0]:.0f} low {bnd[1]:.0f} lomid {bnd[2]:.0f} mid {bnd[3]:.0f} himid {bnd[4]:.0f} pres {bnd[5]:.0f} air {bnd[6]:.0f}')
q=hp(y,260,4); print('PHONE SPEAKER (>260 Hz) loudness:',' '.join(f'{nm} {lufs(q[n(a):n(b)]):.1f}' for nm,a,b in (('hook',0,3.2),('plato',4.8,11.2),('stolen',14.4,19.2),('silence',19.2,22.3),('DROP1',22.4,35.2),('break',35.2,40),('DROP2',40,49.6),('title',52,54))))
vv=vo*vg[:,None]; print('voice over bed (dB):',' '.join(f"{k}:{lufs(vv[n(s):n(s+1.0)])-lufs((mixd*0+intro+dr+rest)[n(s):n(s+1.0)]):.0f}" for k,s in VO))
