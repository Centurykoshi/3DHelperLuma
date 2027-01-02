import * as T from './dist/three.js'
import {construction,defaultGuides,modelOpacity,stages} from './dist/loomis.js'
import {importedHead} from './dist/asaro.js'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
global.fetch=async url=>new Response(readFileSync('dist/'+url.split('?')[0]))
const app=readFileSync('dist/app.js','utf8')
const setup=app.slice(app.indexOf('const guides=defaultGuides()'),app.indexOf('function guideControls()'))
const create=new Function('construction','defaultGuides','modelOpacity','model',`
let tab='Asaro',subject='Asaro Head',planeSubject=subject,ready=subject,dirty=false
const r={shadowMap:{}},planeEdges={visible:true},showEdges=true
${setup}
return {guides,planeEdges,refresh(name){tab=name;syncGuides();return guideLayer}}
`)
for(const name of ['Simplified','Detailed','Skeleton']){
 const g=await importedHead(T,name)
 g.userData.skull=name==='Skeleton'
 const mat=new T.MeshStandardMaterial(),head=new T.Mesh(g,mat)
 const {guides,refresh,planeEdges}=create(construction,defaultGuides,modelOpacity,head)
 assert.equal(refresh('Asaro'),null)
 guides.enabled=true
 const layer=refresh('Asaro'),group=head.children[0]
 assert.equal(group.parent,head)
 assert.equal(guides.stage,1)
 const camera=new T.PerspectiveCamera(31,1,.01,10)
 const skull=name==='Skeleton'
 const center=new T.Vector3(0,skull?.037:.132,skull?-.008:-.009)
 const radius=skull?.189:.156
 for(let stage=1;stage<=stages.length;stage++){
  guides.stage=stage
  assert.equal(refresh('Asaro'),layer)
  const active=group.children.filter(x=>x.visible)
  assert.equal(active.length,[1,5,15,21,25,33][stage-1])
  for(const cam of [camera,new T.OrthographicCamera(-1,1,1,-1,.01,10)]){
   for(const [yaw,pitch] of [[0,0],[.30,0],[-.30,0],[.6,0],[-.6,0],[1.57,0],[-1.57,0],[.72,.9],[-.75,-1],[3.14,.4]]){
    head.rotation.set(pitch,yaw,0)
    cam.position.set(0,0,1.2);cam.lookAt(0,0,0)
    layer.render(()=>{
     assert(head.material.visible&&planeEdges.visible)
     assert.equal(head.material.opacity,.65)
     if(stage>=2)assert(active.every(x=>x.visible),"Both side rings must stay visible")
     const ring=active[0].geometry.attributes.position
     if(!yaw&&!pitch){
      const xs=Array.from({length:ring.count},(_,i)=>ring.getX(i))
      assert(Math.min(...xs)<-.95*radius&&Math.max(...xs)>.95*radius)
     }
     const eye=head.worldToLocal(cam.position.clone())
     for(let i=0;i<ring.count;i+=2){
      const v=new T.Vector3().fromBufferAttribute(ring,i)
       .lerp(new T.Vector3().fromBufferAttribute(ring,i+1),.5)
      const ray=cam.isPerspectiveCamera?eye.clone().sub(v):new T.Vector3(0,0,1).applyQuaternion(head.quaternion.clone().invert())
      const radial=v.sub(center)
      assert(Math.abs(radial.length()-radius)<1e-6)
      assert(Math.abs(radial.dot(ray))<1e-6)
     }
    },cam)
   }
  }
  for(const x of active){
   assert(x.geometry.attributes.position.array.every(Number.isFinite))
   assert(x.geometry.index.array.every(i=>i<x.geometry.attributes.position.count))
  }
 }
 head.rotation.set(.68,1.2,-.45);head.position.y=.36;head.updateMatrixWorld(true)
 assert(group.children.every(x=>x.matrixWorld.equals(head.matrixWorld)))
 for(const opacity of [0,40,100])for(const stage of [6,1,2,1]){
  guides.stage=stage
  mat.needsUpdate=opacity===40
  guides.model=opacity;guides.xray=false;guides.color='#0099ff'
  refresh('Asaro')
  layer.render(()=>{
   assert.equal(head.material.visible,opacity>0)
   assert.equal(head.material.opacity,opacity/100)
   assert.equal(planeEdges.visible,opacity>0)
   assert.equal(group.children[1].material.visible,false)
   assert.equal(group.children[1].material.color.getHexString(),'0099ff')
  },camera)
  assert.equal(head.material,mat);assert.equal(mat.opacity,1)
 }
 for(const tab of ['Expression','Pose','Lights','Studio','Anatomy','Perspective']){
  refresh('Asaro');assert.equal(head.children.length,1)
  assert.equal(refresh(tab),null);assert.equal(head.children.length,0)
 }
 console.log(name,stages.length,'stages passed')
}
