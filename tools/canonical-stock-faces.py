"""Rebuild stock triangle source IDs offline (verified with NumPy 2.3.5, SciPy 1.17.0, VTK 9.3.1).
Pass the asset directory from 8e9e6cc1 and an empty output .faces directory.
There is no VTK or canonical source body dependency in ordinary web use.
"""
from pathlib import Path
import sys, struct, json
import numpy as np
from vtkmodules.vtkCommonCore import vtkPoints
from vtkmodules.vtkCommonDataModel import vtkPolyData, vtkCellArray
from vtkmodules.vtkFiltersCore import vtkDecimatePro
from vtkmodules.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray, vtk_to_numpy
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from time import perf_counter
orig,output=map(Path,sys.argv[1:]);output.mkdir(parents=True,exist_ok=True)

def read(s):
 d=(orig/(s+'.body')).read_bytes();n=struct.unpack_from('<I',d)[0]
 p=np.frombuffer(d,'<f4',5*n,4).reshape(n,5);f=np.frombuffer(d,'<u4',offset=4+20*n).reshape(-1,3)
 d=(orig/(s+'.fast')).read_bytes();n=struct.unpack_from('<I',d)[0];ids=np.frombuffer(d,'<u4',n,4)
 return p,f,ids

def reduce(points,source,goal):
 ids,f=np.unique(source,return_inverse=True);f=f.reshape(-1,3)
 vertices=vtkPoints();vertices.SetData(numpy_to_vtk(np.ascontiguousarray(points[ids,:3]),deep=True));cells=vtkCellArray()
 # vtk polydata retains exact original position and source ID for every survivor.
 offsets=np.arange(0,3*len(f)+1,3,dtype='int64');cells.SetData(numpy_to_vtkIdTypeArray(offsets,deep=True),numpy_to_vtkIdTypeArray(f.ravel(),deep=True))
 m=vtkPolyData();m.SetPoints(vertices);m.SetPolys(cells)
 a=numpy_to_vtkIdTypeArray(ids.astype('int64'),deep=True);a.SetName('Canonical ID');m.GetPointData().AddArray(a)
 reduction=vtkDecimatePro();reduction.PreserveTopologyOn();reduction.SplittingOff();reduction.BoundaryVertexDeletionOff();reduction.SetMaximumError(1);reduction.AccumulateErrorOn();reduction.SetTargetReduction(1-goal/len(f));reduction.SetInputData(m);reduction.Update()
 out=reduction.GetOutput();ret=vtk_to_numpy(out.GetPointData().GetArray('Canonical ID')).astype('uint32');assert np.array_equal(vtk_to_numpy(out.GetPoints().GetData()),points[ret,:3]);idx=vtk_to_numpy(out.GetPolys().GetConnectivityArray()).reshape(-1,3)
 return ret[idx]

def topology(points,f):
 edges=f[:,[0,1,1,2,2,0]].reshape(-1,2);order=np.unique(np.sort(edges,axis=1),axis=0,return_inverse=True,return_counts=True);_,index,count=order
 winding=np.bincount(index,weights=np.where(edges[:,0]<edges[:,1],1.,-1.));_,idx=np.unique(f,return_inverse=True);idx=idx.reshape(-1,3);unique_count=idx.max()+1
 e=idx[:,[0,1,1,2,2,0]].reshape(-1,2);g=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(unique_count,unique_count));parts=connected_components(g,directed=False,return_labels=False)
 xyz=points[:,:3].astype('float64');n=np.cross(xyz[f[:,1]]-xyz[f[:,0]],xyz[f[:,2]]-xyz[f[:,0]]); return {'vertices':int(unique_count),'tris':len(f),'edgeOnlyOneFace':int(np.count_nonzero(count==1)),'edgeMoreThan2Faces':int(np.count_nonzero(count>2)),'edgesWrongWinding':int(np.count_nonzero(winding)),'areaZero':int(np.count_nonzero(np.linalg.norm(n,axis=1)<1e-14)),'connectedComponents':int(parts),'duplicateFaces':len(f)-len(np.unique(np.sort(f,axis=1),axis=0))}

for s in ('female','male'):
 t=perf_counter();p,f,old_ids=read(s)
 centers=p[f].mean(axis=1)
 lab=np.zeros(len(f),np.uint8)
 # Protect the face/jaw complex and fingers with more budget; all partitions
 # are made by selecting whole source faces and share immutable source IDs at seams.
 lab[(centers[:,1]>.883)&(centers[:,2]>.033)]=1
 lab[(centers[:,1]<.489)&(centers[:,3]>.95)&(centers[:,0]>.17)]=2
 lab[(centers[:,1]<.489)&(centers[:,3]>.95)&(centers[:,0]<-.17)]=3
 results=[];patches=[]
 for i,goal in enumerate((39800,11000,4300,4300)):
  g=reduce(p,f[lab==i],goal);patches.append(g);results.append([int(i),int((lab==i).sum()),len(g)])
 whole=np.concatenate(patches);metrics=topology(p,whole);ids=np.unique(whole);union=np.union1d(old_ids,ids)
 metrics.update(originalIdAndPositionOnly=True,byRegion=results,surfaceIdsAlsoInOldCompact=int(np.intersect1d(ids,old_ids).size),vertexCountIfPreserveAllStudyAnchors=int(union.size),seconds=round(perf_counter()-t,3))
 print(json.dumps({s:metrics}),flush=True)
 assert metrics['vertices']<33000 and metrics['connectedComponents']==1
 assert not any(metrics[key] for key in ('edgeOnlyOneFace','edgeMoreThan2Faces','edgesWrongWinding','areaZero','duplicateFaces'))
 (output/(s+'.faces')).write_bytes(whole.astype('<u4').tobytes())
