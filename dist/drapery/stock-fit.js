// Private, opt-in native shirt fitting study. Coefficients are authored
// garment displacement samples; they contain no stock mannequin geometry.
// A fit is valid only for the exact named pose, pattern, construction and
// tessellation. Never silently substitute a sample for an intermediate pose.
export function applyStockFit(T,objects,meta,delta){
 const parts=meta.meshParts;if(objects.length!==parts.length)throw Error('Unexpected shirt construction');
 let off=0,energy=0,finite=0;const tmp=new T.Quaternion(),a=new T.Vector3,b=new T.Vector3,c=new T.Vector3;
 // Validate every part before writing to any geometry.
 for(let i=0;i<parts.length;i++){const p=parts[i],o=objects[i];if(p.n!==o.geometry.attributes.position.count||o.userData.role!==p.role)throw Error('Stock fit topology mismatch at '+i);off+=3*p.count}
 if(off!==delta.length||!delta.every(Number.isFinite))throw Error('Invalid stock fit coefficients');off=0;
 for(let i=0;i<objects.length;i++){
  const o=objects[i],g=o.geometry,att=g.attributes.position,p=parts[i];if(p.count===0)continue;
  const n=g.attributes.normal,old=n.array.slice();g.computeVertexNormals();const shape=n.array.slice();
  for(let j=0;j<att.array.length;j++){att.array[j]+=delta[off++];energy+=delta[off-1]**2;}
  if(p.openCuff){
   // The old display form ended at the wrist and its sleeve was a closed lid.
   // Keep the genuine shirt tube, use the two duplicate rings as turned fabric.
   const ix=Array.from(g.index.array.slice(0,4*48*6));
   for(let j=0;j<48;j++){const k=(j+1)%48;
    ix.push(j,240+j,k,k,240+j,240+k,192+j,192+k,288+j,192+k,288+k,288+j);}
   g.setIndex(ix);
  }
  g.computeVertexNormals();
  // Retain localized cloth shading in the new geometric tangent frame.
  for(let k=0;k<n.count;k++){a.fromArray(shape,3*k);b.fromBufferAttribute(n,k);c.fromArray(old,3*k);
   if(a.lengthSq()>.5&&b.lengthSq()>.5&&c.lengthSq()>.5){tmp.setFromUnitVectors(a.normalize(),b.normalize());c.applyQuaternion(tmp).normalize();n.setXYZ(k,c.x,c.y,c.z);}}
  att.needsUpdate=true;n.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
  finite+=p.count;
 }
 return{pose:meta.pose,vertices:finite,rms:Math.sqrt(energy/finite)};
}
