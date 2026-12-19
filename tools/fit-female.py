# Run from dist with Python 3, NumPy and SciPy.
# python ../tools/fit-female.py path/to/female_anatomy_by_chera_muscles.glb
# The source GLB is credited in female-chera-sources.txt.
import sys,json,struct,numpy as np
f=open(sys.argv[1],'rb');f.seek(12);j=json.loads(f.read(struct.unpack('<II',f.read(8))[0]));f.read(8);d=f.read()
def read(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];return np.frombuffer(d,{5126:'f',5123:'H',5125:'I'}[a['componentType']],a['count']*(3 if a['type']=='VEC3' else 1),v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3)
b=np.fromfile('female.body','f',169362*5,offset=4).reshape(-1,5)
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
parts=[]
for i,m in enumerate(j['meshes'],2):
 if i<26 or i>45 or i==43:continue
 p=m['primitives'][0];v=read(p['attributes']['POSITION'])[:,[0,2,1]]*[1,1,-1]/8;F=read(p['indices']).astype(int)
 _,ix,F2=np.unique(v.round(6),axis=0,return_index=True,return_inverse=True);v=v[ix];F=F2.reshape(-1)[F]
 n,l=connected_components(coo_matrix((np.ones(F.size),(F.flatten(),np.roll(F,1,axis=1).flatten())),shape=(len(v),len(v))),directed=False)
 for k in range(n):
  ix=np.where(l==k)[0];w=v[ix];faces=np.searchsorted(ix,F[l[F[:,0]]==k])
  parts.append((i,k,w,faces))

from scipy.ndimage import distance_transform_edt,gaussian_filter,map_coordinates
from scipy.interpolate import PchipInterpolator
from scipy.sparse import csr_matrix
from pathlib import Path
# Rasterize the closed body along depth and reconstruct a signed distance field.
def sdf():
 F=np.fromfile('female.body','I',offset=4+len(b)*20).reshape(-1,3)
 V=b[:,:3].astype(float)*800+[2.153,.352,62.837]
 A,B,C=V[F].transpose(1,0,2);B-=A;C-=A
 low=np.ceil(np.minimum(A,np.minimum(A+B,A+C))[:,:2]).astype(int);high=np.floor(np.maximum(A,np.maximum(A+B,A+C))[:,:2]).astype(int)
 size=np.maximum(0,high-low+1);size[low[:,0]<-20]=0
 counts=size.prod(1);ix=np.repeat(np.arange(len(F)),counts);off=np.arange(len(ix))-np.repeat(counts.cumsum()-counts,counts)
 x,y=low[ix].T;x+=off%size[ix,0];y+=off//size[ix,0]
 u,v=x-A[ix,0],y-A[ix,1];D=B[ix,0]*C[ix,1]-B[ix,1]*C[ix,0]
 s=(u*C[ix,1]-v*C[ix,0])/D;t=(v*B[ix,0]-u*B[ix,1])/D
 h=(s>=0)&(t>=0)&(s+t<=1)&(x>=0)
 z=np.ceil(A[ix,2]+s*B[ix,2]+t*C[ix,2]).astype(int)
 grid=np.zeros((214,808,152),np.uint8)
 np.add.at(grid,(x[h],y[h],z[h]),1)
 inside=(grid.cumsum(2,dtype='u1')%2).astype(bool)
 out=np.empty_like(grid,dtype='f')
 for k in range(0,808,80):
  a=max(0,k-50);w=inside[:,a:k+130]
  out[:,k:k+80]=(distance_transform_edt(w)-distance_transform_edt(~w))[:,k-a:k-a+80]
 return gaussian_filter(out,.95)
field=sdf()
def sample(p):
 return map_coordinates(field,(p*800+[2.153,.352,62.837]).T,order=1,mode='nearest')/800

from scipy.sparse import block_diag
def interp(y,rows):
 a=np.array(rows);return PchipInterpolator(a[:,0],a[:,1:])(y*1000).T
