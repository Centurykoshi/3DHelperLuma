#!/usr/bin/env python3
"""Project selected BodyParts3D superficial muscle triangles to each rig.
Usage: python tools/register-muscles.py /path/to/BodyParts3D-ISA4.zip [dist]
See dist/muscle-sources.txt for provenance and intent. Needs numpy/scipy.
"""
from __future__ import annotations

from pathlib import Path
import argparse
import struct
import zipfile

import numpy as np
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

PARTS = [
    ('FJ1468', 'FJ1467', 'FJ1513'),  # deltoid: clavicular, acromial, spinal
    ('FJ1512', 'FJ1478'),            # biceps: short and long heads
    ('FJ1477', 'FJ1479'),            # superficial triceps: lateral and long heads
]
T_MIN, T_MAX, HEIGHT, ANGLES = -.24, 1.06, 184, 216
TGRID = np.linspace(T_MIN, T_MAX, HEIGHT)
THETA = np.arange(ANGLES) * (2 * np.pi / ANGLES)
DIRECTIONS = np.stack((np.cos(THETA), np.sin(THETA)), axis=1)


def normalize(v):
    return np.asarray(v, dtype=float) / np.linalg.norm(v)


def local_axes(shoulder, elbow, forward, lateral):
    axis = normalize(np.subtract(elbow, shoulder))
    front = normalize(forward - axis * np.dot(forward, axis))
    outer = normalize(lateral - axis * np.dot(lateral, axis) - front * np.dot(lateral, front))
    return np.asarray(shoulder), axis, front, outer, np.linalg.norm(np.subtract(elbow, shoulder))


def project(pos, axes):
    origin, axis, front, outer, length = axes
    delta = pos - origin
    return np.stack(((delta @ axis) / length, delta @ front, delta @ outer), axis=1)


def mesh(archive, asset):
    text = archive.read('isa_BP3D_4.0_obj_99/' + asset + '.obj').decode('utf-8-sig')
    vertices, faces = [], []
    for line in text.splitlines():
        if line.startswith('v '):
            vertices.append([float(v) for v in line.split()[1:4]])
        elif line.startswith('f '):
            poly = [int(v.split('/')[0]) for v in line.split()[1:]]
            idx = [v - 1 if v > 0 else len(vertices) + v for v in poly]
            for k in range(1, len(idx) - 1):
                faces.append((idx[0], idx[k], idx[k+1]))
    return np.asarray(vertices), np.asarray(faces, dtype=np.int32)


def ray_envelope(tris):
    # Slice the actual registered triangles, then intersect every radial ray
    # with the resulting contour segments. No projected hand-drawn patches.
    a, b = tris[:, [0, 1, 2]], tris[:, [1, 2, 0]]
    low, high = tris[:, :, 0].min(axis=1), tris[:, :, 0].max(axis=1)
    envelope = np.zeros((HEIGHT, ANGLES), dtype=np.float32)
    dirs = DIRECTIONS[None]
    for row, t in enumerate(TGRID + 1e-8):
        search = (low < t) & (high > t)
        v, w = a[search], b[search]
        if not len(v):
            continue
        crossed = (v[:, :, 0] < t) != (w[:, :, 0] < t)
        use = crossed.sum(axis=1) == 2
        crossed, v, w = crossed[use], v[use], w[use]
        if not len(v):
            continue
        v, w = v[crossed].reshape(-1, 2, 3), w[crossed].reshape(-1, 2, 3)
        fraction = (t - v[:, :, 0]) / (w[:, :, 0] - v[:, :, 0])
        xy = v[:, :, 1:] + (w[:, :, 1:] - v[:, :, 1:]) * fraction[:, :, None]
        start = xy[:, :1]
        delta = xy[:, 1:] - start
        det = delta[..., 0] * dirs[..., 1] - delta[..., 1] * dirs[..., 0]
        usable = np.abs(det) > 1e-10
        along = np.divide(-start[..., 0]*dirs[..., 1]+start[..., 1]*dirs[..., 0],
                          det, out=np.zeros_like(det), where=usable)
        point = start + delta * along[..., None]
        radius = (point * dirs).sum(axis=-1)
        radius[~(usable & (along>=0) & (along<=1))] = 0
        envelope[row] = radius.max(axis=0)
    return envelope


