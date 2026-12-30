import * as T from './three.js'
import {mergeGeometries} from './BufferGeometryUtils.js'

export const stages=['Sphere','Side planes','Brow and centreline','Facial thirds','Jaw and chin','Feature placement']
export const defaultGuides=()=>({enabled:false,stage:1,opacity:90,model:65,sphereModel:0,xray:true,color:'#ffca62'})
export const modelOpacity=s=>s.stage===1?s.sphereModel:s.model

// Millimetres in head space, +Z towards the face. Ignore the bust's plinth.
// One third is the radius of the cut disc, two thirds of the cranial radius.
function landmarks(skull){
 const p=skull
  ? {y:37,z:-8,third:126,forehead:146,brow:187,nose:190,chin:161,
     jaw:[[108,-73,0],[94,-146,34],[41,-208,145]],eyes:[[0,-12,195],[63,-12,167],[119,-12,125]],mouth:[[0,-134,201],[42,-134,191],[70,-134,142]]}
  : {y:132,z:-9,third:104,forehead:113,brow:155,nose:169,chin:134,
     jaw:[[105,26,-19],[96,-36,-11],[37,-72,124]],eyes:[[0,106,166],[49,106,135],[102,106,102]],mouth:[[0,0,160],[38,0,150],[66,0,124]]}
 const r=p.third*1.5
 return {...p,r,side:Math.sqrt(r*r-p.third*p.third)}
}
const tau=Math.PI*2

// The visible horizon of a sphere is a single circle normal to the eye vector.
// In perspective the tangent plane moves towards the viewer by r²/d.
// Use two contiguous half strips so side cuts end precisely on the plane discs.
function horizon({y,z,r,side}){
 const center=new T.Vector3(0,y,z).multiplyScalar(.001),radius=r*.001
 const normal=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),origin=new T.Vector3()
 const inverse=new T.Matrix4(),steps=96,indices=[]
 const geometry=new T.BufferGeometry()
 const positions=new T.BufferAttribute(new Float32Array(2*(steps+1)*2*3),3)
 positions.setUsage(T.DynamicDrawUsage)
 for(let half=0;half<2;half++)for(let i=0;i<steps;i++){
  const j=(half*(steps+1)+i)*2
  indices.push(j,j+1,j+2,j+2,j+1,j+3)
 }
 geometry.setAttribute('position',positions)
 geometry.setIndex(indices)
 geometry.boundingSphere=new T.Sphere(center,radius*1.02)
 function faceCamera(head,camera,cut){
  head.updateWorldMatrix(true,false)
  inverse.copy(head.matrixWorld).invert()
  let offset=0
  if(camera.isOrthographicCamera)camera.getWorldDirection(normal).negate().transformDirection(inverse)
  else{
   camera.getWorldPosition(normal).applyMatrix4(inverse).sub(center)
   offset=radius*radius/Math.max(normal.length(),radius)
   normal.normalize()
  }
  origin.copy(center).addScaledVector(normal,offset)
  const h=Math.sqrt(Math.max(0,radius*radius-offset*offset))
  u.set(1,0,0).addScaledVector(normal,-normal.x)
  if(u.lengthSq()<1e-12)u.set(0,1,0)
  u.normalize()
  v.crossVectors(normal,u).normalize()
  const amplitude=Math.max(1e-10,h*u.x)
  const angle=x=>Math.acos(T.MathUtils.clamp((x-origin.x)/amplitude,-1,1))
  const start=cut?angle(side*.001):0,end=cut?angle(-side*.001):Math.PI
  geometry.setDrawRange(0,end>start?indices.length:0)
  let j=0
  for(const sign of [1,-1])for(let i=0;i<=steps;i++){
   const a=sign*(start+(end-start)*i/steps),c=Math.cos(a),s=Math.sin(a)
   const x=c*u.x+s*v.x,b=c*u.y+s*v.y,d=c*u.z+s*v.z
   for(let k=-1;k<=1;k+=2){
    const t=h*(1+k*.009)
    positions.setXYZ(j++,origin.x+t*x,origin.y+t*b,origin.z+t*d)
   }
  }
  positions.needsUpdate=true
  return normal.x
 }
 return {geometry,faceCamera}
}

