import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from '../dist/three.js'
import {studioReflection,lightRoom} from '../dist/reflection.js'
import {RGBELoader} from '../dist/RGBELoader.js'
import {catalog} from '../dist/object-list.js'
const src=fs.readFileSync('app.js','utf8')
const block=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))
const hdr=new RGBELoader().parse(Uint8Array.from(fs.readFileSync('studio.hdr')).buffer)
assert.equal(hdr.width,1024)
const test=new Function('T','studioReflection','assert','fetch',`
let subject,ready,request=0,model,full,lite,subset,customModel,digits,base,dirty,cache={},planeEdges
const studyHead=()=>false,figure=()=>human(),human=()=>['Female','Male'].includes(subject),part=()=>['Hand','Foot'].includes(subject),imported=()=>false
const planeSubject='Asaro Head',noop=()=>{},previewBytes=async()=>new ArrayBuffer(4),loadLegs=noop,liftData=noop,clearCloth=noop,pose=noop,view=noop,ui=noop,frame='Full',msg={},scene=new T.Scene()
const rotation={attach:m=>scene.add(m)},mat=new T.MeshStandardMaterial(),hemi=new T.HemisphereLight(),sphere={material:{uniforms:{col:{value:new T.Color()}}}},fabric=new T.MeshStandardMaterial(),textile={visible:true},lowerMaterial=textile,study=false
let metal=0,rough=65,bg='#736864',bounce=55,clay='#e6d5bc',mode='Clay',suit='#28333e',exposure=110,lightingPreset='Studio',extraLighting={},r={},$=()=>({})
${block('const reflectedFill=','function syncStudio')}
const syncStudio=noop,relight=()=>shade()
${block('function shade()','function resetMatchLens')}
${block('async function load()','const clamp=')}
return async function(name){
 subject=name;await load()
 assert.equal(ready,subject);assert(model.geometry.attributes.position.count>0)
 for(metal of [0,25,50,100])for(rough of [0,25,50,100]){
  shade()
  assert.equal(model.material,mat)
  assert.equal(mat.metalness,metal/100)
  assert.equal(mat.roughness,rough/100)
  assert.equal(mat.envMapIntensity,1.05)
 }
 const shader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader}
 mat.onBeforeCompile(shader)
 assert(shader.fragmentShader.includes('envMapIntensity*roomLight'))
 assert(shader.fragmentShader.includes('multiScattering * cosineWeightedIrradiance'))
 assert(shader.fragmentShader.includes('0.12 * diffuse'))
}`)(T,studioReflection,assert,async p=>new Response(fs.readFileSync(p)))
for(const name of ['Female','Male','Hand','Foot','Sphere','Cube','Ring','Cylinder'])await test(name)
const light={color:'#ff0000',on:true,power:40}
const dim=lightRoom([light]).clone()
light.power=300
const bright=lightRoom([light]).clone()
assert(bright.r>dim.r&&bright.g===0)
light.on=false;assert.equal(lightRoom([light]).r,0)
assert.equal(catalog.Trees.length,39)
console.log('128 material settings, 8 subjects, lighting response, shader composition and tree count passed')
