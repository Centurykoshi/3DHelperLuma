/** Isolated native live solver continuity for one source-bounded chest-only route.
 * Never use with a legacy garment or normal mode. No precomputed motion playback:
 * current body comes from native FK/source mesh evaluation, cloth from original GPU ClothSolver.
 */
import {Vector3,Quaternion} from 'three';
import {FIGURES,type Figure} from '../torso/figures';
import {createFrames,restFrames} from '../torso/skeleton';
import {LinearBlendSkin} from '../torso/skinning';
import type {BodyShape} from '../torso/bodyShape';
import type {ClothSolver,Anchors} from '../garment/ClothSolver';
import type {Hydrated} from '../joinedSwing/assets';
import {BODY_ID,RECIPE_ID,ASSETS} from '../joinedSwing/assets';
import {prepareFrozenJoinedNativeSolver} from '../joinedSwing/joined_frozen_native_solver';
import type {JoinedRenderAdapter,ExperimentRenderFrame} from './joinedRenderAdapter';
import {mildSwingFrame,SWING_ROUTE_ID,SWING_ROUTE_DT,SWING_ROUTE_STEPS,routeShare} from './mildSwingRoute';

const STATIC_FINAL=60,FULL_INTERVAL=8;
const lower=restFrames(FIGURES.lower);
type Meta={step:number;alignedP:readonly number[][];alignedQ:readonly number[][];lowerNativeP:number[][];lowerNativeQ:number[][];stool:0;board:false;fixedSeat:false;rootRise:number;time:number;share:number};
export function movingFrameMeta(step:number,render:ExperimentRenderFrame):Meta{
 if(render.rootRise!==0||render.stool!==0||render.board||render.fixedSeat)throw Error('Unexpected unsupported lower/seat frame');
 return {step,alignedP:render.alignedP,alignedQ:render.alignedQ,lowerNativeP:lower.p.map(p=>p.toArray()),lowerNativeQ:lower.q.map(q=>q.toArray()),stool:0,board:false,fixedSeat:false,rootRise:0,time:step*SWING_ROUTE_DT,share:routeShare(step)};
}
export interface MovingContact {
 // Direct native BodyContacts/ClothSolver contract only. This is not a legacy BodyShape implementation.
 body:Pick<BodyShape,'stationary'|'pose'|'crevice'|'sample'|'carry'|'normal'|'gradient'|'distance'|'moved'>;
 setFrame(meta:Meta,positions:Float32Array):unknown;
 visibleDistance(x:number,y:number,z:number):number;
 runtime:{distance(x:number,y:number,z:number):number;reach:number;crevice:number;thickness:number};currentPositions():Float32Array;
 frameInfo():{frame:number;stationary:boolean};holdEndpoint():void;
}
type ContactFactory=(meta:Meta)=>MovingContact;
type FrozenSession=ReturnType<typeof prepareFrozenJoinedNativeSolver>;
export type AtomicSwingFrame={
 recipeId:typeof RECIPE_ID;bodyId:typeof BODY_ID;seedHash:typeof ASSETS.seed[1];routeId:typeof SWING_ROUTE_ID;
 phase:'static'|'motion';staticFrame:number;nativeMotionFrame:number;poseToken:string;bodyPoseToken:string;clothPoseToken:string;colliderVersion:string;
 body:Float32Array;positions:Float32Array;upper:Float32Array[];alignedP:readonly number[][];alignedQ:readonly number[][];
 actualGpuReadback:true;fullAudit:boolean;audit:{[key:string]:unknown};
};
type AnchorData={joints:Uint16Array;weights:Float32Array;anchors:Anchors};
export async function exactMovingAnchorData(seed:ArrayBuffer,frozen:Hydrated):Promise<AnchorData>{
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',seed)),x=>x.toString(16).padStart(2,'0')).join('');
 if(sha!==ASSETS.seed[1])throw Error('Unverified native moving anchor packet');
 const raw=JSON.parse(new TextDecoder().decode(seed)),joints=Uint16Array.from(raw.joints),weights=Float32Array.from(raw.weights);
 const n=frozen.input.positions.length/3;
 if(raw.joints.length!==n*4||raw.weights.length!==n*4||raw.joints.some((x:number)=>!Number.isInteger(x)||x<0||x>=17)||raw.weights.some((x:number)=>!Number.isFinite(x)||x<0||x>1))throw Error('Invalid actual source anchor weights');
 for(let i=0;i<n;i++)if(Math.abs(weights.subarray(4*i,4*i+4).reduce((a,b)=>a+b,0)-1)>1e-6)throw Error('Actual source anchor weights not normalized');
 for(const [source,actual]of [[raw.anchors,frozen.anchors.position],[raw.anchorNormal,frozen.anchors.normal],[raw.slide,frozen.anchors.slide]] as const)if(!same(Float32Array.from(source),actual))throw Error('Actual frozen anchor data identity differs');
 return {joints,weights,anchors:frozen.anchors};
}
const same=(a:ArrayLike<number>,b:ArrayLike<number>)=>a.length===b.length&&Array.prototype.every.call(a,(x:number,i:number)=>Object.is(x,b[i]));
export function exactSwingPoseToken(phase:'static'|'motion',staticFrame:number,nativeMotionFrame:number,p:readonly number[][],q:readonly number[][]):string{
 return JSON.stringify([SWING_ROUTE_ID,phase,staticFrame,nativeMotionFrame,p,q]);
}
function assertMatchedPose(body:Pick<BodyShape,'pose'>,render:ExperimentRenderFrame){
 const pose=body.pose;if(pose.p.length!==17||pose.q.length!==17||pose.stool!==0||pose.board)throw Error('Wrong actual direct native frame');
 for(let i=0;i<17;i++)if(!same(pose.p[i].toArray(),render.alignedP[i])||!same(pose.q[i].toArray(),render.alignedQ[i]))throw Error('Native field pose differs from rendered source frame');
}
const copyPacket=(p:AtomicSwingFrame):AtomicSwingFrame=>({...p,body:p.body.slice(),positions:p.positions.slice(),upper:p.upper.map(x=>x.slice()),alignedP:p.alignedP.map(x=>x.slice()),alignedQ:p.alignedQ.map(x=>x.slice()),audit:{...p.audit}});
function exactIdentity(data:Hydrated){
 const id=data.verifiedIdentity;if(id.bodyId!==BODY_ID||id.recipeId!==RECIPE_ID||id.seedSHA256!==ASSETS.seed[1]||data.input.positions.length!==4070*3||data.input.pinned.reduce((a,b)=>a+b,0)!==6)throw Error('Wrong approved Swing identity');
}
/** Same original native LBS binding, prior-frame matrices, and exact solver positions for carry. */
export class NativeSwingAnchorTrack{
 private readonly skin:LinearBlendSkin;private readonly direction=new Vector3();
 constructor(private readonly frozen:Hydrated,private readonly data:AnchorData){
  this.skin=new LinearBlendSkin(frozen.context.frames,data.joints,data.weights).setPose(frozen.context.frames);
 }
 apply(render:ExperimentRenderFrame,positions:Float32Array,out:Anchors){
  // Context is the verified native FK metadata, not a legacy single-mask body query.
  const current=createFrames(this.frozen.context.figure as Figure);
  for(let j=0;j<current.p.length;j++){current.p[j].fromArray(render.alignedP[j]);current.q[j].fromArray(render.alignedQ[j]);}
  this.skin.setPose(current);
  for(let i=0;i<positions.length/3;i++){
   const o=3*i,rest=this.data.anchors;
   this.skin.apply(i,rest.position[o],rest.position[o+1],rest.position[o+2],false,out.position,o);
   // Existing simulated cloth position, not seed or reskinned cloth, is transported incrementally.
   this.skin.carry(i,positions[o],positions[o+1],positions[o+2],out.carried,o);
   for(const [a,b]of [[rest.normal,out.normal],[rest.slide,out.slide]] as const){this.skin.apply(i,a[o],a[o+1],a[o+2],true,b,o);this.direction.fromArray(b,o).normalize().toArray(b,o);}
  }
  for(const array of [out.position,out.normal,out.slide,out.carried])if(!array.every(Number.isFinite))throw Error('Nonfinite native moving anchor');
 }
}
/** Native runtime audit of actual current GPU readback + actual matching body. Partial
 * frames explicitly marked; every eighth motion frame and final are full edge/centroid checks. */
