import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as T from '../dist/three.js'
import {importedHead} from '../dist/asaro.js'

global.fetch=async path=>new Response(fs.readFileSync(new URL('../dist/'+path.split('?')[0],import.meta.url)))
const s=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8')
const test=new Function('T','model','edges',`
const subject='Asaro Head',ready=subject,r={shadowMap:{}},rad=Math.PI/180,angles={},ctrl={target:new T.Vector3(),update(){cam.lookAt(this.target);cam.updateMatrixWorld()}},spanFor=d=>d*2*Math.tan(31*rad/2),distanceFor=h=>h/2/Math.tan(31*rad/2),lensScale=()=>1,human=()=>false,figure=human,overlay=()=>{},renderCameraMenu=()=>{}
const defaultGuides=()=>({}),imported=()=>false
let frame='Full',lens='Standard',dirty,stageAspect,cam
${s.slice(s.indexOf('const planeSubject='),s.indexOf('function renderCameraMenu()'))}
planeEdges=edges;showEdges=true
for(stageAspect of [.52,1,1.8]){
 cam=new T.PerspectiveCamera(31,stageAspect,.01,40)
 for(const f of Object.keys(planeViews))for(const turn of [0,45,90,180]){
 headPose.Turn=turn;headPose.Tilt=turn/4;orientHead();view(f)
 for(let i=0;i<model.geometry.attributes.position.count;i++){
 const p=new T.Vector3().fromBufferAttribute(model.geometry.attributes.position,i).applyMatrix4(model.matrixWorld).project(cam)
 if(!(Math.max(Math.abs(p.x),Math.abs(p.y))<=1))throw Error(f+' clipped')
 }
 }
}
`)
for(const mode of ['Simplified','Detailed']){
 const g=await importedHead(T,mode)
 const pos=g.attributes.position, idx=g.index.array
 assert.equal(g.userData.sourceVertexCount,mode==="Detailed"?44862:44066)
 assert(pos.count>=g.userData.sourceVertexCount)
 assert.equal(idx.length,3*(mode==="Detailed"?89748:85000))
 assert(g.userData.planeNormals)
 if(mode==="Detailed")for(let i=0;i<idx.length;i+=6)for(let j=0;j<3;j++){
  const a=idx[i+j],b=idx[i+5-j]
  assert(pos.getX(a)===-pos.getX(b)&&pos.getY(a)===pos.getY(b)&&pos.getZ(a)===pos.getZ(b))
 }
 const e=new T.LineSegments(new T.EdgesGeometry(g,13))
 assert(g.attributes.normal.array.every(Number.isFinite))
 test(T,new T.Mesh(g),e)
 assert(e.visible)
 console.log(mode,g.attributes.position.count,e.geometry.attributes.position.count,'72 camera checks passed')
}