def smooth(x):
    c = np.clip(x, 0, 1)
    return c*c*(3-2*c)


def atlas_chart(archive, side):
    # Humeral head and elbow axes estimated from FJ3262/FJ3368 condylar/head sections.
    # Source units are mm, +z superior and -y anterior.
    frame = local_axes([166*side, -75, 1319], [209*side, -69, 1047],
                       np.array([0.,-1.,0.]), np.array([side,0.,0.]))
    charts = []
    for parts in PARTS:
        full = []
        for name in parts:
            vertices, faces = mesh(archive, name + ('M' if side > 0 else ''))
            full.append(project(vertices, frame)[faces])
        charts.append(ray_envelope(np.concatenate(full)))
    radial = np.stack(charts)
    winners = np.argmax(radial, axis=0)
    radius = np.max(radial, axis=0)
    best = np.sort(radial, axis=0)
    uniqueness = smooth((best[-1]-best[-2]+1)/7)
    axial, front, outer = TGRID[:, None], DIRECTIONS[:, 0][None], DIRECTIONS[:, 1][None]
    limits = [
        smooth((axial+.18)/.11)*smooth((.52-axial)/.10)*smooth((outer+.85)/.39),
        smooth((axial-.13)/.17)*smooth((.91-axial)/.13)*smooth((front+.01)/.32),
        smooth((axial-.12)/.15)*smooth((.89-axial)/.14)*smooth((-front-.01)/.31),
    ]
    confidence = np.zeros_like(radius)
    for k in range(3):
        ok = (winners == k) & (radius > 7) & (limits[k] > .002)
        # Feather angular boundaries in periodic coordinates, around the arm.
        margin = distance_transform_edt(np.tile(ok,(1,3)))[:,ANGLES:2*ANGLES]
        confidence[ok] = (smooth((margin-.19)/3.0) * smooth((radius-6)/11) *
                          (.55+.45*uniqueness)*limits[k])[ok]
    return winners, confidence


def remove_islands(marks, triangles):
    # Keep the principal connected surface belly for each label. Prevent tiny
    # same-color spots crossing cuts where the stylized rig's topology diverges.
    edges = triangles[:,[0,1,1,2,2,0]].reshape(-1,2)
    for label in range(1,7):
        members = np.flatnonzero(marks[:,0] == label)
        if not len(members):
            raise ValueError(f'no vertices for label {label}')
        e = edges[(marks[edges[:,0],0]==label)&(marks[edges[:,1],0]==label)]
        remap = np.searchsorted(members,e)
        g = coo_matrix((np.ones(len(e),dtype=np.uint8),(remap[:,0],remap[:,1])),
                       shape=(len(members),len(members))).tocsr()
        _, cc = connected_components(g, directed=False)
        mass = np.bincount(cc, weights=marks[members,1])
        keep = int(np.argmax(mass))
        marks[members[cc!=keep]]=0


