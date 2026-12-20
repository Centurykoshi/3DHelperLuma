"""Run from dist with the IdonKorch GLB. Requires trimesh, numpy, fast-simplification."""
import sys,trimesh,numpy as np
m=trimesh.load(sys.argv[1],force='mesh',process=False)
m.merge_vertices(merge_norm=True,merge_tex=True)
m.update_faces(m.nondegenerate_faces())
m.remove_unreferenced_vertices()
print(m.is_watertight,len(m.faces))
m=m.simplify_quadric_decimation(face_count=85000,aggression=6)
m.apply_translation(-m.bounds.mean(0))
m.apply_scale(.56/m.extents[1])
m=trimesh.graph.smooth_shade(m,angle=np.radians(30))
assert np.isfinite(m.vertices).all() and m.volume>0
with open('asaro-idonkorch.bin','wb') as out:
 np.array([len(m.vertices),len(m.faces)],'<u4').tofile(out)
 m.vertices.astype('<f').tofile(out)
 m.faces.astype('<u4').tofile(out)
print(m.bounds,len(m.vertices),len(m.faces),m.bounding_box.extents)
