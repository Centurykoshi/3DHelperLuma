import {compoundMaterialFit,crossedFlexWeight} from './oblique-compound-fit.js?v=1'
// Right external oblique, individually modeled from BodyParts3D adult-male FJ1452.
// Dorsoventral registration uses the actual F3 skin envelope; the mesh is not a paint overlay.
export const obliqueId=20
export const obliqueInfo={name:'Right external oblique',cue:'Outer abdominal wall, from the lower ribs toward the iliac crest and abdominal fascia.',color:'#be6d58'}
export function readOblique(buffer){
 const h=new DataView(buffer);if(buffer.byteLength<12||h.getUint32(0)!==0x524f4231)throw Error('Invalid right flank asset')
 const n=h.getUint32(4,true),m=h.getUint32(8,true)
 if(n<500||n>80000||m<1500||m%3||12+n*52+m*4!==buffer.byteLength)throw Error('Invalid right flank topology')
 const rest=new Float32Array(buffer,12,n*4),tris=new Uint32Array(buffer,12+n*16,n*3),
  weights=new Float32Array(buffer,12+n*28,n*3),outer=new Float32Array(buffer,12+n*40,n*3),
  index=new Uint32Array(buffer,12+n*52,m)
 if(!index.every(i=>i<n))throw Error('Invalid oblique triangle')
 for(let i=0;i<n;i++){
  const p=i*4,j=i*3
  if(rest[p]>=0||rest[p]<-.25||rest[p+1]<.43||rest[p+1]>.75||Math.abs(rest[p+2])>.2||rest[p+3]!==i||
     !Number.isFinite(rest[p]+rest[p+1]+rest[p+2])||!Number.isFinite(outer[j]+outer[j+1]+outer[j+2])||
     outer[j]<=0||outer[j]>=1||Math.abs(outer[j+1])>.17||outer[j+2]<0||outer[j+2]>1||
     ![weights[j],weights[j+1],weights[j+2]].every(v=>Number.isFinite(v)&&v>=-.002&&v<=1.002)||
     Math.abs(1-(weights[j]+weights[j+1]+weights[j+2]))>.002)throw Error('Invalid oblique attachment')
 }
 return {id:obliqueId,rest,index,tris,weights,outer}
}
const saturate=(v,min=0,max=1)=>Math.max(min,Math.min(max,v))
const soften=v=>{const x=saturate(v);return x*x*(3-2*x)}
const mix=.34,depthCorrection=.93
/** Build smooth local frames from the same torso and pelvis functions
 * the normal figure already uses. Build once for the frozen study pose. */