def warp(v):
 x,y,z=v.T
 # Match landmark heights, axial drift and cross-sectional widths.
 dx,scale,dz,depth,dy=interp(y,[
 [0,41,.9,33,.97,5],[35,42,.92,30,.91,3],[100,40,.90,28,.91,0],[170,39,.91,30,.9,-5],[270,28,.91,29,.91,-7],[350,17,.93,20,.91,-6],[425,10,.93,14,.94,-4],[465,3,.98,14,.95,-2],[496,0,.99,12,.94,-2],[545,0,.99,12,.94,-3],[610,0,.96,16,.94,-5],[660,0,.96,16,.94,-7],[730,0,.98,20,.9,-9],[780,0,1.05,21,.93,-7],[825,0,1.04,26,.95,-3],[870,0,.98,31,.96,-2],[930,0,.98,36,.98,-2],[1000,0,.96,34,.96,-5]])
 bodypos=np.c_[x*scale+dx/1000,y+dy/1000,z*depth+dz/1000]
 ax,tx,az,tz,shift=interp(y,[[0,200,245,20,44,-15],[450,198,240,39,48,-14],[490,189,225,11,46,-14],[530,175,207,-4,22,-11],[565,154,189,-27,7,-6],[610,136,163,-46,-11,-3],[658,120,142,-52,-18,-4],[725,105,121,-43,-11,-8],[800,95,105,-32,-6,-6],[1000,95,105,-32,-6,-6]])
 hand=np.clip((.56-y)/.045,0,1)
 u=x-ax/1000;w=z-az/1000
 arm=np.c_[tx/1000+u*(.92-.65*hand)-w*.63*hand,y+shift/1000,tz/1000+w*(.89-.58*hand)+u*.97*hand]
 sep=np.interp(y,[.39,.43,.55,.64,.695,.79],[.32,.145,.119,.086,.081,.094])
 r=np.clip((x-sep)/.024+.5,0,1)*np.clip((.846-y)/.055,0,1)
 r=r*r*(3-2*r)
 return bodypos+(arm-bodypos)*r[:,None]
V=np.vstack([a[2] for a in parts]);W=warp(V)
def adj(n,f):
 a=csr_matrix((np.ones(f.size),(f.ravel(),np.roll(f,1,1).ravel())),shape=(n,n));a=a+a.T
 return a.multiply(1/np.maximum(1,np.asarray(a.sum(1))))
M=block_diag([adj(len(w),ff) for i,k,w,ff in parts],format='csr')
U=W.copy()
for step in range(16):
 h=sample(U);ix=np.where(h<.002)[0]
 if step%4==0:print(step,len(ix),h.min())
 if not len(ix):break
 grad=np.column_stack([sample(U[ix]+e)-sample(U[ix]-e) for e in np.eye(3)*.001])
 move=np.zeros_like(U);move[ix]=grad/np.maximum(1e-7,np.linalg.norm(grad,axis=1)[:,None])*np.minimum(.008,.0022-h[ix])[:,None]
 for _ in range(3 if step<8 else 1):move=.55*move+.45*(M@move)
 U+=move
 if step<10:U+=.5*(M@(U-W)-(U-W))
 U[:,0]=np.maximum(.00022,U[:,0])

print('outside',np.sum(sample(U)<0),sample(U).min(),len(U))

import collections

names={(40,1):'Abdominal wall',(40,0):'Latissimus dorsi',(35,0):'Trapezius',(35,2):'Gluteus maximus',(35,3):'External oblique region',(38,0):'Pectoralis major',(39,6):'Triceps region',(39,5):'Upper arm',(38,4):'Sternocleidomastoid',(36,6):'Anterior deltoid',(37,7):'Posterior deltoid',(37,0):'Medial calf',(37,5):'Lateral calf',(39,4):'Outer quadriceps',(39,2):'Front quadriceps',(36,2):'Inner thigh',(38,7):'Outer hamstring',(33,2):'Inner hamstring',(33,3):'Posterior thigh',(34,2):'Hip flexor region',(36,7):'Lateral hip',(34,3):'Upper outer thigh',(33,1):'Sartorius region',(42,0):'Front neck',(45,1):'Abdominal aponeurosis'}
def region(i,k,w):
 x,y,z=w.mean(0)
 if i>=44:return 'Tendon'
 if i<=32 or y>.89:return 'Temple' if z<0 else 'Facial muscle'
 if x>.155 and y<.54:return 'Hand'
 if x>.11 and y<.68:return 'Forearm'
 if y<.065:return 'Foot'
 if y<.25:return 'Lower leg'
 if y<.45:return 'Thigh'
 if y<.56:return 'Hip'
 if y<.67:return 'Waist'
 if y<.79:return 'Rib cage' if x<.078 else 'Shoulder'
 return 'Neck'
C=collections.Counter();meta=[];o=0
colors=['bc4d4b','dc7761','ae414a','d75845','cd6458','a7434e','dd8a69','bd5141','db6a58']
with open('female-atlas.bin','wb') as out:
 for idx,(i,k,w,F) in enumerate(parts):
  v=U[o:o+len(w)];o+=len(w)
  name=names.get((i,k))
  if not name:
   name=region(i,k,w);C[name]+=1;name+=f' {C[name]}'
  color='dec4a7' if i>=44 else colors[(idx*7+i)%len(colors)]
  if i==45 and k==1:color='ca7766'
  if np.einsum('ij,ij->',np.cross(v[F[:,0]],v[F[:,1]]),v[F[:,2]])<0:F=F[:,::-1]
  meta.append([i,k,name,'#'+color,len(v),len(F)])
  out.write(v.astype('<f').tobytes());out.write(F.astype('<u2').tobytes())
  if F.size%2:out.write(bytes(2))
open('female-atlas.json','w').write(json.dumps(meta))
