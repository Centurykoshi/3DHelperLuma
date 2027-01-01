// Run from the repository root with node test-reference.mjs.
// Exercise Luma's real fit functions without a WebGL renderer or detector downloads.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {runInThisContext} from 'node:vm'
import * as T from './dist/three.js'
import {gunzipSync} from 'node:zlib'
import * as anatomy from './dist/anatomy-detail.js'
import * as medial from './dist/medial-contact.js'
import * as body from './dist/body-types.js'
import * as fitting from './dist/reference-fit.js'
import * as outline from './dist/silhouette.js'

const app=readFileSync('dist/app.js','utf8')
const section=(start,end='\n')=>{
 const i=app.indexOf(start),j=app.indexOf(end,i)
 assert(i!==-1&&j>i,'Missing source section '+start)
 return app.slice(i,j)+'\n'
}
const rig=readFileSync('dist/body-rig.js','utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
const functions=[
 rig,section('function bodyOffset('),section('const builds=','function rememberBuild('),
 section('function rawPositions(','const main=stageNode'),section('function decodeStock(','function requestStock('),
 section('const poses='),section('const trunkKeys='),section('function alignTrunk(','function thighWeight('),
 section('function solveNormal(','async function refitPhoto('),section('function uprightPose(','function matchCamera('),section('function el(parent,'),section('function btn(p,'),
 section('function editLandmarks(){','function fittingControls(){')
].join('\n')
const deps={assert,T,
 bodyBuffers:async key=>Promise.all(['body','arm','legs'].map(ext=>deps.fetch(key+'.'+ext).then(r=>r.arrayBuffer()))),...anatomy,...medial,...body,...fitting,...outline,
 fetch:async file=>{
  const name=file.split('?')[0]
  if(process.argv.includes('--mobile')&&name.endsWith('.stock'))
   return new Response(gunzipSync(readFileSync('dist/progressive/'+name.split('.')[0]+'-lite.mesh')))
  return new Response(readFileSync('dist/'+name))
 }}
const run=runInThisContext('"use strict";(async ({'+Object.keys(deps).join(',')+'})=>{\n'+functions+
 '\n'+harness.toString().slice('function harness(){'.length,-1)+'\nreturn {test,editor};\n})',{filename:'reference-harness.js'})
const {test,editor}=await run(deps)
editor()
await test()

function harness(){
 const poseLocked=()=>false,view=()=>{},remember=()=>{},rememberBuild=()=>{},handStudy=null
 let undo=[],detecting=false,full,ready,document,photo,refitted
 let refitPhoto=p=>{refitted=p}
 function pose(){
  const p=full.attributes.position.array
  writePoseVertices(p,null)
  shapeSkin(p,base)
  easeShoulders(full,p)
 }
 function editor(){
  const nodes=[]
  class Element {
   constructor(){nodes.push(this)}
   style={}
   classList={toggle(){}}
   clientWidth=200
   clientHeight=400
   getBoundingClientRect(){return {left:10,top:20,width:200,height:400}}
   append(){}
   setAttribute(key,value){this[key]=value}
   showModal(){}
   close(){this.onclose()}
   remove(){}
   setPointerCapture(id){this.pointer=id}
   hasPointerCapture(id){return this.pointer===id}
  }
  document={body:new Element(),createElement:()=>new Element(),createElementNS:()=>new Element()}
  photo='fixture'
  lastPose=[]
  lastPose.aspect=.5
  lastPose.image=Array.from({length:33},()=>({x:0,y:0,visibility:.95}))
  lastPose.image[13].visibility=.42
  lastPose.image[15].visibility=0
  lastPose.hands=[{},{}]
  const open=()=>{nodes.length=0;editLandmarks()}
  const button=title=>nodes.find(x=>x.title===title)
  const click=text=>nodes.find(x=>x.textContent===text).onclick()
  const event={pointerId:1,clientX:160,clientY:120,stopPropagation(){}}
  open()
  assert.equal(nodes.filter(x=>x.className==='fitDot').length,13)
  assert.equal(button('Left elbow').style.backgroundColor,'#ffcc62')
  assert.equal(button('Left shoulder').style.backgroundColor,'#67e2ac')
  assert.equal(button('Left wrist').style.backgroundColor,'#ff7373')
  let dot=button('Left elbow')
  dot.onpointerdown(event);dot.onpointermove(event)
  assert.equal(dot.style.top,'25%')
  assert.equal(dot.style.left,'75%')
  click('Reset point')
  assert.equal(dot.style.left,'50%')
  dot.onpointermove(event);click('Cancel')
  assert.equal(lastPose.image[13].x,0);assert.equal(refitted,undefined)
  lastPose.inverted=true
  open()
  dot=button('Left wrist')
  dot.onpointerdown(event);dot.onpointermove(event)
  dot.onkeydown({key:'ArrowRight',preventDefault(){}})
  click('Lock')
  dot.onpointermove({...event,clientX:15})
  click('Refit pose')
  assert.equal(refitted.image[15].x,-.1275)
  assert.equal(refitted.image[15].y,.25)
  assert.equal(refitted.image[15].detected,0)
  assert.equal(refitted.image[15].locked,true)
  assert.equal(refitted.hands[0],null)
  assert.deepEqual(refitted.hands[1],{})
  assert.equal(lastPose.image[15].x,0)
  console.log('PASS simulated editor events, inversion, reset, lock, cancel, refit')
 }
 async function test(){
  let count=0
  assert.equal(fitMode,'Hybrid')
  for(const name of ['Female','Male']){
   await loadBody(name)
   const stock=decodeStock(await (await fetch(name.toLowerCase()+'.stock')).arrayBuffer())
   ready=subject=name;base=stock.rows;full=geometryForRows(stock.ids.length,stock.indices)
   corrections[subject]=stock.arm;legData[subject]=stock.legs
   for(const shape of ['Rest','Sit','Stretch']){
    const expected=presets[name][name==='Female'?'Tall':'Bodybuilder'].slice()
    expected[11]=45;expected[12]=-25
    builds[name]=expected
    angles={...poses[shape],Yaw:10,Camera:3,Lens:28,dx:0,dy:0,D:.6/Math.tan(14*rad),scale:.78}
    const rig=positions(),pts=projectJoints(rig,jointKeys,angles)
    const p={aspect:1,image:[]}
    fitIds.forEach((id,i)=>{
     p.image[id]={...pts[i],visibility:.99}
     p[id]={x:0,y:0,z:-1.66*rig[jointKeys[i]].clone().sub(point(0,.5,0)).applyAxisAngle(Y,-angles.Yaw*rad).applyAxisAngle(X,angles.Camera*rad).z}
    })
    pose()
    const mask={width:224,height:224,bits:new Uint8Array(224*224)}
    const {owner}=raster(full.attributes.position.array,full.index.array,angles,mask)
    mask.bits.set(owner.map(x=>+(x!==-1)));p.mask=mask
    let fitBase=presets[name].Average.slice()
    photoBuilds.clear();builds[name]=fitBase.slice()
    let poseOnlyError
    for(fitMode of ['Pose only','Hybrid','Match reference','Pose only']){
     fitPhoto(p);count++
     console.log(name,shape,fitMode,...fitQuality.map(x=>x[1]))
     assert(builds[name].every(x=>Number.isFinite(x)&&Math.abs(x)<=100))
     assert(fitQuality.every(x=>Number.isFinite(parseFloat(x[1]))))
     if(fitMode==='Pose only'){
      assert.deepEqual(builds[name],fitBase)
      poseOnlyError=parseFloat(fitQuality[2][1])
     }
     if(fitMode==='Hybrid'){
      for(const k of [3,4,5,9,10])assert.equal(builds[name][k],fitBase[k])
      assert(parseFloat(fitQuality[2][1])<poseOnlyError)
     }
     assert(outlineResult&&outlineResult.after>=outlineResult.before)
    }
    if(shape==='Rest'){
     const cropped=structuredClone(p)
     delete cropped.mask
     for(const i of [23,24,25,26,27,28,13]){delete cropped.image[i];delete cropped[i]}
     fitMode='Hybrid'
     fitBase=builds[name]=presets[name].Athletic.slice()
     photoBuilds.clear()
     fitPhoto(cropped,true);count++
     assert(angles.partial&&lastPose.image[13].missing)
     assert.equal(fitQuality[1][1],'Unavailable')
     assert.equal(fitQuality[3][1],'45.7%')
     assert.deepEqual(photoBuilds.get(name).baseline,fitBase)
     for(const k of [3,4,5,7,9,10,12,13])assert.equal(builds[name][k],fitBase[k])
     const previous=builds[name].slice()
     assert.throws(()=>fitPhoto({aspect:1,image:[]},true),/No pose/)
     assert.deepEqual(builds[name],previous)
     const fixed=structuredClone(cropped)
     fixed.image[13]={...p.image[13],locked:true,edited:true,visibility:1,detected:0}
     fitMode='Pose only'
     fitPhoto(fixed,true);count++
     assert.deepEqual(builds[name],presets[name].Athletic)
     const projected=projectJoints(positions(),jointKeys,angles)[2]
     assert(Math.hypot(projected.x-fixed.image[13].x,projected.y-fixed.image[13].y)<.012)
     assert.equal(fitQuality[3][1],'45.7%')
    }
   }
   // Oblique camera with crossed arms, face landmarks and an enlarged head.
   const p={image:[],aspect:.8,face:{pts:{},matrix:[[1,0,0],[0,1,0],[0,0,1]]}}
   angles={...poses.Guard,'L cross':68,'R cross':75,Yaw:25,Camera:-10,Lens:43,dx:0,dy:.02,D:.6/Math.tan(21.5*rad),scale:.74}
   builds[name]=presets[name].Athletic.slice()
   builds[name][1]=66
   const orient=v=>v.applyAxisAngle(Y,-angles.Yaw*rad).applyAxisAngle(X,angles.Camera*rad)
   const origin=pelvic(torso(head(point())))
   const axes=[X,Y,Z].map(v=>orient(pelvic(torso(head(v.clone()))).sub(origin)))
   p.face.matrix=['x','y','z'].map(k=>axes.map(v=>v[k]))
   const landmarks=[[10,0,.979,.069],[1,0,.916,.101],[33,-.027,.935,.081],[263,.027,.935,.081],[152,0,.873,.088],[61,-.015,.895,.092],[291,.015,.895,.092]]
   const deform=makeBodyField()
   for(const [id,x,y,z] of landmarks){
    const a=deform(pelvic(torso(head(point(x,y,z+(name==='Male'?-.004:0))))),0,y,0)
    const xy=projectJoints({a},['a'],angles)[0]
    p.face.pts[id]=[xy.x,xy.y]
   }
   const rig=positions(),pts=projectJoints(rig,jointKeys,angles)
   fitIds.forEach((id,i)=>{
    p.image[id]={...pts[i],visibility:.94}
    p[id]={x:0,y:0,z:-1.66*orient(rig[jointKeys[i]].clone().sub(point(0,.5,0))).z}
   })
   p.image[0].x=p.face.pts[1][0];p.image[0].y=p.face.pts[1][1]
   builds[name]=presets[name].Athletic.slice()
   fitMode='Hybrid'
   photoBuilds.clear()
   fitPhoto(p);count++
   assert(builds[name].every(x=>Number.isFinite(x)&&Math.abs(x)<=100))
   assert(Number.isFinite(parseFloat(fitQuality[0][1])))
   assert.equal(builds[name][9],presets[name].Athletic[9])
   assert.equal(builds[name][10],presets[name].Athletic[10])
   assert(builds[name][1]>presets[name].Athletic[1])
   console.log(name,'Oblique',...fitQuality.map(x=>x[1]))
  }
  console.log('PASS',count,'synthetic fits, mode changes, missing points and rollback')
 }
}
