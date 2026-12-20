// Run from dist with Node 24. Exercise the actual CPU pose functions.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const load=path=>import(new URL('../dist/'+path,import.meta.url))
const T=await load('three.js'),{loadAtlas}=await load('female-atlas.js'),{buildEcorche}=await load('ecorche-preview.js')
const {bindFemale}=await load('female-bind.js'),{breastLayer}=await load('tissue.js')
global.fetch=async url=>new Response(fs.readFileSync(url.split('?')[0]))
const source=fs.readFileSync('app.js','utf8'),block=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)))
const factory=new Function('T','base','subset','cache','full','lite','rad','subject','human','part','ready','model','floor','updateCloth','studyPoseWaiters','updateLiveCheRaAfterPose','fetch',`
let dirty,angles={}
${block('const clamp=','\n')}
${block('const V=T.Vector3','const names=()=>hand')}
${block('function bodyOffset','let full,lite')}
${block('function shiftTrunk','function trunkControls')}
${block('function thighWeight','function positions()')}
${block('const poses={Rest','const storeKey')}
return {poses,init:()=>Promise.all([liftData(subject),loadLegs(subject)]),run(a,r){angles=a;pose(r)}}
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
 const rig=factory(T,base,subset,{[subject]:body},full,lite,Math.PI/180,subject,()=>true,()=>false,subject,model,new T.Object3D(),()=>{},[],()=>{},fetch)
 await rig.init()
 const coords=()=>Buffer.concat(v.items.map(m=>Buffer.from(m.geometry.attributes.position.array.slice().buffer)))
 const rest=coords()
 for(const [name,a] of Object.entries({...rig.poses,Reset:{}})){
  for(const reduced of [true,false]){
   rig.run(a,reduced)
   deform(model.geometry.attributes.position.array,reduced)
   if(tissue){
    tissue.update(model.geometry,reduced?subset:null)
    const g=tissue.mesh.geometry
    assert(g.index.count>100&&g.attributes.position.array.every(Number.isFinite))
    tissue.set(false,88);assert(!tissue.mesh.visible)
    tissue.set(true,0);assert(!tissue.mesh.visible)
    tissue.set(true,88);assert(tissue.mesh.visible&&tissue.mesh.material.opacity===.88)
    if(name==='Rest')console.log('Tissue triangles',g.index.count/3)
   }
   const out=coords()
   assert(new Float32Array(out.buffer,out.byteOffset,out.length/4).every(Number.isFinite))
   assert.equal(rest.equals(out),name==='Rest'||name==='Reset')
   if(!reduced)console.log(subject,name,v.items.length)
  }
 }
}