function audit(solver:ClothSolver,session:FrozenSession,input:Hydrated['input'],contact:MovingContact,previous:Float32Array,step:number){
 const pos=solver.positions,vel=solver.velocity,n=input.positions.length/3;
 if(pos.length!==n*3||vel.length!==n*3||!pos.every(Number.isFinite)||!vel.every(Number.isFinite))throw Error('Nonfinite actual native GPU motion readback');
 let minVertex=Infinity,minRuntime=Infinity,pinMax=0,maxVel=0,maxDisplacement=0,degenerate=0;
 const probe=(x:number,y:number,z:number)=>{
  const visible=contact.visibleDistance(x,y,z),runtime=contact.runtime.distance(x,y,z);
  if(!Number.isFinite(visible)||(!Number.isFinite(runtime)&&visible<=contact.runtime.reach))throw Error('Actual native near body has no finite moving field');
  if(Number.isFinite(runtime)&&runtime<-.005&&visible<input.fabric.thickness+.003)throw Error('Actual moving native field severe skin penetration');
  return {visible,runtime};
 };
 for(let i=0;i<n;i++){const o=3*i,x=pos[o],y=pos[o+1],z=pos[o+2];if(Math.abs(x)>2.5||Math.abs(z)>2.5||y<-.1||y>2.5)throw Error('Gross actual moving cloth bounds');
  const d=probe(x,y,z);minVertex=Math.min(minVertex,d.visible);minRuntime=Math.min(minRuntime,d.runtime);
  if(input.pinned[i])pinMax=Math.max(pinMax,Math.hypot(x-solver.anchors.position[o],y-solver.anchors.position[o+1],z-solver.anchors.position[o+2]));
  maxVel=Math.max(maxVel,Math.hypot(vel[o],vel[o+1],vel[o+2]));maxDisplacement=Math.max(maxDisplacement,Math.hypot(x-previous[o],y-previous[o+1],z-previous[o+2]));
 }
 const edges=session.topology.edges,ratios:number[]=[];let above130=0;
 for(let i=0;i<edges.length.length;i++){const a=3*edges.pairs[2*i],b=3*edges.pairs[2*i+1],q=Math.hypot(pos[a]-pos[b],pos[a+1]-pos[b+1],pos[a+2]-pos[b+2])/edges.length[i];if(!Number.isFinite(q))throw Error('Nonfinite native edge strain');ratios.push(q);above130+=Number(q>1.3);}
 ratios.sort((a,b)=>a-b);const minRestRatio=ratios[0],maxRestRatio=ratios.at(-1)!,p95=ratios[Math.floor(.95*(ratios.length-1))];
 const u=new Vector3(),v=new Vector3();for(let i=0;i<input.index.length;i+=3){const a=3*input.index[i],b=3*input.index[i+1],c=3*input.index[i+2];u.set(pos[b]-pos[a],pos[b+1]-pos[a+1],pos[b+2]-pos[a+2]);v.set(pos[c]-pos[a],pos[c+1]-pos[a+1],pos[c+2]-pos[a+2]);degenerate+=Number(u.cross(v).lengthSq()<4e-24);}
 if(pinMax>.001||minVertex<-.0005||minRestRatio<.15||maxRestRatio>2||above130/ratios.length>.01||maxVel>20||degenerate)throw Error('Failed moving pin/visible skin/strain/nondegenerate audit');
 const full=step===1||step%FULL_INTERVAL===0||step===SWING_ROUTE_STEPS;
 let minEdge=Infinity,minCentroid=Infinity;
 if(full){
  for(let i=0;i<edges.pairs.length;i+=2){const a=3*edges.pairs[i],b=3*edges.pairs[i+1];minEdge=Math.min(minEdge,probe((pos[a]+pos[b])/2,(pos[a+1]+pos[b+1])/2,(pos[a+2]+pos[b+2])/2).visible);}
  for(let i=0;i<input.index.length;i+=3){const a=3*input.index[i],b=3*input.index[i+1],c=3*input.index[i+2];minCentroid=Math.min(minCentroid,probe((pos[a]+pos[b]+pos[c])/3,(pos[a+1]+pos[b+1]+pos[c+1])/3,(pos[a+2]+pos[b+2]+pos[c+2])/3).visible);}
  if(minEdge<-.0005||minCentroid<-.0005)throw Error('Failed actual moving edge/centroid visible skin clearance');
 }
 return {full,actualContactCount:solver.contacts.touched.filter(x=>x!==0).length,minVertexVisible:minVertex,minVertexRuntime:Number.isFinite(minRuntime)?minRuntime:null,minEdgeVisible:full?minEdge:null,minCentroidVisible:full?minCentroid:null,pinMax,maxVel,maxDisplacement,minRestRatio,p95,maxRestRatio,above130,degenerate,meshSurfaceAudit:'Actual sampled vertices/edges/centroids; not whole continuous intersection guarantee.'};
}
export class MovingSwingContinuity{
 private phase:'static'|'motion'|'complete'|'held'|'disposed'='static';
 private staticFrame=0;private motionFrame=0;private busy=false;private lastFull:AtomicSwingFrame|null=null;private lastStatic:AtomicSwingFrame|null=null;private contact:MovingContact|null=null;private readonly anchors:NativeSwingAnchorTrack;private readonly bind:ExperimentRenderFrame;
 constructor(private readonly frozen:Hydrated,private readonly session:FrozenSession,private readonly renderer:JoinedRenderAdapter,private readonly factory:ContactFactory,data:AnchorData){
  exactIdentity(frozen);this.bind=renderer.evaluate(mildSwingFrame(0));if(!same(this.bind.position,frozen.bodyPositions))throw Error('Actual static joined bind mismatch');
  if(session.bodyIdentity!==BODY_ID||Math.abs(session.crevice-.007)>1e-10||session.solver.positions.length!==frozen.input.positions.length)throw Error('Wrong real native solver session');
  this.anchors=new NativeSwingAnchorTrack(frozen,data);
  const actualUpper=this.upperWorld(this.bind),parts=frozen.context.upperActualParts;
  if(parts.length!==5||actualUpper.length!==5)throw Error('Wrong actual source upper chunks');
  for(let i=0;i<5;i++)if(parts[i].joint!==renderer.parts[i].joint||!same(parts[i].positions,actualUpper[i])||!same(parts[i].index,renderer.parts[i].mesh.geometry.index!.array))throw Error('Frozen exact upper source mismatch');
 }
 private upperWorld(frame:ExperimentRenderFrame):Float32Array[]{
  return this.renderer.parts.map(({joint,mesh})=>{const source=mesh.geometry.attributes.position.array,out=new Float32Array(source.length),q=new Quaternion().fromArray(frame.alignedQ[joint]),p=new Vector3().fromArray(frame.alignedP[joint]),v=new Vector3();for(let i=0;i<source.length;i+=3)v.fromArray(source,i).applyQuaternion(q).add(p).toArray(out,i);return out;});
 }
 private packet(frame:ExperimentRenderFrame,phase:'static'|'motion',fullAudit:boolean,auditResult:{[key:string]:unknown}):AtomicSwingFrame{
  const token=exactSwingPoseToken(phase,this.staticFrame,this.motionFrame,frame.alignedP,frame.alignedQ);
  return {recipeId:RECIPE_ID,bodyId:BODY_ID,seedHash:ASSETS.seed[1],routeId:SWING_ROUTE_ID,phase,staticFrame:this.staticFrame,nativeMotionFrame:this.motionFrame,poseToken:token,bodyPoseToken:token,clothPoseToken:token,colliderVersion:phase==='static'?'joined-frozen-contact-007-v1':'joined-moving-contact-007-4bbe3e6c',body:frame.position.slice(),positions:this.session.solver.positions.slice(),upper:this.upperWorld(frame),alignedP:frame.alignedP.map(p=>p.slice()),alignedQ:frame.alignedQ.map(q=>q.slice()),actualGpuReadback:true,fullAudit,audit:auditResult};
 }
 private enter(phase:'static'|'motion'){if(this.busy||this.phase!==phase)throw Error('Invalid actual native phase or in-flight request');this.busy=true;}
 async stepStatic():Promise<AtomicSwingFrame>{
  this.enter('static');try{if(this.staticFrame>=STATIC_FINAL)throw Error('Actual static step cap reached');const r=await this.session.step();
   if(this.phase!=='static'||r.actualGpuReadback!==true||r.frame!==this.staticFrame+1||!same(r.positions,this.session.solver.positions))throw Error('Invalid actual frozen solver readback');this.staticFrame=r.frame;
   const {positions:_positions,...metrics}=r;void _positions;const packet=this.packet(this.bind,'static',r.fullTriangleAudit,metrics);
   this.lastStatic=copyPacket(packet);if(packet.fullAudit)this.lastFull=copyPacket(packet);return packet;
  }catch(e){if(this.phase!=='disposed')this.phase='held';throw e}finally{this.busy=false}
 }
 /** No redress, reset, anchor/velocity teleport, new solver, or loss of settled state. */
 startMotion(){
  if(this.busy||this.phase!=='static'||this.staticFrame!==STATIC_FINAL||!this.lastStatic?.fullAudit||!same(this.lastStatic.positions,this.session.solver.positions)||!this.session.solver.velocity.every(Number.isFinite))throw Error('Requires actual same-session fully audited static frame 60');
  if(!Number.isFinite(Number(this.lastStatic.audit.observedFreeMovement))||Number(this.lastStatic.audit.observedFreeMovement)<=.001)throw Error('No actual free cloth movement observed');
  const solver=this.session.solver,positionRef=solver.positions,velocityRef=solver.velocity,positions=positionRef.slice(),velocity=velocityRef.slice();
  try{this.contact=this.factory(movingFrameMeta(0,this.bind));
  if(this.contact.body.crevice!==.007||this.contact.frameInfo().frame!==0||!this.contact.body.stationary||!same(this.contact.currentPositions(),this.frozen.bodyPositions)||solver.positions!==positionRef||solver.velocity!==velocityRef||!same(solver.positions,positions)||!same(solver.velocity,velocity))throw Error('Moving field changed native bind or actual existing cloth state');
  assertMatchedPose(this.contact.body,this.bind);this.phase='motion';}catch(e){this.phase='held';throw e}
 }
 async stepMotion():Promise<AtomicSwingFrame>{
  this.enter('motion');try{
   const solver=this.session.solver,contact=this.contact;if(!contact||this.motionFrame>=SWING_ROUTE_STEPS)throw Error('Invalid native motion setup');
   const step=this.motionFrame+1,frame=this.renderer.evaluate(mildSwingFrame(step)),meta=movingFrameMeta(step,frame),previous=solver.positions.slice(),previousVelocity=solver.velocity.slice(),positionRef=solver.positions,velocityRef=solver.velocity;
   contact.setFrame(meta,frame.position);if(contact.frameInfo().frame!==step||!same(contact.currentPositions(),frame.position)||contact.body.pose.stool!==0||contact.body.pose.board||solver.positions!==positionRef||solver.velocity!==velocityRef||!same(solver.positions,previous)||!same(solver.velocity,previousVelocity))throw Error('Moving field and body route sequence disagree');
   assertMatchedPose(contact.body,frame);
   this.anchors.apply(frame,solver.positions,solver.anchors);solver.push.fill(0);
   // Same original solver object, same GPU buffers, positions and velocities. Actual native physics only.
   await solver.step(SWING_ROUTE_DT,new Vector3(0,-9.81,0),contact.body as unknown as BodyShape);
   if(this.phase!=='motion'||solver.positions!==positionRef||solver.velocity!==velocityRef)throw Error('Native route cancelled or solver state replaced before result');
   assertMatchedPose(contact.body,frame);
   const result=audit(solver,this.session,this.frozen.input,contact,previous,step);this.motionFrame=step;
   const packet=this.packet(frame,'motion',result.full,{...result,settled:false});
   if(step===SWING_ROUTE_STEPS){if(!same(frame.position,this.frozen.bodyPositions))throw Error('Actual body return differs');contact.holdEndpoint();if(!contact.body.stationary)throw Error('Actual field did not become stationary at final endpoint');this.phase='complete';}
   if(result.full)this.lastFull=copyPacket(packet);
   return packet;
  }catch(e){if(this.phase!=='disposed')this.phase='held';throw e}finally{this.busy=false}
 }
 lastFullyAudited():AtomicSwingFrame|null{return this.lastFull?copyPacket(this.lastFull):null}
 status(){return {phase:this.phase,staticFrame:this.staticFrame,motionFrame:this.motionFrame,busy:this.busy}}
 dispose(){this.phase='disposed';this.session.dispose();this.renderer.dispose();}
}
