/** Adapt verified actual source evaluation to the original native ClothSimulation
 * body provider seam. No direct solver runner, frame playback, old BodyShape on
 * 44 primitives, custom Wind, or alternative garment animation. */
import {Vector3,Quaternion} from 'three';
import {FIGURES} from '../torso/figures';
import {createFrames,baseName,type TorsoFrames} from '../torso/skeleton';
import {BodyShape} from '../torso/bodyShape';
import {createJoinedNativeProviderContact,JOINED_NATIVE_CONTACT_PROVIDER_ID} from './joined_native_provider_contact';
import type {NativeClothBodyProvider,NativeClothPoseBody} from './nativeClothBodyProvider.types';
type UpperPart={joint:number;positions:Float32Array;index:Uint32Array};
export interface NativeJoinedEvaluation{
 positions:Float32Array;upper:UpperPart[];
 alignedP:readonly number[][];alignedQ:readonly number[][];
 lowerNativeP:readonly number[][];lowerNativeQ:readonly number[][];
 rootRise:number;stool:0;board:false;fixedSeat:false;share:number;
}
export interface NativeJoinedEvaluationConfig{
 id:string;pattern:TorsoFrames;
 standingFrames():TorsoFrames;
 directlyClear(from:TorsoFrames,to:TorsoFrames):boolean;
 interpolate(from:TorsoFrames,to:TorsoFrames,share:number,out:TorsoFrames):TorsoFrames;
 evaluate(frames:TorsoFrames):NativeJoinedEvaluation;
 dispose():void;
}
interface Recipe{
 pattern:TorsoFrames;
 context:any;
 bodyPositions:Float32Array;bodyIndex:Uint32Array;
 guards:{normals:Float32Array;slide:Float32Array;depth:Float32Array};
 identity:{bodyId:string;bodySHA256:string;recipeId:string;seedSHA256:string};
}
const equal=(a:ArrayLike<number>,b:ArrayLike<number>)=>a.length===b.length&&Array.prototype.every.call(a,(x:number,i:number)=>Object.is(x,b[i]));
const finite=(a:ArrayLike<number>)=>Array.prototype.every.call(a,Number.isFinite);
const poseKey=(f:TorsoFrames)=>JSON.stringify([f.p.map(x=>x.toArray()),f.q.map(x=>x.toArray()),f.stool,f.board,f.fixedSeat]);
const angle=(a:Quaternion,b:Quaternion)=>{const d=a.clone().invert().multiply(b);return 2*Math.atan2(Math.hypot(d.x,d.y,d.z),Math.abs(d.w))};
const upperFigure={...FIGURES.upper.female,primitives:FIGURES.upper.female.primitives.filter(p=>baseName(p.joint)!=='pelvis')};
export interface JoinedNativeRenderFrame{
 bodyPositions:Float32Array;upper:UpperPart[];
 alignedP:number[][];alignedQ:number[][];stool:0;board:false;fixedSeat:false;share:number;
}
export interface JoinedNativeBody extends NativeClothPoseBody{
 visibleDistance(x:number,y:number,z:number):number;
 currentBodyPositions():Float32Array;
 upperWorld():UpperPart[];
 renderFrame():JoinedNativeRenderFrame;
 validContactMask(mask:number):boolean;
 mergeContactMasks(a:number,b:number):number;
}
export interface JoinedNativeClothBodyProvider extends NativeClothBodyProvider{
 createBody(crevice:number,thickness:number):JoinedNativeBody;
 dispose():void;
}
function evaluateExact(config:NativeJoinedEvaluationConfig,recipe:Recipe,frames:TorsoFrames):NativeJoinedEvaluation{
 if(frames.figure!==recipe.pattern.figure||frames.stool!==0||frames.board||frames.fixedSeat)throw Error('Unsupported verified joined native pose or support');
 const r=config.evaluate(frames);
 if(!(r.positions instanceof Float32Array)||r.positions.length!==recipe.bodyPositions.length||!finite(r.positions)||
  r.rootRise!==0||r.stool!==0||r.board||r.fixedSeat||!Number.isFinite(r.share)||r.share<0||r.share>1||
  r.alignedP.length!==17||r.alignedQ.length!==17||r.lowerNativeP.length!==17||r.lowerNativeQ.length!==17||
  r.alignedP.some(p=>p.length!==3||!finite(p))||r.alignedQ.some(q=>q.length!==4||!finite(q))||r.lowerNativeP.some(p=>p.length!==3||!finite(p))||r.lowerNativeQ.some(q=>q.length!==4||!finite(q)))
  throw Error('Invalid evaluated native joined source frame');
 for(let j=0;j<17;j++)if(frames.p[j].distanceTo(new Vector3().fromArray(r.alignedP[j]))>1e-8||angle(frames.q[j],new Quaternion().fromArray(r.alignedQ[j]))>1e-8)
  throw Error('Actual renderer and native solver q/p disagree');
 const parts=recipe.context.upperActualParts;
 if(r.upper.length!==parts.length||r.upper.some((p,i)=>p.joint!==parts[i].joint||!(p.positions instanceof Float32Array)||p.positions.length!==parts[i].positions.length||!finite(p.positions)||!equal(p.index,parts[i].index)))
  throw Error('Actual native upper source topology changed');
 for(let i=0;i<2521*3;i++)if(!Object.is(r.positions[i],recipe.bodyPositions[i]))throw Error('Unverified moving lower source');
 return r;
}
function upperFrames(r:NativeJoinedEvaluation):TorsoFrames{
 const f=createFrames(upperFigure);f.p.forEach((p,j)=>p.fromArray(r.alignedP[j]));f.q.forEach((q,j)=>q.fromArray(r.alignedQ[j]));return f;
}
function maxVertexDistance(a:Float32Array,b:Float32Array):number{
 if(a.length!==b.length)throw Error('Actual source topology mismatch');let max=0;
 for(let j=0;j<a.length;j+=3)max=Math.max(max,Math.hypot(a[j]-b[j],a[j+1]-b[j+1],a[j+2]-b[j+2]));return max;
}
const frameMeta=(r:NativeJoinedEvaluation,step:number)=>({...r,step,time:step*.02});
export function createJoinedNativeClothBodyProvider(recipe:Recipe,config:NativeJoinedEvaluationConfig):JoinedNativeClothBodyProvider{
 if(recipe.pattern!==config.pattern||recipe.context.id!==recipe.identity.bodyId||recipe.context.bodySHA256!==recipe.identity.bodySHA256||recipe.bodyPositions.length!==10642*3||recipe.bodyIndex.length!==21280*3)
  throw Error('Wrong verified joined recipe/provider identity');
 const initial=evaluateExact(config,recipe,recipe.pattern);
 if(initial.share>1e-8||!equal(initial.positions,recipe.bodyPositions)||initial.upper.some((p,i)=>!equal(p.positions,recipe.context.upperActualParts[i].positions)))
  throw Error('Exact approved native A40 bind differs');
 // Validate target config now, before creating any actual native solver state.
 evaluateExact(config,recipe,config.standingFrames());
 let disposed=false,created=false;
 function createBody(crevice:number,thickness:number):JoinedNativeBody{
  if(disposed||created||Math.abs(crevice-.007)>1e-10||thickness!==.0035)throw Error('Unsupported or duplicate verified joined native solver body');
  created=true;
  const core=createJoinedNativeProviderContact(recipe.context,{positions:recipe.bodyPositions,index:recipe.bodyIndex},frameMeta(initial,0));
  // Original native upper primitive travel bound (not an old full mannequin).
  // Also bound actual evaluated body and rigid upper source geometry movement.
  const upperBound=new BodyShape(upperFigure,crevice).setPose(upperFrames(initial));
  let current=initial,currentKey=poseKey(recipe.pattern),seq=0;
  let cached:{key:string;value:NativeJoinedEvaluation}|null=null;
  function evaluated(f:TorsoFrames){
   if(disposed||f.figure!==recipe.pattern.figure||f.stool!==0||f.board||f.fixedSeat)throw Error('Disposed or unsupported native joined body pose');
   const key=poseKey(f);if(key===currentKey)return {key,value:current};
   if(!cached||cached.key!==key){const value=evaluateExact(config,recipe,f);
    if(!equal(value.lowerNativeP.flat(),initial.lowerNativeP.flat())||!equal(value.lowerNativeQ.flat(),initial.lowerNativeQ.flat()))throw Error('Actual stationary lower source frames changed');
    cached={key,value};
   }return cached;
  }
  function travelTo(frames:TorsoFrames){
   const r=evaluated(frames).value;let max=Math.max(upperBound.travelTo(upperFrames(r)),maxVertexDistance(current.positions,r.positions));
   for(let i=0;i<r.upper.length;i++)max=Math.max(max,maxVertexDistance(current.upper[i].positions,r.upper[i].positions));
   if(!Number.isFinite(max))throw Error('Invalid actual native source travel bound');return max;
  }
  function setPose(frames:TorsoFrames){
   const {key,value:r}=evaluated(frames);
   if(key===currentKey){core.holdPose();upperBound.setPose(upperFrames(current));return body;}
   // Ordinary forward native motion is validated by config's source pose gate;
   // explicit original native standing restart may restore exact supported
   // endpoint. No arbitrary lower/pelvis/seat or alternate animation.
   core.setFrame(frameMeta(r,seq+1),r.positions);
   upperBound.setPose(upperFrames(r));seq++;current=r;currentKey=key;cached=null;
   return body;
  }
  function upperWorld(){return current.upper.map(p=>({joint:p.joint,positions:p.positions.slice(),index:p.index.slice()}));}
  function renderFrame():JoinedNativeRenderFrame{
   return {bodyPositions:current.positions.slice(),upper:upperWorld(),alignedP:current.alignedP.map(p=>p.slice()),alignedQ:current.alignedQ.map(q=>q.slice()),stool:0,board:false,fixedSeat:false,share:current.share};
  }
  const C=core.body,body:JoinedNativeBody={
   get pose(){return C.pose;},get stationary(){return C.stationary;},crevice,
   sample:C.sample,carry:C.carry,normal:C.normal,gradient:C.gradient,distance:C.distance,moved:C.moved,
   mergeContactMasks:C.mergeContactMasks,validContactMask:C.validContactMask,
   travelTo,setPose,visibleDistance:core.visibleDistance,currentBodyPositions:()=>current.positions.slice(),upperWorld,renderFrame,
  };
  return body;
 }
 return {id:JOINED_NATIVE_CONTACT_PROVIDER_ID+':'+config.id,pattern:recipe.pattern,guards:recipe.guards,
  createBody,standingFrames:config.standingFrames,directlyClear:config.directlyClear,interpolate:config.interpolate,
  dispose(){if(!disposed){disposed=true;config.dispose();}}};
}
