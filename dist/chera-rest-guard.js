// Private offline prototype: bounded, geometry-driven reuse of sealed neutral
// meshes under independent posing. This does not solve a changed attachment.
const epsilon=1e-8
const pad=.054
export function restGuardRegions(bounds){
 return bounds.map(({id,min,max})=>{
  if(!Number.isSafeInteger(id)||!min.every(Number.isFinite)||!max.every(Number.isFinite))
   throw new Error('Bad neutral support bounds')
  return {id,lo:min.map(v=>v-pad),hi:max.map(v=>v+pad)}
 })
}
function overlaps(a,b,c,d,e,f,g){
 return a<=g.hi[0]&&b>=g.lo[0]&&c<=g.hi[1]&&d>=g.lo[1]&&e<=g.hi[2]&&f>=g.lo[2]
}
export function unchangedRegionMask(restFive,current,indices,regions,unchangedAnchorMask,reference=null,threshold=epsilon){
 // Source body file was independently verified byte-identical to neutral XYZ
 // when the exact current Female rig is selected. The final two rest columns
 // contain skin weights and are never used as position.
 if(restFive.length%5||current.length*5!==restFive.length*3||indices.length%3||regions.length>30)
  throw new RangeError('Mismatched intact host geometry')
 if(reference&&(!(reference instanceof Float32Array)||reference.length!==current.length))return 0
 const rest=reference||restFive,stride=reference?3:5
 let mask=unchangedAnchorMask&((1<<regions.length)-1)
 if(!mask)return 0
 const n=current.length/3,changed=new Uint8Array(n)
 for(let i=0;i<n;i++){
  const u=i*stride,v=i*3
  if(!Number.isFinite(current[v]+current[v+1]+current[v+2]))return 0
  changed[i]=Math.abs(rest[u]-current[v])>threshold||
             Math.abs(rest[u+1]-current[v+1])>threshold||
             Math.abs(rest[u+2]-current[v+2])>threshold
 }
 // One pass over the full original index buffer. Both old and new AABBs
 // count, so a moved region entering this local volume is rejected.
 for(let k=0;k<indices.length&&mask;k+=3){
  const i=indices[k],j=indices[k+1],l=indices[k+2]
  if(!(changed[i]||changed[j]||changed[l]))continue
  const u=i*stride,v=j*stride,w=l*stride,x=i*3,y=j*3,z=l*3
  const ax=Math.min(rest[u],rest[v],rest[w]),bx=Math.max(rest[u],rest[v],rest[w])
  const ay=Math.min(rest[u+1],rest[v+1],rest[w+1]),by=Math.max(rest[u+1],rest[v+1],rest[w+1])
  const az=Math.min(rest[u+2],rest[v+2],rest[w+2]),bz=Math.max(rest[u+2],rest[v+2],rest[w+2])
  const cx=Math.min(current[x],current[y],current[z]),dx=Math.max(current[x],current[y],current[z])
  const cy=Math.min(current[x+1],current[y+1],current[z+1]),dy=Math.max(current[x+1],current[y+1],current[z+1])
  const cz=Math.min(current[x+2],current[y+2],current[z+2]),dz=Math.max(current[x+2],current[y+2],current[z+2])
  for(let left=mask;left;left&=left-1){
   const bit=left&-left,room=regions[31-Math.clz32(bit)]
   if(overlaps(ax,bx,ay,by,az,bz,room)||overlaps(cx,dx,cy,dy,cz,dz,room))mask&=~bit
  }
 }
 return mask
}

// Max absolute axis span of ANY triangle edge, rounded upward, on the
// unchanged exact Female full and lite topology shipped with V13. A changed
// face is in this box even if only one of its vertices moved: every
// unchanged neighbor is within one original edge of a changed vertex.
const fullSpan=[.00710,.00840,.00921],liteSpan=[.00940,.01390,.01304]
// Swept XYZ incident-edge bound for the exact prior 0–45° pure elbow
// reference: X stays fixed; YZ norm uses each edge's angle-weight difference.
const fullElbowSpan=[.00710,.01070,.01070],liteElbowSpan=[.00940,.01401,.01401]
export function quickUnchangedMask(rest,current,regions,mask,subset=null,reference=null){
 const n=current.length/3
 if(!(rest instanceof Float32Array)||!(current instanceof Float32Array)||rest.length!==169362*5||
    (subset?(!(subset instanceof Uint32Array)||n!==29309||subset.length!==n):n!==169362))return 0
 if(reference&&(!(reference instanceof Float32Array)||reference.length!==current.length))return 0
 const compareEpsilon=reference?3e-7:epsilon
 let loX=Infinity,loY=Infinity,loZ=Infinity,hiX=-Infinity,hiY=-Infinity,hiZ=-Infinity,changed=false
 for(let i=0,j=0;i<n;i++,j+=3){
  const at=(subset?subset[i]:i)*5
  const x=reference?reference[j]:rest[at],y=reference?reference[j+1]:rest[at+1],z=reference?reference[j+2]:rest[at+2],a=current[j],b=current[j+1],c=current[j+2]
  if(!Number.isFinite(x+y+z+a+b+c))return 0
  if(Math.abs(x-a)<=compareEpsilon&&Math.abs(y-b)<=compareEpsilon&&Math.abs(z-c)<=compareEpsilon)continue
  changed=true
  loX=Math.min(loX,x,a);loY=Math.min(loY,y,b);loZ=Math.min(loZ,z,c)
  hiX=Math.max(hiX,x,a);hiY=Math.max(hiY,y,b);hiZ=Math.max(hiZ,z,c)
 }
 if(!changed)return mask
 const [x,y,z]=reference?(subset?liteElbowSpan:fullElbowSpan):(subset?liteSpan:fullSpan)
 // The regional fit box is already padded. This separate edge allowance
 // accounts for untouched neighbors moved into neither sample set.
 for(let left=mask;left;left&=left-1){
  const bit=left&-left,region=regions[31-Math.clz32(bit)]
  if(!region||overlaps(loX-x,hiX+x,loY-y,hiY+y,loZ-z,hiZ+z,region))mask&=~bit
 }
 return mask
}
