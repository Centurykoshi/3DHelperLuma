// @ts-nocheck
/** Synthetic session/transfer interruption test only. No GPU physics or render evidence.
 * Exact real seed/native geometry/contact/anchor sources used, fake solver never emits a motion readback.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MeshStandardMaterial} from 'three';
import {verifyBuffers,ASSETS,hydrate,BODY_ID} from '../src/joinedSwing/assets';
import {clothTopology} from '../src/garment/clothTopology';
import {createMovingJoinedContactBody} from '../src/joinedSwing/joined_moving_contact_body';
import {JoinedRenderAdapter} from '../src/experiment/joinedRenderAdapter';
import {MovingSwingContinuity,exactMovingAnchorData,exactSwingPoseToken} from '../src/experiment/movingSwingContinuity';
const bytes=path=>{let b=readFileSync(path);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
const raw=Object.fromEntries(Object.entries(ASSETS).map(([k,[name]])=>[k,bytes('skirt-public/joined/native/'+name)]));await verifyBuffers(raw);
const glb=bytes('skirt-public/models/legs.glb');
let data=hydrate(raw);const src=await exactMovingAnchorData(raw.seed,data);
const material=new MeshStandardMaterial({vertexColors:true}),renderer=await JoinedRenderAdapter.fromOriginalLegGlb(glb,material);
let count=0,motionCalls=0,disposed=0;
const positions=data.input.positions.slice(),velocity=new Float32Array(positions.length).fill(.001);
const anchors={position:data.anchors.position.slice(),normal:data.anchors.normal.slice(),slide:data.anchors.slide.slice(),carried:new Float32Array(positions.length)};
const solver={positions,velocity,anchors,push:new Float32Array(positions.length),contacts:{touched:new Uint32Array(4070)},async step(dt,gravity,body){motionCalls++;assert.equal(dt,.02);assert.equal(this.positions,positions);assert.equal(this.velocity,velocity);assert(anchors.carried.some(x=>Math.abs(x)>1e-8));assert(body.pose.p.length===17);throw Error('SYNTHETIC TEST STOP BEFORE GPU');}};
const fake={crevice:.007,bodyIdentity:BODY_ID,solver,topology:clothTopology(data.input,data.input.positions,data.input.collarStart,data.input.fabric),dispose(){disposed++},async step(){count++;return {actualGpuReadback:true,frame:count,positions:positions.slice(),fullTriangleAudit:count===1||count%12===0,observedFreeMovement:.002};}};
let created=0;
const s=new MovingSwingContinuity(data,fake,renderer,meta=>{created++;return createMovingJoinedContactBody(data.context,{positions:data.bodyPositions,index:data.bodyIndex},meta)},src);
assert.throws(()=>s.startMotion(),/fully audited/);assert.equal(created,0);
let reply;for(let i=0;i<60;i++)reply=await s.stepStatic();
assert.equal(reply.staticFrame,60);assert(reply.fullAudit);assert.equal(reply.poseToken,exactSwingPoseToken('static',60,0,reply.alignedP,reply.alignedQ));
const rollbackBefore=s.lastFullyAudited();structuredClone(reply,{transfer:[reply.body.buffer,reply.positions.buffer,...reply.upper.map(x=>x.buffer)]});
assert.equal(reply.positions.byteLength,0);assert.deepEqual(s.lastFullyAudited().positions,rollbackBefore.positions);assert.deepEqual(s.lastFullyAudited().body,rollbackBefore.body);assert.equal(s.lastFullyAudited().upper.length,5);
const oldV=velocity.slice(),oldP=positions.slice();s.startMotion();assert.equal(created,1);assert.deepEqual(velocity,oldV);assert.deepEqual(positions,oldP);
await assert.rejects(()=>s.stepMotion(),/SYNTHETIC TEST STOP BEFORE GPU/);assert.equal(motionCalls,1);assert.equal(s.status().phase,'held');assert.deepEqual(velocity,oldV);assert.deepEqual(positions,oldP);
assert.equal(s.lastFullyAudited().phase,'static');assert.equal(s.lastFullyAudited().staticFrame,60);await assert.rejects(()=>s.stepMotion(),/Invalid actual native phase/);s.dispose();assert.equal(disposed,1);
// Dispose while static async in flight: no stale packet and no synthetic native fallback.
data=hydrate(raw);const a2=await exactMovingAnchorData(raw.seed,data),r2=await JoinedRenderAdapter.fromOriginalLegGlb(glb,material);
let resolve;const pendingFake={...fake,solver:{...solver,positions:data.input.positions.slice()},step:()=>new Promise(r=>resolve=r)};
const s2=new MovingSwingContinuity(data,pendingFake,r2,()=>{throw Error('must not create field')},a2);
const pending=s2.stepStatic();s2.dispose();resolve({actualGpuReadback:true,frame:1,positions:pendingFake.solver.positions.slice(),fullTriangleAudit:true,observedFreeMovement:.002});
await assert.rejects(()=>pending,/Invalid actual frozen solver readback/);assert.equal(s2.status().phase,'disposed');assert.equal(s2.lastFullyAudited(),null);
console.log('PASS synthetic protocol only: exact source seed/upper/bind, same solver/ref/velocity preserved, start guard, native real field setup + anchor carry, intentional stop before any motion GPU readback, detached packet does not destroy rollback, dispose in-flight static suppresses stale frame. NOT GPU physics.');
