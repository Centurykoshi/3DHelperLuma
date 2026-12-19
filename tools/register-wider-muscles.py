#!/usr/bin/env python3
"""Wider atlas registration prototype, not a medical atlas or a released asset.
Reads the published V33 arm maps and adds only supported limb groups. Trunk charts
have independent optical projections, then landmarks must pass review.
"""
import argparse
import hashlib
import json
import struct
from pathlib import Path
from zipfile import ZipFile
import numpy as np
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image,ImageDraw
from importlib.machinery import SourceFileLoader
arm = SourceFileLoader('arm_chart', str(Path(__file__).parent/'register-muscles.py')).load_module()


def project_atlas(archive, side, frame, parts):
    result = []
    for name in parts:
        v, f = arm.mesh(archive, name+('M' if side>0 else ''))
        result.append(arm.project(v,frame)[f])
    return np.concatenate(result)


def raycharts(archive, side, name):
    if name=='thigh':
        root,key = [112*side,-75,795],[74*side,-75,385]
        parts = [['FJ1433','FJ1442','FJ1443'],['FJ1395','FJ1436']]
        ids=[7,9]
    elif name=='leg':
        root,key = [69*side,-73,355],[76*side,-73,12]
        parts = [['FJ1394','FJ1397'],['FJ1439']]
        ids=[11,13]
    elif name=='forearm':
        # Near elbow midpoint of the radius/ulna, and distal midpoint just
        # proximal to the wrist; axes verified from FJ3277/FJ3286 and mirror.
        root,key = [220*side,-69,1032],[245*side,-115,812]
        parts = [['FJ1487'],['FJ1496'],['FJ1492']]
        ids=[25,27,29]
    else: raise ValueError(name)
    frame=arm.local_axes(root,key,np.array([0.,-1.,0.]),np.array([side,0.,0.]))
    results=np.stack([arm.ray_envelope(project_atlas(archive,side,frame,group)) for group in parts])
    winner=np.argmax(results,axis=0)
    radial=np.max(results,axis=0)
    t=arm.TGRID[:,None];front=arm.DIRECTIONS[:,0][None];outer=arm.DIRECTIONS[:,1][None]
    smooth=arm.smooth
    if name=='thigh':
        coverage=[
         smooth((t-.040)/.13)*smooth((.905-t)/.12)*smooth((front+.17)/.43),
         smooth((t-.065)/.16)*smooth((.907-t)/.15)*smooth((-front+.02)/.35)]
    elif name=='leg':
        coverage=[
         smooth((t-.020)/.14)*smooth((.76-t)/.19)*smooth((-front+.02)/.42),
         smooth((t-.065)/.2)*smooth((.825-t)/.24)*smooth((front+.01)/.39)]
    else:
        coverage=[
         smooth((t-.025)/.16)*smooth((.82-t)/.19)*smooth((outer+.14)/.52),
         smooth((t-.075)/.16)*smooth((.80-t)/.22)*smooth((front-.04)/.42),
         smooth((t-.065)/.19)*smooth((.81-t)/.21)*smooth((-front+.03)/.43)]
    # Keep each anatomical silhouette's margin, rather than flood its whole part.
    records=[]
    for k,g in enumerate(ids):
        minimum=5 if name=='forearm' else 9
        ok=(winner==k)&(radial>minimum)&(coverage[k]>.002)
        border=distance_transform_edt(np.tile(ok,(1,3)))[:,arm.ANGLES:2*arm.ANGLES]
        alpha=np.where(ok,smooth((border-.18)/3.5)*smooth((radial-minimum+1)/(7 if name=='forearm' else 11))*coverage[k],0)
        records.append((g+(side<0),alpha))
    return records


def sample(chart, t, theta):
    a=(theta%(2*np.pi))/(2*np.pi)*arm.ANGLES
    u=np.clip((t-arm.T_MIN)/(arm.T_MAX-arm.T_MIN)*(arm.HEIGHT-1),0,arm.HEIGHT-1.001)
    i,j=np.floor(u).astype(int),np.floor(a).astype(int)%arm.ANGLES
    v,w=u-i,a-np.floor(a)
    val=(1-v)*((1-w)*chart[i,j]+w*chart[i,(j+1)%arm.ANGLES])+v*((1-w)*chart[i+1,j]+w*chart[i+1,(j+1)%arm.ANGLES])
    return val*((t>=arm.T_MIN)&(t<=arm.T_MAX))


