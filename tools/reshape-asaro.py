"""Rebuild both planar heads from the source meshes at a1add786.
Run from the repo root with NumPy and SciPy installed. Pass the directory
containing the four original .mesh files, then run node tools/bake-asaro.mjs.
Never apply the reconstruction twice to an already sharpened asset.
"""
import gzip, sys, pathlib, hashlib
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
def norm(x):return np.sqrt(np.einsum('ij,ij->i',x,x))
def unit(x):return x/np.maximum(norm(x)[:,None],1e-13)
def dot(x,y):return np.einsum('ij,ij->i',x,y)
def shape(name):
 b=gzip.decompress((source/(name+'.mesh')).read_bytes())
 assert hashlib.sha256(b).hexdigest()==originals[name], 'Expected the unmodified source mesh'
 n,t=np.frombuffer(b,'<u4',2)
 src=np.frombuffer(b,'<f4',3*n,8).reshape(-1,3)
 xyz,ids=np.unique(src,axis=0,return_inverse=True)
 f=ids.reshape(-1)[np.frombuffer(b,'<u4',3*t,8+12*n)].reshape(-1,3)
 p=xyz.astype(float)*1000
 def crosses(q):
  a,b,c=q[f.T]
  return np.cross(b-a,c-a)
 initial=crosses(p)
 normal=unit(initial)
 area=norm(initial)
 cent=p[f].mean(1)
 # Build samples from nearby planes, with area weighting for irregular tessellation.
 dist,index=cKDTree(cent).query(cent,48,workers=3)
 w=np.minimum(area[index],np.median(area)*20)*np.exp(-.5*(dist/6)**2)
 rows=np.arange(t).repeat(index.shape[1])
 cols=index.reshape(-1)
 for i in range(7):
  score=dot(normal[rows],normal[cols])
  ww=w.ravel()*np.exp((score-1)/.19**2)
  normal=unit(csr_matrix((ww,(rows,cols)),(t,t))@normal)
 # Reconstruct the surface with a gradient-domain solve. Rotate each
 # triangle to its fitted normal while preserving its in-plane lengths.
 from scipy.sparse import diags
 from scipy.sparse.linalg import spsolve
 orig=unit(initial)
 omega=np.cross(orig,normal)
 i,j,k=f.T
 a,bp,c=p[i],p[j],p[k]
 grads=np.stack([np.cross(orig,c-bp),np.cross(orig,a-c),np.cross(orig,bp-a)],1)/area[:,None,None]
 G=csr_matrix((grads.transpose(0,2,1).ravel(),(np.repeat(np.arange(t*3),3),np.tile(f,(1,3)).ravel())),(t*3,len(p)))
 # Displacements have zero derivative along the source face normal.
 tangent=np.eye(3)[None]-orig[:,:,None]*orig[:,None,:]
 spin=np.cross(omega[:,None,:],tangent)
 target=spin+np.cross(omega[:,None,:],spin)/np.maximum(1e-5,1+dot(orig,normal))[:,None,None]
 mass=np.bincount(f.ravel(),np.repeat(area/3,3),minlength=len(p))
 W=G.T@diags(np.repeat(area,3))
 d=spsolve((W@G+diags(mass/9**2+1e-9)).tocsc(),W@target.reshape(-1,3))
 # Tighten rounded edges by extrapolating between the filtered surface
 # and a local area-weighted low-pass, measured along the surface normal.
 mass=np.maximum(mass,1e-12)
 q=p+d
 weighted=crosses(q)
 vn=unit(np.column_stack([np.bincount(f.ravel(),np.repeat(axis,3),minlength=len(p)) for axis in weighted.T]))
 dist,index=cKDTree(q).query(q,70,workers=3)
 weight=np.exp(-.5*(dist/4.5)**2)*np.minimum(mass[index],30)
 weight*=np.maximum(0,np.einsum('ij,ikj->ik',vn,vn[index]))
 delta=q-np.einsum('ik,ikj->ij',weight,q[index])/np.maximum(weight.sum(1)[:,None],1e-9)
 sharp=np.clip(dot(delta,vn),-1.2,1.2)
 offset=vn*sharp[:,None]
 small=np.exp(-.5*(dist/1.9)**2)*np.minimum(mass[index],10)
 d+=.65*np.einsum("ik,ikj->ij",small,offset[index])/np.maximum(small.sum(1)[:,None],1e-10)
 d*=np.clip((p[:,1:2]+160)/70,0,1)*np.minimum(1,2.7/np.maximum(norm(d)[:,None],1e-10))
 mirror='idonkorch' in name and 'lite' not in name
 if mirror:
  flip=np.array([-1,1,1])
  m=cKDTree(p).query(p*flip)[1]
  assert np.array_equal(p[m],p*flip)
  d=(d+d[m]*flip)*.5
 for _ in range(40):
  check=crosses(p+d)
  bad=dot(check,initial)<.24*area**2
  if not bad.any():break
  ii=np.unique(f[bad]);d[ii]*=.65
  if mirror:d=(d+d[m]*flip)*.5
 assert not bad.any()
 out=(p+d)[ids.reshape(-1)]/1000
 updated=b[:8]+out.astype('<f4').tobytes()+b[8+12*n:]
 pathlib.Path('dist/progressive/'+name+'.mesh').write_bytes(gzip.compress(updated,mtime=0))
 if not name.endswith('-lite'):
  pathlib.Path('dist/'+name+'.bin').write_bytes(updated)
 print(name,'movement mm',np.percentile(norm(d),[10,50,90,99,100]),flush=True)

if __name__=='__main__':
 source=pathlib.Path(sys.argv[1])
 originals={
  'asaro-idonkorch-lite':'7a7bddd7930fca4f09ded5dce80f5c120b3c19ba65968a83b50e8c072836ec1f',
  'asaro-idonkorch':'583905b33f2118f83df975a728313110cf2daf7c66c1b32f51eeebee0b0533a1',
  'asaro-original-lite':'befafaa6552e68e3e2ec9ec3f86469dab26d898b904f0cde6ed7c30f8340c0b2',
  'asaro-original':'2343c9aeea61c7049106f2627b613ee7be0a4cab23a0849175f5fb2c71411e05',
 }
 for name in originals:shape(name)
