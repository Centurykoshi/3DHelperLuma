/** Private joined-body integration boundary. A body-only animation is not a cloth session.
 * The authoritative worker must send one matched body and raw native cloth frame.
 * No legacy Full Body cloth/pose/save state is passed through this contract. */
export const JOINED_RENDER_BODY_ID='experiment-native-female-join-v1';
export const JOINED_CONTACT_BODY_ID='experimental-original-female-join-aligned-v2';
export const JOINED_BODY_SHA256='9ad6f590e6cae67e1cf92b49592f4e60901e7b03fff7eb7d8e992d0c369e6f1b';
export const JOINED_REST_VERTICES=10642;
export const JOINED_REST_TRIANGLES=21280;
export const JOINED_ARCHIVE_NAMESPACE='luma-cloth-joined-native-v1';
export const LEGACY_PUBLIC_BASE='168fd09ecbb91a10bc15bdbb726e44a5ed152efd';
export interface RecipeIdentity {
 readonly bodyId:typeof JOINED_RENDER_BODY_ID;
 readonly contactBodyId:typeof JOINED_CONTACT_BODY_ID;
 readonly bodySHA256:typeof JOINED_BODY_SHA256;
 readonly recipeId:string;
 readonly seedSHA256:string;
 readonly fieldVersion:string;
 readonly nativeVertices:number;
 readonly nativeTriangles:number;
 readonly shapeVersion:string;
 readonly sex:'female';
 readonly fit:number|null;
}
export type Capability='nativeMotion'|'fit'|'wind'|'pull'|'customJoints'|'archive';
export interface ApprovedRoute {readonly id:string;readonly proofSHA256:string;readonly nativeFrames:number;readonly outFrames:number;readonly fullAuditEvery:number}
export interface ApprovedRecipe extends RecipeIdentity {
 readonly route:ApprovedRoute|null;
 readonly capabilities:Readonly<Record<Capability,boolean>>;
}
const hiddenCapabilities:Readonly<Record<Capability,boolean>>=Object.freeze({nativeMotion:false,fit:false,wind:false,pull:false,customJoints:false,archive:false});
/** Actual accepted starting study only. Do not use static field as moving field. */
export const FROZEN_SWING:ApprovedRecipe=Object.freeze({
 bodyId:JOINED_RENDER_BODY_ID,contactBodyId:JOINED_CONTACT_BODY_ID,bodySHA256:JOINED_BODY_SHA256,
 recipeId:'joined-native-swing-female-a40-side-paper-v2',seedSHA256:'cda974979d059aefcaae5486baa6c2c28c6ec9a2ba7ead0818f16a932d9fbf0a',
 fieldVersion:'frozen-11d85766e1b2006de0e275ae77c4d7149855388489bb6683ddb102e4176bb75b',shapeVersion:'native-swing-side-paper-v2',sex:'female',fit:null,nativeVertices:4070,nativeTriangles:7880,route:null,capabilities:hiddenCapabilities
});
/** This registry is deliberately static-only until the actual moving field,
 * source body route and same-session native worker receive independent approval.
 * A future integrated proof should replace this constant with its sealed recipe. */
