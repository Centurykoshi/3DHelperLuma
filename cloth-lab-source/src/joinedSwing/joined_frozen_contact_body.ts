// @ts-nocheck
/** Native static solver-only contact wrapper for exact approved Experiment A40.
 * Original ClothSolver BodyContacts Uint32 tokens are safe only for this frozen
 * diagnostic and its raw solver geometry. NEVER pass these token IDs to
 * legacy ClothSurface, native pose/animation, or save/cache routes. */
import { Vector3 } from 'three';
import type { BodyShape } from '../torso/bodyShape';
export function createFrozenJoinedContactBody(context,crevice:number,thickness:number){
 const runtime=context.createRuntimeField(crevice,thickness);
 const tuples=[null],tokens=new Map();
 const identity=q=>q.lm+':'+q.um;
 function token(q){
  const key=identity(q);let id=tokens.get(key);if(id!==undefined)return id;
  id=tuples.length;if(id>=65536)throw Error('frozen contact mask context cap exceeded');
  tuples.push({lm:q.lm,um:q.um});tokens.set(key,id);return id;
 }
 function query(x,y,z,mask?:number){const c=mask?tuples[mask]:undefined;if(mask&&!c)throw Error('invalid frozen source-context token');return runtime.query(x,y,z,c);}
 function gradient(x,y,z,mask,out){
  const h=.0005,c=tuples[mask];if(!c)throw Error('frozen normal without source-context tuple');
  const a=runtime.query(x+h,y-h,z-h,c).distance,b=runtime.query(x-h,y-h,z+h,c).distance,d=runtime.query(x-h,y+h,z-h,c).distance,e=runtime.query(x+h,y+h,z+h,c).distance;
  out.set((a-b-d+e)/(4*h),(-a-b+d+e)/(4*h),(-a+b-d+e)/(4*h));
  if(![out.x,out.y,out.z].every(Number.isFinite)||out.lengthSq()<.01)throw Error('frozen native source-context invalid contact gradient');
  return (a+b+d+e)/4;
 }
 const body={
  pose:context.frames,figure:context.figure,stationary:true,crevice,
  sample(x,y,z,reach,out){
   if(Math.abs(reach-runtime.reach)>1e-7)throw Error('frozen direct solver contact reach mismatch; do not use native ClothSurface with source tuple tokens');
   const q=runtime.query(x,y,z);out.distance=q.distance;
   out.mask=(q.context.lm||q.context.um)&&Number.isFinite(q.distance)&&q.distance<=reach?token(q.context):0;
  },
  normal(x,y,z,mask,out){gradient(x,y,z,mask,out);return out.normalize()},
  gradient,
  distance:(x,y,z,mask?)=>query(x,y,z,mask).distance,
  moved(mask){if(mask&&!tuples[mask])throw Error('unknown static source token');return 0},
  carry(){throw Error('frozen contact body does not support animated carry')},
  travelTo(f){if(f!==context.frames)throw Error('frozen A40 body cannot pose');return 0},
  setPose(f){if(f!==context.frames)throw Error('frozen A40 body cannot pose');return body},
 };
 return {body:body as unknown as BodyShape,runtime,maskTuples:()=>tuples.slice(),query,bodyIdentity:context.id,sourceMeshSHA256:context.bodySHA256};
}
