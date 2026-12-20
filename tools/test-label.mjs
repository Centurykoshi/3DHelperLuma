import * as T from '../dist/three.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const s=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8')
const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshStandardMaterial({color:0xff0000}))
const cam=new T.PerspectiveCamera(45,1,.01,20)
cam.position.z=3;cam.updateMatrixWorld()
new T.Scene().add(mesh)
mesh.userData.id=1
const label={style:{},offsetWidth:125,offsetHeight:30},line={style:{}}
const run=new Function('T','mesh','cam','label','line','assert',`
let dirty,study={volume:{items:[mesh]}},muscleInfo={1:{name:'Left deltoid'}},panel={querySelectorAll:()=>[]},canvas={clientWidth:600,clientHeight:600}
const $=k=>k==='#leader'?line:label,studyFrameCurrent=()=>true
${s.slice(s.indexOf('function studyLabel'),s.indexOf('function focusStudy'))}
const hit=new T.Raycaster(new T.Vector3(.1,.15,3),new T.Vector3(0,0,-1)).intersectObject(mesh)[0]
selectMuscle(1,hit);positionLabel()
assert.equal(label.textContent,'Left deltoid')
assert(!line.hidden&&mesh.material.color.getHex()===0x33efe4)
const x=parseFloat(line.style.left)
mesh.geometry.translate(.1,0,0);positionLabel()
assert(parseFloat(line.style.left)>x)
selectMuscle(0);assert(line.hidden&&label.hidden&&mesh.material.color.getHex()===0xff0000)
selectMuscle(1);positionLabel();assert(!label.hidden)
`)
run(T,mesh,cam,label,line,assert)
