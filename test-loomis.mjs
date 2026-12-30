import * as T from './dist/three.js'
import {construction,defaultGuides,stages} from './dist/loomis.js'
import {importedHead} from './dist/asaro.js'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
global.fetch=async url=>new Response(readFileSync('dist/'+url.split('?')[0]))
const app=readFileSync('dist/app.js','utf8')
const setup=app.slice(app.indexOf('const guides=defaultGuides()'),app.indexOf('function guideControls()'))
const create=new Function('construction','defaultGuides','model',`
let tab='Asaro',subject='Asaro Head',planeSubject=subject,ready=subject,dirty=false
const r={shadowMap:{}},planeEdges={visible:true},showEdges=true
${setup}
return {guides,planeEdges,refresh(name){tab=name;syncGuides();return guideLayer}}
`)
for(const name of ['Simplified','Detailed','Skeleton']){
 const g=await importedHead(T,name)
 g.userData.skull=name==='Skeleton'
 const mat=new T.MeshStandardMaterial(),head=new T.Mesh(g,mat)
 const {guides,refresh,planeEdges}=create(construction,defaultGuides,head)
 assert.equal(refresh('Asaro'),null)
 guides.enabled=true
 const layer=refresh('Asaro'),group=head.children[0]
 assert.equal(group.parent,head)
 for(let stage=1;stage<=stages.length;stage++){
  guides.stage=stage
  assert.equal(refresh('Asaro'),layer)
  const active=group.children.filter(x=>x.visible)
  assert.equal(active.length,2*Math.max(stage,2))
  if(stage===2)assert.equal(group.children[0].visible,false)
  for(const x of active){
   assert(x.geometry.attributes.position.array.every(Number.isFinite))
   assert(x.geometry.index.array.every(i=>i<x.geometry.attributes.position.count))
  }
 }
 head.rotation.set(.68,1.2,-.45);head.position.y=.36;head.updateMatrixWorld(true)
 assert(group.children.every(x=>x.matrixWorld.equals(head.matrixWorld)))
 for(const opacity of [0,40,100]){
  mat.needsUpdate=opacity===40
  guides.model=opacity;guides.xray=false;guides.color='#0099ff'
  refresh('Asaro')
  layer.render(()=>{
   assert.equal(head.material.visible,opacity>0)
   assert.equal(head.material.opacity,opacity/100)
   assert.equal(planeEdges.visible,opacity>0)
   assert.equal(group.children[0].material.visible,false)
   assert.equal(group.children[1].material.color.getHexString(),'0099ff')
  })
  assert.equal(head.material,mat);assert.equal(mat.opacity,1)
 }
 for(const tab of ['Expression','Pose','Lights','Studio','Anatomy','Perspective']){
  refresh('Asaro');assert.equal(head.children.length,1)
  assert.equal(refresh(tab),null);assert.equal(head.children.length,0)
 }
 console.log(name,stages.length,'stages passed')
}
