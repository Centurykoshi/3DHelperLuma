import {personMask,raster,refineOutline} from '../dist/silhouette.js'
// Run from dist with Node 24. Exercise the actual CPU pose functions.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const load=path=>import(new URL('../dist/'+path,import.meta.url))
const T=await load('three.js'),{loadAtlas}=await load('female-atlas.js'),{buildEcorche}=await load('ecorche-preview.js')
const {bindFemale}=await load('female-bind.js'),{breastLayer}=await load('tissue.js')
global.fetch=async url=>new Response(fs.readFileSync(url.split('?')[0]))
const source=fs.readFileSync('app.js','utf8'),block=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)))
const factory=new Function('T','base','subset','cache','full','lite','rad','subject','human','part','ready','model','floor','updateCloth','studyPoseWaiters','updateLiveCheRaAfterPose','fetch','raster','refineOutline',`
let dirty,angles={}
${block('const clamp=','\n')}
${block('const V=T.Vector3','const names=()=>hand')}
${block('function bodyOffset','let full,lite')}
${block('function shiftTrunk','function trunkControls')}
${block('function thighWeight','function positions()')}
${block('const poses={Rest','const storeKey')}
const poseLocked=()=>false,remember=()=>{},alignTrunk=()=>{},view=()=>{},trunkKeys=['Waist side','Waist depth','Hip lead','Hip side','Rib side','Rib depth','Rib lift','Rib shift']
${block('function positions()','const layer=')}
${block('function solveNormal','function matchCamera()')}
function predict(){
 const {Yaw,Camera,D,scale,dx,dy}=angles
 const transform=v=>{pelvic(torso(head(v)));v.y-=.5;return v.applyAxisAngle(Y,-Yaw*rad).applyAxisAngle(X,Camera*rad)}
 const axes=[X,Y,Z].map(v=>transform(v.clone()).sub(transform(point())))
 const matrix=['x','y','z'].map(k=>axes.map(v=>v[k]))
 const pts={}
 for(const [id,x,y,z] of [[1,0,.916,.101],[33,-.027,.935,.081],[263,.027,.935,.081],[152,0,.873,.088],[61,-.015,.895,.092],[291,.015,.895,.092]]){
  const v=transform(point(x,y,z-(subject==='Male'?.004:0)))
  pts[id]=[v.x*scale*D/(D-v.z)+dx,-v.y*scale*D/(D-v.z)+dy]
 }
 return {axes,face:{pts,matrix},feet:['L','R'].map(s=>footFrame(s,-Yaw*rad,Camera*rad,D,scale))}
}
return {predict,positions,fit(p){fitPhoto(p);return {...angles}},init:()=>Promise.all([liftData(subject),loadLegs(subject)]),run(a,r){angles=a;pose(r)}}
`)
for(const subject of ['Female','Male']){
 const key=subject.toLowerCase(),info=[],parts=await loadAtlas(info,key),v=buildEcorche(T,parts,x=>x,info)
 const read=async ext=>(await fetch(key+ext)).arrayBuffer()
 const body=await read('.body'),fast=await read('.fast')
 const base=new Float32Array(body,4,new Uint32Array(body)[0]*5),subset=new Uint32Array(fast,4,new Uint32Array(fast)[0])
 const deform=bindFemale(await read('-bind.bin'),base,v.items)
 const mk=(n,index)=>{let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));g.setIndex(new T.BufferAttribute(index,1));return g}
 const full=mk(base.length/5,new Uint32Array(body,4+base.length*4)),lite=mk(subset.length,new Uint32Array(fast,4+subset.length*4))
 const model=new T.Mesh(full),tissue=key==='female'?breastLayer(T,base):null
 const rig=factory(T,base,subset,{[subject]:body},full,lite,Math.PI/180,subject,()=>true,()=>false,subject,model,new T.Object3D(),()=>{},[],()=>{},fetch,raster,refineOutline)
 await rig.init()
 if(subject==='Female'){
  // Hand-marked 306 x 450 reference. Depth estimates are hints only.
  const norm=(x,y)=>[(x-153)/450,(y-225)/450]
  const p={aspect:306/450,image:[],face:{pts:{}}}
  for(const [id,x,y,z] of [[0,115,72,-.12],[11,170,112,.09],[12,105,116,-.09],[13,182,171,.08],[14,101,183,-.10],[15,197,240,.06],[16,98,244,-.09],[23,169,223,.05],[24,130,221,-.05],[25,155,311,.04],[26,97,303,-.1],[27,157,416,.04],[28,44,395,-.14],[29,149,430,.07],[30,41,406,-.11],[31,192,432,-.04],[32,11,431,-.23]]){
   const [u,v]=norm(x,y);p.image[id]={x:u,y:v,visibility:.94};p[id]={z}
  }
  for(const [i,x,y] of [[1,115,72],[33,105,62],[263,128,65],[152,119,91],[61,111,78],[291,122,79]])p.face.pts[i]=norm(x,y)
  const fit=rig.fit(p),pred=rig.predict()
  console.log('Traced reference',fit.Turn,fit.Nod,pred.feet,pred.axes[2])
  assert(pred.axes[2].x<0&&pred.axes[2].y<0)
  assert(!fit.partial&&pred.feet[0][0]>0&&pred.feet[1][0]<0&&pred.feet[1][1]>.025)
 }

 if(subject==='Female'){
  // Bent arms framing the head, without a separate face detection.
  const p={aspect:2/3,image:[]}
  for(const [id,x,y,z] of [[0,-1,-35,10],[11,5,-28,6],[12,-8,-31,-4],[13,9,-42,11],[14,-20,-37,-7],[15,6,-43,8],[16,-7,-44,-8],[23,3,0,5],[24,-4,1,-4],[25,5,22,4],[26,-6,23,-2],[27,4,42,3],[28,2,40,-3]]){
   p.image[id]={x:x/100,y:y/100,visibility:id===15?.55:id===16?.71:.98}
   p[id]={z:-z*.0166}
  }
  const fit=rig.fit(p),joints=rig.positions()
  const depth=k=>joints[k].clone().applyAxisAngle(new T.Vector3(0,1,0),-fit.Yaw*Math.PI/180).applyAxisAngle(new T.Vector3(1,0,0),fit.Camera*Math.PI/180).z
  assert(depth('L shoulder')>depth('R shoulder'))
  assert(depth('L elbow')>depth('L hand'))
  assert(Math.abs(fit.Twist)<35)
  console.log('Raised arm depth passed')
 }
 for(const sign of [-1,1]){
  const truth={Turn:sign*42,Tilt:-sign*14,Nod:16,Neck:-7,'L ankle':42,'R ankle':-12,'L toe turn':sign*18,'R toe turn':sign*16,Yaw:sign*12,Camera:6,D:2.5,scale:.78,dx:0,dy:0,matched:1}
  rig.run(truth,false)
  const ref=rig.predict()
  const p={aspect:.8,image:[],face:ref.face}
  const sk=rig.positions()
  const ids=[11,12,13,14,15,16,23,24,25,26,27,28,0]
  const keys=['L shoulder','R shoulder','L elbow','R elbow','L hand','R hand','L hip','R hip','L knee','R knee','L foot','R foot','Head']
  for(const [i,k] of keys.entries()){
   const v=sk[k];v.y-=.5;v.applyAxisAngle(new T.Vector3(0,1,0),-truth.Yaw*Math.PI/180).applyAxisAngle(new T.Vector3(1,0,0),truth.Camera*Math.PI/180)
   const f=truth.scale*truth.D/(truth.D-v.z)
   p.image[ids[i]]={x:v.x*f,y:-v.y*f,visibility:.96}
   p[ids[i]]={z:-1.66*v.z}
  }
  for(const [i,[x,y,z]] of ref.feet.entries()){
   const a=p.image[27+i]
   p.image[29+i]={x:a.x-x*.3,y:a.y+.02,visibility:.99}
   p.image[31+i]={x:a.x+x*.7,y:a.y+.02+y,visibility:.99}
   p[29+i]={z:0};p[31+i]={z:-z*1.66}
  }
  const out=rig.fit(p),pred=rig.predict()
  const head=pred.axes[2].angleTo(ref.axes[2])*180/Math.PI
  const foot=pred.feet.map((a,i)=>new T.Vector3(...a).angleTo(new T.Vector3(...ref.feet[i]))*180/Math.PI)
  console.log(subject,sign,'degrees of error, head and feet',head,...foot)
  assert(!out.partial)
  assert(head<8&&foot.every(f=>f<10))
 }
}
