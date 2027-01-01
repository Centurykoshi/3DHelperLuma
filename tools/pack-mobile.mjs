// Run from the repo root after npm ci in cloth-lab-source. Offline only.
// Simplification selects existing vertices: skin weights, anatomical IDs,
// pose corrections and expression displacements keep their original values.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {MeshoptSimplifier} from '../cloth-lab-source/node_modules/meshoptimizer/meshopt_simplifier.js'
import {RGBELoader} from '../dist/RGBELoader.js'
import {FloatType} from '../dist/three.js'
await MeshoptSimplifier.ready
const out='dist/progressive/'
mkdirSync(out,{recursive:true})
const read=file=>readFileSync('dist/'+file)
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)
const u32=(...items)=>bytes(Uint32Array.from(items))
function pack(name,...parts){
 const compressed=gzipSync(Buffer.concat(parts.map(bytes)),{level:9})
 writeFileSync(out+name+'.mesh',compressed)
 console.log(name,compressed.length)
}
function reader(b){
 const data=b.buffer.slice(b.byteOffset,b.byteOffset+b.length)
 let p=0
 return (T,n=1)=>{const a=new T(data,p,n);p+=a.byteLength;return a}
}
function reduce(tri,xyz,stride,faces,occlusion){
 const input=Uint32Array.from(tri),positions=Float32Array.from(xyz)
 let ix
 if(occlusion){
  // Keep the rims and septum of the skull intact during the detail swap.
  const locks=Uint8Array.from(occlusion,(_,i)=>{
   const j=i*3
   return Math.abs(xyz[j])<.029*140000&&xyz[j+1]<-.026*140000&&xyz[j+1]>-.101*140000&&xyz[j+2]>.13*140000
  })
  const ao=Float32Array.from(occlusion,v=>v/255)
  ix=MeshoptSimplifier.simplifyWithAttributes(input,positions,stride,ao,1,[.004],locks,3*faces,.02,['Permissive'])[0]
 }else ix=MeshoptSimplifier.simplify(input,positions,stride,3*faces,.02,['Permissive'])[0]
 const keep=Array.from(new Set(ix)).sort((a,b)=>a-b)
 const remap=new Map(keep.map((old,i)=>[old,i]))
 const select=(data,width,slots=keep)=>{
  const result=new data.constructor(slots.length*width)
  slots.forEach((k,i)=>result.set(data.subarray(k*width,k*width+width),i*width))
  return result
 }
 return {keep,n:keep.length,ix:ix.map(id=>remap.get(id)),remap,select}
}
function body(sex){
 const take=reader(read(sex+'.stock'))
 const [magic,n,ni]=take(Uint32Array,5)
 const rows=take(Float32Array,5*n),ids=take(Uint32Array,n)
 const m=reduce(take(Uint32Array,ni),rows,5,15000)
 function region(samples,T){
  const [count]=take(Uint32Array),src=take(Uint32Array,count)
  const slots=Array.from(src.keys()).filter(i=>m.remap.has(src[i]))
  const fields=[u32(slots.length),Uint32Array.from(slots,i=>m.remap.get(src[i]))]
  for(let j=0;j<samples;j++)fields.push(m.select(take(T,count*3),3,slots))
  return Buffer.concat(fields.map(bytes))
 }
 const arm=region(7,Float32Array)
 const leg=Buffer.concat([bytes(m.select(take(Float32Array,n),1)),region(4,Int16Array),region(3,Int16Array)])
 pack(sex+'-lite',u32(magic,m.n,m.ix.length,arm.length,leg.length),m.select(rows,5),m.select(ids,1),m.ix,arm,leg)
 // Lossless single transfer for the worker. Also used on explicit Study loads.
 const parts=['body','arm','legs'].map(ext=>read(sex+'.'+ext))
 pack(sex+'-detail',u32(...parts.map(p=>p.length)),...parts)
}
function foot(){
 const b=read('Foot.bin'),take=reader(b)
 const [n]=take(Uint32Array),rows=take(Float32Array,n*8)
 const m=reduce(take(Uint32Array,(b.length-4-32*n)/4),rows,8,12000)
 pack('foot-lite',u32(m.n),m.select(rows,8),Uint32Array.from(m.keep),m.ix)
 pack('foot',b)
}
function clay(sex){
 const name='clay-'+sex,b=read(name+'.bin'),end=b.indexOf(10)
 const [n,ni,fields]=JSON.parse(b.subarray(0,end))
 const take=reader(b.subarray(end+1)),xyz=take(Int16Array,n*3)
 const m=reduce(take(Uint16Array,ni),xyz,3,8400)
 const channels=[],parts=[m.select(xyz,3),Uint16Array.from(m.ix)]
 for(const [key,count] of fields){
  const ids=take(Uint16Array,count),delta=take(Int16Array,3*count)
  const slots=Array.from(ids.keys()).filter(i=>m.remap.has(ids[i]))
  channels.push([key,slots.length])
  parts.push(Uint16Array.from(slots,i=>m.remap.get(ids[i])),m.select(delta,3,slots))
 }
 pack(name+'-lite',Buffer.from(JSON.stringify([m.n,m.ix.length,channels])+'\n'),...parts)
 pack(name,b)
 pack('expression-'+sex,read('expression-'+sex+'.bin'))
}
function head(name){
 const b=read(name+'.bin'),take=reader(b),skull=name==='skull'
 const [n,t]=take(Uint32Array,2),xyz=take(skull?Int16Array:Float32Array,3*n)
 const triangles=take(skull?Uint16Array:Uint32Array,3*t)
 const ao=skull?take(Uint8Array,n):null
 const m=reduce(triangles,xyz,3,skull?14500:8800,ao)
 const parts=[u32(m.n,m.ix.length/3),m.select(xyz,3),skull?Uint16Array.from(m.ix):m.ix]
 if(ao)parts.push(m.select(ao,1))
 pack(name+'-lite',...parts)
 pack(name,b)
}
// Average linear radiance, not the separately encoded RGBE channels.
function room(){
 const raw=read('studio.hdr')
 const {data,width,height}=new RGBELoader().setDataType(FloatType).parse(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))
 const step=8,w=width/step,h=height/step,pixels=Buffer.alloc(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const rgb=[0,0,0],j=(y*w+x)*4
  for(let a=0;a<step;a++)for(let b=0;b<step;b++){
   const i=((y*step+a)*width+x*step+b)*4
   for(let c=0;c<3;c++)rgb[c]+=data[i+c]/(step*step)
  }
  const e=Math.ceil(Math.log2(Math.max(...rgb,1e-30)))
  for(let c=0;c<3;c++)pixels[j+c]=Math.round(rgb[c]*255/2**e)
  pixels[j+3]=128+e
 }
 writeFileSync(out+'studio-lite.hdr',Buffer.concat([Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y '+h+' +X '+w+'\n'),pixels]))
 pack('studio',raw)
}
foot()
for(const sex of ['female','male']){body(sex);clay(sex)}
for(const name of ['asaro-original','asaro-idonkorch','skull'])head(name)
room()
