/// <reference lib="webworker" />
/** Isolated actual native moving Swing worker. Ordinary and frozen diagnostic workers unchanged. */
import {MeshStandardMaterial} from 'three';
import {ClothGpu} from '../garment/clothGpu';
import {verifyBuffers,ASSETS,hydrate,type AssetBuffers,type Hydrated} from '../joinedSwing/assets';
import {prepareFrozenJoinedNativeSolver} from '../joinedSwing/joined_frozen_native_solver';
import {createMovingJoinedContactBody} from '../joinedSwing/joined_moving_contact_body';
import {JoinedRenderAdapter} from './joinedRenderAdapter';
import {MovingSwingContinuity,exactMovingAnchorData,type AtomicSwingFrame} from './movingSwingContinuity';
const scope=self as DedicatedWorkerGlobalScope;
type Request={id:number;seq:number;type:'init';base:string;legGlb:string}|{id:number;seq:number;type:'run'|'static-step'|'start-motion'|'motion-step'|'dispose'};
let generation=0,sequence=0,busy=false,held=false,initialized=false,paused=false;
let gpu:ClothGpu|null=null,renderer:JoinedRenderAdapter|null=null,material:MeshStandardMaterial|null=null,data:Hydrated|null=null,anchorData:Awaited<ReturnType<typeof exactMovingAnchorData>>|null=null,session:MovingSwingContinuity|null=null;
function buffers(p:AtomicSwingFrame):Transferable[]{return [p.body.buffer,p.positions.buffer,...p.upper.map(x=>x.buffer)] as Transferable[];}
function send(type:string,id:number,seq:number,extra:Record<string,unknown>={},transfer:Transferable[]=[]){scope.postMessage({type,id,seq,...extra},transfer)}
function release(){session?.dispose();if(!session)renderer?.dispose();session=null;renderer=null;material?.dispose();material=null;gpu?.device.destroy();gpu=null;}
function fail(e:unknown,id=generation,seq=sequence){if(held)return;held=true;const rollback=session?.lastFullyAudited()??null;release();send('held',id,seq,{detail:String(e),rollback},rollback?buffers(rollback):[]);}
function check(id:number){if(held||id!==generation)throw Error('Stale native generation');}
async function handle(r:Request){
 if(r.type==='dispose'){held=true;release();return}
 if(r.type==='init'){
  if(initialized||r.seq!==1)throw Error('Invalid native init sequence');
  const base=new URL(r.base),leg=new URL(r.legGlb);
  if(base.origin!==location.origin||!base.pathname.endsWith('/native/')||leg.origin!==location.origin||!leg.pathname.endsWith('/models/legs.glb'))throw Error('Native assets must use their same-origin exact paths');
  const entries=await Promise.all((Object.keys(ASSETS)as (keyof typeof ASSETS)[]).map(async k=>{const response=await fetch(new URL(ASSETS[k][0],base));if(!response.ok)throw Error('Missing true native Swing asset '+k);return [k,await response.arrayBuffer()]as const}));
  const raw=Object.fromEntries(entries)as AssetBuffers;await verifyBuffers(raw);check(r.id);data=hydrate(raw);anchorData=await exactMovingAnchorData(raw.seed,data);check(r.id);
  const glb=await fetch(leg);if(!glb.ok)throw Error('Original lower native model missing');
  material=new MeshStandardMaterial({vertexColors:true});const candidate=await JoinedRenderAdapter.fromOriginalLegGlb(await glb.arrayBuffer(),material);if(held||r.id!==generation){candidate.dispose();return}renderer=candidate;
  const body={positions:data.bodyPositions.slice(),index:data.bodyIndex.slice()},cloth={positions:data.input.positions.slice(),index:data.input.index.slice()};
  const upper=data.context.upperActualParts.map((x:{joint:number;positions:Float32Array;index:Uint32Array})=>({joint:x.joint,positions:x.positions.slice(),index:x.index.slice()}));
  initialized=true;send('seed',r.id,r.seq,{body,cloth,upper,scope:'Actual approved starting geometry; not yet simulated'},[body.positions.buffer,body.index.buffer,cloth.positions.buffer,cloth.index.buffer,...upper.flatMap(x=>[x.positions.buffer,x.index.buffer])] as Transferable[]);return;
 }
 if(!initialized||!data||!renderer||!anchorData)throw Error('Missing exact native setup');
 if(r.type==='run'){
  if(session||gpu)throw Error('Native solver already exists');if(!scope.navigator.gpu)throw Error('Actual WebGPU unavailable; no cloth physics has run.');
  const opened=await ClothGpu.open(scope.navigator.gpu);if(held||r.id!==generation){opened.device.destroy();return}gpu=opened;
  void opened.device.lost.then(x=>{if(gpu===opened)fail('Actual WebGPU device lost: '+x.message)});
  const native=prepareFrozenJoinedNativeSolver(opened,data.input,data.context,data.anchors,data.verifiedIdentity);
  const exact=data;
  try{session=new MovingSwingContinuity(exact,native,renderer,meta=>createMovingJoinedContactBody(exact.context,{positions:exact.bodyPositions,index:exact.bodyIndex},meta),anchorData)}catch(e){native.dispose();throw e}
  send('ready',r.id,r.seq,{scope:'Original native GPU solver initialized; static motion not yet read back'});return;
 }
 if(!session)throw Error('No original native solver');
 if(r.type==='start-motion'){session.startMotion();send('motion-ready',r.id,r.seq,{status:session.status(),scope:'Continuing same actual solver after full static audit. No pose step run yet.'});return}
 const packet=r.type==='static-step'?await session.stepStatic():r.type==='motion-step'?await session.stepMotion():null;
 if(!packet)throw Error('Unsupported native moving Swing request');check(r.id);
 send('frame',r.id,r.seq,{packet,status:session.status()},buffers(packet));
}
scope.onmessage=({data:r}:MessageEvent<Request>)=>{
 if(!r||!Number.isSafeInteger(r.id)||r.id<=0||!Number.isSafeInteger(r.seq)||r.seq<=0)return;
 if(!generation&&r.type==='init')generation=r.id;
 if(r.id!==generation||held)return;
 if(r.type==='dispose'){held=true;paused=true;release();return}
 if(!['init','run','static-step','start-motion','motion-step'].includes(r.type)||r.seq!==sequence+1||busy||paused){fail('Invalid native sequence or concurrent request',r.id,r.seq);return}
 sequence=r.seq;busy=true;void handle(r).catch(e=>{if(!held)fail(e,r.id,r.seq)}).finally(()=>{busy=false});
};
