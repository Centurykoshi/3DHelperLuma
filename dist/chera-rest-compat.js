import {neutralCheRaBounds} from './chera-rest-bounds.js?v=1'
const bounds=new Map(neutralCheRaBounds.map(p=>[p.id,p]))
const deg=Math.PI/180
export const restBoundsFor=id=>bounds.get(id)
function rawMotionBox(id,fit){
 const b=bounds.get(id)
 if(!b)return null
 const a=fit.angle*deg
 if(fit.kind==='elbow-left-reach'||fit.kind==='elbow-left-palm'){
  const fore=rawMotionBox(id,{kind:'elbow-left',angle:fit.angle})
  if(fit.kind==='elbow-left-reach'){
   const reach=-fit.reach*deg,c=Math.cos(reach),s=Math.sin(reach)
   const ymin=Infinity,ymax=-Infinity
   const next={min:[fore.min[0],ymin,ymin],max:[fore.max[0],ymax,ymax]}
   for(const y of [fore.min[1],fore.max[1]])for(const z of [fore.min[2],fore.max[2]]){
    const dy=y-.786,dz=z+.006,q=[.786+c*dy-s*dz,-.006+s*dy+c*dz]
    for(let j=1;j<=2;j++){
     next.min[j]=Math.min(next.min[j],q[j-1]);next.max[j]=Math.max(next.max[j],q[j-1])
    }
   }
   return next
  }
  // A tapered palm twist cannot displace any authored rest point more
  // than the full-angle chord at the largest wrist-axis radius.
  const axis=[-.058,.125,-.035],norm=Math.hypot(...axis),u=axis.map(x=>x/norm)
  let rad=0
  for(const x of [b.min[0],b.max[0]])for(const y of [b.min[1],b.max[1]])for(const z of [b.min[2],b.max[2]]){
   const dx=x-.211,dy=y-.510,dz=z-.020
   rad=Math.max(rad,Math.hypot(u[1]*dz-u[2]*dy,u[2]*dx-u[0]*dz,u[0]*dy-u[1]*dx))
  }
  const pad=2*rad*Math.sin(.5*Math.abs(fit.palm)*deg)+1e-7
  return {min:fore.min.map(x=>x-pad),max:fore.max.map(x=>x+pad)}
 }
 if(fit.kind==='neck-turn'){
  const r=Math.hypot(Math.max(Math.abs(b.min[0]),Math.abs(b.max[0])),
                  Math.max(Math.abs(b.min[2]-.024),Math.abs(b.max[2]-.024)))
  const span=2*r*Math.sin(Math.abs(a)*.5)
  return {min:[b.min[0]-span,b.min[1],b.min[2]-span],max:[b.max[0]+span,b.max[1],b.max[2]+span]}
 }
 if(!['elbow-left','elbow-right','shoulder-reach','shoulder-lift'].includes(fit.kind))return null
 const xmid=.103,ymid=fit.kind.startsWith('elbow')?.635:.786,zmid=fit.kind.startsWith('elbow')?-.015:-.006
 const theta=fit.kind==='shoulder-lift'?a:-a,c=Math.cos(theta),s=Math.sin(theta)
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
 for(const x of [b.min[0],b.max[0]])for(const y of [b.min[1],b.max[1]])for(const z of [b.min[2],b.max[2]]){
  let q
  if(fit.kind==='shoulder-lift'){
   const dx=x-xmid,dy=y-ymid
   q=[xmid+c*dx-s*dy,ymid+s*dx+c*dy+.027*fit.angle/110,z]
  }else{
   const dy=y-ymid,dz=z-zmid
   q=[x,ymid+c*dy-s*dz,zmid+s*dy+c*dz]
  }
  for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],q[j]);hi[j]=Math.max(hi[j],q[j])}
 }
 // The blended shoulder is on the segment between rest and the displaced
 // rigid point, so the union of both bounding boxes encloses it.
 if(fit.kind.startsWith('shoulder'))for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],b.min[j]);hi[j]=Math.max(hi[j],b.max[j])}
 return {min:lo,max:hi}
}
export const cheraMotionBox=rawMotionBox
export function restCompatibleWithMoving(id,dynamic){
 const safe=bounds.get(id)
 if(!safe)return false
 for(const {id:other,fit} of dynamic){
  if(other===id)return false
  const live=rawMotionBox(other,fit)
  if(!live||!safe.min.some((m,j)=>m>live.max[j]+1e-6||safe.max[j]+1e-6<live.min[j]))return false
 }
 return true
}
