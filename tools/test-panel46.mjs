import assert from 'node:assert/strict'
import fs from 'node:fs'
import {guideLines} from '../dist/experimental.js'
import * as T from '../dist/three.js'
const c=new T.PerspectiveCamera(31,1.5,.005,80)
c.position.set(0,.6,3.5);c.lookAt(0,.5,0);c.updateMatrixWorld()
for(let count=2;count<=32;count++)assert.equal(guideLines(c,1200,800,25,count).length,2*count+1)
const source=fs.readFileSync('app.js','utf8')
const block=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)))
const run=new Function('tab','subject',`
const rotation={reset(){}},b={setAttribute(){}},$=()=>b,ready=subject,poseEditBlocked=()=>false,figure=()=>true,planeSubject='Asaro Head',studyHead=()=>[planeSubject,'Expression'].includes(subject)
let mode,clay,skin,bg,bounce,rough,metal,exposure,showEdges,action='',frame='',lens='',wardrobe
const headPose={Turn:20},faceState={name:'Joy'},lab={reset(){action='clear';return true}},shade=()=>{},ui=()=>{},moveExpression=()=>{},orientHead=()=>{},selectLens=n=>lens=n,view=n=>frame=n,apply=()=>action='pose'
const clothing={},pants={},defaultTop={},defaultBottom={},clearCloth=()=>{},updateCloth=()=>action='cloth'
${block('function resetHeader','let url,file')}
resetHeader();b.onclick()
return {action,frame,lens,mode,headPose,faceState,hidden:b.hidden}
`)
assert.equal(run('Pose','Female').action,'pose')
assert.equal(run('Asaro','Asaro Head').headPose.Turn,0)
assert.equal(run('Expression','Expression').faceState.name,'Neutral')
assert.equal(run('Studio','Female').frame,'Full')
assert.equal(run('Studio','Female').lens,'Standard')
assert.equal(run('Perspective','Male').action,'clear')
assert.equal(run('Lights','Female').hidden,true)
assert.equal(run('Cloth','Male').action,'cloth')
const menu=new Function(`let on;const document={body:{classList:{toggle:(k,v)=>on=v}}},viewPicker={},cameraButton={setAttribute(){}}
${block('function cameraMenu','let lastFigure')}
return v=>{cameraMenu(v);return on}`)()
assert(menu(true));assert(!menu(false))
assert(!source.includes('Pose from photo'))
console.log('Panel and line counts passed')
