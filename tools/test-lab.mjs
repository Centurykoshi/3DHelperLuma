import {createLab} from '../dist/experimental.js'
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
const rotation={group:new T.Group()},poseLocked=()=>false,remember=()=>{},alignTrunk=()=>{},view=()=>{},trunkKeys=['Waist side','Waist depth','Hip lead','Hip side','Rib side','Rib depth','Rib lift','Rib shift']
${block('function positions()','const layer=')}
${block('function solveNormal','function matchCamera()')}
${block('function labRig()','let lab\n')}
return {poses,labRig,labSnapshot,init:()=>Promise.all([liftData(subject),loadLegs(subject)]),run(a){angles=a;pose()}}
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

 for(const pose of Object.values(rig.poses)){
  rig.run(pose)
  const joints=rig.labRig()
  for(const v of Object.values(joints).flat())assert(v.toArray().every(Number.isFinite))
  const copy=rig.labSnapshot(null)
  assert(copy.attributes.position.array.every(Number.isFinite))
  assert.notEqual(copy.attributes.position.array,full.attributes.position.array)
  assert.deepEqual(copy.attributes.position.array,full.attributes.position.array)
  copy.dispose()
 }
 const prior=rig.labRig().Head.clone()
 rig.labSnapshot(rig.poses.Reach).dispose()
 assert(prior.equals(rig.labRig().Head))
 console.log(subject,'pose and independent copies passed')
 await testUI(rig,model,subject)
}
async function testUI(rig,model,subject){
 const noop=()=>{}
 const ctx=new Proxy({measureText:t=>({width:t.length*7})},{get:(t,k)=>t[k]||noop})
 const node=()=>({addEventListener(k,f){this[k]=f},getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}},children:[],classList:{toggle:noop},append(e){this.children.push(e)},setAttribute:noop,after:noop,getContext:()=>ctx,isConnected:true,selectedIndex:0})
 global.document={createElement:node}
 global.window={confirm:()=>true}
 const panel=node(),canvas=Object.assign(node(),{width:1100,height:860,clientWidth:1100,clientHeight:860})
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(31,1100/860,.005,80),target=new T.Vector3(0,.5,0)
 cam.position.set(0,.5,2.4);cam.lookAt(target);cam.updateMatrixWorld()
 const sphere=new T.Group(),floor=new T.Group()
 scene.add(sphere,floor,model)
 const calls=[],r={clear:noop,shadowMap:{},setViewport:noop,setScissor:noop,setScissorTest:noop,render(s,c){
  assert(c.projectionMatrix.elements.every(Number.isFinite))
  calls.push({body:model.visible,ortho:!!c.isOrthographicCamera,ink:!!s.overrideMaterial})
 }}
 const lab=createLab({scene,canvas,ui(){panel.children=[];lab.panel(panel)},dirty:noop,rig:rig.labRig,snapshot:rig.labSnapshot,
 read:()=>({r,scene,model,cam,ctrl:{target},canvas,floor,sphere,subject,ready:subject,human:true,poses:rig.poses,saved:[]})})
 lab.panel(panel)
 const nodes=n=>[n,...n.children.flatMap(nodes)]
 const click=t=>{const b=nodes(panel).find(n=>n.textContent===t&&n.onclick);assert(b,t);b.onclick();lab.render()}
 for(const t of ['Foreshortening','Silhouette','Props','Camera','Compare views','35 mm'])assert(!nodes(panel).some(n=>n.textContent===t))
 assert(!nodes(panel).some(n=>n.textContent==='Construction'))
 click('Perspective');click('Grid');click('Horizon')
 click('Add '+subject.toLowerCase()+' figure')
 const group=scene.children.at(-1)
 assert.equal(group.children.length,5)
 canvas.clientWidth=380;canvas.clientHeight=610
 lab.render()
 assert(!calls.at(-1).ink&&!group.visible)
 lab.exportCanvas()
 click('Remove');lab.reset()
 assert.equal(group.children.length,4)
 lab.hide()
 console.log(subject,'three lab tools and renderer state restoration passed')
}
