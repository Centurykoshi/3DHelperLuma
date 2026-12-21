import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as T from '../dist/three.js'
import {decode,rig} from '../dist/rigs.js'
global.self=global
global.ProgressEvent=class {}
for(const sex of ['female','male']){
 const bytes=Uint8Array.from(fs.readFileSync(sex+'.body')).buffer,n=new Uint32Array(bytes)[0],v=new Float32Array(bytes,4,n*5)
 const pos=new Float32Array(n*3)
 for(let i=0;i<n;i++)pos.set(v.subarray(5*i,5*i+3),3*i)
 const json={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:pos.byteLength,uri:'data:application/octet-stream;base64,'+Buffer.from(pos.buffer).toString('base64')}],bufferViews:[{buffer:0,byteLength:pos.byteLength}],accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:n,min:[-1,-1,-1],max:[1,1,1]}]}
 const src=new TextEncoder().encode(JSON.stringify(json)).buffer
 const setup=await decode(src),fit=setup.preview.fit
 console.log(sex,n,fit.points.slice(4,10).map(p=>p.map(x=>x.toFixed(3))))
 setup.dispose()
 const data=await decode(src,fit),mesh=data.scene.children[0]
 const model=rig(data,data.guess)
 const attr=mesh.geometry.attributes.skinWeight
 for(let i=0;i<n;i++)assert(Math.abs(attr.getX(i)+attr.getY(i)+attr.getZ(i)+attr.getW(i)-1)<1e-5)
 const samples=[]
 for(let i=0;i<n;i+=23)samples.push(mesh.getVertexPosition(i,new T.Vector3()))
 const joints=model.solve({'L lift':80,'L bend':70,'R knee':65},true)
 for(const [key,node] of Object.entries(model.nodes))assert(node.getWorldPosition(new T.Vector3()).distanceTo(joints[key])<1e-5)
 let moved=0
 samples.forEach((v,i)=>{
  const d=mesh.getVertexPosition(i*23,new T.Vector3()).distanceTo(v)
  assert(Number.isFinite(d));if(d>.06)moved++
 })
 assert(moved>100);console.log('Vertices moved',moved)
 model.solve({},true)
 samples.forEach((v,i)=>assert(mesh.getVertexPosition(i*23,new T.Vector3()).distanceTo(v)<1e-5))
 model.dispose()
}
