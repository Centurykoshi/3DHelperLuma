import fs from 'node:fs'
import assert from 'node:assert/strict'
import {decode,rig} from '../dist/rigs.js'
import * as T from '../dist/three.js'
global.self=global;global.createImageBitmap=async()=>({width:10,height:10})
if(process.argv.length<3)throw Error('Supply a rigged GLB path to test')
for(const file of process.argv.slice(2)){
 const data=await decode(Uint8Array.from(fs.readFileSync(file)).buffer)
 const model=rig(data,data.guess)
 for(const a of [{},{'L lift':90,'L bend':70,'R knee':100,'R hip':35,Lean:25,Twist:40,'body x':10,'Waist side':20,Turn:45}]){
 const p=model.solve(a,true)
 for(const [k,n] of Object.entries(model.nodes))assert.ok(n.getWorldPosition(new T.Vector3()).distanceTo(p[k])<1e-5,k)
 console.log(file,new T.Box3().setFromObject(model.root,true).getSize(new T.Vector3()).toArray())
 }
 model.dispose()
}
