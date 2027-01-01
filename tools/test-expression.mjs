import * as T from '../dist/three.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {decodeFace,decodeClay,faceState,presets} from '../dist/expression.js'
const html=fs.readFileSync('dist/index.html','utf8')
const tabs=Array.from(html.matchAll(/data-tool="([^"]+)"/g),m=>m[1])
assert.equal(tabs[tabs.indexOf('Asaro')+1],'Expression')
const s=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8')
const test=new Function('T','model','edges',`
const subject='Expression',ready=subject,r={shadowMap:{}},rad=Math.PI/180,angles={},ctrl={target:new T.Vector3(),update(){cam.lookAt(this.target);cam.updateMatrixWorld()}},spanFor=d=>d*2*Math.tan(31*rad/2),distanceFor=h=>h/2/Math.tan(31*rad/2),lensScale=()=>1,human=()=>false,figure=human,overlay=()=>{},renderCameraMenu=()=>{}
const defaultGuides=()=>({}),imported=()=>false
let frame='Full',lens='Standard',dirty,stageAspect,cam
${s.slice(s.indexOf('const planeSubject='),s.indexOf('function renderCameraMenu()'))}
planeEdges=edges;showEdges=true
for(stageAspect of [.52,1,1.8]){
 cam=new T.PerspectiveCamera(31,stageAspect,.01,40)
 for(const f of Object.keys(planeViews))for(const turn of [0,45,90,180]){
 model.position.set(0,model.geometry.userData.style==='Clay'?.355:.39,0);model.rotation.set(0,turn*rad,turn/4*rad,'YXZ');model.updateMatrixWorld();view(f)
 for(let i=0;i<model.geometry.attributes.position.count;i++){
 const p=new T.Vector3().fromBufferAttribute(model.geometry.attributes.position,i).applyMatrix4(model.matrixWorld).project(cam)
 if(!(Math.max(Math.abs(p.x),Math.abs(p.y))<=1))throw Error(f+' clipped')
 }
 }
}
`)
assert.equal(faceState.style,'Clay')
for(const style of ['Clay','Human'])for(const sex of ['female','male']){
 const raw=fs.readFileSync('dist/'+(style==='Clay'?'clay-':'expression-')+sex+'.bin')
 const g=(style==='Clay'?decodeClay:decodeFace)(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),sex==='male'?'Male':'Female')
 g.userData.style=style
 const p=g.attributes.position,hash=()=>createHash('sha256').update(p.array).digest('hex')
 const neutral=hash(),seen=new Set()
 assert(g.index.array.every(i=>i<p.count))
 for(const name of Object.keys(presets)){
  g.userData.applyFace({...faceState,style,name})
  assert(p.array.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite))
  assert(!seen.has(hash()),name);seen.add(hash())
  g.userData.applyFace({...faceState,style,name,strength:200})
  assert(p.array.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite))
  g.userData.applyFace({...faceState,style,name,strength:0})
  assert.equal(hash(),neutral)
 }
 test(T,new T.Mesh(g),null)
 g.computeBoundingBox()
 console.log(style,sex,seen.size,'distinct poses, neutral reset passed',p.count,g.boundingBox)
}
