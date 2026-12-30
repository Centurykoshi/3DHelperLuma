import * as T from './three.js'
import {mergeGeometries} from './BufferGeometryUtils.js'

export const stages=['Sphere','Side planes','Brow and centreline','Jaw and chin','Facial thirds','Feature placement']
export const defaultGuides=()=>({enabled:false,stage:6,opacity:90,model:65,xray:true,color:'#ffca62'})

// Mesh-local millimetres, +Z toward the face. The Asaro bust includes a neck
// and plinth. Its cranial centre is well above the geometry's bounding centre.
const bust={
 y:133,z:-12,r:160,side:129,nose:39,ear:-46,
 profile:[[0,226,120],[0,181,145],[0,145,154],[0,123,156],[0,66,186],[0,39,174],[0,20,165],[0,-22,158],[0,-50,152],[0,-76,134]],
 jaw:[[128,109,-38],[112,44,-40],[98,-35,-20],[73,-59,72],[37,-75,124],[0,-76,134]],
 brow:[[0,133,155],[53,133,149],[100,133,114],[129,133,83]],
 thirds:[[[0,226,120],[48,226,111],[90,226,70]],[[0,39,174],[40,39,146],[84,39,119],[116,39,54]]],
 features:[[[0,106,166],[49,106,135],[102,106,102]],[[0,0,160],[38,0,150],[66,0,124]]]
}
const bone={
 y:39,z:-9,r:190,side:151,nose:-91,ear:-23,
 profile:[[0,160,149],[0,101,182],[0,39,187],[0,13,187],[0,-41,215],[0,-91,190],[0,-142,201],[0,-191,178],[0,-215,162]],
 jaw:[[148,11,-25],[111,-61,-23],[98,-145,29],[73,-189,100],[39,-210,148],[0,-215,162]],
 brow:[[0,39,187],[67,39,181],[116,39,139],[151,39,106]],
 thirds:[[[0,160,149],[65,160,134],[110,160,86]],[[0,-91,190],[50,-91,172],[104,-91,135],[132,-91,55]]],
 features:[[[0,-12,195],[63,-12,167],[119,-12,125]],[[0,-134,201],[42,-134,191],[70,-134,142]]]
}
const tau=Math.PI*2
function lines(skull){
 const p=skull?bone:bust,{y,z,r,side}=p
 const cut=Math.acos(side/r),disc=Math.sqrt(r*r-side*side)
 const parts=new Map()
 function stroke(stage,points,width=1.25,closed=false){
  const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v).multiplyScalar(.001)),closed)
  const tube=new T.TubeGeometry(curve,Math.max(16,points.length*3),width*.001*r/160,6,closed)
  if(!parts.has(stage))parts.set(stage,[])
  parts.get(stage).push(tube)
 }
 function arc(stage,fn,start=0,end=tau,width=1.25){
  const closed=end-start===tau
  stroke(stage,Array.from({length:closed?40:41},(_,i)=>fn(start+(end-start)*i/40)),width,closed)
 }
 const equator=a=>[r*Math.cos(a),y,z+r*Math.sin(a)]
 const coronal=a=>[r*Math.cos(a),y+r*Math.sin(a),z]
 // Stage one has intact rings. Replace their ends with cut planes at stage two.
 arc(0,equator);arc(0,coronal)
 arc(1,a=>[0,y+r*Math.cos(a),z+r*Math.sin(a)])
 for(const sign of [-1,1]){
  const mirror=path=>path.map(([x,h,d])=>[sign*x,h,d])
  const offset=sign<0?Math.PI:0
  for(const fn of [coronal,equator])arc(2,fn,cut+offset,Math.PI-cut+offset,1)
  arc(2,a=>[sign*side,y+disc*Math.sin(a),z+disc*Math.cos(a)],0,tau,1.55)
  stroke(3,[[sign*side,y-disc,z],[sign*side,y+disc,z]],1)
  stroke(3,[[sign*side,y,z-disc],[sign*side,y,z+disc]],1)
  stroke(3,mirror(p.brow),1.65)
  stroke(4,mirror(p.jaw),1.7)
  for(const path of p.thirds)stroke(5,mirror(path))
  for(const path of p.features)stroke(6,mirror(path),1)
  // Ear envelope runs from brow level to the base of the nose.
  arc(6,a=>[sign*(side+3),(y+p.nose)/2+(y-p.nose)*.5*Math.sin(a),p.ear+disc*.26*Math.cos(a)],0,tau,1.1)
 }
 stroke(3,p.profile,1.65)
 return [...parts].map(([stage,list])=>{
  const geometry=mergeGeometries(list)
  list.forEach(g=>g.dispose())
  return {stage,geometry}
 })
}

export function construction(head,skull){
 const group=new T.Group()
 group.name='Loomis construction'
 head.add(group)
 const front=new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false})
 const back=front.clone()
 back.depthFunc=T.GreaterDepth
 const batches=lines(skull)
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
  surface.opacity=settings.model/100
  surface.visible=settings.model>0
  batches.forEach(({stage},i)=>{
   const visible=stage===0?settings.stage===1:settings.stage>=stage
   group.children[i*2].visible=group.children[i*2+1].visible=visible
  })
 }
 // Only this mesh gets the transparent surface. Keep shared body materials intact.
 function render(draw){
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
  for(const b of batches)b.geometry.dispose()
  front.dispose();back.dispose();surface.dispose()
 }
 return {head,update,render,dispose}
}