export const SWING_ROUTE_ID='native-joined-swing-a40-twist8-return-007-v1';
/** Private bounded owner diagnostic only, exact native source/contact proofs. */
export const MOVING_SWING:ApprovedRecipe=Object.freeze({...FROZEN_SWING,fieldVersion:'joined-moving-contact-007-4bbe3e6c',route:Object.freeze({id:SWING_ROUTE_ID,proofSHA256:'7c7fdd2e5d3534c908a25918e129160cba91390ba7a33796d168085ee708117e',nativeFrames:80,outFrames:40,fullAuditEvery:8}),capabilities:Object.freeze({...hiddenCapabilities,nativeMotion:true})});
export const APPROVED_JOINED_RECIPES:readonly ApprovedRecipe[]=Object.freeze([FROZEN_SWING,MOVING_SWING]);
export const sameIdentity=(a:RecipeIdentity,b:RecipeIdentity)=>a.bodyId===b.bodyId&&a.contactBodyId===b.contactBodyId&&a.bodySHA256===b.bodySHA256&&a.recipeId===b.recipeId&&a.seedSHA256===b.seedSHA256&&a.fieldVersion===b.fieldVersion&&a.shapeVersion===b.shapeVersion&&a.sex===b.sex&&a.fit===b.fit&&a.nativeVertices===b.nativeVertices&&a.nativeTriangles===b.nativeTriangles;
export function registryRecipe(id:RecipeIdentity,registry:readonly ApprovedRecipe[]=APPROVED_JOINED_RECIPES){
 const recipe=registry.find(x=>sameIdentity(x,id));
 if(!recipe)throw Error('Unapproved joined body / cloth / field / recipe identity');
 if(recipe.capabilities.nativeMotion!==!!recipe.route||recipe.route&&(!/^[a-f0-9]{64}$/.test(recipe.route.proofSHA256)||!Number.isSafeInteger(recipe.route.nativeFrames)||recipe.route.nativeFrames<2||!Number.isSafeInteger(recipe.route.outFrames)||recipe.route.outFrames<1||recipe.route.outFrames>=recipe.route.nativeFrames||!Number.isSafeInteger(recipe.route.fullAuditEvery)||recipe.route.fullAuditEvery<1))throw Error('Inconsistent route approval');
 return recipe;
}
export type Command='step-static'|'start-mild-twist'|'step-native-motion';
export type NativePhase='static'|'motion-out'|'motion-return';
export interface MeshTopology {body:Uint32Array;cloth:Uint32Array;upper:readonly Uint32Array[];upperVertexCounts:readonly number[]}
export interface MatchedNativeArrays {
 readonly body:Float32Array;
 readonly cloth:Float32Array;
 readonly upper:readonly Float32Array[];
 readonly q:Float32Array;
 readonly p:Float32Array;
}
export interface NativeFrame extends MatchedNativeArrays {
 readonly recipe:RecipeIdentity;
 readonly generation:number;
 readonly sequence:number;
 readonly routeId:string|null;
 readonly phase:NativePhase;
 readonly nativeMotionFrame:number;
 readonly staticFrame:number;
 readonly actualGpuReadback:true;
 readonly bodyPoseToken:string;
 readonly clothPoseToken:string;
 readonly audit:{readonly full:boolean;readonly passed:boolean;readonly finite:boolean;readonly minBodyGapM:number;readonly pinMaxM:number;readonly maxVelocity:number;readonly minRestRatio:number;readonly maxRestRatio:number};
}
function floats(a:unknown,n:number):a is Float32Array{return a instanceof Float32Array&&a.length===n&&a.every(Number.isFinite)}
function indices(a:unknown,n:number,vertices:number):a is Uint32Array{return a instanceof Uint32Array&&a.length===n&&!a.some(x=>x>=vertices)}
export function verifyTopology(t:MeshTopology,r:RecipeIdentity){
 if(!indices(t.body,JOINED_REST_TRIANGLES*3,JOINED_REST_VERTICES)||!indices(t.cloth,r.nativeTriangles*3,r.nativeVertices)||t.upper.length!==5||t.upperVertexCounts.length!==5||t.upper.some((x,i)=>!Number.isSafeInteger(t.upperVertexCounts[i])||t.upperVertexCounts[i]<=0||x.length%3!==0||!indices(x,x.length,t.upperVertexCounts[i])))throw Error('Joined model or native cloth topology mismatch');
}
function verifyArrays(p:MatchedNativeArrays,r:RecipeIdentity,t:MeshTopology){
 if(!floats(p.body,JOINED_REST_VERTICES*3)||!floats(p.cloth,r.nativeVertices*3)||p.upper.length!==5||p.upper.some((x,i)=>!floats(x,t.upperVertexCounts[i]*3))||!floats(p.q,68)||!floats(p.p,51))throw Error('Invalid same-frame actual native geometry');
 for(let i=0;i<68;i+=4){const a=p.q.subarray(i,i+4),norm=Math.hypot(...a);if(Math.abs(norm-1)>1e-3)throw Error('Invalid native joint quaternion')}
}
function cloneArrays(f:NativeFrame):NativeFrame{return {...f,recipe:{...f.recipe},audit:{...f.audit},body:f.body.slice(),cloth:f.cloth.slice(),upper:f.upper.map(p=>p.slice()),q:f.q.slice(),p:f.p.slice()}}
/** Deterministic exact pose signature, not authentication or a physics audit.
 * Both actual source-body and actual solver pose receipt must independently
 * carry this signature for their same q/p, route and frame. */
export function nativePoseToken(f:Pick<NativeFrame,'recipe'|'generation'|'sequence'|'routeId'|'phase'|'staticFrame'|'nativeMotionFrame'|'q'|'p'>){
 const hex=(a:Float32Array)=>Array.from(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),x=>x.toString(16).padStart(2,'0')).join('');
 return JSON.stringify([f.recipe.bodySHA256,f.recipe.seedSHA256,f.recipe.fieldVersion,f.generation,f.sequence,f.routeId,f.phase,f.staticFrame,f.nativeMotionFrame,hex(f.q),hex(f.p)]);
}
/** Pure ownership/sequence gate. Physical body/contact/cloth validation occurs
 * in the actual worker before any frame is returned. These shape and audit
 * checks are a second line of defence, not a substitute for native physics. */
