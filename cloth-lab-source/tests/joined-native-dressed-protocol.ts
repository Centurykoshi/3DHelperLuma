// @ts-nocheck
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hydrateJoinedRecipe,JOINED_PACKETS} from '../src/joinedFullBody/recipePackets';
import {ASSETS} from '../src/joinedSwing/assets';
import {ClothSurface} from '../src/garment/ClothSurface';
import {FABRIC_ID,poseArrays} from '../src/garment/clothProtocol';
import {verifyJoinedDressedGarment,verifyJoinedDressedFrame,joinedNativePoseToken} from '../src/joinedFullBody/NativeJoinedDisplay';
const raw=f=>{const b=readFileSync('skirt-public/joined/native/'+f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
for(const kind of Object.keys(JOINED_PACKETS)){
 const packet=JOINED_PACKETS[kind],x=await hydrateJoinedRecipe(kind,{seed:raw(packet.filename),body:raw(ASSETS.body[0]),index:raw(ASSETS.index[0]),weights:raw(ASSETS.weights[0])});
 const surface=new ClothSurface(x.mesh,x.fabric.thickness),count=surface.cut.vertex.length;
 const meta={bodyId:x.identity.bodyId,bodySHA256:x.identity.bodySHA256,recipeId:x.identity.recipeId},upper=x.context.upperActualParts;
 const g={crevice:.007,index:surface.cut.index,parts:[{material:'cloth',start:0,count:surface.cut.index.length}],uv:surface.cut.uv,joints:new Uint16Array(count*4),weights:new Float32Array(count*4),lineIds:surface.foldIds(FABRIC_ID),sheet:x.mesh.sheet,trims:{collar:null,buttons:new Uint32Array(),anchors:new Uint32Array()},joinedBody:{...meta,bodyIndex:x.bodyIndex,upperIndices:upper.map(p=>p.index),upperVertexCounts:upper.map(p=>p.positions.length/3)}};
 assert.equal(verifyJoinedDressedGarment(g,kind),count);
 const pose=poseArrays(x.pattern),f={pattern:1,particles:x.mesh.positions,pose,positions:new Float32Array(count*3),normals:new Float32Array(count*3),joinedBody:{...meta,positions:x.bodyPositions,upper:upper.map(p=>p.positions),nativePoseToken:joinedNativePoseToken(meta.bodyId,meta.recipeId,pose),audit:{passed:true,full:true,actualGpuReadback:true}}};
 assert(verifyJoinedDressedFrame(g,f,kind)); // Synthetic frame admission test only, zero arrays never actually displayed.
 assert.throws(()=>verifyJoinedDressedFrame(g,{...f,joinedBody:{...f.joinedBody,nativePoseToken:'old'}},kind));
 assert.throws(()=>verifyJoinedDressedFrame(g,{...f,joinedBody:{...f.joinedBody,audit:{passed:true,full:true,actualGpuReadback:false}}},kind));
 assert.throws(()=>verifyJoinedDressedFrame(g,{...f,positions:new Float32Array(3)},kind));
 assert.throws(()=>verifyJoinedDressedGarment({...g,joinedBody:{...g.joinedBody,bodyId:'legacy'}},kind));
 console.log(kind+' original native DressedGarment surface index/UV + exact joined body topology, matched actual-pose token schema, stale/invalid/noGPU rejection PASS; synthetic frame admission only, no display/GPU claim.');
}
