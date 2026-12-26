import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { Vector3 } from 'three';
import { ClothSimulation } from '../src/garment/ClothSimulation';
import { ClothGpu } from '../src/garment/clothGpu';
import { buildGarment } from '../src/garment/pattern';
import { defaultTuning, garmentSpec, tunedFabric } from '../src/garment/garments';
import { PreparedStandingCache, preparedKey, fingerprint } from '../src/garment/preparedStanding';
import type { DressOptions, ClothResponse, ClothRequest } from '../src/garment/clothProtocol';
import {FIT_RECIPE_VERSION,FIT_TRIAL_ENABLED} from '../src/garment/fullBodyFit';
import {ALINE_PROFILE_VERSION,MAXI_PROFILE_VERSION} from '../src/garment/danPhysicalFit';
import {CALM} from '../src/garment/Wind';
import { torsoAnglesById, presetSeat } from '../src/torso/presets';
import { torsoFrames } from '../src/torso/reach';

// The real ClothSimulation/ClothSolver run against a memory-backed stub for
// WebGPU buffer transfers. The stub emulates a small deterministic particle
// displacement during integrate, not the real compute shader/cloth physics.
Object.assign(globalThis,{GPUBufferUsage:{STORAGE:1,COPY_DST:2,COPY_SRC:4,UNIFORM:8,MAP_READ:16},GPUMapMode:{READ:1}});
class MemoryBuffer {
  private storage?: Uint8Array;
  constructor(readonly size:number) {}
  get data(){return this.storage??=new Uint8Array(this.size)}
  mapAsync(){return Promise.resolve()}
  getMappedRange(){return this.data.buffer}
  unmap(){}
  destroy(){this.storage=undefined}
}
type Buffers=Record<string,MemoryBuffer>;
function fakeGpu(lost = new Promise<GPUDeviceLostInfo>(()=>{})): ClothGpu {
  const queue = {
    writeBuffer(b:MemoryBuffer,offset:number,v:ArrayBuffer|ArrayBufferView) {
      const bytes = v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
      b.data.set(bytes,offset);
    },
    submit(commands:(()=>void)[][]){commands.forEach(seq=>seq.forEach(op=>op()))}
  };
  return {
    device:{
      queue, lost, destroy(){}, createBuffer:({size}:{size:number})=>new MemoryBuffer(size),
      createCommandEncoder(){
        const sequence:(()=>void)[]=[];
        return {
          copyBufferToBuffer(from:MemoryBuffer,a:number,to:MemoryBuffer,b:number,size:number){
            sequence.push(()=>to.data.set(from.data.slice(a,a+size),b));
          },
          clearBuffer(buffer:MemoryBuffer){sequence.push(()=>buffer.data.fill(0))},
          finish(){return sequence},
          beginComputePass(){
            let name:string='', buffers:Buffers={};
            return {
              setPipeline(n:string){name=n},setBindGroup(_:number,b:Buffers){buffers=b},
              dispatchWorkgroups(){
                if(name!=='integrate')return;
                const copied=buffers;
                sequence.push(()=>{
                  const x=new Float32Array(copied.x.data.buffer),v=new Float32Array(copied.velocity.data.buffer);
                  for(let i=0;i<x.length;i+=4) if(x[i+3]>0){x[i+1]-=.000001;v[i+1]=-.0006;}
                });
              },
              end(){}
            }
          }
        }
      }
    },bind(name:string,buffers:Buffers){return{pipeline:name,group:buffers}}
  } as unknown as ClothGpu;
}
const opts: DressOptions={kind:'shirt',fit:'regular',sleeve:'short',upperFigure:'female',pleatedLength:null,unbuttoned:1,tuning:defaultTuning('shirt')};
const spec=garmentSpec(opts.kind,opts.fit,opts.upperFigure,opts.sleeve), fabric=tunedFabric(spec,opts.tuning), mesh=buildGarment(spec);
const gpu=fakeGpu(), cache=new PreparedStandingCache(), gravity=new Vector3(0,-9.8,0);
function makeCloth(){return new ClothSimulation(gpu,mesh,fabric,opts.unbuttoned)}
const original=makeCloth();
const identity=original.standingIdentity();
const key=preparedKey(mesh,opts,fabric,identity.constraints,identity.stand);
const aT=performance.now(), a=await original.prepareStandingCached(gravity), aMs=performance.now()-aT;
assert.equal(a.hit,false);assert.ok(a.advances>0);assert.ok(a.checkpoint.solver.releaseStep>0);
cache.put(key,a.checkpoint);
const base=original.snapshot(), surface=original.surface.positions.slice(), normals=original.surface.normals.slice(), collar=original.collar?.positions.slice();
const copy=cache.get(key)!;
assert.notEqual(copy.solver.positions,a.checkpoint.solver.positions);
copy.solver.positions[0]+=15;
assert.deepEqual(cache.get(key)!.solver.positions,base.particles);
const keys=[
  preparedKey(mesh,{...opts,kind:'relaxed'},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,upperFigure:'male'},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,fit:'loose'},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,sleeve:'long'},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,pleatedLength:51},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,unbuttoned:0},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,tuning:{...opts.tuning,stiffness:2}},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,opts,{...fabric,thickness:fabric.thickness+.001},identity.constraints,identity.stand),
  preparedKey(mesh,opts,fabric,identity.constraints+'changed',identity.stand),
  preparedKey(mesh,opts,fabric,identity.constraints,identity.stand+'changed'),
  preparedKey({...mesh},opts,fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,fullBodyFit:30,fullBodyFitVersion:FIT_RECIPE_VERSION},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,fullBodyFit:50,fullBodyFitVersion:FIT_RECIPE_VERSION},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,fullBodyFit:30,fullBodyFitVersion:'other-version'},fabric,identity.constraints,identity.stand),
  preparedKey(mesh,{...opts,fullBodyFit:30,fullBodyFitVersion:FIT_RECIPE_VERSION,dressFit:'tight'},fabric,identity.constraints,identity.stand),
];
assert.equal(new Set(keys).size,keys.length);
keys.forEach(k=>assert.equal(cache.get(k),undefined));
original.dispose();

