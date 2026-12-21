import assert from 'node:assert/strict'
import * as T from '../dist/three.js'
import fs from 'node:fs'
const s=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8')
const block=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)))
const run=new Function('T','assert',`
const scene=new T.Scene(),r={shadowMap:{}},floor={material:{}},human=()=>false,figure=human,shade=()=>{},planeSubject='Asaro Head',subject=planeSubject,rad=Math.PI/180
let bg,lights,selected,lab
${block('function light(type','// The backdrop contributes')}
for(const p of ['Studio','Dusk','Neon',...Object.keys(extraLighting)]){
 preset(p)
 assert.equal(sources.filter(l=>l.castShadow).length,1)
 sources.forEach(l=>assert(Number.isFinite(l.intensity)))
}
preset('Studio')
assert.equal(sources[0].shadow.camera.right,.39)
const destination=new T.Vector3(1,.6,-.7)
lab={extent:()=>2,target:id=>id==='chair'?destination:null}
lights[1].focus='chair'
setLightType(lights[1],'Spot')
assert(sources[1].target.position.equals(destination))
assert.equal(sources[0].shadow.camera.right,2)
setLightType(lights[1],'Point')
assert(Math.abs(sources[1].position.distanceTo(destination)-1.5)<1e-6)
setLightType(lights[1],'Sun')
assert.equal(lights[1].focus,undefined)
preset('Studio')
lights[0].on=false;relight()
assert(sources[1].castShadow&&!sources[0].castShadow)
lights.forEach(l=>l.on=false);relight()
assert(!sources.some(l=>l.castShadow))
`)
run(T,assert)
let calls=0
const preview=new Function('fetch',block('const previews=new Map','async function load()')+';return previewBytes')(async()=>{
 calls++
 if(calls===1)throw Error('offline')
 return new Response(new Uint32Array([1,0,0,0,0]))
})
await assert.rejects(preview('female'))
await Promise.all([preview('female'),preview('female')])
assert.equal(calls,2)
let reads=0
const atlas=new Function('readAtlasData',block('let recentAtlas','async function readAtlasData')+';return figureStudy')(async figure=>{reads++;return figure})
await Promise.all([atlas('female'),atlas('female')])
assert.equal(reads,1)
assert.equal(await atlas('male'),'male')
assert.equal(reads,2)
console.log('Lighting, preview retry and atlas reuse passed')
