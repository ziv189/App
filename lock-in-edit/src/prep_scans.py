# Decimate the raw museum scans to sane sizes, centre + unit-scale them, save as PLY for Blender.
import trimesh, numpy as np, sys, os, fast_simplification, time
src='/tmp/claude-0/s/186910648072/scratchpad/assets/scans/'; dst=src+'prep/'
os.makedirs(dst,exist_ok=True)
fn,target=sys.argv[1],int(sys.argv[2])
t=time.time()
m=trimesh.load(src+fn,process=False,force='mesh')
v=np.asarray(m.vertices,np.float64); f=np.asarray(m.faces,np.int64)
# weld (STL is unwelded)
r=np.ptp(v,axis=0).max(); q=np.round((v-v.min(0))/r*4e5).astype(np.int64)
key=q[:,0]*(1<<40)+q[:,1]*(1<<20)+q[:,2]
_,idx,inv=np.unique(key,return_index=True,return_inverse=True)
v=v[idx]; f=inv[f]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]
n0=len(f)
if len(f)>target:
    v,f=fast_simplification.simplify(v.astype(np.float32),f.astype(np.int32),target_reduction=1-target/len(f))
c=(v.min(0)+v.max(0))/2; s=np.ptp(v,axis=0).max(); v=(v-c)/s
o=dst+os.path.splitext(fn)[0]+'.ply'
trimesh.Trimesh(v,f,process=False).export(o)
print(f"{fn}: {n0} -> {len(f)} faces, extents {np.round(np.ptp(v,axis=0),3)}, {time.time()-t:.1f}s")