function lines(p){
 const {y,z,r,side,third}=p,parts=new Map()
 function stroke(stage,points,width=1.25,closed=false,face=0){
  const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v).multiplyScalar(.001)),closed)
  const tube=new T.TubeGeometry(curve,Math.max(24,points.length*4),width*.001*r/160,6,closed)
  const key=stage*10+face
  if(!parts.has(key))parts.set(key,{stage,face,list:[]})
  parts.get(key).list.push(tube)
 }
 const oval=fn=>Array.from({length:40},(_,i)=>fn(tau*i/40))
 const chin=[0,y-2*third,p.chin],nose=[0,y-third,p.nose]
 const hair=[0,y+third,p.forehead],brow=[0,y,p.brow]
 for(const sign of [-1,1]){
  const x=sign*side,mirror=path=>path.map(([w,h,d])=>[sign*w,h,d])
  stroke(2,oval(a=>[x,y+third*Math.sin(a),z+third*Math.cos(a)]),1.45,true,sign)
  stroke(3,[[x,y-third,z],[x,y+third,z]],1,false,sign)
  stroke(3,[[x,y,z-third],[x,y,z+third]],1,false,sign)
  stroke(3,[brow,[x*.55,y,p.brow-.085*r],[x,y,z+third]],1.6,false,sign*2)
  stroke(4,[hair,[x*.6,hair[1],p.forehead-.15*r],[x*.91,hair[1],z+.38*r],[x,hair[1],z]],1,false,sign*2)
  stroke(4,[nose,[x*.56,nose[1],p.nose-.24*r],[x*.91,nose[1],z+.47*r],[x,nose[1],z]],1,false,sign*2)
  // Hinge on the side cross. Establish a distinct jaw angle and a short chin.
  const [ramus,corner,tip]=mirror(p.jaw)
  stroke(5,[[x,y,z],ramus,corner],1.65,false,sign*2)
  stroke(5,[corner,tip,chin],1.65,false,sign*2)
  stroke(6,mirror(p.eyes),1,false,sign*2)
  stroke(6,mirror(p.mouth),1,false,sign*2)
  stroke(6,oval(a=>[x,y-third*.5+third*.5*Math.sin(a),z-third*.29+third*.24*Math.cos(a)]),1.1,true,sign)
 }
 // A construction axis follows the facial mass without tracing the nose or lips.
 stroke(3,[[0,y+r,z], [0,y+r*.92,z+r*.4],hair,brow],1.5)
 stroke(4,[brow,nose,chin],1.5)
 return [...parts.values()].map(({stage,face,list})=>{
  const geometry=mergeGeometries(list)
  list.forEach(g=>g.dispose())
  return {stage,face,geometry}
 })
}

export function construction(head,skull){
 const group=new T.Group()
 group.name='Loomis construction'
 head.add(group)
 const front=new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false})
 const back=front.clone()
 back.depthFunc=T.GreaterDepth
 const p=landmarks(skull),rim=horizon(p)
 const outline=front.clone()
 outline.side=T.DoubleSide
 outline.forceSinglePass=true
 outline.depthTest=false
 const silhouette=new T.Mesh(rim.geometry,outline)
 silhouette.renderOrder=12
 silhouette.raycast=()=>{}
 group.add(silhouette)
 let stage=1
 const batches=lines(p)
 for(const b of batches){
  for(const material of [back,front]){
   const line=new T.Mesh(b.geometry,material)
   line.renderOrder=material===back?10:11
   line.raycast=()=>{}
   group.add(line)
  }
 }
 let version=head.material.version
 const surface=head.material.clone()
 surface.onBeforeCompile=head.material.onBeforeCompile
 surface.customProgramCacheKey=head.material.customProgramCacheKey
 surface.transparent=true
 surface.depthWrite=true
 function update(settings){
  front.color.set(settings.color);back.color.copy(front.color)
  front.opacity=settings.opacity/100
  back.opacity=front.opacity*.34
  back.visible=settings.xray
  stage=settings.stage
  outline.color.copy(front.color)
  outline.opacity=front.opacity
  surface.opacity=modelOpacity(settings)/100
  surface.visible=surface.opacity>0
  showStrokes(0)
 }
 function showStrokes(sideView){
  batches.forEach((batch,i)=>{
   // The far disc disappears before the far cheek when rotating into profile.
   const limit=Math.abs(batch.face)===2?.87:.28
   const visible=stage>=batch.stage&&sideView*Math.sign(batch.face)>=-limit
   group.children[i*2+1].visible=group.children[i*2+2].visible=visible
  })
 }
 // Only this mesh gets the transparent surface. Keep shared body materials intact.
 function render(draw,camera){
  showStrokes(rim.faceCamera(head,camera,stage>1))
  const original=head.material,shadow=head.castShadow
  try{
   if(surface.opacity<1){
    if(version!==original.version){
     const {visible,opacity}=surface
     surface.copy(original)
     Object.assign(surface,{visible,opacity,transparent:true,depthWrite:true})
     surface.needsUpdate=true
     version=original.version
    }
    surface.color.copy(original.color)
    surface.metalness=original.metalness
    surface.roughness=original.roughness
    surface.envMapIntensity=original.envMapIntensity
    head.material=surface
    if(!surface.visible)head.castShadow=false
   }
   draw()
  }finally{head.material=original;head.castShadow=shadow}
 }
 function dispose(){
  group.removeFromParent()
  rim.geometry.dispose();outline.dispose()
  for(const b of batches)b.geometry.dispose()
  front.dispose();back.dispose();surface.dispose()
 }
 return {head,update,render,dispose}
}
