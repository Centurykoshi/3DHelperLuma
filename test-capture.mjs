// Exercise the production capture controller without requiring a browser/GPU.
// WebGL and system clipboard behavior still require a real browser test.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const app=fs.readFileSync('dist/app.js','utf8')
const source=app.slice(app.indexOf('let url,file,capturing=false'),app.indexOf("$('#share').onclick"))
function harness(){
 const nodes=new Map(),$=id=>{
  if(!nodes.has(id))nodes.set(id,{dataset:{},setAttribute(){},showModal(){this.open=true}})
  return nodes.get(id)
 }
 let ratio=1.25,draws=[],written,denied=false,renderError=false
 const canvas={clientWidth:1200,clientHeight:800,width:1500,height:1000}
 const r={getPixelRatio:()=>ratio,setPixelRatio:p=>{ratio=p;canvas.width=Math.floor(canvas.clientWidth*p);canvas.height=Math.floor(canvas.clientHeight*p)},capabilities:{maxTextureSize:8192},getContext:()=>({MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:p=>p===1?[8192,8192]:8192})}
 class Snapshot{
  getContext(){return {drawImage:(image,...args)=>draws.push([image.width,image.height,...args])}}
  toBlob(cb){cb(new Blob([JSON.stringify([this.width,this.height])],{type:'image/png'}))}
 }
 class ClipboardItem{constructor(data){this.data=data}}
 const navigator={clipboard:{write:async items=>{
  if(denied)throw Error('Denied')
  written=JSON.parse(await (await items[0].data['image/png']).text())
 }}}
 const document={createElement:()=>new Snapshot()}
 const URL={createObjectURL:()=>'<blob>',revokeObjectURL(){}}
 const setup=new Function('$','r','canvas','document','navigator','ClipboardItem','URL','draws','render',`
 let ready='Asaro Head',subject=ready,model={},request=1,studioReady,full={userData:{}},tab='Asaro',surfaceLost=false,independent=null,dirty=false
 const syncStudio=()=>{},refineMesh=()=>{},canRefineBody=()=>false,pose=()=>{},renderStudio=render,msg={},
 shell={classList:{contains:()=>false}},setTimeout=()=>0,clearTimeout=()=>{}
 ${source}
 return {copy:()=>copyButton.onclick(),save:()=>saveButton.onclick(),capture:capturePNG,
 setPreview:()=>full.userData.preview=true,setPeer:p=>independent=p,status:()=>msg.textContent,copyButton,saveButton}
 ` )($,r,canvas,document,navigator,ClipboardItem,URL,draws,()=>{if(renderError)throw Error('Render failed')})
 return {...setup,$,draws,ratio:()=>ratio,written:()=>written,deny:()=>denied=true,failRender:()=>renderError=true}
}
const h=harness()
await h.copy()
assert.deepEqual(h.written(),[2400,1600])
assert.equal(h.ratio(),1.25)
assert.equal(h.copyButton.title,'Copied PNG')
assert.equal(h.copyButton.disabled,false)
assert.equal(h.$('#export').open,undefined)
assert.equal(h.status(),'Image copied to clipboard.')
await h.save()
assert(h.$('#export').open)
assert.equal(h.$('#dl').download,'Luma-Asaro Head.png')
h.deny();await h.copy()
assert(h.$('#export-feedback').textContent.includes('Download'))
assert.equal(h.copyButton.disabled,false)
const fail=harness();fail.failRender()
await fail.copy()
assert.equal(fail.ratio(),1.25)
assert.equal(fail.status(),'Render failed')
assert.equal(fail.copyButton.disabled,false)
const peer=harness()
peer.setPeer({style:{visibility:'visible'},workspace:{capture:async(maxSide,requireDetail)=>{assert.equal(maxSide,2048);assert(requireDetail);return {width:2000,height:1333}}}})
assert.deepEqual(JSON.parse(await (await peer.capture()).text()),[4096,1365])
const preview=harness();preview.setPreview()
await assert.rejects(preview.capture(),/Full detail/)
assert.deepEqual(JSON.parse(await (await preview.capture(false)).text()),[2400,1600])
console.log('PASS: high-resolution copy, download, permission fallback, comparison, preview fallback and renderer restoration')