// A→B→A, with new solvers/buffers each time, and exact prepared state hits.
const bSpec=garmentSpec('shirt','regular','male','short'), bMesh=buildGarment(bSpec), bOptions={...opts,upperFigure:'male'as const};
const bFabric=tunedFabric(bSpec,bOptions.tuning), bCloth=new ClothSimulation(gpu,bMesh,bFabric,bOptions.unbuttoned);
const bId=bCloth.standingIdentity(), bKey=preparedKey(bMesh,bOptions,bFabric,bId.constraints,bId.stand);
const b=await bCloth.prepareStandingCached(gravity,cache.get(bKey));
assert(!b.hit&&b.advances>0);cache.put(bKey,b.checkpoint);bCloth.dispose();
const again=makeCloth();
assert.deepEqual(again.standingIdentity(),identity);
const hT=performance.now(), hit=await again.prepareStandingCached(gravity,cache.get(key)), hMs=performance.now()-hT;
assert.equal(hit.hit,true);assert.equal(hit.advances,0);
assert.deepEqual(again.snapshot(),base);
assert.deepEqual(again.surface.positions,surface);
assert.deepEqual(again.surface.normals,normals);
assert.deepEqual(again.collar?.positions,collar);
assert.equal(hit.checkpoint.solver.releaseStep,a.checkpoint.solver.releaseStep);
assert.deepEqual(hit.checkpoint.solver.touched,a.checkpoint.solver.touched);
assert.deepEqual(hit.checkpoint.warmPose,a.checkpoint.warmPose);
console.log('A→B→A mock compute, actual CPU lifecycle',{coldAdvances:a.advances,otherColdAdvances:b.advances,hitAdvances:hit.advances,coldCpuMs:aMs.toFixed(2),hitCpuMs:hMs.toFixed(2),particleFingerprint:fingerprint([base.particles]),cachedBytes:cache.bytes});

// A manually restored shape and a subsequent drag must not poison the saved
// native Stand checkpoint. Stand Reset must restore exact original particles.
const archive=again.snapshot();archive.particles[0]+=0.005;
assert(again.restore(archive));assert.deepEqual(again.positions,archive.particles);
again.positions[1]+=0.003;
hit.restart();
assert.deepEqual(again.positions,base.particles);
assert.deepEqual(again.snapshot().pose,base.pose);
assert.deepEqual(cache.get(key)!.solver.positions,base.particles);
again.dispose();

