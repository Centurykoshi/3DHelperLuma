// Luma integration for HandRef. Keep CPU positions available for picking,
// shadows and PNG export, with the same local joints as the reference rig.
import * as T from '../three.js'
import {buildHandAsset} from './HandAsset.js'
import {GLTFLoader} from '../GLTFLoader.js'
import {createPose,poseFromParams} from './pose.js'
import {forwardKinematics} from './kinematics.js'
import {POSE_PRESETS,CANONICAL_ORIENTATION} from './presets.js'
const fingers=['Thumb','Index','Middle','Ring','Pinky']
const labels=['Relaxed','Fan','Flat','Fist','Point','Victory','OK','Thumbs up','Rock','Finger gun','Call','Pinch','Claw','Grip','Pen','Knife']
export const gestures=POSE_PRESETS.map(({params},i)=>{
 const a={}
 for(const n of fingers){
  const p=params[n.toLowerCase()]
  a[n+' curl']=p.base??p.across
  a[n+' tip']=p.curl
  a[n+' spread']=p.spread??p.lift
 }
 return [labels[i],a]
})
export function createHand(asset){
 const {rig,geometry}=asset,pose=createPose(rig)
 const points=rig.positions.map(v=>v.clone()),q=rig.quaternions.map(v=>v.clone())
 const matrices=q.map(()=>new T.Matrix4()),unit=new T.Vector3(1,1,1)
 const {position,skinIndex,skinWeight}=geometry.attributes
 const v=new T.Vector3(),p=new T.Vector3(),tmp=new T.Vector3()
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(position.array.length),3))
 g.setIndex(geometry.index.clone())
 const original=g.index.array.slice()
 let left=false
 function update(a,standalone=true){
  const params={}
  for(const name of fingers){
   const base=a[name+' curl']||0,curl=a[name+' tip']||0,spread=a[name+' spread']||0
   params[name.toLowerCase()]=name==='Thumb'?{across:base,lift:spread,curl}:{base,curl,spread}
  }
  poseFromParams(rig,params,pose)
  forwardKinematics(rig,pose,q,points)
  for(let i=0;i<q.length;i++)matrices[i].compose(points[i],q[i],unit).multiply(rig.boneInverses[i])
  const mirror=standalone&&!!a.leftHand
  if(mirror!==left){
   left=mirror
   const ix=g.index.array
   for(let i=0;i<ix.length;i+=3){ix[i+1]=original[i+(left?2:1)];ix[i+2]=original[i+(left?1:2)]}
   g.index.needsUpdate=true
  }
  function display(v){
   v.sub(rig.positions[0])
   if(standalone){
    v.applyQuaternion(CANONICAL_ORIENTATION).multiplyScalar(2.9)
    v.y+=.064
    if(mirror)v.x*=-1
   }
   return v
  }
  const out=g.attributes.position
  for(let i=0;i<position.count;i++){
   v.fromBufferAttribute(position,i);p.set(0,0,0)
   for(let j=i*4;j<i*4+4;j++){
    const w=skinWeight.array[j]
    if(w)p.addScaledVector(tmp.copy(v).applyMatrix4(matrices[skinIndex.array[j]]),w)
   }
   display(p).toArray(out.array,i*3)
  }
  out.needsUpdate=true
  if(standalone){g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox()}
  return Object.fromEntries(fingers.map((n,i)=>[n,display(points[4+i*5].clone())]))
 }
 return {g,update}
}
export async function loadHands(){
 const {scene}=await new GLTFLoader().loadAsync(new URL('./hand-right.glb',import.meta.url).href)
 const low=buildHandAsset(scene,1)
 let high
 return {single:()=>createHand(high??=buildHandAsset(scene,2)),low}
}
