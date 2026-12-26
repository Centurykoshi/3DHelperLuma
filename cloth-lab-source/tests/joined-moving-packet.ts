// @ts-nocheck
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JoinedSession,MOVING_SWING,SWING_ROUTE_ID} from '../src/joinedFullBody/session';
import {verifiedMovingPacket,sameFloat} from '../src/joinedFullBody/movingAdapter';
const j=JSON.parse(readFileSync('skirt-public/joined/native/native-swing-side-paper-candidate.json','utf8'));
const bytes=(f,T)=>{const b=readFileSync('skirt-public/joined/native/'+f);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))};
const body=bytes('actual-joined-positions.f32',Float32Array),bodyIndex=bytes('actual-joined-index.u32',Uint32Array),cloth=Float32Array.from(j.positions),clothIndex=Uint32Array.from(j.index);
const upper=Array.from({length:5},()=>new Float32Array(9)),q=Array.from({length:17},()=>[0,0,0,1]),p=Array.from({length:17},()=>[0,0,0]);
const topo={body:bodyIndex,cloth:clothIndex,upper:Array.from({length:5},()=>Uint32Array.of(0,1,2)),upperVertexCounts:[3,3,3,3,3]};
function packet(staticFrame,nativeMotionFrame,motion){
 const phase=motion?'motion':'static',poseToken=JSON.stringify([SWING_ROUTE_ID,phase,staticFrame,nativeMotionFrame,p,q]),full=motion?(nativeMotionFrame===1||nativeMotionFrame%8===0):staticFrame===1||staticFrame%12===0;
 return {recipeId:MOVING_SWING.recipeId,bodyId:MOVING_SWING.contactBodyId,seedHash:MOVING_SWING.seedSHA256,routeId:SWING_ROUTE_ID,phase,staticFrame,nativeMotionFrame,poseToken,bodyPoseToken:poseToken,clothPoseToken:poseToken,colliderVersion:motion?MOVING_SWING.fieldVersion:'joined-frozen-contact-007-v1',body:body.slice(),positions:cloth.slice(),upper:upper.map(a=>a.slice()),alignedP:p,alignedQ:q,actualGpuReadback:true,fullAudit:full,audit:{degenerate:0,full,fullTriangleAudit:full,minVertexVisible:.007,minEdgeVisible:full?.007:null,minCentroidVisible:full?.007:null,pinMax:0,maxVel:.05,maxVelocity:.05,minRestRatio:.686,maxRestRatio:1.234,observedFreeMovement:.002}};
}
const s=new JoinedSession(1,MOVING_SWING,topo);
for(let n=1;n<=60;n++){s.begin('step-static');const raw=packet(n,0,false),f=verifiedMovingPacket(raw,1,n);assert(s.accept(f));assert(sameFloat(s.activeFrame.body,body));}
for(let n=1;n<=80;n++){s.begin(n===1?'start-mild-twist':'step-native-motion');const raw=packet(60,n,true),f=verifiedMovingPacket(raw,1,60+n);assert(s.accept(f));assert.equal(f.phase,n<=40?'motion-out':'motion-return');assert.equal(f.routeId,SWING_ROUTE_ID)}
assert.equal(s.activeFrame.nativeMotionFrame,80);assert.equal(s.activeFrame.audit.full,true);assert.throws(()=>s.begin('step-native-motion'));
const bad=packet(60,1,true);assert.throws(()=>verifiedMovingPacket({...bad,bodyPoseToken:'same?',clothPoseToken:'same?',poseToken:'same?'},1,61));assert.throws(()=>verifiedMovingPacket({...bad,colliderVersion:'joined-frozen-contact-007-v1'},1,61));assert.throws(()=>verifiedMovingPacket({...bad,audit:{...bad.audit,minEdgeVisible:-.01}},1,61));
assert.throws(()=>verifiedMovingPacket({...bad,actualGpuReadback:false},1,61));
console.log('PASS exact seed hash/body topology plus SYNTHETIC 60 static + 80 moving packet ownership, exact pose signature/field/recipe/phase, full audit schedule, no-GPU/invalid full collision rejection. No actual GPU movement claim.');