export class JoinedSession {
 readonly recipe:ApprovedRecipe;
 private readonly topology:MeshTopology;
 private pose:NativeFrame|null=null;
 private lastVerified:NativeFrame|null=null;
 private pending:{sequence:number;command:Command}|null=null;
 private nextSequence=1;
 private staticCount=0;
 private motionCount=0;
 private motionStarted=false;
 private stopped=false;
 constructor(readonly generation:number,identity:RecipeIdentity,topology:MeshTopology,registry:readonly ApprovedRecipe[]=APPROVED_JOINED_RECIPES){
  if(!Number.isSafeInteger(generation)||generation<=0)throw Error('Invalid joined session generation');
  const approved=registryRecipe(identity,registry);this.recipe=Object.freeze({...approved,route:approved.route?Object.freeze({...approved.route}):null,capabilities:Object.freeze({...approved.capabilities})});verifyTopology(topology,this.recipe);
  this.topology={...topology,body:topology.body.slice(),cloth:topology.cloth.slice(),upper:topology.upper.map(x=>x.slice()),upperVertexCounts:[...topology.upperVertexCounts]};
 }
 get held(){return this.stopped}
 get activeFrame(){return this.pose?cloneArrays(this.pose):null}
 /** Fresh owner steps only, one outstanding native request per generation. */
 begin(command:Command){
  if(this.held||this.pending)throw Error('Native joined session held or request outstanding');
  if(command==='step-static'&&(this.motionStarted||this.staticCount>=60))throw Error('Static phase ended');
  if(command==='start-mild-twist'&&(!this.recipe.route||!this.recipe.capabilities.nativeMotion||this.motionStarted||this.staticCount!==60||this.lastVerified?.phase!=='static'||this.lastVerified.staticFrame!==60))throw Error('Moving joined cloth is not independently approved or frame60 has not passed its full audit');
  if(command==='step-native-motion'&&(!this.motionStarted||!this.recipe.route||this.motionCount>=this.recipe.route.nativeFrames))throw Error('No active native moving route');
  this.pending={sequence:this.nextSequence,command};return {generation:this.generation,sequence:this.nextSequence,command,recipe:this.recipe};
 }
 accept(f:NativeFrame):boolean {
  if(!this.pending||this.held||f.generation!==this.generation||f.sequence!==this.pending.sequence)return false;
  try{
  const cmd=this.pending.command,route=this.recipe.route;
  if(!sameIdentity(f.recipe,this.recipe)||f.actualGpuReadback!==true)throw Error('Mismatched body and cloth source frame');
  verifyArrays(f,this.recipe,this.topology);
  if(f.bodyPoseToken!==f.clothPoseToken||f.bodyPoseToken!==nativePoseToken(f))throw Error('Mismatched exact native pose token');
  const a=f.audit;if(!a.passed||!a.finite||![a.minBodyGapM,a.pinMaxM,a.maxVelocity,a.minRestRatio,a.maxRestRatio].every(Number.isFinite)||a.pinMaxM>.001||a.minBodyGapM<-.0005||a.maxVelocity>20||a.minRestRatio<.15||a.maxRestRatio>2)throw Error('Native joined frame audit rejected');
  if(cmd==='step-static'){
   const n=this.staticCount+1;if(f.routeId!==null||f.phase!=='static'||f.staticFrame!==n||f.nativeMotionFrame!==0||a.full!==(n===1||n%12===0))throw Error('Invalid static native sequence');
   this.staticCount=n;
  }else{
   const n=this.motionCount+1;if(!route||f.routeId!==route.id||f.phase!==(n<=route.outFrames?'motion-out':'motion-return')||f.staticFrame!==60||f.nativeMotionFrame!==n||n>route.nativeFrames||a.full!==(n===1||n%route.fullAuditEvery===0||n===route.nativeFrames))throw Error('Invalid approved moving native sequence');
   this.motionStarted=true;this.motionCount=n;
  }
  this.pending=null;this.nextSequence++;this.pose=cloneArrays(f);
  if(a.full)this.lastVerified=cloneArrays(f);
  return true;
  }catch(e){this.hold();throw e}
 }
 /** One atomic matching body+cloth rollback. Never retain a later body pose
  * with an earlier cloth mesh, and never label a seed a simulated frame. */
 hold(){this.stopped=true;this.pending=null;this.pose=this.lastVerified?cloneArrays(this.lastVerified):null;return this.activeFrame}
}
export function joinedArchiveKey(r:ApprovedRecipe,actualAuditHash:string,routeToken:string){
 if(!r.capabilities.archive||!r.route||!/^[a-f0-9]{64}$/.test(actualAuditHash)||!routeToken)throw Error('Actual joined save/restore not approved');
 return [JOINED_ARCHIVE_NAMESPACE,r.bodyId,r.bodySHA256,r.contactBodyId,r.fieldVersion,r.recipeId,r.seedSHA256,r.shapeVersion,r.sex,r.fit,routeToken,actualAuditHash] as const;
}
