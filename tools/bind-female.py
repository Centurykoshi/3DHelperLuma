"""Run from dist with NumPy and SciPy. Bake a volume lattice shared by both skin LODs."""
import numpy as np,json
from scipy.spatial import cKDTree
from itertools import product
import sys
# For the male adaptation run node ../tools/transfer-male.mjs first, then
# python ../tools/bind-female.py male. Both use the same component manifest.
figure=sys.argv[1] if len(sys.argv)>1 else 'female'
assert figure in ('male','female')
def load():
    with open(figure+'-atlas.bin','rb') as file:
        for *_,n,t in json.load(open('female-atlas.json')):
            p=np.fromfile(file,'<f',3*n).reshape(-1,3)
            file.seek(6*t+2*(t%2),1)
            yield p
            yield p*[-1,1,1]
# Study atlas anchor order is distinct from the ordinary render surface.
with open(figure+'.study-stock','rb') as stock:
    header=np.fromfile(stock,'<u4',5)
    if len(header)!=5:
        raise ValueError('Incomplete stock header')
    magic,n,ni,arm_bytes,leg_bytes=map(int,header)
    if magic!=0x3154534c or not n or not ni or ni%3:
        raise ValueError('Invalid LST1 stock header')
    stock.seek(0,2)
    if stock.tell()!=20+24*n+4*ni+arm_bytes+leg_bytes:
        raise ValueError('Invalid LST1 stock length')
    stock.seek(20)
    rest=np.fromfile(stock,'<f4',5*n).reshape(n,5)
    ids=np.fromfile(stock,'<u4',n)
    if len(ids)!=n or len(set(ids))!=n:
        raise ValueError('Invalid stock ordered IDs')
with open(figure+'.body','rb') as dense:
    count=int(np.fromfile(dense,'<u4',1)[0])
    if np.any(ids>=count):
        raise ValueError('Stock IDs outside canonical dense body')
    body=np.fromfile(dense,'<f4',count*5).reshape(count,5)[ids]
    if not np.array_equal(rest,body):
        raise ValueError('Compact rest rows do not correspond to ordered canonical IDs')
# Keep opposite thighs, inner arms and ribs independent across narrow gaps.
def zone(v):
    x,y,z=v.T
    arm=(y>.395)&(y<.738)&(abs(x)>np.interp(y,[.395,.55,.65,.7,.738],[.16,.13,.095,.09,.09]))
    return np.sign(x)*(arm*2+((y<.465)&~arm))
scale=112
pieces=list(load())
v=np.vstack(pieces)
regions=[]
for record,p in zip(json.load(open('female-atlas.json')),pieces[::2]):
    node,part=record[:2]
    group=zone(p)
    if (node,part) in [(39,5),(39,6),(34,4),(37,8),(45,4)]:
        group=np.full(len(p),2)
    elif p[:,1].max()>.7:
        group=np.zeros(len(p))
    regions.extend([group,-group])

q=v*scale
cells,cell=np.unique(np.c_[np.floor(q),np.concatenate(regions)].astype(int),axis=0,return_inverse=True)
cell=cell.reshape(-1)
c=cells[:,None,:]+np.array([(*d,0) for d in product(range(2),repeat=3)])
# Merge the two limb grids into the torso on shared planes at joints.
c=c.reshape(-1,4)
c[(abs(c[:,3])==1)&(c[:,1]>=51),3]=0
c[(abs(c[:,3])==2)&(c[:,1]>=86),3]=0
nodes,map8=np.unique(c.reshape(-1,4),axis=0,return_inverse=True)
xyz=nodes[:,:3]/scale
n=len(nodes)
assert len(cells)<65536 and n<65536
print(n,len(cells))
K=48
I=np.empty((n,K),'<u2');W=np.empty((n,K),'<f')
skin=body[:,:3].astype(float)
for group in np.unique(nodes[:,3]):
    sel=np.flatnonzero(nodes[:,3]==group)
    x,y,z=skin.T
    if abs(group)==2:valid=(x*group>0)&(body[:,3]>.36)
    elif abs(group)==1:valid=(x*group>=0)&(body[:,3]<.2)
    else:valid=(y>.395)&((y>.738)|(body[:,3]<.36))
    base=np.flatnonzero(valid)
    tree=cKDTree(skin[base])
    for rows in np.array_split(sel,1+len(sel)//512):
        # Weighted affine reproduction prevents sliding under rigid rotations.
        d,idx=tree.query(xyz[rows],k=224)
        idx=base[idx]
        # Choose neighbors from multiple directions around deep samples.
        radius=np.maximum(.011,d[:,0]*1.4+.006)
        offset=skin[idx]-xyz[rows,None]
        dirs=offset/np.maximum(d[:,:,None],1e-8)
        score=d.copy()
        best=[]
        for j in range(6):
            m=np.argpartition(score,8,axis=1)[:,:8]
            best.append(m)
            u=np.take_along_axis(dirs,m[:,:,None],axis=1).mean(1)
            score+=np.maximum(0,(dirs*u[:,None]).sum(2))*radius[:,None]*.42
            np.put_along_axis(score,m,100.,axis=1)
        ii=np.take_along_axis(idx,np.hstack(best),axis=1)
        X=(skin[ii]-xyz[rows,None])/radius[:,None,None]
        w=1/(.18+(X*X).sum(2))**2
        w/=w.sum(1,keepdims=True)
        center=(X*w[:,:,None]).sum(1)
        Y=X-center[:,None]
        cov=Y.transpose(0,2,1)@(Y*w[:,:,None])
        coeff=np.linalg.solve(cov+np.eye(3)*.009,center[:,:,None])
        w*=1-(Y@coeff)[:,:,0]
        I[rows]=ii;W[rows]=w
with open(figure+'-bind.bin','wb') as out:
    np.array([n,K,len(ids),len(cells),len(v),scale],'<u4').tofile(out)
    ids.tofile(out);W.tofile(out);I.tofile(out)
    map8.astype('<u2').tofile(out);cell.astype('<u2').tofile(out)
