// Regression: exact source triangles, unit normals, real crease separation,
// low/full detail continuity and untouched baked skull shading.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from './dist/three.js'
import {importedHead} from './dist/asaro.js'
globalThis.fetch=async path=>new Response(fs.readFileSync('dist/'+path.split('?')[0]))
for(const [mode,name] of [['Simplified','asaro-original'],['Detailed','asaro-idonkorch'],['Skeleton','skull']]){
 for(const preview of [true,false]){
  const raw=gunzipSync(fs.readFileSync('dist/progressive/'+name+(preview?'-lite':'')+'.mesh'))
  const buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)
  const [n,t]=new Uint32Array(buffer,0,2),skull=mode==='Skeleton'
  const original=skull?Float32Array.from(new Int16Array(buffer,8,3*n),v=>v/140000):new Float32Array(buffer,8,3*n)
  const faces=skull?new Uint16Array(buffer,8+6*n,3*t):new Uint32Array(buffer,8+12*n,3*t)
  const start=performance.now()
  const g=await importedHead(T,mode,{preview}),p=g.attributes.position.array,normal=g.attributes.normal.array
  assert.equal(g.userData.sourceVertexCount,n);assert.equal(g.userData.preview,preview)
  assert.equal(g.index.count,faces.length)
  assert.deepEqual(p.slice(0,3*n),original)
  for(let i=0;i<faces.length;i++)for(let j=0;j<3;j++)assert.equal(p[g.index.array[i]*3+j],original[faces[i]*3+j])
  for(let i=0;i<normal.length;i+=3){
   const length=Math.hypot(normal[i],normal[i+1],normal[i+2])
   assert(Number.isFinite(length))
   if(!skull)assert(length>.999&&length<1.001)
  }
  if(skull){
   assert.equal(p.length,original.length)
   assert.deepEqual(g.index.array,faces)
   const ao=new Uint8Array(buffer,8+6*(n+t),n)
   for(let i=0;i<n;i++)for(let j=0;j<3;j++)assert.equal(g.attributes.color.array[i*3+j],ao[i])
  }else{
   assert(g.userData.planeNormals)
   const colors=g.attributes.color
   assert(colors.normalized&&colors.count===p.length/3)
   assert(colors.array.some(v=>v<180)&&colors.array.some(v=>v===255))
   for(let i=0;i<faces.length;i++)assert.equal(colors.array[3*g.index.array[i]],colors.array[3*faces[i]])
   assert(p.length>original.length,'hard creases should produce split normals')
   assert(p.length<original.length*3,'avoid unnecessary geometry inflation')
  }
  console.log(mode,preview?'preview':'full',n,'source vertices →',p.length/3,'render vertices',Math.round(performance.now()-start)+'ms')
 }
}
