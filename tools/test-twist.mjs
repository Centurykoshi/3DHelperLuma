// Run from dist. Use the same CPU path as posing, photo fitting and quick poses.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from '../dist/three.js'
const src=fs.readFileSync('app.js','utf8')
const block=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)))
const make=new Function('T','subject','base','cache','fetch',`
const human=()=>true,part=()=>false,rad=Math.PI/180,ready=subject
let angles={}
${block('const clamp=','\n')}
${block('const V=T.Vector3','const names=()=>hand')}
${block('function bodyOffset','let full,lite')}
${block('function shiftTrunk','function trunkControls')}
${block('function thighWeight','function pose(preview')}
${block('function positions()','function viewportPositions()')}
return {init:()=>Promise.all([loadLegs(subject),liftData(subject)]),positions,
 set(a){angles=a},frame:()=>bind('L'),write:writePoseVertices,
 sample(disable){
 const b=bind('L')
 b.checked=disable
 const pts=[b.shoulder,b.elbow,b.wrist].map((p,i)=>clavicle(arm(p.clone(),b,'L',1,i===2?1:0),b,'L',1))
 return pts
 }}
`)
const read=url=>new Response(fs.readFileSync(url)).arrayBuffer()
for(const subject of ['Female','Male']){
 const body=await read(subject.toLowerCase()+'.body')
 const n=new Uint32Array(body)[0],base=new Float32Array(body,4,n*5)
 const rig=make(T,subject,base,{[subject]:body},async url=>new Response(fs.readFileSync(url)))
 await rig.init()
 const out=new Float32Array(3*n)
 rig.write(out)
 for(let i=0;i<n;i++)for(let j=0;j<3;j++)assert(Math.abs(out[3*i+j]-base[i*5+j])<1e-6)
 const distance=pts=>{
  let d=Infinity
  for(let i=0;i<2;i++)for(let j=0;j<=20;j++){
   const p=pts[i].clone().lerp(pts[i+1],j/20)
   d=Math.min(d,Math.hypot(p.x/.114,(p.y-.511)/.086,(p.z-.003)/.085))
  }
  return d
 }
 rig.set({'L lift':-18,'L cross':20})
 const before=rig.sample(true),after=rig.sample(false)
 console.log(subject,'pelvis clearance',distance(before),distance(after))
 assert(distance(after)>distance(before))
 for(let i=0;i<2;i++)assert(Math.abs(before[i].distanceTo(before[i+1])-after[i].distanceTo(after[i+1]))<1e-7)
 rig.set({'L bend':135,'L cross':122,'L side':48,'L wrist':65})
 const b=rig.frame()
 assert(Math.hypot(b.bend,b.cross)<=140.001)
 assert(Math.hypot(b.flex/70,b.side/52)<=1.00001)
 rig.set({'L open':-27,'R open':-27})
 const knees=rig.positions()
 assert(knees['L knee'].x-knees['R knee'].x>.063)
 rig.set({'L open':-27,'R open':-27,'R hip':60})
 assert.equal(rig.frame().abduct,-27)
 // Mean squared distance to the forearm axis measures section area
 // independently of the orientation of the limb.
 const axis=b.axis,elbow=b.elbow
 const radial=(p)=>{
  const x=p.x-elbow.x,y=p.y-elbow.y,z=p.z-elbow.z
  const h=x*axis.x+y*axis.y+z*axis.z
  return [h,x*x+y*y+z*z-h*h]
 }
 let area=0,areaAfter=0,count=0
 rig.set({'L palm':135})
 rig.write(out)
 const v=new T.Vector3()
 for(let i=0;i<n;i++){
  if(base[5*i+3]<.999||base[5*i]<0)continue
  const [h,r]=radial(v.fromArray(base,5*i))
  if(h>-.04||h<-.08)continue
  area+=r;areaAfter+=radial(v.fromArray(out,3*i))[1];count++
 }
 assert(count>100&&areaAfter/area>=.98&&areaAfter/area<1.12)
 console.log(subject,'twisted section area ratio',areaAfter/area)
 const ids=Uint32Array.from({length:511},(_,i)=>i*307)
 for(const sign of [-1,1]){
  const a={Twist:55*sign,Lean:-29*sign,Bow:34,Turn:62*sign,Tilt:28,'L lift':135,'L reach':42,'L roll':70*sign,'L palm':122*sign,'L bend':88,'L knee':120,'L hip':112,'R lift':-16,'R cross':64,'R palm':-95}
  const copy={...a}
  rig.set(a);rig.write(out)
  assert(out.every(Number.isFinite))
  const sample=rig.write(new Float32Array(ids.length*3),ids)
  for(let i=0;i<sample.length;i++)assert.equal(sample[i],out[ids[Math.floor(i/3)]*3+i%3])
  assert.deepEqual(a,copy)
 }
}