export function obliquePose(T,asset,skin,axis,angles){
 const grid=[],start=.464,step=.002,rows=127
 const V=()=>new T.Vector3(),origin=V(),across=V(),ahead=V()
 const c=V(),q=V(),sk=V(),cskin=V(),normal=V(),dy=V(),dx=V(),dz=V(),near=V(),far=V()
 for(let i=0;i<rows;i++){
  const y=start+i*step
  const p=axis(origin.set(0,y,0),y).clone(),x=axis(across.set(-.05,y,0),y).clone().sub(p).multiplyScalar(-20),
   z=axis(ahead.set(0,y,.05),y).clone().sub(p).multiplyScalar(20)
  grid.push([p,x,z])
 }
 function at(k,x,z,out){
  const [p,l,f]=grid[k];return out.copy(p).addScaledVector(l,x).addScaledVector(f,z)
 }
 const rightHip=Math.max(0,angles['R hip']??0),leftHip=Math.max(0,angles['L hip']??0)
 // This right-side sheet meets the same-side hip sooner than a simple
 // two-hip average predicts. Weight toward that real raised side as its
 // offset increases. Equal legs keep the verified bilateral path.
 const imbalance=Math.max(0,rightHip-leftHip)
 const hip=.67*rightHip+.33*leftHip+.24*imbalance*soften((imbalance-8)/35)
 const contact=soften((hip-50)/35),deepening=.030+.009*soften((hip-91)/14)
 const shallow=.0038*soften((hip-36)/10)*(1-soften((hip-51)/11))
 // Under isolated coronal lean, independently applying the curved lumbar
 // transform at each height can point a long skinny adjacent sheet back
 // into itself despite positive area. Keep the local anterior abdominal
 // wall co-rotating with a single tangent frame, then blend back well
 // before the real costal/iliac regions. Combined loading retains the old
 // fit/hold; this does not change the torso or any ordinary pose control.
 const lean=-(angles.Lean??0)
 const compound=['Bow','Twist','Curve','Arch','Waist side','Waist depth','Rib lift','Rib depth',
  'Rib shift','Rib side','Hip side','Hip lead','Pelvic tilt','Pelvic pitch','R hip','L hip']
  .reduce((t,k)=>t+Math.abs(angles[k]??0),0)
 const coRotation=soften((lean-6)/6)*(1-soften((lean-23)/7))*(1-soften(compound/13))
 let center,aligned,linearX,linearY,linearZ,target
 if(coRotation){
  center=new T.Vector3(-.042,.580,.063);aligned=axis(center.clone(),center.y)
  const column=key=>{
   const after=center.clone(),before=center.clone()
   after[key]+=.00025;before[key]-=.00025
   return axis(after,after.y).sub(axis(before,before.y)).multiplyScalar(2000)
  }
  linearX=column('x');linearY=column('y');linearZ=column('z');target=new T.Vector3()
 }
 const place=(p,i)=>{
  const j=i*3,depth=asset.outer[j],axisZ=asset.outer[j+1],x=p.x,y=p.y,z=p.z
  const row=saturate(Math.round((y-start)/step),1,rows-2),prev=at(row-1,x,z,near),next=at(row+1,x,z,far)
  dy.copy(next).sub(prev).multiplyScalar(.5/step);dx.copy(grid[row][1]);dz.copy(grid[row][2])
  const det=saturate(dx.cross(dy).dot(dz),.48,1.66)
  const a=asset.tris[j]*3,b=asset.tris[j+1]*3,f=asset.tris[j+2]*3
  if(Math.max(a,b,f)+2>=skin.length)throw Error('Right flank needs its matching Male mesh')
  const [b0,b1,b2]=[asset.weights[j],asset.weights[j+1],asset.weights[j+2]]
  sk.set(skin[a]*b0+skin[b]*b1+skin[f]*b2,skin[a+1]*b0+skin[b+1]*b1+skin[f+1]*b2,skin[a+2]*b0+skin[b+2]*b1+skin[f+2]*b2)
  axis(c.set(0,y,axisZ),y);axis(cskin.set(x/depth,y,axisZ+(z-axisZ)/depth),y)
  q.copy(c).lerp(sk,depth)
  axis(p,y)
  const anterior=Math.exp(-(((y-.531)/.040)**2+((x+.034)/.050)**2+((z-.064)/.052)**2))
  normal.copy(p).sub(c).normalize()
  // As a raised thigh gathers the low abdominal wall, the nearer side of
  // the actual skin is not an anatomical attachment. Keep the deep sheet
  // coherent and permit a bounded, continuous glide beneath the low anterior flank.
  p.addScaledVector(normal,-anterior*(deepening*contact+shallow)).lerp(q,mix)
  // Restore a restrained amount of depth rather than stretching one face
  // to follow every contour. Skin/body buffers are never changed.
  const scale=1+(det**(-depthCorrection)-1)*(1-.40*contact*anterior)
  p.sub(cskin.lerp(sk,mix)).multiplyScalar(scale).add(cskin)
  const regional=coRotation*soften((y-.536)/.025)*(1-soften((y-.602)/.034))*
   (1-soften((Math.hypot((x+.042)/.027,(z-.063)/.027)-1)/1.25))
  if(regional){
   target.copy(aligned).addScaledVector(linearX,x-center.x).addScaledVector(linearY,y-center.y).addScaledVector(linearZ,z-center.z)
   p.lerp(target,regional)
   // On the upper transition, keep the muscle just below the external
   // skin instead of letting the transported sheet intersect it. The
   // correction feathers to zero at the proven local material patch.
   // This front-facing transition needs posterior depth correction, not
   // full radial compression: keep the neighboring flank edge in place.
   const underSkin=regional*.0018*soften((y-.598)/.014)*soften((z-.058)/.006)*
    (1-soften((Math.abs(x+.042)-.006)/.006))
   p.z-=underSkin
  }
  return p
 }
 // The cheap normal path remains unmodified outside the measured regional
 // correction. Reconstruct only this optional volume's posed vertices once,
 // after the actual body pose has settled. The original angular and triangle
 // gates still decide if the corrected mesh may attach.
 if(!flankPoseSupported(angles)||!crossedFlexWeight(angles))return place
 const base=new Float32Array(asset.rest.length/4*3),point=V()
 for(let i=0,k=0;i<asset.rest.length;i+=4,k+=3)
  place(point.fromArray(asset.rest,i),asset.rest[i+3]).toArray(base,k)
 const fitted=compoundMaterialFit(asset.rest,base,angles)
 return (p,i)=>p.fromArray(fitted,i*3)
}