def keep_core(marks,faces,active):
    edges=faces[:,[0,1,1,2,2,0]].reshape(-1,2)
    for id in active:
        members=np.flatnonzero(marks[:,0]==id)
        if not len(members): raise ValueError(f'No sampled vertices for {id}')
        e=edges[(marks[edges[:,0],0]==id)&(marks[edges[:,1],0]==id)]
        remap=np.searchsorted(members,e)
        edge=coo_matrix((np.ones(len(e),dtype=np.uint8),(remap[:,0],remap[:,1])),shape=(len(members),len(members)))
        _, cc=connected_components(edge.tocsr(),directed=False)
        weights=np.bincount(cc,weights=marks[members,1])
        marks[members[cc!=np.argmax(weights)]]=0


def rig_limb(body,leg_weight,figure,side,name):
    male=figure=='male'
    # Exact existing knee and ankle plus proximal upper-thigh station at the
    # hip pivot. Inference stops well short of the patella and ankle tendons.
    hip=[side*.057,.502,.002]
    knee=[side*(.081 if male else .067),.269,-.008]
    ankle=[side*.087,.048,-.012]
    if name=='forearm':
        root=[side*(.177 if male else .153),.635,.004 if male else -.015]
        key=[side*(.227 if male else .211),.510,.040 if male else .020]
    else:root,key=(hip,knee) if name=='thigh' else (knee,ankle)
    t,front,outer=arm.project(body[:,:3],arm.local_axes(root,key,np.array([0.,0.,1.]),np.array([side,0.,0.]))).T
    x,y,z,u,_=body.T
    # Hands overlap thigh height in the source pose. Use the figure's real leg
    # influence as a semantic guard and an arm hard-stop, not world height alone.
    side_weight=arm.smooth((x*side-.013)/.024)*arm.smooth((leg_weight-.34)/.32)
    side_weight*=arm.smooth((.29-u)/.12)*arm.smooth((.147-x*side)/.023)
    if name=='forearm':
        weight=arm.smooth((u-.54)/.24)*arm.smooth((x*side-.10)/.035)
        weight*=arm.smooth((y-.528)/.024)*arm.smooth((.637-y)/.019)
    elif name=='thigh':
        weight=side_weight*arm.smooth((y-.292)/.041)*arm.smooth((.483-y)/.028)
    else:
        weight=side_weight*arm.smooth((y-.091)/.037)*arm.smooth((.263-y)/.037)
    return t,np.arctan2(outer,front),weight


# Torso surfaces are registered to anatomical y stations and the figure's
# lateral width rather than painted over the whole body part. The source
# outline is made by rasterizing real mesh triangles, not a synthetic ellipse.
START_X,START_Z=-15,620
CHART_W,CHART_H=226,960
GLB_SHA='6e84529b60b64cc8f8d5cef665fda932e359e828b66d0c2dd44ec1bd9d0bd01f'


def load_supplement(path):
    # Use four precisely named CC BY-SA meshes only, as declared in the
    # pinned upstream mapping. Container code and other meshes aren't used.
    raw=path.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=GLB_SHA:raise ValueError('Unexpected reference GLB checksum')
    length,kind=struct.unpack_from('<I4s',raw,12)
    if kind!=b'JSON':raise ValueError('Expected glTF JSON')
    meta=json.loads(raw[20:20+length])
    end=20+length+8
    def read(index,count):
        a=meta['accessors'][index]; view=meta['bufferViews'][a['bufferView']]
        dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
        assert view.get('byteStride',count*np.dtype(dtype).itemsize)==count*np.dtype(dtype).itemsize
        return np.frombuffer(raw,dtype,count=a['count']*count,
         offset=end+view.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,count)
    out={}
    for id,name in [(31,'rectus abdominis'),(33,'latissimus dorsi')]:
        for side in (1,-1):
            label=('left ' if side>0 else 'right ')+name
            mesh=next(m for m in meta['meshes'] if m.get('name')==label)
            a=mesh['primitives'][0]
            out[id+(side<0)]=(read(a['attributes']['POSITION'],3),read(a['indices'],1).reshape(-1,3))
    return out