const bad=cache.get(key)!;bad.solver.positions[1]+=0.001; // finite corruption, checksum must reject
const fallback=makeCloth();const missed=await fallback.prepareStandingCached(gravity,bad);
assert.equal(missed.hit,false);assert.ok(missed.advances>0);fallback.dispose();

// LRU ordering and byte bound: access promotes, get/put copy, clear on
// worker device loss; no persistent storage or retained GPU resources.
const lru=new PreparedStandingCache(2,2*1024*1024);
lru.put('a',a.checkpoint);lru.put('b',b.checkpoint);lru.get('a');lru.put('c',a.checkpoint);
assert(lru.get('a'));assert(!lru.get('b'));assert(lru.get('c'));assert.equal(lru.size,2);
const byteBound=new PreparedStandingCache(10,1024);byteBound.put('a',a.checkpoint);
assert.equal(byteBound.bytes,0);
const entryBytes = lru.bytes / 2;
const byteEvict=new PreparedStandingCache(10,Math.floor(entryBytes*1.5));
byteEvict.put('a',a.checkpoint);byteEvict.put('b',a.checkpoint);
assert.equal(byteEvict.size,1);assert.equal(byteEvict.get('a'),undefined);assert.ok(byteEvict.get('b'));
cache.clear();assert.equal(cache.size,0);assert.equal(cache.bytes,0);
console.log('PASS exact standing particles/display/masks/release metadata; miss invalid data, cache mutation isolation, reset/archive restore, 0 warm advances on second exact selection, LRU/byte/clear');


// Lower skirt and full-body dress, including the first native simulated
// lifecycle step after cache restore, and the lower board-sit restart path.
for (const kind of ['skirt','aline'] as const) {
  const options = {...opts,kind,unbuttoned:0,tuning:defaultTuning(kind)};
  const spec = garmentSpec(kind,options.fit,options.upperFigure,options.sleeve);
  const fabric = tunedFabric(spec,options.tuning);
  const mesh = buildGarment(spec);
  const cold = new ClothSimulation(gpu,mesh,fabric,0), hot = new ClothSimulation(gpu,mesh,fabric,0);
  const coldId=cold.standingIdentity(), hotId=hot.standingIdentity();
  assert.deepEqual(coldId,hotId);
  const k=preparedKey(mesh,options,fabric,coldId.constraints,coldId.stand);
  const t0=performance.now(), first=await cold.prepareStandingCached(gravity), coldMs=performance.now()-t0;
  cache.put(k,first.checkpoint);
  const t1=performance.now(), recalled=await hot.prepareStandingCached(gravity,cache.get(k)), hotMs=performance.now()-t1;
  assert(first.advances>0);assert.equal(recalled.hit,true);assert.equal(recalled.advances,0);
  assert.deepEqual(cold.snapshot(),hot.snapshot());assert.deepEqual(cold.surface.positions,hot.surface.positions);
  const shapeHash=fingerprint([cold.positions]);
  const target=torsoFrames(mesh.figure,torsoAnglesById(kind==='skirt'?'sit':'stepUp'),kind==='skirt'?presetSeat('sit'):null);
  if(kind==='skirt'){first.restart(target);recalled.restart(target);assert.deepEqual(cold.snapshot(),hot.snapshot());}
  cold.head(target);hot.head(target);
  assert.equal(await cold.step(gravity,1/60),await hot.step(gravity,1/60));
  assert.deepEqual(cold.snapshot(),hot.snapshot());
  assert.deepEqual(cold.surface.positions,hot.surface.positions);
  assert.deepEqual(cold.surface.normals,hot.surface.normals);
  console.log(kind,'mock native lifecycle: first frame and subsequent step equal',{coldAdvances:first.advances,hitAdvances:recalled.advances,coldCpuMs:coldMs.toFixed(2),hitCpuMs:hotMs.toFixed(2),particleFingerprint:shapeHash,nextFingerprint:fingerprint([hot.positions])});
  cold.dispose();hot.dispose();
}

