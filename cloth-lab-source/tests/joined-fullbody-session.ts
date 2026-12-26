// @ts-nocheck
import assert from 'node:assert/strict';
import {JoinedSession,FROZEN_SWING,JOINED_RENDER_BODY_ID,JOINED_CONTACT_BODY_ID,JOINED_BODY_SHA256,registryRecipe,joinedArchiveKey,nativePoseToken} from '../src/joinedFullBody/session';
const r=FROZEN_SWING,t={body:new Uint32Array(21280*3),cloth:new Uint32Array(7880*3),upper:Array.from({length:5},()=>new Uint32Array(3)),upperVertexCounts:[3,3,3,3,3]};
const s=new JoinedSession(9,r,t);
assert.throws(()=>s.begin('start-mild-twist'),/not independently approved/);
assert.throws(()=>joinedArchiveKey(r,'a'.repeat(64),'stand'));
assert.throws(()=>registryRecipe({...r,fieldVersion:'unapproved'}));
assert.throws(()=>registryRecipe({...r,bodyId:'old-body'}));
function frame(generation,sequence,phase,staticFrame,nativeMotionFrame,routeId,full,recipe=r){
 const q=new Float32Array(68);for(let i=3;i<68;i+=4)q[i]=1;
 const f={generation,sequence,recipe,routeId,phase,staticFrame,nativeMotionFrame,actualGpuReadback:true,body:new Float32Array(10642*3).fill(sequence),cloth:new Float32Array(4070*3).fill(sequence),upper:Array.from({length:5},()=>new Float32Array(9).fill(sequence)),q,p:new Float32Array(51),audit:{full,passed:true,finite:true,minBodyGapM:.007,pinMaxM:0,maxVelocity:.1,minRestRatio:.686,maxRestRatio:1.234}};
 const token=nativePoseToken(f);return {...f,bodyPoseToken:token,clothPoseToken:token};
}
for(let n=1;n<=60;n++){const c=s.begin('step-static'),f=frame(9,c.sequence,'static',n,0,null,n===1||n%12===0);assert.throws(()=>s.begin('step-static'));assert.equal(s.accept({...f,generation:8}),false);assert.equal(s.accept({...f,sequence:n+1}),false);assert(s.accept(f));assert.equal(s.activeFrame.body[0],s.activeFrame.cloth[0]);assert.equal(s.activeFrame.sequence,n)}
assert.throws(()=>s.begin('step-static'));assert.throws(()=>s.begin('start-mild-twist'));assert.equal(s.activeFrame.staticFrame,60);
// Synthetic future manifest for transport gate only. Production registry remains static.
const m={...r,fieldVersion:'SYNTHETIC-unapproved',route:{id:'synthetic-route',proofSHA256:'a'.repeat(64),nativeFrames:5,outFrames:3,fullAuditEvery:3},capabilities:{...r.capabilities,nativeMotion:true}};
assert.throws(()=>new JoinedSession(10,m,t));const future=new JoinedSession(10,m,t,[m]);
for(let n=1;n<=60;n++){const c=future.begin('step-static');assert(future.accept(frame(10,c.sequence,'static',n,0,null,n===1||n%12===0,m)))}
const makeReady=(gen)=>{const q=new JoinedSession(gen,m,t,[m]);for(let n=1;n<=60;n++){const c=q.begin('step-static');assert(q.accept(frame(gen,c.sequence,'static',n,0,null,n===1||n%12===0,m)))}return q};
const bad=makeReady(11),b=bad.begin('start-mild-twist'),badf=frame(11,b.sequence,'motion-out',60,1,'synthetic-route',true,m);
assert.throws(()=>bad.accept({...badf,clothPoseToken:'stale-body'}));assert(bad.held);assert.equal(bad.activeFrame.sequence,60);
const noGpu=makeReady(12),c=noGpu.begin('start-mild-twist');assert.throws(()=>noGpu.accept({...frame(12,c.sequence,'motion-out',60,1,'synthetic-route',true,m),actualGpuReadback:false}));assert(noGpu.held);assert.equal(noGpu.activeFrame.sequence,60);
const wrongPhase=makeReady(13),phaseCmd=wrongPhase.begin('start-mild-twist');assert.throws(()=>wrongPhase.accept(frame(13,phaseCmd.sequence,'motion-return',60,1,'synthetic-route',true,m)));assert(wrongPhase.held);
const forged=makeReady(14),forgeCmd=forged.begin('start-mild-twist'),forgedFrame=frame(14,forgeCmd.sequence,'motion-out',60,1,'synthetic-route',true,m);
assert.throws(()=>forged.accept({...forgedFrame,bodyPoseToken:'same-but-invalid',clothPoseToken:'same-but-invalid'}));assert(forged.held);
const cmd=future.begin('start-mild-twist');const first=frame(10,cmd.sequence,'motion-out',60,1,'synthetic-route',true,m);
assert(future.accept(first));assert.throws(()=>future.begin('start-mild-twist'));
for(let n=2;n<=4;n++){const c=future.begin('step-native-motion');assert(future.accept(frame(10,c.sequence,n<4?'motion-out':'motion-return',60,n,'synthetic-route',n===3,m)))}
assert.equal(future.activeFrame.nativeMotionFrame,4);const rb=future.hold();assert.equal(rb.nativeMotionFrame,3);assert.equal(rb.body[0],rb.cloth[0]);assert.equal(rb.upper[2][0],rb.body[0]);assert.equal(rb.bodyPoseToken,rb.clothPoseToken);
rb.audit.pinMaxM=99;rb.recipe.recipeId='changed';rb.body[0]=99;assert.equal(future.activeFrame.audit.pinMaxM,0);assert.equal(future.activeFrame.recipe.recipeId,m.recipeId);assert.equal(future.activeFrame.body[0],future.activeFrame.cloth[0]);assert.throws(()=>future.begin('step-native-motion'));
assert.equal(r.bodyId,JOINED_RENDER_BODY_ID);assert.equal(r.contactBodyId,JOINED_CONTACT_BODY_ID);assert.equal(r.bodySHA256,JOINED_BODY_SHA256);
console.log(JSON.stringify({scope:'Synthetic transport/identity/atomic matching frame ownership only. Moving native registry remains unapproved in production contract.',actualFrozenRecipe:r.recipeId,staticFrame60:true,oldBodyRejected:true,wrongFieldRejected:true,staleGenerationRejected:true,duplicateOutstandingRejected:true,wrongPoseTokenRejected:true,noGpuReadbackRejected:true,atomicRollback:3,archiveDisabled:true}));
