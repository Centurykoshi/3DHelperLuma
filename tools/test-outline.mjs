import {personMask,raster,refineOutline} from '../dist/silhouette.js'
// Run from dist with Node 24. Exercise the actual CPU pose functions.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const shape=new Uint8Array(224*224)
assert.equal(personMask(shape,224,224),null)
shape.fill(1)
assert.equal(personMask(shape,224,224),null)
for(let y=0;y<224;y++)shape.fill(0,y*224+80,y*224+144)
const gap=personMask(shape,224,224)
assert.equal(gap.area,224*160)
assert.equal(gap.bits[112*224+110],0)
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
return {poses,positions,fit(p){fitPhoto(p);return outlineResult},init:()=>Promise.all([liftData(subject),loadLegs(subject)]),run(a,r){angles=a;pose(r)}}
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

 for(const [name,a] of Object.entries(rig.poses)){
  const truth={...a,Yaw:16,Camera:6,D:2.5,scale:.87,dx:0,dy:0,matched:1}
  rig.run(truth,false)
  const w=180,h=224,mask={bits:new Uint8Array(w*h),width:w,height:h}
  const image=raster(full.attributes.position.array,full.index.array,truth,mask)
  const p={mask:personMask(image.owner.map(i=>+(i>=0)),w,h),aspect:w/h,image:[]}
  const sk=rig.positions()
  const ids=[11,12,13,14,15,16,23,24,25,26,27,28,0]
  const keys=['L shoulder','R shoulder','L elbow','R elbow','L hand','R hand','L hip','R hip','L knee','R knee','L foot','R foot','Head']
  for(const [i,k] of keys.entries()){
   const v=sk[k];v.y-=.5;v.applyAxisAngle(new T.Vector3(0,1,0),-truth.Yaw*Math.PI/180).applyAxisAngle(new T.Vector3(1,0,0),truth.Camera*Math.PI/180)
   const f=truth.scale*truth.D/(truth.D-v.z)
   p.image[ids[i]]={x:v.x*f+.009*Math.cos(i*7),y:-v.y*f+.009*Math.sin(i*3),visibility:.96}
   p[ids[i]]={z:-1.66*v.z}
  }
  const start=performance.now(),result=rig.fit(p)
  assert(result)
  console.log(subject,name,result.before.toFixed(4),result.after.toFixed(4),Math.round(performance.now()-start))
  assert(result.after>=result.before)
  if(name==='Rest'){
   const bad=new Uint8Array(w*h);bad.fill(1,0,3*w)
   const fallback=rig.fit({...p,mask:personMask(bad,w,h)})
   assert(fallback.before<.23&&fallback.after===fallback.before)
  }
 }
}
