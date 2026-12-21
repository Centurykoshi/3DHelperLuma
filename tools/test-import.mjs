import fs from 'node:fs'
import assert from 'node:assert/strict'
import {openModel} from '../dist/model-viewer.js'
import * as T from '../dist/three.js'
global.self=global;global.createImageBitmap=async()=>({width:10,height:10})
global.ProgressEvent=class {}
const triangle={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36,uri:'data:application/octet-stream;base64,'+Buffer.from(new Float32Array([0,0,0,3,0,0,0,1,0]).buffer).toString('base64')}],bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:3,min:[0,0,0],max:[3,1,0]}]}
for(const file of [null,...process.argv.slice(2)]){
 const model=await openModel(file?Uint8Array.from(fs.readFileSync(file)).buffer:new TextEncoder().encode(JSON.stringify(triangle)).buffer)
 const b=new T.Box3().setFromObject(model.root,true)
 assert(Math.abs(b.min.y)<1e-5&&Math.abs(b.getSize(new T.Vector3()).length()-1)<1e-5)
 assert(!model.solve)
 model.surface(new T.MeshStandardMaterial());model.surface(null)
 model.dispose()
 console.log('View only OK',file||'unrigged glTF')
}