// Exercise the actual worker handler, serialized queue, transfer-list
// ownership, and device loss. The same memory-backed GPU stub is used.
const messages: ClothResponse[]=[];
let currentLost: (value: GPUDeviceLostInfo)=>void=()=>{};
let devices=0;
ClothGpu.open = async () => {
  devices++;
  return fakeGpu(new Promise<GPUDeviceLostInfo>(r=>{currentLost=r}));
};
const observed: {hit:boolean;advances:number}[]=[];
const prepare=ClothSimulation.prototype.prepareStandingCached;
ClothSimulation.prototype.prepareStandingCached=async function(...args){
  const result=await prepare.apply(this,args);
  observed.push({hit:result.hit,advances:result.advances});
  return result;
};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{}}});
const worker = { onmessage: undefined as undefined | ((e:{data:ClothRequest})=>void),
  isSecureContext: true,
  postMessage(message: ClothResponse, transfer: Transferable[]=[]){
    messages.push(structuredClone(message,{transfer}));
  }
};
Object.defineProperty(globalThis,'self',{configurable:true,value:worker});
await import('../src/garment/cloth.worker');
assert(worker.onmessage);

assert(FIT_TRIAL_ENABLED,'Run exact owner fit mode');
const ordinary={kind:'aline' as const,upperFigure:'female' as const,fit:'regular' as const,sleeve:'long' as const,pleatedLength:null,unbuttoned:0,tuning:defaultTuning('aline')};
const send=(id:number,extra:Partial<DressOptions>={})=>worker.onmessage!({data:{type:'dress',id,...ordinary,...extra}});
const emit=(id:number,value:number,extra:Partial<DressOptions>={})=>send(id,{fullBodyFit:value,fullBodyFitVersion:FIT_RECIPE_VERSION,...extra});
const until=async(n:number)=>{
 const deadline=performance.now()+90000;
 while(messages.length<n){if(performance.now()>deadline)throw Error('worker timeout');await new Promise(r=>setTimeout(r,2))}
};
const message=(idx:number)=>messages[idx];
// Legacy public canonical and explicitly versioned older numeric choices remain cold.
send(1);emit(2,30);emit(3,30);await until(3);assert.deepEqual(messages.map(m=>m.type),['dressed','dressed','dressed']);assert.equal(observed.length,0);
emit(4,30,{fullBodyFitVersion:'wrong-version'});await until(4);assert.equal(message(3).type,'unavailable');assert.equal(observed.length,0);
// v5 exact successor recipes: same numeric70 across old and new must never
// alias; new 5-percent stops must hit only their own actual checked mesh.
const profile=(kind:'aline-profile-v3'|'maxi-profile-v3',version:string,value:number,sex:'female'|'male'='female')=>({kind,upperFigure:sex,tuning:defaultTuning(kind),fullBodyFit:value,fullBodyFitVersion:version});
let offset=messages.length,seen=observed.length;
send(20,profile('aline-profile-v3',ALINE_PROFILE_VERSION,5));send(21,profile('aline-profile-v3',ALINE_PROFILE_VERSION,10));send(22,profile('aline-profile-v3',ALINE_PROFILE_VERSION,5));await until(offset+3);
assert.deepEqual(observed.slice(seen).map(r=>r.hit),[false,false,true]);assert.equal(observed.at(-1)!.advances,0);
const strongerA=message(offset),strongerC=message(offset+2);assert(strongerA.type==='dressed'&&strongerC.type==='dressed');assert.deepEqual(strongerA.frame,strongerC.frame);
offset=messages.length;seen=observed.length;
send(23,profile('maxi-profile-v3',MAXI_PROFILE_VERSION,70));send(24,{kind:'maxi',tuning:defaultTuning('maxi')});send(25,profile('maxi-profile-v3',MAXI_PROFILE_VERSION,70));await until(offset+3);
assert.deepEqual(observed.slice(seen).map(r=>r.hit),[false,true]);assert.equal(observed.at(-1)!.advances,0);
const maxiA=message(offset),maxiC=message(offset+2);assert(maxiA.type==='dressed'&&maxiC.type==='dressed');assert.deepEqual(maxiA.frame,maxiC.frame);
offset=messages.length;seen=observed.length;
send(26,profile('maxi-profile-v3',ALINE_PROFILE_VERSION,70));send(27,{...profile('maxi-profile-v3',MAXI_PROFILE_VERSION,70),fullBodyFitVersion:undefined});await until(offset+2);
assert.equal(message(offset).type,'unavailable');assert.equal(message(offset+1).type,'unavailable');assert.equal(observed.length,seen);
offset=messages.length;
send(28,profile('maxi-profile-v3',MAXI_PROFILE_VERSION,70,'male'));await until(offset+1);assert.equal(message(offset).type,'dressed');assert.equal(observed.at(-1)!.hit,false);
// Wrong tuning cannot hit; verified return is exact, stale IDs ignored.
offset=messages.length;seen=observed.length;
send(29,profile('aline-profile-v3',ALINE_PROFILE_VERSION,30));send(30,{...profile('aline-profile-v3',ALINE_PROFILE_VERSION,30),tuning:{...defaultTuning('aline-profile-v3'),stiffness:2}});send(31,profile('aline-profile-v3',ALINE_PROFILE_VERSION,30));await until(offset+3);
assert.deepEqual(observed.slice(seen).map(r=>r.hit),[false,false,true]);assert.equal(observed.at(-1)!.advances,0);const a0=message(offset),a1=message(offset+2);assert(a0.type==='dressed'&&a1.type==='dressed');assert.deepEqual(a0.frame,a1.frame);
worker.onmessage!({data:{type:'step',id:3,route:[],dt:1/60,wind:{speed:0,azimuth:0},grab:null} as ClothRequest});await until(offset+4);assert.deepEqual(message(offset+3),{type:'stepped',id:3,frame:null});
currentLost({reason:'unknown',message:'mock device loss'} as GPUDeviceLostInfo);await until(offset+5);assert.equal(message(offset+4).type,'lost');send(40,profile('aline-profile-v3',ALINE_PROFILE_VERSION,30));await until(offset+6);assert.equal(message(offset+5).type,'dressed');assert.equal(observed.at(-1)!.hit,false);assert.equal(devices,2);
console.log('PASS public stronger-only exact warm cache, legacy cold, tuning/version/sex/stale/loss gates',observed);