def torso_charts(archive,side,supplement):
    families={
        15:['FJ1520','FJ1554','FJ1521'], # trapezius
        17:['FJ1452'], # external oblique
        19:['FJ1418'], # gluteus maximus
        21:['FJ1447','FJ1464','FJ1446'], # pectoralis major
    }
    sources={id:[arm.mesh(archive,asset+('M' if side>0 else '')) for asset in group]
             for id,group in families.items()}
    sources[23]=[arm.mesh(archive,'FJ1573' if side>0 else 'FJ1595')]
    for id in [31,33]:sources[id]=[supplement[id+(side<0)]]
    out={}
    for id,group in sources.items():
        im=Image.new('L',(CHART_W,CHART_H),0)
        pen=ImageDraw.Draw(im)
        for v,f in group:
            if id==23:f=f[(v[f,0]*side).mean(axis=1)>0]
            p=np.rint(np.stack((v[:,0]*side-START_X,v[:,2]-START_Z),axis=1)).astype(int)
            for tri in p[f]:
                pen.polygon([tuple(x) for x in tri],fill=255)
        shape=np.asarray(im)>0
        margin=distance_transform_edt(shape)
        out[id+(side<0)]=arm.smooth((margin-.9)/(6.0 if id==23 else 10))
    return out


def sample_torso(chart, atlas_x, atlas_y):
    a=atlas_x-START_X
    b=atlas_y-START_Z
    inside=(a>=0)&(a<=CHART_W-1)&(b>=0)&(b<=CHART_H-1)
    a=np.clip(a,0,CHART_W-1.001);b=np.clip(b,0,CHART_H-1.001)
    j,i=np.floor(a).astype(int),np.floor(b).astype(int)
    s,t=a-j,b-i
    return inside*((1-t)*((1-s)*chart[i,j]+s*chart[i,j+1])+t*((1-s)*chart[i+1,j]+s*chart[i+1,j+1]))


def torso_region_vote(body,figure,side,id,chart):
    x,y,z,w,_=body.T; x=x*side
    male=figure=='male';smooth=arm.smooth
    if id in [15,16]: # back of upper trunk/shoulder, not neck
        ax=x/(.115 if male else .103)*158
        ay=np.interp(y,[.61,.687,.786,.835,.870],[1050,1161,1326,1402,1461])
        weight=smooth((x-.002)/.014)*smooth((.123-x)/.021)
        weight*=smooth((-z-.008)/.034)*smooth((y-.624)/.038)*smooth((.847-y)/.032)
        weight*=smooth((.62-w)/.42)
    elif id in [17,18]: # side abdominal wall, no rectus or breast overlay
        ax=x/(.109 if male else .107)*139
        ay=np.interp(y,[.514,.598,.708,.750],[842,988,1165,1225])
        weight=smooth((x-.023)/.039)*smooth((x+.56*z-.023)/.028)
        weight*=smooth((y-.528)/.030)*smooth((.725-y)/.037)*smooth((.30-w)/.24)
    elif id in [19,20]: # rear of the pelvis, above the posterior thigh
        ax=x/(.097 if male else .119)*142
        ay=np.interp(y,[.390,.445,.502,.568],[660,730,832,945])
        weight=smooth((x-.004)/.018)*smooth((-z-.013)/.026)
        weight*=smooth((y-.415)/.033)*smooth((.565-y)/.039)*smooth((.28-w)/.21)
    elif id in [23,24]: # anterolateral neck, starting below the mastoid
        ax=x/(.051 if male else .044)*62
        ay=np.interp(y,[.789,.820,.849,.885,.908],[1299,1354,1418,1497,1535])
        weight=smooth((x-.003)/.008)*smooth((.064-x)/.017)
        weight*=smooth((y-.796)/.021)*smooth((.897-y)/.023)
        weight*=smooth((z+.004+(.29*x))/.029)*smooth((.49-w)/.31)
    elif id in [31,32]: # directly visible rectus on the front abdomen
        ax=x/(.060 if male else .056)*81
        ay=np.interp(y,[.508,.561,.633,.710],[768,856,1015,1180])
        weight=smooth((x-.005)/.008)*smooth((.060-x)/.013)
        weight*=smooth((y-.526)/.027)*smooth((.699-y)/.028)*smooth((z-.012)/.036)
        weight*=smooth((.25-w)/.17)
    elif id in [33,34]: # broad posterior flank, leaving the spine and upper traps
        ax=x/(.108 if male else .103)*165
        ay=np.interp(y,[.511,.584,.660,.735,.803],[840,950,1080,1202,1291])
        weight=smooth((x-.012)/.021)*smooth((-z-.005)/.027)
        weight*=smooth((y-.538)/.037)*smooth((.793-y)/.028)*smooth((.42-w)/.27)
        weight*=1-.68*smooth((y-.681)/.055)*(1-smooth((x-.023)/.036))
    else: # pectoralis; female support limited to the exposed upper muscular region
        ax=x/(.115 if male else .103)*156
        ay=np.interp(y,[.655,.711,.786,.824],[1130,1205,1323,1364])
        minor=.686 if male else .727
        weight=smooth((x-.008)/.024)*smooth((z-.006)/.026)*smooth((.26-w)/.18)
        weight*=smooth((y-minor)/(.040 if male else .023))*smooth((.812-y)/.023)
    return sample_torso(chart,ax,ay)*weight*(x>0)