// Conservative fit envelope, not a physiological limit and not a limit on
// the user's pose controls. Only this optional Male right-flank volume uses it.
export function flankPoseSupported(angles){
 const a=k=>Number.isFinite(angles[k]??0)?(angles[k]??0):1e9,m=k=>Math.abs(a(k))
 const b=a('Bow'),right=a('R hip'),left=a('L hip')
 if(b>32||b<-25||m('Twist')>46||m('Lean')>30||m('Curve')>19||m('Arch')>18||
    m('Pelvic tilt')>20||m('Pelvic pitch')>20||right>104||left>104||right<-26||left<-26||
    m('Rib lift')>12||m('Rib shift')>13||m('Rib depth')>20||m('Rib side')>19||
    m('Waist side')>22||m('Waist depth')>25||m('Hip lead')>24||m('Hip side')>22)return false
 const load=(b>=0?1.04*b:-.55*b)+.38*m('Lean')+.25*m('Twist')+.31*m('Curve')+.22*m('Arch')+
  .13*m('Pelvic tilt')+.18*m('Pelvic pitch')+.06*Math.max(0,right,left)+
  .075*(m('Waist side')+m('Waist depth')+m('Hip lead')+m('Hip side')+m('Rib depth')+m('Rib lift')+m('Rib side')+m('Rib shift'))
 return load<=44.8
}

