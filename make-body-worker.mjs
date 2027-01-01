// Reuse the same pose math in the dedicated worker. Run after rig changes.
import {readFileSync,writeFileSync} from 'node:fs'
const app=readFileSync('dist/app.js','utf8')
function block(start,end){
 const a=app.indexOf(start),b=app.indexOf(end,a)
 if(a<0||b<0)throw Error('Missing rig section '+start)
 return app.slice(a,b)
}
const rig=[
 block('const clamp=', '\n'),
 block('function geometryForRows','function decodeStock'),
 block('function canonicalStudyGeometry','// Kept solely'),
 block('const V=T.Vector3','const names=()=>hand()'),
 block('function shiftTrunk','function trunkControls'),
 block('function thighWeight','const canRefineBody=')
].join('\n')
writeFileSync('dist/body-rig.js',`// Generated from app.js by make-body-worker.mjs
import * as T from './three.js'
import {bodyBuffers} from './progressive.js?v=2'
import {anatomyPose,sculptSurface} from './anatomy-detail.js?v=1'
import {sampleMedialGlide,medialGlideAxis} from './medial-contact.js?v=1'
const rad=Math.PI/180,human=()=>true,part=()=>false,lite=null,stockIds=null
let subject,angles,base
${rig}
export async function loadBody(key){
 subject=key
 const [b,a,l]=await bodyBuffers(key.toLowerCase())
 const {rows,g,n}=canonicalStudyGeometry(b)
 return {rows,g,arm:decodeArm(a,0,a.byteLength,n),legs:decodeLegs(l,0,l.byteLength,n)}
}
export function poseBody(source,next,shape){
 angles=next
 const g=source.g,p=g.attributes.position
 writePoseVertices(p.array,null,angles.matched?null:anatomyPose(subject,angles),source)
 easeShoulders(g,p.array,source.rows)
 if(shape){shape(p.array,source.rows);easeShoulders(g,p.array,source.rows)}
 if(!p.array.every(Number.isFinite))throw Error('Invalid posed body')
 g.computeVertexNormals()
 return {positions:p.array.slice(),normals:g.attributes.normal.array.slice()}
}
`)
