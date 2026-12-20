# Run from dist with NumPy and SciPy to rebuild the clay heads from the Pose meshes.
import numpy as np
def geom(s):
 f=open(''+s+'.body','rb');n=int(np.fromfile(f,'<u4',1)[0]);p=np.fromfile(f,'<f4',5*n).reshape(n,5)[:,:3]*1000;t=np.fromfile(f,'<u4').reshape(-1,3);t=t[(p[t,1]>836).all(1)]
 return p,t

import scipy.sparse as sp
for s in ['female','male']:
 male=s=='male';p,t=geom(s);v,t=np.unique(t,return_inverse=True);t=t.reshape(-1,3);p=p[v].astype(float);x,y,z=p.T
 a=np.abs(x)
 center=891.9 if male else 893.8
 dy=y-center+.005*a*a
 e=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),axis=1),axis=0)
 l,r=e.T;dist=np.linalg.norm(p[l]-p[r],axis=1)
 graph=sp.csr_matrix((dist,(l,r)),shape=(len(p),len(p)));graph=graph+graph.T
 def smooth(f):
  f=np.clip(f,0,1);return f*f*(3-2*f)
 def field(d,mask,spread):
  def reach(q):
   return sp.csgraph.dijkstra(graph,indices=np.where(mask&(d*q>spread))[0],min_only=True)
  upper=reach(1);lower=reach(-1)
  return upper-lower
 gap=field(dy,(a<16)&(z>78)&(abs(dy)<10),4)
 import json
 # Geodesic lip split preserves the folds where the two lips touch.
 lip=smooth(.5+gap/14)
 front=smooth((z-41)/28)
 opening=smooth((18-a)/8)*smooth((z-63)/16)*smooth((20-abs(dy))/10)
 jaw=(.65*smooth((5-dy)/21)+.35*smooth((9-dy)/23)) *smooth((z-19)/52)*smooth((y-842)/25)
 jaw=jaw*(1-opening)+opening*lip
 def fall(dx,dy,w,h):return np.exp(-((dx/w)**2+(dy/h)**2))*front
 side=smooth((x+5)/10)
 cols=[];chunks=[]
 def delta(name,dx=0,dy=0,dz=0,pair=True):
  for suffix,weight in ([('Left',side),('Right',1-side)] if pair else [('',np.ones(len(x)))]):
   d=np.stack([f*weight for f in [dx,dy,dz]],axis=-1)
   d=np.rint(d*1000).astype('<i2')
   ids=np.where(np.any(d!=0,axis=1))[0].astype('<u2')
   cols.append([name+suffix,len(ids)]);chunks.extend([ids,d[ids]])
 eye=y-(933.6 if male else 934.9)
 socket=fall(a-20,eye,10,8)
 lid=smooth((11.5-abs(a-20))/5)*smooth((11-abs(eye))/7)*smooth((z-(66 if male else 69))/8)
 close=-(eye+.55)*lid
 delta('eyeBlink',0,close,1.25*lid)
 delta('eyeSquint',0,.58*close+.7*socket,.65*lid)
 delta('eyeWide',0,2.4*np.tanh(eye/2.3)*socket,-.45*socket)
 brow=fall(a-19,eye-11,15,6)
 inner=fall(a-8,eye-11,10,6)
 outer=fall(a-24,eye-11,11,6)
 delta('browDown',-np.sign(x)*np.minimum(1,a/6)*brow,-2.7*brow-1.3*inner,2.5*brow)
 delta('browOuterUp',0,4.8*outer,1.6*outer)
 delta('browInnerUp',0,5.3*inner,1.6*inner,False)
 cheek=fall(a-24,eye+15,13,11)
 delta('cheekSquint',.6*cheek,3.2*cheek,2*cheek)
 delta('cheekPuff',np.tanh(x/6)*4*cheek,0,6*fall(a-22,dy-3,12,14),False)
 delta('noseSneer',0,4*fall(a-10,dy-14,9,10),2*fall(a-9,dy-17,8,8))
 delta('jawOpen',0,-14.8*jaw,-3.4*jaw,False)
 delta('jawLeft',5*jaw,0,0,False);delta('jawRight',-5*jaw,0,0,False)
 corner=fall(a-15,dy,10,12);mouth=fall(a,dy,17,9);sign=np.tanh(x/6)
 delta('mouthSmile',3.65*sign*corner,6.4*corner+1.4*mouth,-2.6*corner)
 delta('mouthDimple',2*sign*corner,1.3*corner,-3*fall(a-17,dy-1,5,6))
 delta('mouthFrown',-sign*corner,-5.9*corner,1.4*corner)
 delta('mouthStretch',4*sign*corner,0,-1.7*corner)
 delta('mouthPress',0,-.39*dy*mouth,-1.2*mouth)
 delta('mouthClose',0,3.4*mouth*lip,0,False)
 delta('mouthPucker',-4*sign*corner,0,6*mouth,False)
 delta('mouthFunnel',-3.1*sign*corner,1.6*mouth*(1-2*lip),3.2*mouth,False)
 delta('mouthUpperUp',0,3.9*mouth*(1-lip),.7*mouth*(1-lip))
 delta('mouthLowerDown',0,-4.4*mouth*lip,-.6*mouth*lip)
 delta('mouthRight',-4.2*mouth,0,0,False);delta('mouthLeft',4.2*mouth,0,0,False)
 # Finish the cut neck as a compact oval base, clear of the shoulder slope.
 base=smooth((857-y)/20)
 radius=np.hypot(x,z-16).clip(min=1)
 p[:,0]=x*(1-base)+base*x*35/radius
 p[:,2]=z*(1-base)+base*(24+(z-16)*32/radius)
 p[:,1]=np.where(y<855,855-(855-y)*.55,y)
 assert len(p)<65535
 with open('clay-'+s+'.bin','wb') as f:
  f.write((json.dumps([len(p),t.size,cols])+'\n').encode())
  for arr in [np.rint((p-[0,918,34])*300).astype('<i2'),t.astype('<u2')]+chunks:arr.tofile(f)
