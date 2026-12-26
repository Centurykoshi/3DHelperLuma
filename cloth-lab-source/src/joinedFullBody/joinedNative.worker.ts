/// <reference lib="webworker" />
/** Joined-only worker using the ORIGINAL native ClothRequest and ClothSimulation
 * dress/prepareStanding/step/restart workflow. No init/run diagnostic protocol,
 * no alternate cloth solver, no old figure/body fallback. The old ordinary
 * cloth.worker.ts and ClothSimulation.ts remain byte-identical.
 */
import {preparedKey} from '../garment/preparedStanding';
import {readStand,saveStand} from '../garment/standStore';
import {initialStand} from './initialStand';
import {gatherSwing} from './swingCut';
import {createFrames} from '../torso/skeleton';
import {Vector3} from 'three';
import {ClothGpu,GpuOpenError} from '../garment/clothGpu';
import {FABRIC_ID,poseArrays,type ClothRequest,type ClothResponse,type DressedFrame,type DressedGarment,type ClothFailure,type PoseArrays} from '../garment/clothProtocol';
import {ClothSimulation} from '../garment/NativeJoinedClothSimulation';
import {defaultTuning} from '../garment/garments';
import {WIND_FROM,WIND_SPEED} from '../garment/Wind';
import {INFLUENCES} from '../torso/skinning';
import {fetchJoinedRecipe,type HydratedJoinedRecipe} from './recipePackets';
import {createNativeStandEvaluation} from '../experiment/nativeStandEvaluation';
import {createJoinedNativeClothBodyProvider,type JoinedNativeBody,type JoinedNativeClothBodyProvider} from '../joinedSwing/createJoinedNativeClothBodyProvider';
import {JoinedContactError,JoinedNativeAudit,type JoinedNativeAuditReceipt} from './nativeJoinedAudit';
const gravity=new Vector3(0,-9.8,0);
type JoinedFrame=DressedFrame&{joinedBody:{bodyId:string;bodySHA256:string;recipeId:string;positions:Float32Array;upper:Float32Array[];nativePoseToken:string;audit:JoinedNativeAuditReceipt}};
type JoinedGarment=DressedGarment&{joinedBody:{bodyId:string;bodySHA256:string;recipeId:string;bodyIndex:Uint32Array;upperIndices:Uint32Array[];upperVertexCounts:number[]}};
interface NativeJoinedSimulation{ id:number;cloth:ClothSimulation;recipe:HydratedJoinedRecipe;provider:JoinedNativeClothBodyProvider;audit:JoinedNativeAudit;restart:()=>void; }
let simulation:NativeJoinedSimulation|null=null,gpu:ClothGpu|null=null;
const scope=self as DedicatedWorkerGlobalScope;
const post=(r:ClothResponse,transfer:Transferable[]=[])=>(scope.postMessage(r,transfer));
const dispose=()=>{if(simulation){simulation.cloth.dispose();simulation.provider.dispose();simulation=null}};
const buffer=(a:ArrayBufferLike)=>a as ArrayBuffer;
const sameArray=(a:ArrayLike<number>,b:ArrayLike<number>)=>a.length===b.length&&Array.prototype.every.call(a,(x:number,i:number)=>Object.is(x,b[i]));
const samePose=(a:PoseArrays,b:PoseArrays)=>a.stool===b.stool&&a.board===b.board&&a.fixedSeat===b.fixedSeat&&sameArray(a.q,b.q)&&sameArray(a.p,b.p);
const nativePoseToken=(id:string,recipe:string,p:PoseArrays)=>JSON.stringify([id,recipe,Array.from(p.q),Array.from(p.p),p.stool,p.board,p.fixedSeat]);
function gather(values:ArrayLike<number>,size:number,indices:Uint32Array){const out=new Float32Array(indices.length*size);for(let i=0;i<indices.length;i++)for(let k=0;k<size;k++)out[i*size+k]=values[indices[i]*size+k];return out}
function joinedBody(s:NativeJoinedSimulation){return s.cloth.body as JoinedNativeBody}
function frameOf(s:NativeJoinedSimulation):{frame:JoinedFrame;transfer:Transferable[]}{
 const {cloth,recipe,audit}=s,{surface}=cloth,{pattern,particles,pose}=cloth.snapshot(),{vertex}=surface.cut;
 const body=joinedBody(s),real=body.renderFrame();
 if(real.alignedP.some((v,j)=>v.some((x,k)=>Math.abs(x-cloth.pose.p[j].getComponent(k))>1e-8))||
    real.alignedQ.some((v,j)=>v.some((x,k)=>Math.abs(x-cloth.pose.q[j].toArray()[k])>1e-8))||
    pose.stool!==real.stool||pose.board!==real.board||pose.fixedSeat!==real.fixedSeat||!sameArray(real.bodyPositions,body.currentBodyPositions()))throw Error('Actual native joined pose/source frame mismatch');
 const receipt=audit.receipt(particles),joinedBodyFrame={bodyId:recipe.identity.bodyId,bodySHA256:recipe.identity.bodySHA256,recipeId:recipe.identity.recipeId,positions:real.bodyPositions,upper:real.upper.map(x=>x.positions),nativePoseToken:nativePoseToken(recipe.identity.bodyId,recipe.identity.recipeId,pose),audit:receipt};
 // Original native source gather from actual ClothSurface, no reskin or synthetic fallback.
 const frame:JoinedFrame={positions:gather(surface.positions,3,vertex),normals:gather(surface.normals,3,surface.normalOf),pattern,particles,pose,joinedBody:joinedBodyFrame};
 const transfer=[buffer(particles.buffer),buffer(frame.positions.buffer),buffer(frame.normals.buffer),buffer(pose.q.buffer),buffer(pose.p.buffer),buffer(joinedBodyFrame.positions.buffer),...joinedBodyFrame.upper.map(p=>buffer(p.buffer))];
 return {frame,transfer};
}
function garmentOf(s:NativeJoinedSimulation):JoinedGarment{
 const {cloth,recipe}=s,{surface,body,source,mesh}=cloth,{cut,skin}=surface,{index,uv}=cut,real=joinedBody(s).renderFrame();
 if(cloth.collar||cloth.belt||cloth.holes||cloth.lap||mesh.fasteners.length)throw Error('Unverified native joined trims');
 // Exactly the original native garmentOf mapping for a plain sewn dress.
 return {crevice:body.crevice,index:index.slice(),parts:[{material:'cloth',start:0,count:index.length}],uv:uv.slice(),
  joints:Uint16Array.from(gather(skin.joints,INFLUENCES,source)),weights:gather(skin.weights,INFLUENCES,source),
  lineIds:surface.foldIds(FABRIC_ID+1),sheet:mesh.sheet,trims:{collar:null,buttons:mesh.buttons,anchors:new Uint32Array(0)},
  joinedBody:{bodyId:recipe.identity.bodyId,bodySHA256:recipe.identity.bodySHA256,recipeId:recipe.identity.recipeId,bodyIndex:recipe.bodyIndex.slice(),upperIndices:real.upper.map(p=>p.index.slice()),upperVertexCounts:real.upper.map(p=>p.positions.length/3)}};
}
async function openGpu():Promise<ClothGpu>{
 if(!scope.navigator.gpu)throw new Error('Actual WebGPU unavailable for native joined cloth');
 const opened=await ClothGpu.open(scope.navigator.gpu);gpu=opened;
 void opened.device.lost.then(()=>{if(gpu!==opened)return;gpu=null;dispose();post({type:'lost'});});return opened;
}
function approvedDress(data:Extract<ClothRequest,{type:'dress'}>){
 // First supported true authored Stand is exact measured Swing; Aline only after
 // its independent actual authored Stand pin/field clearance and source checks.
 if(data.kind!=='swing'||data.upperFigure!=='female'||data.restore||data.unbuttoned||data.pleatedLength!==null||
    data.fullBodyFit!==undefined||data.fullBodyFitVersion!==undefined||data.dressFit!==undefined||
    data.tuning.stiffness!==defaultTuning('swing').stiffness||data.tuning.sharpness!==defaultTuning('swing').sharpness)
   throw Error('Joined native recipe/fit/tuning/restore not supported');
}
async function handle(data:ClothRequest,cold=false):Promise<void>{
 if(data.type==='dress'){
  approvedDress(data);
  if(!scope.navigator.gpu){post({type:'unavailable',id:data.id,failure:{reason:'unsupported',detail:'WorkerNavigator.gpu missing; no native joined physics has run'}});return}
  const base=new URL('../joined/native/',scope.location.href).href;
  const [opened,recipe,legs]=await Promise.all([gpu??openGpu(),fetchJoinedRecipe('swing',base),
    fetch(new URL('../models/legs.glb',scope.location.href)).then(r=>{if(!r.ok)throw Error('Native legs unavailable');return r.arrayBuffer()})]);
  if(data.fullerSwing)gatherSwing(recipe);
  const config=await createNativeStandEvaluation(recipe,legs);
  if(gpu!==opened){config.dispose();return}
  const provider=createJoinedNativeClothBodyProvider(recipe,config);
  dispose();
  // Existing original native auto-dress, body/guards injected only here.
  let cloth:ClothSimulation|null=null;
  const audit=new JoinedNativeAudit(recipe,(x,y,z)=>{
   if(!cloth)throw Error('Actual joined native body not constructed');return (cloth.body as JoinedNativeBody).visibleDistance(x,y,z);
  });
  try{
   cloth=new ClothSimulation(opened,recipe.mesh,recipe.fabric,0,{bodyProvider:provider,exactInput:recipe.input,
    auditReadback:(solver,body,phase)=>audit.readback(solver,body,phase),
    auditSurface:(surface)=>{if(cloth)audit.surface(surface)}});
   const {constraints,stand}=cloth.standingIdentity();
   const key=preparedKey(recipe.mesh,{...data,sleeve:"short",fit:"regular"},recipe.fabric,constraints,stand,JSON.stringify(['joined-v5',provider.id,recipe.identity,!!data.fullerSwing]));
   const local=cold?undefined:await readStand(key);
   const saved=cold?undefined:local??await initialStand(base,key,!!data.fullerSwing);
   const {restart,hit,checkpoint,advances}=await cloth.prepareStandingCached(gravity,saved).catch(error=>{
    if(saved)void saveStand(key);
    throw error;
   });
   if(gpu!==opened){cloth.dispose();provider.dispose();return}
   simulation={id:data.id,cloth,recipe,provider,audit,restart};
   const {frame,transfer}=frameOf(simulation);
   if(!frame.joinedBody.audit.full)throw Error('Actual native authored Stand must be fully audited');
   if(!hit||!local)void saveStand(key,checkpoint);
   Object.assign(frame.joinedBody,{cacheHit:hit,advances});
   post({type:'dressed',id:data.id,garment:garmentOf(simulation),frame},transfer);
   }catch(e){
   if(simulation?.cloth===cloth)dispose();else{cloth?.dispose();provider.dispose()}
   if(!cold&&e instanceof JoinedContactError)return handle(data,true);
   throw e;
  }
  return;
 }
 if(!simulation||simulation.id!==data.id){post({type:'stepped',id:data.id,frame:null});return}
 const s=simulation,cloth=s.cloth;
 if(data.grab||data.restart==='frontSeat'||data.restart==='drape')throw Error('Joined arbitrary grip/floor pose not yet supported');
 if(!Number.isFinite(data.dt)||data.dt<=0||!Number.isFinite(data.wind.speed)||data.wind.speed<WIND_SPEED.min||data.wind.speed>WIND_SPEED.max||!WIND_FROM.some(x=>x.azimuth===data.wind.azimuth))throw Error('Invalid native joined time or Wind state');
 const standing=s.provider.standingFrames(),approved=poseArrays(standing);
 if(!data.route.length||data.route.some(p=>!samePose(p,approved)))throw Error('Only actual authored native Stand supported for this joined recipe');
 // Standard original native restart/redrape, queue head and step. No special Run.
 if(data.restart==='standing')s.restart();
 const rewind=cloth.recoveryPoint();
 const advance=async(dt:number,lift:boolean)=>{
 if(lift)await cloth.redrape(gravity);
 for(const p of data.route){
  const preset=p.armPreset??'stand';
  if(!['stand','relaxed','open'].includes(preset))throw Error('Unsupported arm pose');
  const target=preset==='stand'?standing:s.provider.interpolate(s.recipe.pattern,standing,preset==='open'?0:.5,createFrames(standing.figure));
  cloth.head(target);
 }
 return cloth.step(gravity,dt,data.wind,null);
 };
 let recovery:string|undefined;
 let moved=false;
 try{
  moved=await advance(data.dt,data.restart==='lift');
 }catch(e){
  if(!(e instanceof JoinedContactError))throw e;
  rewind();
  try{
   // Retry with two substeps and no lift impulse. Reject the failed
   // geometry entirely, including any velocity from that step.
   moved=await advance(Math.min(data.dt,1/300),false);
   if(!moved)throw e;
  }catch(retry){
   if(!(retry instanceof JoinedContactError))throw retry;
   s.restart();
   moved=true;
   recovery=retry.message;
  }
 }
 if(!moved){post({type:'stepped',id:data.id,frame:null});return}
 const {frame,transfer}=frameOf(s);
 if(recovery)Object.assign(frame.joinedBody,{recovery});
 post({type:'stepped',id:data.id,frame},transfer);
}
let queue=Promise.resolve();
scope.onmessage=({data}:MessageEvent<ClothRequest>)=>{
 queue=queue.then(()=>handle(data)).catch((error:unknown)=>{
  if(error instanceof DOMException&&error.name==='AbortError')return;
  dispose();if(gpu){const device=gpu.device;gpu=null;device.destroy()}
  const failure:ClothFailure=error instanceof GpuOpenError?{reason:error.reason,detail:error.message}:{reason:'simulation',detail:String(error)};
  post({type:'unavailable',id:data.id,failure});
 });
};
