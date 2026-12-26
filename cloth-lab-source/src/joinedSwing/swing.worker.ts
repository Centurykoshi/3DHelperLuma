/// <reference lib="webworker" />
import {ClothGpu} from '../garment/clothGpu';
import {fetchExact,LIMIT,type Hydrated} from './assets';
import {prepareFrozenJoinedNativeSolver} from './joined_frozen_native_solver';
import type {Request,Reply,Part} from './protocol';
const scope=self as DedicatedWorkerGlobalScope;
let input:Hydrated|null=null,session:ReturnType<typeof prepareFrozenJoinedNativeSolver>|null=null,gpu:ClothGpu|null=null,active=0,frame=0,held=false,queue=Promise.resolve();
function send(r:Reply,transfer:Transferable[]=[]){scope.postMessage(r,transfer)}
function clonePart(positions:Float32Array,index:Uint32Array):Part{return {positions:positions.slice(),index:index.slice()}}
function fail(error:unknown){
 if(held)return;held=true;const rollback=session?.lastFullyAudited();session?.dispose();session=null;const opened=gpu;gpu=null;opened?.device.destroy();
 send({type:'failed',id:active,detail:String(error),rollback},rollback?[rollback.positions.buffer]:[]);
}
async function handle(r:Request){
 if(held||r.id!==active)return;
 if(r.type==='init'){
  if(input)throw Error('Duplicate native initialization');
  input=await fetchExact(r.base);
  const body=clonePart(input.bodyPositions,input.bodyIndex),cloth=clonePart(input.input.positions,input.input.index);
  const upper=input.context.upperActualParts.map((x:{positions:Float32Array;index:Uint32Array})=>clonePart(x.positions,x.index)) as Part[];
  send({type:'seed',id:active,body,cloth,upper},[body.positions.buffer,body.index.buffer,cloth.positions.buffer,cloth.index.buffer,...upper.flatMap(x=>[x.positions.buffer,x.index.buffer])]);return;
 }
 if(!input)throw Error('Native input is not initialized');
 if(r.type==='run'){
  if(session)throw Error('Duplicate native solver initialization');
  if(!scope.navigator.gpu)throw Error('WebGPU unavailable in this browser; no cloth physics has run.');
  const opened=await ClothGpu.open(scope.navigator.gpu);gpu=opened;
  void opened.device.lost.then(x=>{if(gpu===opened)fail('WebGPU device lost: '+x.message)});
  session=prepareFrozenJoinedNativeSolver(opened,input.input,input.context,input.anchors,input.verifiedIdentity);
  send({type:'ready',id:active});return;
 }
 if(!session||r.seq!==frame+1||frame>=LIMIT)throw Error('Invalid frozen native step');
 const response=await session.step();if(held)return;const {positions,actualGpuReadback,...audit}=response;
 if(actualGpuReadback!==true||audit.frame!==frame+1)throw Error('Unexpected native solver result');frame=audit.frame;
 send({type:'frame',id:active,positions,actualGpuReadback:true,audit},[positions.buffer]);
}
scope.onmessage=({data}:MessageEvent<Request>)=>{
 if(!data||!Number.isSafeInteger(data.id)||data.id<=0)return;
 if(data.type==='init'&&active===0)active=data.id;
 if(data.id!==active||held)return;
 queue=queue.then(()=>handle(data)).catch(fail);
};
