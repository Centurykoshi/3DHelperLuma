/** Exact transport mapping for Fixture's accepted bounded same-solver route.
 * No source geometry generation or pose fabrication. */
import type {AtomicSwingFrame} from '../experiment/movingSwingContinuity';
import {MOVING_SWING,SWING_ROUTE_ID,nativePoseToken,type NativeFrame} from './session';
export const sameFloat=(a:ArrayLike<number>,b:ArrayLike<number>)=>a.length===b.length&&Array.prototype.every.call(a,(x,i)=>Object.is(x,b[i]));
const finiteRows=(r:readonly number[][],n:number)=>Array.isArray(r)&&r.length===17&&r.every(a=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite));
const finiteNum=(a:Record<string,unknown>,key:string)=>{const n=a[key];if(typeof n!=='number'||!Number.isFinite(n))throw Error('Invalid native audit '+key);return n};
export function verifiedMovingPacket(p:AtomicSwingFrame,generation:number,sequence:number):NativeFrame{
 if(p.recipeId!==MOVING_SWING.recipeId||p.bodyId!==MOVING_SWING.contactBodyId||p.seedHash!==MOVING_SWING.seedSHA256||p.routeId!==SWING_ROUTE_ID||p.actualGpuReadback!==true||!finiteRows(p.alignedP,3)||!finiteRows(p.alignedQ,4))throw Error('Wrong actual native joined packet identity');
 const staticFrame=p.phase==='static';
 if(p.phase!=='static'&&p.phase!=='motion'||p.colliderVersion!==(staticFrame?'joined-frozen-contact-007-v1':MOVING_SWING.fieldVersion))throw Error('Wrong actual native collider phase');
 const token=JSON.stringify([SWING_ROUTE_ID,p.phase,p.staticFrame,p.nativeMotionFrame,p.alignedP,p.alignedQ]);
 if(p.poseToken!==token||p.bodyPoseToken!==token||p.clothPoseToken!==token)throw Error('Actual source pose receipt differs');
 const a=p.audit;if(a.degenerate!==0||typeof p.fullAudit!=='boolean'||(staticFrame?a.fullTriangleAudit:a.full)!==p.fullAudit)throw Error('Actual native audit failed');
 if(p.fullAudit&&(finiteNum(a,'minEdgeVisible')<-.0005||finiteNum(a,'minCentroidVisible')<-.0005))throw Error('Actual full native surface audit failed');
 const f:NativeFrame={recipe:MOVING_SWING,generation,sequence,routeId:staticFrame?null:SWING_ROUTE_ID,phase:staticFrame?'static':p.nativeMotionFrame<=40?'motion-out':'motion-return',staticFrame:p.staticFrame,nativeMotionFrame:p.nativeMotionFrame,actualGpuReadback:true,bodyPoseToken:'',clothPoseToken:'',body:p.body,cloth:p.positions,upper:p.upper,p:Float32Array.from(p.alignedP.flat()),q:Float32Array.from(p.alignedQ.flat()),audit:{full:p.fullAudit,passed:true,finite:true,minBodyGapM:finiteNum(a,'minVertexVisible'),pinMaxM:finiteNum(a,'pinMax'),maxVelocity:finiteNum(a,staticFrame?'maxVelocity':'maxVel'),minRestRatio:finiteNum(a,'minRestRatio'),maxRestRatio:finiteNum(a,'maxRestRatio')}};
 const signature=nativePoseToken(f);return {...f,bodyPoseToken:signature,clothPoseToken:signature};
}
