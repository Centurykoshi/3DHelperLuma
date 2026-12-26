// @ts-nocheck
import assert from 'node:assert/strict';
import {ClothClient} from '../src/garment/ClothClient';
import {createInitialState,Store} from '../src/state';
import {freshJoinedControlState} from '../src/joinedFullBody/modeStore';
import {NativeJoinedGarmentController} from '../src/joinedFullBody/NativeJoinedGarmentController';
// Test-only transport and display spies; no GPU/physical readbacks or screenshots.
globalThis.document={createElement:()=>({width:0,height:0})};
class Transport {
 sent=[]; onmessage=null; onerror=null; onmessageerror=null; terminated=false;
 postMessage(message){this.sent.push(structuredClone(message))}
 terminate(){this.terminated=true}
 reply(data){this.onmessage?.({data})}
}
const wait=()=>Promise.resolve();
const worker=new Transport(),legacy=new Store(createInitialState('en'));
const store=new Store(freshJoinedControlState(legacy.get()));
const old=structuredClone(legacy.get()),failures=[];
let client;
const controller=new NativeJoinedGarmentController(store,{
 createClient(listener){return client=new ClothClient(listener,()=>worker)},
 supports:k=>k==='swing'||k==='aline-profile-v3',wind:k=>k==='swing',lift:k=>k==='swing'
},{changed(){},failure:f=>failures.push(f)});
let visibleFrame=null,worn=null;
Object.defineProperties(controller.model,{dressed:{get:()=>worn!==null},captureReady:{get:()=>!!visibleFrame?.joinedBody.audit.full}});
controller.model.wear=(_g,f,k)=>{worn=k;visibleFrame=f};
controller.model.show=f=>{if(f.invalid)throw Error('Invalid test frame');visibleFrame=f};
controller.model.clear=()=>{worn=null;visibleFrame=null};
controller.model.setFabricColor=()=>{};
const frame=(n,full=true)=>({pattern:1,particles:new Float32Array([n,0,0]),pose:{q:new Float32Array(68),p:new Float32Array(51),stool:0,board:false,fixedSeat:false},joinedBody:{audit:{full,actualGpuReadback:true,passed:true}}});
controller.suspended=false;
controller.sync(store.get());await wait();
assert.equal(worker.sent.length,1);assert.equal(worker.sent[0].type,'dress');assert.equal(worker.sent[0].kind,'swing');assert.equal(worker.sent[0].restore,undefined);
assert(controller.preparing);controller.sync(store.get());controller.update(.016);assert.equal(worker.sent.length,1);
const id=worker.sent[0].id;worker.reply({type:'dressed',id,garment:{},frame:frame(1)});
assert(controller.available&&controller.captureReady);assert.equal(worn,'swing');
controller.update(.016);assert.equal(worker.sent.at(-1).type,'step');assert.equal(worker.sent.at(-1).wind.speed,2.5);
const count=worker.sent.length;controller.suspended=true;controller.update(.016);worker.reply({type:'stepped',id,frame:frame(2,false)});assert.equal(worker.sent.length,count);assert.equal(visibleFrame.particles[0],1);
controller.suspended=false;assert.equal(visibleFrame.particles[0],2);assert(!controller.captureReady);
controller.redress();controller.update(.016);assert.equal(worker.sent.at(-1).restart,'lift');
worker.reply({type:'stepped',id,frame:frame(3)});assert(controller.captureReady);
controller.update(.016);controller.update(.016);
const sent=worker.sent.length;worker.reply({type:'stepped',id,frame:{...frame(4,false),invalid:true}});
assert.equal(worker.sent.length,sent);assert(!controller.captureReady);assert.equal(visibleFrame.particles[0],3);assert(client.held);assert(failures.at(-1).detail.includes('Invalid test frame'));
controller.redress();await wait();assert.equal(worker.sent.at(-1).type,'dress');assert(!client.held);const second=worker.sent.at(-1).id;
worker.reply({type:'dressed',id,garment:{},frame:frame(99)});assert(controller.preparing);
worker.reply({type:'dressed',id:second,garment:{},frame:frame(5)});assert(controller.available);
controller.resetPose();controller.update(.016);assert.equal(worker.sent.at(-1).restart,'standing');
const recovered=frame(6);recovered.joinedBody.recovery='skin overlap 0.70 mm';
worker.reply({type:'stepped',id:second,frame:recovered});
assert.equal(controller.recovery,recovered.joinedBody.recovery);
assert(controller.available&&client.held);
const heldCount=worker.sent.length;
controller.update(.016);assert.equal(worker.sent.length,heldCount);
controller.armPreset='open';controller.update(.016);
assert(!client.held&&controller.recovery==='');
assert.equal(worker.sent.at(-1).route[0].armPreset,'open');
worker.reply({type:'stepped',id:second,frame:frame(7)});
store.update(s=>s.garment.upper.kind='aline-profile-v3');controller.sync(store.get());await wait();assert.equal(worker.sent.at(-1).kind,'aline-profile-v3');assert.equal(worker.sent.at(-1).restore,undefined);assert.deepEqual(legacy.get(),old);
controller.dispose();assert(worker.terminated);
console.log('Actual common ClothClient auto dress/step/suspend/redrape/restart/recipe selection/stale id/failure full-frame rollback/queued-step stop/dispose and legacy isolation PASS; synthetic transport/display only.');
