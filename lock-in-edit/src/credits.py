import json,re,sys
sys.path.insert(0,'.'); from drop import DROP; import circ
P='/tmp/claude-0/s/186910648072/scratchpad/'; src=open('comp.py').read()
info=json.load(open(P+'assets/mixkit_pages/info.json'))
order=re.search(r"ORDER = \[(.*?)\]",src,re.S).group(1); used=set(re.findall(r"'(\w+)'",order))
files={d[2] for d in DROP if d[2][:2]!='3d'}|{circ.S[k][0] for k in used}|set(re.findall(r"'((?:mk|mkr)/\d+\.mp4)'",src))|{'mk/40938.mp4','nasa/sun_cme.jpg'}
cov=set(re.findall(r"C_ \+ '([a-z0-9\-]+)\.mp4'",src))|{x.split('coverr-')[1][:-4] for x in files if 'coverr-' in x}|{'timelapse-using-social-media-1556'}
mk=sorted({re.search(r'(\d+)\.mp4',f).group(1) for f in files if f.startswith('mk')},key=int)
free=[i for i in mk if info.get(i,{}).get('notice')=='Free']; rest=[i for i in mk if i not in free]
nm=lambda i: (info.get(i,{}).get('name') or 'clip').strip()
print('FREE',len(free)); print('RESTRICTED/UNVERIFIED',len(rest),[(i,info.get(i,{}).get('notice')) for i in rest])
print('COVERR',sorted(cov)); print('NASA',sorted(f for f in files if f.startswith('nasa')))
json.dump(dict(free=[(i,nm(i)) for i in free],rest=[(i,nm(i),info.get(i,{}).get('notice')) for i in rest],cov=sorted(cov),nasa=sorted(f for f in files if f.startswith('nasa')),sfx=sorted({int(x) for x in re.findall(r"(?:pk|sfx)\((\d{3,4})",open('score.py').read())}|{2053,2155,2145,2354,2356,2358})),open(P+'out/credits.json','w'))