def figure(dist, name, charts):
    raw=(dist/(name+'.body')).read_bytes()
    n,=struct.unpack_from('<I',raw)
    body=np.frombuffer(raw, '<f4', count=n*5,offset=4).reshape(n,5)
    faces=np.frombuffer(raw, '<u4', offset=4+n*20).reshape(-1,3)
    marks=np.zeros((n,2),dtype=np.uint8)
    male=name=='male'
    for side in [1,-1]:
        sx=.115 if male else .103
        ex,ez=(.177,.004) if male else (.153,-.015)
        frame=local_axes([sx*side,.786,-.006],[ex*side,.635,ez],np.array([0.,0.,1.]),
                         np.array([side,0.,0.]))
        stats=project(body[:,:3],frame)
        t,front,outer=stats.T
        theta=(np.arctan2(outer,front)%(2*np.pi))
        aidx=np.rint(theta/(2*np.pi)*ANGLES).astype(int)%ANGLES
        tidx=np.clip(np.rint((t-T_MIN)/(T_MAX-T_MIN)*(HEIGHT-1)).astype(int),0,HEIGHT-1)
        winner,confidence=charts[side]
        hit=winner[tidx,aidx]
        weight=confidence[tidx,aidx].astype(float)
        x,y,z,w,_=body.T
        arm=smooth((w-.31)/.28)
        # Register the atlas acromial crown to the stylized lateral shoulder
        # cap. The full humeral axis fits the belly; proximal cap height is
        # a few mm higher relative to the rig pivot than in the atlas.
        crown=smooth((.035-t)/.16)*smooth((outer-.004)/.007)
        crown*=smooth((x*side-(sx-.014))/.014)
        # Resample the source triangle envelope only in that deltoid shoulder
        # sector. This cannot expand the map medially or alter biceps/triceps.
        atlas_t=t+.062*crown
        rt=np.clip((atlas_t-T_MIN)/(T_MAX-T_MIN)*(HEIGHT-1),0,HEIGHT-1.001)
        ra=theta/(2*np.pi)*ANGLES
        ti=np.floor(rt).astype(int);ai=np.floor(ra).astype(int)%ANGLES
        ua,ut=ra-np.floor(ra),rt-ti
        ci=np.zeros(len(body))
        for i,j,factor in [(0,0,(1-ut)*(1-ua)),(0,1,(1-ut)*ua),(1,0,ut*(1-ua)),(1,1,ut*ua)]:
            ids=winner[ti+i,(ai+j)%ANGLES]
            ci+=np.where(ids==0,confidence[ti+i,(ai+j)%ANGLES],0)*factor
        deltoid=hit==0
        posterior_edge=smooth((t-.27)/.16)*smooth((-front-.007)/.022)
        weight[deltoid]=(ci*(1-.24*posterior_edge))[deltoid]
        # Vertex coordinates must agree with the atlas *and* this figure's arm
        # region. Suppress collar/pec, axilla and distal elbow transitions.
        shoulder=smooth((w-(.17-.064*crown))/.34)*smooth((x*side-(.072 if male else .066))/.038)
        shoulder*=smooth((y-.715)/.032)*smooth((.835-y)/.024)
        arm*=smooth((x*side-(.078 if male else .069))/.033)
        arm*=smooth((y-.644)/.029)*smooth((.790-y)/.047)
        weight*=np.where(hit==0,shoulder,arm)
        weight*=((x*side>0)&(t>T_MIN)&(t<T_MAX))
        visible=weight>.027
        label=1+hit*2+(side<0)
        marks[visible,0]=label[visible]
        marks[visible,1]=np.rint(weight[visible]*255).astype(np.uint8)
    remove_islands(marks,faces)
    for id in range(1,7):
        hit=marks[:,0]==id
        print(name,id,int(np.sum(hit)),int(np.sum(hit & (marks[:,1]>=104))), flush=True)
        if np.sum(hit & (marks[:,1]>=104))<24:raise ValueError('unusable coverage')
    (dist/('muscles-'+name+'.bin')).write_bytes(b'LMS1'+struct.pack('<I',n)+marks.tobytes())


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive',type=Path)
    parser.add_argument('dist',type=Path,nargs='?',default=Path('dist'))
    args=parser.parse_args()
    with zipfile.ZipFile(args.archive) as archive:
        charts={side:atlas_chart(archive,side) for side in (1,-1)}
        for n in ['female','male']:
            figure(args.dist,n,charts)


if __name__=='__main__':
    main()