function faceMeasures(points,stride,indices){
 const areas=new Float64Array(indices.length/3),normal=new Float64Array(indices.length);
 let volume=0,surface=0;
 for(let i=0,k=0;i<indices.length;i+=3,k++){
  const a=indices[i]*stride,b=indices[i+1]*stride,c=indices[i+2]*stride,
   ax=points[a],ay=points[a+1],az=points[a+2],ux=points[b]-ax,uy=points[b+1]-ay,uz=points[b+2]-az,
   vx=points[c]-ax,vy=points[c+1]-ay,vz=points[c+2]-az,
   x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
  const area=Math.hypot(x,y,z);areas[k]=area;surface+=area;volume+=(ax*x+ay*y+az*z)/6
  if(area>1e-20){normal[i]=x/area;normal[i+1]=y/area;normal[i+2]=z/area}
 }
 return {areas,normal,surface,volume}
}
const faceCos=(normals,a,b)=>{
 const x=a*3,y=b*3
 return normals[x]*normals[y]+normals[x+1]*normals[y+1]+normals[x+2]*normals[y+2]
}
const minCrease=145*Math.PI/180,minRestCos=Math.cos(95*Math.PI/180),minIncrease=70*Math.PI/180
function foldPairs(asset,neutral){
 const verts=asset.rest,idx=asset.index,n=verts.length/4,m=idx.length/3
 const pending=new Map(),extent=new Float64Array(m),pairs=[],limits=[]
 const distance=(a,b)=>Math.hypot(verts[4*a]-verts[4*b],verts[4*a+1]-verts[4*b+1],verts[4*a+2]-verts[4*b+2])
 for(let i=0;i<idx.length;i+=3)
  extent[i/3]=Math.max(distance(idx[i],idx[i+1]),distance(idx[i+1],idx[i+2]),distance(idx[i+2],idx[i]))
 for(let i=0;i<idx.length;i+=3){
  const face=i/3
  for(let j=0;j<3;j++){
   const a=idx[i+j],b=idx[i+(j+1)%3],forward=a<b,key=Math.min(a,b)*n+Math.max(a,b)
   const first=pending.get(key)
   if(first===undefined){pending.set(key,face*2+(forward?1:0));continue}
   pending.delete(key)
   if((first%2===1)===forward)throw Error('Right flank surface winding does not match')
   const prev=Math.floor(first/2),shared=distance(a,b)
   if(shared<.0018)continue
   const cos=faceCos(neutral.normal,prev,face)
   if(cos<minRestCos)continue // Authored tight ridges are not newly folded.
   const areaBig=.5*Math.max(neutral.areas[prev],neutral.areas[face]),areaSmall=.5*Math.min(neutral.areas[prev],neutral.areas[face])
   if(areaBig<.0000018)continue
   // Absolute distances are in full-body heights. A newly overturned
   // long adjacent sheet or a substantial crease should not be displayed
   // even if the total closed volume looks normal. Slivers alone don't vote.
   const sizeable=(Math.max(extent[prev],extent[face])>=.013&&areaBig>=.000018) ||
    (shared>=.0075&&areaBig>=.000013&&areaSmall>=.00000075)
   pairs.push(prev,face,sizeable?1:0)
   limits.push(Math.cos(Math.max(minCrease,Math.acos(saturate(cos,-1,1))+minIncrease)))
  }
 }
 if(pending.size)throw Error('Right flank surface must be closed')
 return {pairs:Uint32Array.from(pairs),limits:Float64Array.from(limits)}
}
const knownNeutral=new WeakMap()
export function flankShapeSupported(positions,asset){
 if(!positions?.every(Number.isFinite)||positions.length!==asset.rest.length*3/4)return false
 let neutral=knownNeutral.get(asset)
 if(!neutral){
  neutral=faceMeasures(asset.rest,4,asset.index)
  Object.assign(neutral,foldPairs(asset,neutral));knownNeutral.set(asset,neutral)
 }
 const now=faceMeasures(positions,3,asset.index),v=now.volume/neutral.volume
 if(!Number.isFinite(v)||v<.885||v>1.12)return false
 let atRisk=0
 for(let i=0;i<neutral.areas.length;i++)if(now.areas[i]<.2*neutral.areas[i])atRisk+=neutral.areas[i]
 if(atRisk/neutral.surface>.0015)return false
 // Also reject widely overturned adjoining faces in aggregate, measured
 // against the real donor's rest normals, not the current flat screen view.
 const counted=new Uint8Array(neutral.areas.length)
 let foldedArea=0
 for(let i=0;i<neutral.limits.length;i++){
  const offset=3*i,a=neutral.pairs[offset],b=neutral.pairs[offset+1],major=neutral.pairs[offset+2]
  if(faceCos(now.normal,a,b)>neutral.limits[i])continue
  if(major)return false
  if(!counted[a]){counted[a]=1;foldedArea+=neutral.areas[a]}
  if(!counted[b]){counted[b]=1;foldedArea+=neutral.areas[b]}
 }
 return Number.isFinite(foldedArea)&&foldedArea/neutral.surface<.0017
}