def rest_outward(body, faces):
    pos=body[:,:3]
    a,b,c=faces.T
    triangles=np.cross(pos[b]-pos[a],pos[c]-pos[a])
    n=np.zeros_like(pos,dtype=np.float64)
    for i in (a,b,c):
        np.add.at(n,i,triangles)
    scale=np.linalg.norm(n,axis=1)
    return n/np.maximum(scale[:,None],1e-11)


def combined(dist,name,charts):
    data=(dist/(name+'.body')).read_bytes()
    n,=struct.unpack_from('<I',data)
    body=np.frombuffer(data,'<f4',count=n*5,offset=4).reshape(-1,5)
    faces=np.frombuffer(data,'<u4',offset=4+n*20).reshape(-1,3)
    leg_weight=np.frombuffer((dist/(name+'.legs')).read_bytes(),'<f4',count=n)
    normals=rest_outward(body,faces)
    packed=(dist/('muscles-'+name+'.bin')).read_bytes()
    assert len(packed)==n*2+8 and packed[:4]==b'LMS1'
    original=np.frombuffer(packed,dtype=np.uint8,offset=8).copy().reshape(n,2)
    original[original[:,0]>6]=0
    best=np.zeros(n,dtype=np.float64)
    label=np.zeros(n,dtype=np.uint8)
    for side in (1,-1):
        for region in ('thigh','leg','forearm'):
            t,theta,support=rig_limb(body,leg_weight,name,side,region)
            for id,chart in charts[side,region]:
                votes=sample(chart,t,theta)*support
                # The shaft bind center can sit in front of the true skin
                # section. A posterior calf must not wrap onto front-facing
                # shin vertices solely because their z is behind that pivot.
                if id in (11,12):votes*=arm.smooth((.12-normals[:,2])/.46)
                choose=votes>best
                best[choose]=votes[choose];label[choose]=id
        for id,chart in charts[side,'torso'].items():
            vote=torso_region_vote(body,name,side,id,chart)
            choose=vote>best
            best[choose]=vote[choose];label[choose]=id
    m=original.copy()
    new=(best>.025)&(m[:,0]==0)
    m[new,0]=label[new];m[new,1]=np.rint(best[new]*255).astype(np.uint8)
    keep_core(m,faces,range(7,35))
    forearm_ids=(m[:,0]>=25)&(m[:,0]<=30)
    assert not np.any(forearm_ids&(body[:,3]<=.54))
    assert not np.any(forearm_ids&(body[:,1]<=.528))
    assert not np.any((m[:,0]>=7)&(body[:,1]>=.895)), 'new label on face'
    leg_ids=(m[:,0]>=7)&(m[:,0]<=14)
    assert not np.any((body[:,3]>=.29)&leg_ids), 'leg label on arm topology'
    assert not np.any((leg_weight<=.34)&leg_ids), 'leg label outside leg weights'
    assert np.array_equal(m[(m[:,0]>0)&(m[:,0]<7)],original[(original[:,0]>0)&(original[:,0]<7)])
    for id in range(7,35):
        region=m[:,0]==id
        count=np.count_nonzero(region&(m[:,1]>=96))
        if count<24:raise ValueError((name,id,count))
        print(name,id,np.count_nonzero(region),count)
    (dist/('muscles-'+name+'.bin')).write_bytes(b'LMS1'+struct.pack('<I',n)+m.tobytes())


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('atlas',type=Path);p.add_argument('supplement_glb',type=Path);p.add_argument('dist',type=Path,nargs='?',default=Path('dist'))
    a=p.parse_args()
    supplement=load_supplement(a.supplement_glb)
    with ZipFile(a.atlas) as z:
        charts={(s,n):raycharts(z,s,n) for s in (1,-1) for n in ('thigh','leg','forearm')}
        charts.update({(s,'torso'):torso_charts(z,s,supplement) for s in (1,-1)})
    for name in ('female','male'):combined(a.dist,name,charts)

if __name__=='__main__':
    main()
