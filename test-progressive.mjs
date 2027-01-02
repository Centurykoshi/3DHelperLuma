// Run with Node 22+ from the repository root. No WebGL or network required.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {asset,bodyBuffers,preferPreview,packed} from './dist/progressive.js'
import {faceState,loadFace,presets} from './dist/expression.js'
import {importedHead} from './dist/asaro.js'
import * as T from './dist/three.js'

const requests=[]
const read=file=>readFileSync('dist/'+file)
globalThis.fetch=async(path,options)=>{
 requests.push(path)
 options?.signal?.throwIfAborted()
 const local=path.split('?')[0]
 return local.includes('missing')?new Response(null,{status:404}):new Response(read(local))
}
let mobile=false
globalThis.matchMedia=()=>({matches:mobile})
Object.defineProperty(navigator,'connection',{value:{downlink:10,effectiveType:'4g'}})
assert.equal(preferPreview(),false)
mobile=true
assert(preferPreview())
mobile=false
navigator.connection.downlink=1.5
assert(preferPreview())
navigator.connection.downlink=10
navigator.connection.saveData=true
assert(preferPreview())
assert(Buffer.from(await asset('missing','./studio.hdr')).equals(read('studio.hdr')))
const abort=new AbortController()
abort.abort()
const before=requests.length
await assert.rejects(asset('skull','./skull.bin',abort.signal),{name:'AbortError'})
assert.equal(requests.length,before+1,'aborted requests must not launch an original download')
const exact=async(name,original)=>{
 const raw=await packed(name)
 assert(Buffer.from(raw).equals(read(original)),name+' changed on unpack')
}
const finite=g=>{
 const p=g.attributes.position
 assert(p.array.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite))
 assert(g.index.array.every(i=>i<p.count)&&g.index.count%3===0)
}
for(const sex of ['female','male']){
 const parts=await bodyBuffers(sex)
 for(const [i,ext] of ['body','arm','legs'].entries())assert(Buffer.from(parts[i]).equals(read(sex+'.'+ext)))
 const preview=await packed(sex+'-lite'),[magic,n,ni,a,l]=new Uint32Array(preview,0,5)
 assert.equal(magic,0x3154534c)
 assert(n<10000&&ni%3===0&&preview.byteLength===20+24*n+4*ni+a+l)
 const ids=new Uint32Array(preview,20+20*n,n),rows=new Float32Array(preview,20,n*5)
 const source=new Float32Array(parts[0],4,169362*5)
 ids.forEach((i,j)=>{for(let k=0;k<5;k++)assert.equal(rows[5*j+k],source[5*i+k])})
 assert(new Uint32Array(preview,20+24*n,ni).every(i=>i<n))
 assert(read('progressive/'+sex+'-lite.mesh').length<400000)
 for(const name of ['clay-'+sex,'expression-'+sex])await exact(name,name+'.bin')
 const key=sex==='male'?'Male':'Female'
 const light=await loadFace(key,'Clay',{preview:true})
 assert(light.userData.preview)
 for(const name of Object.keys(presets)){
  light.userData.applyFace({...faceState,name,strength:200})
  finite(light)
 }
 const full=await loadFace(key)
 assert(!full.userData.preview&&full.attributes.position.count>8*light.attributes.position.count)
 finite(full)
 assert(!(await loadFace(key,'Clay',{preview:true})).userData.preview,'do not downgrade a cached head')
 console.log(sex,n,'rigged vertices,',Object.keys(presets).length,'expression presets')
}
for(const [mode,name] of [['Simplified','asaro-original'],['Detailed','asaro-idonkorch'],['Skeleton','skull']]){
 await exact(name,name+'.bin')
 const low=await importedHead(T,mode,{preview:true}),full=await importedHead(T,mode)
 assert(low.userData.preview&&!full.userData.preview)
 assert(low.attributes.position.count<full.attributes.position.count/4)
 finite(low);finite(full)
 if(mode==='Skeleton'){
  // The visible rims and septum must retain their position and shading.
  function nose(g){
   const {position:p,color:c}=g.attributes
   assert(c.normalized&&c.count===p.count)
   const points=new Set()
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(Math.abs(x)<.028&&y<-.027&&y>-.100&&z>.131){
     assert(c.getX(i)===c.getY(i)&&c.getY(i)===c.getZ(i))
     points.add([x,y,z,c.getX(i)].join(','))
    }
   }
   return points
  }
  const protectedPoints=nose(full)
  assert(protectedPoints.size>1000)
  assert.deepEqual(nose(low),protectedPoints)
  assert(read('progressive/skull-lite.mesh').length<125000)
  assert(!(await importedHead(T,mode,{preview:true})).userData.preview)
 }else{
  assert(low.attributes.color.normalized&&full.attributes.color.normalized)
  assert(low.userData.planeNormals&&full.userData.planeNormals)
  assert(full.attributes.position.count>=full.userData.sourceVertexCount)
 }
}
await exact('studio','studio.hdr')
await exact('foot','Foot.bin')
const foot=await packed('foot-lite'),n=new Uint32Array(foot,0,1)[0]
assert(new Uint32Array(foot,4+32*n,n).every(i=>i<95234))
assert(new Uint32Array(foot,4+36*n).every(i=>i<n))

const files=readdirSync('cloth-lab-source/src/previews').filter(f=>f.endsWith('.mesh'))
assert(files.includes('skirt.mesh')&&files.includes('shirt.mesh')&&files.includes('maxi-profile-v3.mesh'))
for(const file of files){
 const raw=readFileSync('cloth-lab-source/src/previews/'+file)
 const data=gunzipSync(raw)
 let offset=0
 for(let i=0;i<2;i++){
  const n=data.readUInt16LE(offset),count=data.readUInt16LE(offset+2)
  assert(n>0&&count>0&&count%3===0)
  offset+=4+6*n
  for(let j=0;j<count;j++,offset+=2)assert(data.readUInt16LE(offset)<n)
 }
 assert.equal(offset,data.byteLength)
 assert(raw.length<64000)
}
console.log('PASS lossless detail, mobile selection, cancellation, fallback, eyes, heads, foot and',files.length,'cloth previews')