// User's new independent Full Body live breeze shall never contaminate the
// canonical standing checkpoint. Record actual native advance call arguments.
const windAdvances:{speed:number;azimuth:number}[]=[];
const nativeAdvance=(ClothSimulation.prototype as any).advance;
(ClothSimulation.prototype as any).advance=async function(gravity:any,dt:number,wind:any,grab:any){
 windAdvances.push({...wind});return nativeAdvance.call(this,gravity,dt,wind,grab);
};
offset=messages.length;seen=observed.length;
send(32,profile('aline-profile-v3',ALINE_PROFILE_VERSION,95));await until(offset+1);
const coldWind=message(offset);assert(coldWind.type==='dressed');assert(observed.at(-1)!.advances>0);
assert(windAdvances.length>0&&windAdvances.every(v=>v.speed===CALM.speed&&v.azimuth===CALM.azimuth),'canonical prep must be CALM');
const prepN=windAdvances.length;
worker.onmessage!({data:{type:'step',id:32,route:[coldWind.frame.pose],dt:1/60,wind:{speed:2.5,azimuth:0},grab:null} as ClothRequest});await until(offset+2);
assert.equal(message(offset+1).type,'stepped',JSON.stringify(message(offset+1)));assert(windAdvances.slice(prepN).some(v=>v.speed===2.5&&v.azimuth===0),'live breeze must reach native advance');
const liveN=windAdvances.length;
send(33,profile('aline-profile-v3',ALINE_PROFILE_VERSION,95));await until(offset+3);
const warmWind=message(offset+2);assert(warmWind.type==='dressed');assert.equal(observed.at(-1)!.hit,true);assert.equal(observed.at(-1)!.advances,0);assert.equal(windAdvances.length,liveN);assert.deepEqual(coldWind.frame,warmWind.frame);
worker.onmessage!({data:{type:'step',id:33,route:[warmWind.frame.pose],dt:1/60,wind:{speed:3,azimuth:180},grab:null} as ClothRequest});await until(offset+4);
assert.equal(message(offset+3).type,'stepped',JSON.stringify(message(offset+3)));assert(windAdvances.slice(liveN).some(v=>v.speed===3&&v.azimuth===180),'new live breeze after warm fit uses current direction');
console.log('PASS native canonical actual advances CALM, fresh live breeze applied after prepare, exact warm frame unaffected by prior wind; changed direction reaches next native step');
