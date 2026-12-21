import * as T from '../dist/three.js'
import {catalog} from '../dist/object-list.js'
import {objectGeometry,guideLines,createLab} from '../dist/experimental.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const bytes=Uint8Array.from(fs.readFileSync('objects.bin')).buffer
const vehicles=Uint8Array.from(fs.readFileSync('vehicles.bin')).buffer
const items=Object.values(catalog).flat()
assert.equal(items.length,265)
for(const e of items){
 const g=objectGeometry(e[4]?vehicles:bytes,e)
 if(e[4]){
  const t=g.attributes.trim
  assert(t.count===g.attributes.position.count)
  assert(t.array.some((x,i)=>i%4===3&&x===255)&&t.array.some((x,i)=>i%4===3&&x===0))
 }
 assert(Math.abs(g.boundingBox.min.y)<1e-6&&g.boundingBox.max.y>0,e[0])
 assert(g.index.array.every(i=>i<g.attributes.position.count))
 assert(g.index.count%3===0)
 g.computeBoundingSphere()
 assert(Number.isFinite(g.boundingSphere.radius))
}
const cam=new T.PerspectiveCamera(31,1.6,.005,80)
cam.position.set(0,.545,2.4);cam.lookAt(0,.5,0);cam.updateMatrixWorld()
for(let count=2;count<=32;count++){
 const rows=guideLines(cam,1280,800,0,count).filter(l=>l.row)
 assert.equal(rows.length,count)
 const eye=(1-cam.position.clone().add(new T.Vector3(0,0,-1)).project(cam).y)*400
 for(const side of [-1,1]){
  const gaps=rows.map(({p,q})=>{
   assert.equal(Math.abs(q[0]-p[0]),1280)
   return (p[1]-eye)*side
  }).filter(x=>x>0)
  assert(gaps.length)
  for(let i=2;i<gaps.length;i++){
   assert(gaps[i-1]-gaps[i]<gaps[i-2]-gaps[i-1])
   assert(Math.abs(1/gaps[i]-2/gaps[i-1]+1/gaps[i-2])<1e-8)
  }
 }
}
const noop=()=>{},ctx=new Proxy({},{get:(o,k)=>o[k]||noop})
const node=()=>({children:[],append(n){this.children.push(n)},getContext:()=>ctx,setAttribute:noop,classList:{toggle:noop}})
global.document={createElement:node};global.fetch=async()=>new Response(bytes)
const scene=new T.Scene(),floor=new T.Mesh(),model=new T.Mesh(),sphere=new T.Mesh(),panel=node()
const canvas={width:900,height:600,clientWidth:900,clientHeight:600}
const r={shadowMap:{},render(s,c){assert(c.projectionMatrix.elements.every(Number.isFinite))}}
const environment=new T.Texture()
const lab=createLab({scene,environment:()=>environment,canvas,dirty:noop,ui(){panel.children=[];lab.panel(panel)},read:()=>({cam,ctrl:{target:new T.Vector3()},canvas,scene,r,sphere,floor,model,human:false})})
lab.panel(panel)
const nodes=n=>[n,...n.children.flatMap(nodes)]
const click=async t=>{await nodes(panel).find(n=>n.textContent===t).onclick();lab.render()}
await click('Add object')
const swatch=name=>nodes(panel).find(n=>n.title===name).onclick()
swatch('Oak')
await click('Duplicate')
const group=scene.children[0]
assert.equal(group.children.length,6)
const [firstMat,otherMat]=group.children.filter(o=>o.material.isMeshStandardMaterial).map(o=>o.material)
assert.equal(firstMat.color.getHex(),0xce9861)
assert.equal(otherMat.color.getHex(),0xce9861)
swatch('Steel')
assert.equal(otherMat.metalness,.96)
assert.equal(firstMat.metalness,0)
const custom=nodes(panel).find(n=>n.type==='color')
custom.value='#ffeeaa';custom.oninput()
assert.equal(otherMat.color.getHex(),0xffeeaa)
assert.equal(firstMat.color.getHex(),0xce9861)
const slider=nodes(panel).filter(n=>n.type==='range').at(-1)
slider.value=82;slider.oninput()
assert.equal(otherMat.roughness,.82)
assert.equal(firstMat.roughness,.54)
const [metallic,roughness]=nodes(panel).filter(n=>n.type==='range').slice(-2)
for(const m of [0,25,50,100])for(const r of [0,25,50,100]){
 metallic.value=m;metallic.oninput()
 roughness.value=r;roughness.oninput()
 lab.render()
 assert.equal(otherMat.roughness,r/100)
 assert.equal(otherMat.metalness,m/100)
 assert.equal(otherMat.envMap,environment)
 assert.equal(otherMat.envMapIntensity,1.05)
 assert.equal(firstMat.roughness,.54)
 assert.equal(firstMat.metalness,0)
}
console.log('16 material combinations passed')
const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}}
firstMat.onBeforeCompile(shader)
assert.equal(shader.uniforms.grainStrength.value,1)
assert(shader.fragmentShader.includes('woodRing'))
assert(shader.fragmentShader.includes('textureCubeUV( envMap, reflectVec, roughness )'))
assert(!shader.fragmentShader.includes('return PI * envMapColor.rgb * envMapIntensity;'))
assert(shader.vertexShader.includes('grainPos=position'))
const source=fs.readFileSync('app.js','utf8')
const render=new Function('lab','tab','const lightRoom=()=>{},lights=[];'+source.slice(source.indexOf('function renderStudio()'),source.indexOf('function labPanel()'))+';renderStudio()')
const views=[]
r.render=(s,c)=>{
 assert(group.visible)
 const prop=group.children.find(m=>m.geometry?.isBufferGeometry&&m.material.isMeshStandardMaterial)
 assert(prop?.castShadow&&prop.receiveShadow)
 views.push(c.matrixWorld.clone())
}
for(const tab of ['Perspective','Lights','Studio','Pose','Cloth'])render(lab,tab)
assert(views[0].equals(views[1])&&views[1].equals(views[2]))
const first=lab.targets()[0].id
assert(lab.extent(new T.Vector3())>=lab.target(first).length())
r.render=noop
await click('Remove');await click('Remove');assert.equal(group.children.length,4)
console.log('265 meshes, 31 depth tests and object insertion, duplication and removal passed')
global.fetch=async url=>{assert(url.includes('vehicles.bin'));return new Response(vehicles)}
await click('Cars · '+catalog.Cars.length)
await click('Sedan');await click('Add object')
const car=group.children.find(o=>o.geometry?.attributes.trim)
assert(car.material.envMap===environment)
const carShader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}}
car.material.onBeforeCompile(carShader)
assert(carShader.fragmentShader.includes('metalnessFactor*=carTrim.a'))
assert(carShader.vertexShader.includes('carTrim=trim'))
await click('Duplicate')
assert.equal(group.children.filter(o=>o.geometry?.attributes.trim).length,2)
console.log('Vehicle insertion, trim, lighting and duplication passed')
