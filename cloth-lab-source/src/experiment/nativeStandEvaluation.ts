/** Actual original authored Stand preparation source path for exact approved joined
 * body. No baked geometry playback or old-body proxy. Native local quaternion
 * interpolation and actual source FK, lower/pelvis/seat unchanged.
 */
import {Quaternion,Vector3,MeshStandardMaterial} from 'three';
import {FIGURES,type Figure} from '../torso/figures';
import {articulate,copyFrames,createFrames,TORSO_PARENT,type TorsoFrames,restFrames} from '../torso/skeleton';
import {JoinedRenderAdapter} from './joinedRenderAdapter';
import {originalNativeStandFrame,STAND_PREP_STEPS,SWING_STAND_PREP_ROUTE_ID} from './nativeStandRoute';
import type {HydratedJoinedRecipe} from '../joinedFullBody/recipePackets';
const local=(f:TorsoFrames)=>f.q.map((q,i)=>TORSO_PARENT[i]<0?q.clone():f.q[TORSO_PARENT[i]].clone().invert().multiply(q));
const lo=restFrames(FIGURES.lower);
function theta(a:Quaternion,b:Quaternion){const d=a.clone().invert().multiply(b);return 2*Math.atan2(Math.hypot(d.x,d.y,d.z),Math.abs(d.w))}
function same(a:ArrayLike<number>,b:ArrayLike<number>){return a.length===b.length&&Array.prototype.every.call(a,(x:number,i:number)=>Object.is(x,b[i]))}
export interface EvaluatedStandFrame{
 positions:Float32Array;
 upper:{joint:number;positions:Float32Array;index:Uint32Array}[];
 alignedP:readonly number[][];alignedQ:readonly number[][];
 lowerNativeP:number[][];lowerNativeQ:number[][];
 rootRise:number;stool:0;board:false;fixedSeat:false;share:number;
}
export async function createNativeStandEvaluation(recipe:HydratedJoinedRecipe,legGlb:ArrayBuffer){
 const material=new MeshStandardMaterial({vertexColors:true});const adapter=await JoinedRenderAdapter.fromOriginalLegGlb(legGlb,material);
 const figure=recipe.context.figure as Figure,pattern=recipe.context.frames;
 const bind=local(originalNativeStandFrame(0)),end=local(originalNativeStandFrame(STAND_PREP_STEPS));
 const standing=articulate(end,createFrames(figure));
 const pivot=bind.findIndex((q,i)=>theta(q,end[i])>.01),totalTheta=theta(bind[pivot],end[pivot]);
 if(pivot<0||totalTheta<.01)throw Error('Actual native Stand path missing');
 function progress(frames:TorsoFrames){
  if(frames.figure!==figure||frames.stool!==0||frames.board||frames.fixedSeat)throw Error('Wrong actual joined native Stand frame');
  const localQ=local(frames);
  if(localQ.some(q=>!Number.isFinite(q.lengthSq())||Math.abs(q.lengthSq()-1)>1e-7))throw Error('Invalid native rotations');
  const s=Math.max(0,Math.min(1,theta(bind[pivot],localQ[pivot])/totalTheta));
  for(let j=0;j<17;j++)if(theta(new Quaternion().slerpQuaternions(bind[j],end[j],s),localQ[j])>1e-8)throw Error('Outside exact source A40→authored Stand path');
  const rebuilt=articulate(localQ,createFrames(figure));
  for(let j=0;j<17;j++)if(rebuilt.p[j].distanceTo(frames.p[j])>1e-8||theta(rebuilt.q[j],frames.q[j])>1e-8)throw Error('Actual source pose not native FK');
  return s;
 }
 function evaluate(frames:TorsoFrames):EvaluatedStandFrame{
  const share=progress(frames),lower=articulate(local(frames),createFrames(FIGURES.lower));
  const actual=adapter.evaluate(lower);
  if(actual.rootRise!==0||actual.stool!==0||actual.board||actual.fixedSeat||!same(actual.position,recipe.bodyPositions))throw Error('Actual Stand preparation must retain exact approved trunk/lower geometry');
  for(let j=0;j<17;j++)if(frames.p[j].distanceTo(new Vector3().fromArray(actual.alignedP[j]))>1e-8||theta(frames.q[j],new Quaternion().fromArray(actual.alignedQ[j]))>1e-8)throw Error('Actual native render/solver q/p mismatch');
  const upper=adapter.parts.map(({joint,mesh})=>{const a=mesh.geometry.attributes.position.array,positions=new Float32Array(a.length),v=new Vector3(),q=new Quaternion().fromArray(actual.alignedQ[joint]),p=new Vector3().fromArray(actual.alignedP[joint]);for(let i=0;i<a.length;i+=3)v.fromArray(a,i).applyQuaternion(q).add(p).toArray(positions,i);return {joint,positions,index:Uint32Array.from(mesh.geometry.index!.array)};});
  return {positions:actual.position,upper,alignedP:actual.alignedP,alignedQ:actual.alignedQ,lowerNativeP:lo.p.map(p=>p.toArray()),lowerNativeQ:lo.q.map(q=>q.toArray()),rootRise:0,stool:0,board:false,fixedSeat:false,share};
 }
 function standingFrames(){return copyFrames(standing,createFrames(figure));}
 function directlyClear(from:TorsoFrames,to:TorsoFrames){progress(from);progress(to);return true}
 function interpolate(from:TorsoFrames,to:TorsoFrames,share:number,out:TorsoFrames){
  if(out.figure!==figure||!Number.isFinite(share)||share<0||share>1||!directlyClear(from,to))throw Error('Unsupported joined native source route');
  if(share===1)return copyFrames(to,out);if(share===0)return copyFrames(from,out);
  // Compose the native interpolation fraction on the same original quaternion
  // geodesic, preventing Three's tiny near-endpoint nlerp approximation from
  // accumulating cross-joint progress drift across many adaptive solver frames.
  const a=progress(from),b=progress(to),t=a+(b-a)*share;
  articulate(bind.map((q,i)=>new Quaternion().slerpQuaternions(q,end[i],t)),out);progress(out);return out;
 }
 const initial=evaluate(pattern);if(initial.share>1e-8||!same(initial.positions,recipe.bodyPositions))throw Error('Wrong actual frozen joined bind');
 const initialUpper=recipe.context.upperActualParts;if(initialUpper.length!==initial.upper.length||initial.upper.some((x,i)=>x.joint!==initialUpper[i].joint||!same(x.positions,initialUpper[i].positions)||!same(x.index,initialUpper[i].index)))throw Error('Actual upper bind source differs');
 evaluate(standing);
 return {id:SWING_STAND_PREP_ROUTE_ID,pattern,standingFrames,directlyClear,interpolate,evaluate,progress,dispose(){adapter.dispose();material.dispose();}};
}
export type NativeStandEvaluation=Awaited<ReturnType<typeof createNativeStandEvaluation>>;
