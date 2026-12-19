// Actual CheRa ID52. Conservative continuous bounds, NOT selected pose snapshots:
// pure-elbow full/lightweight certificates 8120522f… / bc1c4109…;
// combined elbow + shoulder Reach full/lightweight b97188c6… / 46bf814e…;
// same-sculpt humerus/coexistence 73e897ba…; combined elbow + palm 3c1903e1….
// The union deliberately excludes concurrent Reach AND palm.
const deg=Math.PI/180
const ey=.635,ez=-.015,sy=.786,sz=-.006
const wx=.211,wy=.510,wz=.020
const axisNorm=Math.hypot(.153-wx,ey-wy,ez-wz)
const ax=(.153-wx)/axisNorm,ay=(ey-wy)/axisNorm,az=(ez-wz)/axisNorm
const controls=new Set(['L bend','L reach','L palm'])
const translation=new Set(['body x','body y','body z'])
export function leftElbowLiveFit(angles,matching){
 if(matching||angles.matched)return null
 const a=angles['L bend']??0,reach=angles['L reach']??0,palm=angles['L palm']??0
 if(!Number.isFinite(a)||a<0||a>45||!Number.isFinite(reach)||!Number.isFinite(palm))return null
 for(const [name,v] of Object.entries(angles)){
  if(controls.has(name)||v===0||v===false||v==null)continue
  if(translation.has(name)&&Number.isFinite(v))continue
  return null
 }
 if(!palm&&reach>=-15&&reach<=15)return reach?{kind:'elbow-left-reach',angle:a,reach}:{kind:'elbow-left',angle:a}
 if(!reach&&Math.abs(palm)<=8&&a>=24&&a<=36)return {kind:'elbow-left-palm',angle:a,palm}
 return null
}
export function isLiveLeftForearm(fit){
 return fit?.kind==='elbow-left'||fit?.kind==='elbow-left-reach'||fit?.kind==='elbow-left-palm'
}
export function currentCheRaFitKey(fit){
 return fit?fit.kind+':'+fit.angle+':'+(fit.reach??0)+':'+(fit.palm??0):''
}
function smooth(x){x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
function forearmOperation(fit){
 const b=-fit.angle*deg,bc=Math.cos(b),bs=Math.sin(b)
 const reach=-deg*(fit.reach??0),rc=Math.cos(reach),rs=Math.sin(reach),palm=deg*(fit.palm??0)
 return (x,y,z,target,j)=>{
  if(palm){
   // The same fixed material weight and Rodrigues rotation as the certified
   // native wrist-axis/tissue transform. The world pose is not reset.
   const vx=x-wx,vy=y-wy,vz=z-wz
   const q=ax*vx+ay*vy+az*vz,angle=palm*smooth((.118-q)/.124)
   const c=Math.cos(angle),s=Math.sin(angle),a=q*(1-c)
   x=wx+vx*c+(ay*vz-az*vy)*s+ax*a
   y=wy+vy*c+(az*vx-ax*vz)*s+ay*a
   z=wz+vz*c+(ax*vy-ay*vx)*s+az*a
  }
  const dy=y-ey,dz=z-ez
  y=ey+bc*dy-bs*dz;z=ez+bs*dy+bc*dz
  if(reach){
   const dy=y-sy,dz=z-sz
   y=sy+rc*dy-rs*dz;z=sz+rs*dy+rc*dz
  }
  if(j===undefined)return target.set(x,y,z)
  target[j]=x;target[j+1]=y;target[j+2]=z
 }
}
export function placeLiveLeftForearm(v,fit){
 return forearmOperation(fit)(v.x,v.y,v.z,v)
}
export function writeLiveLeftForearm(rest,out,fit){
 const put=forearmOperation(typeof fit==='number'?{angle:fit}:fit)
 for(let i=0,j=0;i<rest.length;i+=4,j+=3)put(rest[i],rest[i+1],rest[i+2],out,j)
}
