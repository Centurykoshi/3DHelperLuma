import * as T from './three.js'
import {GLTFLoader} from './GLTFLoader.js'
const vec=(...p)=>new T.Vector3(...p), Q=()=>new T.Quaternion()
const world=n=>n.getWorldPosition(vec()), quat=n=>n.getWorldQuaternion(Q())
const sides=['L','R']
export const slots=['Pelvis','Waist','Chest','Head',...sides.flatMap(s=>['shoulder','elbow','hand','hip','knee','foot'].map(k=>s+' '+k))]
function detect(bones){
 const names=bones.map(b=>b.name.toLowerCase().replace(/^.*mixamorig\d*/,'').replace(/[^a-z0-9]/g,''))
 const find=(...keys)=>keys.map(k=>names.indexOf(k)).find(i=>i>=0)??-1
 const robot=names.includes('palm2l')&&names.includes('abdomen')
 const out=[robot?find('body'):find('hips','pelvis','skeletontorsojoint1','jbipchips','root'),find('spine','spine1','spine01','abdomen','skeletontorsojoint2','jbipcspine'),find('upperchest','chest','spine2','spine3','spine03','torso1','torsojoint3','jbipcchest','spine1','spine02'),find('head','head1','skeletonneckjoint2','jbipchead','neck')]
 for(const s of ['l','r']){
  const side=s==='l'?'left':'right'
  const limb=(...keys)=>find(...keys.flatMap(k=>[side+k,k+s,s+k,k+side,'jbip'+s+k]))
  const arm='skeletonarmjoint'+s,leg='legjoint'+s
  const alt=(id,name)=>id<0?find(name):id
  out.push(alt(limb('upperarm','arm'),arm+(s==='l'?'4':'')),alt(limb('forearm','lowerarm','elbow'),arm+(s==='l'?'3':'2')),alt(limb('hand','wrist','palm2'),arm+(s==='l'?'2':'3')),alt(limb('upleg','upperleg','thigh','hip'),leg+'1'),alt(limb('leg','lowerleg','calf','shin','knee'),leg+'2'),alt(limb('foot','ankle'),leg+'3'))
 }
 return Object.fromEntries(slots.map((k,i)=>[k,out[i]]))
}
import {prepareStatic,suggest,bindStatic,fitPanel} from './fit-rig.js?v=54'
export async function decode(bytes,fit){
 const mgr=new T.LoadingManager()
 mgr.setURLModifier(url=>{
  if(!/^(blob:|data:)/i.test(url))throw Error('Use a GLB with all textures and buffers embedded.')
  return url
 })
 const {scene}=await new GLTFLoader(mgr).parseAsync(bytes,'')
 const bones=[],materials=new Map()
 scene.traverse(n=>{
  if(n.isBone)bones.push(n)
  if(n.isLight)n.visible=false
  if(n.isMesh){materials.set(n,n.material);n.castShadow=n.receiveShadow=true;n.frustumCulled=false}
 })
 function dispose(){
  const assets=new Set()
  for(const [n,m] of materials){
   assets.add(n.geometry);if(n.skeleton)assets.add(n.skeleton)
   for(const mat of [m].flat()){assets.add(mat);for(const t of Object.values(mat))if(t?.isTexture)assets.add(t)}
  }
  for(const a of assets){if(a.isTexture)a.image?.close?.();a.dispose()}
 }
 if(materials.size&&![...materials.keys()].some(n=>n.isSkinnedMesh)){
  try{
   const root=prepareStatic(scene,materials)
   if(!fit)return {preview:{root,slots,fit:suggest(root),fitPanel},dispose}
   const fitted=bindStatic(root,fit,slots)
   return {scene:root,bones:fitted,guess:Object.fromEntries(slots.map((k,i)=>[k,i])),dispose,surface:clay=>materials.forEach((m,n)=>n.material=clay||m)}
  }catch(e){dispose();throw e}
 }
 if(!materials.size||bones.length<16){dispose();throw Error('Choose a skinned humanoid with a full skeleton including hands and feet.')}
 return {scene,bones,guess:detect(bones),dispose,surface:clay=>materials.forEach((m,n)=>n.material=clay||m)}
}
export function rig(data,map){
 const {scene,bones}=data
 const nodes=Object.fromEntries(slots.map(k=>[k,bones[map[k]]]))
 if(Object.values(nodes).some(n=>!n)||new Set(Object.values(nodes)).size!==slots.length)throw Error('Assign a distinct bone to each joint.')
 scene.updateMatrixWorld(true)
 const above=(a,b)=>{for(let n=b.parent;n;n=n.parent)if(n===a)return true;return false}
 for(const s of sides){
  const foot=nodes[s+' foot'],knee=nodes[s+' knee']
  // RobotExpressive stores its IK feet as siblings of Body.
  if(!above(knee,foot)&&nodes[s+' hand'].name==='Palm2'+s){
   knee.attach(foot)
   // The four digit roots are siblings. Give them one wrist pivot.
   const palm=nodes[s+' hand'],forearm=palm.parent,wrist=new T.Group()
   wrist.position.copy(palm.position)
   forearm.add(wrist)
   for(const child of [...forearm.children])if(child.isBone)wrist.attach(child)
   nodes[s+' hand']=wrist
  }
 }
 const parents={Waist:'Pelvis',Chest:'Waist',Head:'Chest'}
 for(const s of sides)for(const chain of [['Chest','shoulder','elbow','hand'],['Pelvis','hip','knee','foot']]){
  let prev=chain[0]
  for(const name of chain.slice(1)){const key=s+' '+name;parents[key]=prev;prev=key}
 }
 for(const [k,p] of Object.entries(parents))if(!above(nodes[p],nodes[k]))throw Error('Check mapping. '+k+' must descend from '+p+'.')
 const root=new T.Group(),pivot=new T.Group()
 root.add(pivot);pivot.add(scene)
 const axis=world(nodes['L shoulder']).sub(world(nodes['R shoulder']))
 pivot.rotation.y=Math.atan2(axis.z,axis.x)
 root.updateMatrixWorld(true)
 const box=new T.Box3().setFromObject(scene,true),height=box.max.y-box.min.y
 if(!(height>0&&Number.isFinite(height)))throw Error('Invalid model dimensions.')
 pivot.scale.setScalar(1/height)
 pivot.position.copy(box.getCenter(vec())).multiplyScalar(-1/height);pivot.position.y=-box.min.y/height
 root.updateMatrixWorld(true)
 const rest={},rotation={},inverse={},start={}
 for(const [k,n] of Object.entries(nodes)){
  rest[k]=world(n);rotation[k]=quat(n);inverse[k]=quat(n.parent).invert();start[k]=n.position.clone()
 }
 const X=vec(1,0,0),Y=vec(0,1,0),Z=vec(0,0,1)
 const align={}
 for(const s of sides){
  const sign=s==='L'?1:-1
  for(const [k,t,x,y,z] of [['shoulder','elbow',.05,-.151,-.009],['elbow','hand',.058,-.125,.035],['hip','knee',.01,-.233,-.01],['knee','foot',.02,-.221,-.004]]){
   const id=s+' '+k
   align[id]=Q().setFromUnitVectors(rest[s+' '+t].clone().sub(rest[id]).normalize(),vec(sign*x,y,z).normalize())
  }
 }
 function solve(a,write=false){
  const v=k=>a[k]||0,rad=Math.PI/180
  const turn=(axis,d)=>Q().setFromAxisAngle(axis,d*rad)
  const rot=(x,y,z)=>Q().setFromEuler(new T.Euler(x*rad,y*rad,z*rad,'XZY'))
  const q={},p={}
  const offset=vec(v('body x'),v('body y'),v('body z')).multiplyScalar(.01)
  function set(k,d,shift){
   const parent=parents[k],base=parent?q[parent]:Q()
   q[k]=d
   p[k]=parent?rest[k].clone().sub(rest[parent]).applyQuaternion(base).add(p[parent]):rest[k].clone().add(offset)
   if(shift)p[k].add(shift)
   if(!write)return
   const inv=inverse[k].clone().multiply(base.clone().invert())
   nodes[k].quaternion.copy(inv).multiply(d).multiply(rotation[k])
   if(shift)nodes[k].position.copy(start[k]).add(shift.applyQuaternion(inv).divide(nodes[k].parent.getWorldScale(vec())))
  }
  set('Pelvis',rot(v('Pelvic pitch'),0,v('Pelvic tilt')),vec(v('Hip side'),0,v('Hip lead')).multiplyScalar(.001))
  set('Waist',q.Pelvis.clone().multiply(rot(v('Bow'),.4*v('Twist'),v('Lean'))),vec(v('Waist side'),0,v('Waist depth')).multiplyScalar(.001))
  set('Chest',q.Waist.clone().multiply(rot(v('Arch'),.6*v('Twist'),v('Curve'))),vec(v('Rib side')+v('Rib shift'),v('Rib lift'),v('Rib depth')).multiplyScalar(.001))
  set('Head',q.Chest.clone().multiply(rot(v('Nod')+v('Neck'),v('Turn'),v('Tilt'))),vec(0,0,v('Forward')*.001).applyQuaternion(q.Chest))
  for(const s of sides){
   const sign=s==='L'?1:-1,k=s+' ',f=name=>v(k+name)
   const shoulder=q.Chest.clone().multiply(turn(Z,sign*(f('lift')+f('shrug')))).multiply(turn(X,-f('reach'))).multiply(turn(vec(-sign*.05,.151,.009).normalize(),sign*f('roll')))
   set(k+'shoulder',shoulder.clone().multiply(align[k+'shoulder']))
   const elbow=shoulder.multiply(rot(-f('bend'),0,-sign*f('cross')))
   set(k+'elbow',elbow.clone().multiply(align[k+'elbow']))
   set(k+'hand',q[k+'elbow'].clone().multiply(turn(Y,sign*f('palm'))).multiply(turn(Z,sign*f('side'))).multiply(turn(X,-f('wrist'))))
   const hip=q.Pelvis.clone().multiply(turn(Z,sign*f('open'))).multiply(turn(X,-f('hip'))).multiply(turn(Y,sign*f('turnout')))
   set(k+'hip',hip.clone().multiply(align[k+'hip']))
   const knee=hip.multiply(turn(X,f('knee')))
   set(k+'knee',knee.clone().multiply(align[k+'knee']))
   set(k+'foot',knee.multiply(rot(f('ankle'),sign*f('toe turn'),0)))
  }
  if(write){root.position.copy(offset);root.updateMatrixWorld(true)}
  return p
 }
 solve({},true)
 const ground=new T.Box3().setFromObject(root,true).min.y
 pivot.position.y-=ground
 for(const p of Object.values(rest))p.y-=ground
 solve({},true)
 return {...data,root,solve,nodes}
}
