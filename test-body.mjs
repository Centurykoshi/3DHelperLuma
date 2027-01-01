import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Worker} from 'node:worker_threads'
import {bodyDetail} from './dist/body-detail.js'
import {setTimeout as wait} from 'node:timers/promises'
globalThis.Worker=class{
 constructor(url){
  this.w=new Worker(`
   const {parentPort}=require('node:worker_threads')
   global.self=global
   global.fetch=async file=>new Response(require('fs').readFileSync('dist/'+file.split('?')[0]))
   global.postMessage=(data,list)=>parentPort.postMessage(data,list)
   const loaded=import('${url.href}')
   parentPort.on('message',async data=>{await loaded;self.onmessage({data})})
  `,{eval:true})
  this.w.on('message',data=>this.onmessage({data}));this.w.on('error',e=>this.onerror(e))
 }
 postMessage(data){this.w.postMessage(data)}
 terminate(){this.w.terminate()}
}
let shown=0,pose={},t=0
const controller=bodyDetail({eligible:()=>true,snapshot:()=>({angles:pose,shape:null}),create:(idx,n)=>({idx,n,dispose(){}}),show(g,{positions,normals}){
 assert.equal(g.n,169362);assert.equal(positions.length,3*g.n)
 assert(positions.every(Number.isFinite)&&normals.every(Number.isFinite))
 assert.equal(controller.rows(g).length,g.n*5)
 console.log('display',g.n,'vertices',g.idx.length/3,'triangles',Date.now()-t,'ms')
 shown++
}})
for(const key of ['Female','Male']){
 const before=shown
 t=Date.now();controller.schedule(key);await wait(205)
 pose={'L lift':115,'L bend':55,'R knee':100,'R hip':80,'Turn':35}
 t=Date.now();controller.schedule(key)
 await wait(390);assert.equal(shown,before)
 for(let i=0;shown===before&&i<100;i++)await wait(100)
 assert.equal(shown,before+1)
 // Warm rest and bent poses without an export override.
 for(const next of [{},{'R lift':122,'R bend':66,'L knee':105,'L hip':83}]){
  const prior=shown
  pose=next;t=Date.now();controller.schedule(key)
  await wait(385);assert.equal(shown,prior)
  for(let i=0;shown===prior&&i<150;i++)await wait(50)
  assert.equal(shown,prior+1)
 }
 pose={};controller.schedule(key);t=Date.now();assert(await controller.finish())
 assert.equal(shown,before+4)
 controller.clear()
}
controller.schedule('Female');controller.schedule('Male');controller.clear()
console.log('PASS latest pose, both figures, early export and cancellation')

