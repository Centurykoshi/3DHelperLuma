// Measured interim domains only. The geometry is placed from the current
// controls, not snapped to a preset. All other CheRa regions are withheld
// until they have a verified anatomical fit on the actual posing figure.
import {neutralCheRaPose} from './female-chera-study.js?v=1'
import {placeLiveLeftForearm} from './chera-live-elbow.js?v=2'
const leftElbow=new Set([3.75,7.5,11.25,15,17.3,18.75,22.5,26.25,28.1,30,33.75,37.5,41.25,41.9,45])
const headTurn=new Set([4,8,12,16,20])
const rest=Object.freeze({kind:'rest',angle:0})
const deg=Math.PI/180
function eased(t){t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
export function cheraPoseFit(id,angles,matching=false){
 if(matching||angles.matched)return null
 if(neutralCheRaPose(angles))return rest
 const moved=Object.entries(angles).filter(([,v])=>!(v===0||v===false||v==null))
 if(moved.length!==1)return null
 const [control,angle]=moved[0]
 if(!Number.isFinite(angle))return null
 if(id===52&&control==='L bend'&&leftElbow.has(angle))return {kind:'elbow-left',angle}
 if(id===53&&control==='R bend'&&(angle===28||angle===28.1))return {kind:'elbow-right',angle}
 if(id===56&&control==='Turn'&&headTurn.has(Math.abs(angle)))return {kind:'neck-turn',angle}
 if(id===44&&control==='L reach'&&(angle===7||angle===15))return {kind:'shoulder-reach',angle}
 if(id===44&&control==='L lift'&&angle===8)return {kind:'shoulder-lift',angle}
 return null
}
export function placeCheRaForPose(v,fit){
 if(fit.kind==='rest')return v
 if(fit.kind==='elbow-left-reach'||fit.kind==='elbow-left-palm')return placeLiveLeftForearm(v,fit)
 const {x,y,z}=v
 if(fit.kind==='elbow-left'||fit.kind==='elbow-right'){
  // Native F3 Female bind elbow; both sides rotate by -bend about X.
  const a=-fit.angle*deg,c=Math.cos(a),s=Math.sin(a),dy=y-.635,dz=z+.015
  return v.set(x,.635+c*dy-s*dz,-.015+s*dy+c*dz)
 }
 if(fit.kind==='neck-turn'){
  // The collar stays fixed; the rigid skull follows the real
  // manual-turn hinge. Smoothly share that yaw only between attachments.
  const a=fit.angle*deg*eased((y-.813)/.088),c=Math.cos(a),s=Math.sin(a),dz=z-.024
  return v.set(c*x+s*dz,y,.024-s*x+c*dz)
 }
 if(fit.kind==='shoulder-reach'||fit.kind==='shoulder-lift'){
  // The high/proximal girdle stays fixed and the distal authored volume
  // follows the actual left humerus. Use material coordinates before the
  // frozen neutral fit's small rigid translation when computing the blend.
  const dx=x-.103,dy=y-.786,dz=z+.006
  const q=((dx+.00019956324861281072)*.050+(dy-.00007596211746341286)*(-.151)+(dz+.0004521109006798765)*(-.009))/.025382
  const w=eased((q+.09)/.34),a=fit.angle*deg*(fit.kind==='shoulder-reach'?-1:1),c=Math.cos(a),s=Math.sin(a)
  if(fit.kind==='shoulder-reach')return v.set(x,y+w*((c-1)*dy-s*dz),z+w*(s*dy+(c-1)*dz))
  return v.set(x+w*((c-1)*dx-s*dy),y+w*(s*dx+(c-1)*dy+.027*fit.angle/110),z)
 }
 throw Error('Unsupported anatomy pose placement')
}
