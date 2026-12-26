// @ts-nocheck
import assert from 'node:assert/strict';
import {readFileSync,createReadStream} from 'node:fs';
void createReadStream;
const replies=[];
globalThis.location=new URL('https://native-private.invalid/cloth-lab/experiment/swing-moving/index.html');
globalThis.self={navigator:{},postMessage:(r,transfer)=>replies.push(structuredClone(r,{transfer:transfer??[]})),onmessage:null};
globalThis.fetch=async u=>{const path=new URL(u).pathname;
 return new Response(readFileSync(path.endsWith('/models/legs.glb')?'skirt-public/models/legs.glb':'skirt-public/joined/native/'+path.split('/').at(-1)));
};
await import('../src/experiment/movingSwing.worker');
const wait=async(type)=>{for(let i=0;i<1500;i++){const r=replies.find(x=>x.type===type);if(r)return r;await new Promise(r=>setTimeout(r,10));}throw Error('Missing worker reply '+type)};
const send=data=>self.onmessage({data});
send({type:'init',id:7,seq:1,base:'https://native-private.invalid/cloth-lab/experiment/swing-moving/native/',legGlb:'https://native-private.invalid/cloth-lab/models/legs.glb'});
const seed=await wait('seed');assert.equal(seed.id,7);assert.equal(seed.seq,1);assert.equal(seed.body.positions.length,31926);assert.equal(seed.cloth.positions.length,12210);assert.equal(seed.cloth.index.length,23640);assert.equal(seed.upper.length,5);assert.equal(seed.actualGpuReadback,undefined);
send({type:'run',id:6,seq:2});await new Promise(r=>setTimeout(r,20));assert.equal(replies.length,1);
send({type:'run',id:7,seq:2});const error=await wait('held');assert.match(error.detail,/WebGPU unavailable/);assert.equal(error.rollback,null);
send({type:'static-step',id:7,seq:3});send({type:'start-motion',id:7,seq:4});send({type:'motion-step',id:7,seq:5});await new Promise(r=>setTimeout(r,20));assert.deepEqual(replies.map(x=>x.type),['seed','held']);
console.log('PASS actual moving worker exact assets/original lower bind, transfer of true construction geometry, stale id ignored, explicit no-WebGPU hold, no fallback native frame or fake readback.');
