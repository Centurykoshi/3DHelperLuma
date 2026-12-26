// @ts-nocheck
/** Optional bounded direct native WebGPU static diagnostic. No execution until
 * Dan/Scout provides actual independently cleared sewn native ClothInput and
 * anchors. Original ClothSolver source/shaders/substeps unchanged. Never use
 * raw static contact tokens with ClothSurface/ClothSimulation or pose saves. */
import { Vector3 } from 'three';
import { ClothSolver, type ClothInput } from '../garment/ClothSolver';
import { clothTopology } from '../garment/clothTopology';
import { createFrozenJoinedContactBody } from './joined_frozen_contact_body';
export const APPROVED_FROZEN_SWING_IDENTITY={
 bodyId:'experimental-original-female-join-aligned-v2',
 bodySHA256:'9ad6f590e6cae67e1cf92b49592f4e60901e7b03fff7eb7d8e992d0c369e6f1b',
 seedSHA256:'cda974979d059aefcaae5486baa6c2c28c6ec9a2ba7ead0818f16a932d9fbf0a',
 recipeId:'joined-native-swing-female-a40-side-paper-v2',
};
export function prepareFrozenJoinedNativeSolver(gpu,input:ClothInput,context,anchors,verifiedIdentity){
 // Caller must hash-check the actual exact source assets/packet bytes before
 // parsing, then pass these identities. No arbitrary garment or body fallback.
 for(const [k,v] of Object.entries(APPROVED_FROZEN_SWING_IDENTITY))
  if(verifiedIdentity?.[k]!==v)throw Error('unverified actual frozen garment/body identity '+k);
 if(context.id!==APPROVED_FROZEN_SWING_IDENTITY.bodyId||context.bodySHA256!==APPROVED_FROZEN_SWING_IDENTITY.bodySHA256)throw Error('wrong actual frozen body context');

 if(!input.grounded||input.open.size!==0||input.collarStart!==input.positions.length/3)throw Error('only approved frozen no-fastener garment');
 const n=input.positions.length/3;
 if(n!==4070||input.index.length!==7880*3||input.pinned.reduce((a,b)=>a+b,0)!==6||input.fasteners.length!==0)throw Error('wrong actual approved sewn Swing counts');
 const f=input.fabric;if(f.density!==.18||f.stretch!==1e-7||f.rigidity!==1.2e-5||f.sharpness!==.48||f.thickness!==.0035||f.friction!==.4||f.damping!==3)throw Error('wrong approved native fabric');

 if(input.pinned.length!==n||input.leash.length!==n||input.backstop.length!==n)throw Error('bad real native input');
 for(const name of ['position','normal','slide','carried'])if(!(anchors[name] instanceof Float32Array)||anchors[name].length!==input.positions.length||!anchors[name].every(Number.isFinite))throw Error('missing exact native anchors '+name);
 for(let i=0;i<n;i++)if(input.pinned[i])for(let k=0;k<3;k++)if(Math.abs(input.positions[3*i+k]-anchors.position[3*i+k])>1e-6)throw Error('actual pinned seed/anchor mismatch');
 const solver=new ClothSolver(gpu,input),crevice=solver.selfDistance/2+input.fabric.thickness;
 if(Math.abs(crevice-.007)>1e-10||Math.abs(solver.selfDistance-.007)>1e-10)throw Error('approved native actual crevice mismatch');
 const contact=createFrozenJoinedContactBody(context,crevice,input.fabric.thickness);
 for(const name of ['position','normal','slide'])solver.anchors[name].set(anchors[name]);
 solver.anchors.carried.fill(0);solver.push.fill(0);solver.reset(0,true);
 const topology=clothTopology(input,input.positions,input.collarStart,input.fabric);
 let frame=0,held=false,previous=input.positions.slice(),lastFullyAudited=input.positions.slice(),lastFullFrame=0,observedFreeMovement=0;const late=[];
 async function step(){
  if(held||frame>=60)throw Error('static bound reached / held');
  solver.anchors.carried.fill(0);solver.push.fill(0);
  try{
   await solver.step(.02,new Vector3(0,-9.81,0),contact.body);
   frame++;const pos=solver.positions,vel=solver.velocity;
   if(!pos.every(Number.isFinite)||!vel.every(Number.isFinite))throw Error('nonfinite actual native GPU readback');
   let pinMax=0,minVertexVisible=Infinity,minVertexRuntime=Infinity,maxVelocity=0,maxDisplacement=0,sumDelta=0,fieldAbsentNear=0,vertexNegative=0;
   const probe=(x,y,z)=>{
    const visible=context.visibleDistance(x,y,z),runtime=contact.runtime.distance(x,y,z);
    if(!Number.isFinite(visible)||(!Number.isFinite(runtime)&&visible<=contact.runtime.reach))throw Error('actual visible surface has no finite native contact field within cloth reach');
    if(Number.isFinite(runtime)&&runtime<-.005&&visible<input.fabric.thickness+.003)throw Error('actual near-skin readback severely penetrates native contact field');
    return {visible,runtime};
   };
   for(let i=0;i<n;i++){
    const o=i*3,x=pos[o],y=pos[o+1],z=pos[o+2];
    if(Math.abs(x)>2.5||Math.abs(z)>2.5||y<-.1||y>2.5)throw Error('gross actual native readback outside diagnostic body bounds');
    if(!input.pinned[i])observedFreeMovement=Math.max(observedFreeMovement,Math.hypot(x-input.positions[o],y-input.positions[o+1],z-input.positions[o+2]));
    if(input.pinned[i])pinMax=Math.max(pinMax,Math.hypot(x-anchors.position[o],y-anchors.position[o+1],z-anchors.position[o+2]));
    const d=probe(x,y,z);minVertexVisible=Math.min(minVertexVisible,d.visible);minVertexRuntime=Math.min(minVertexRuntime,d.runtime);vertexNegative+=+(d.visible<0);
    const disp=Math.hypot(x-previous[o],y-previous[o+1],z-previous[o+2]);maxDisplacement=Math.max(maxDisplacement,disp);sumDelta+=disp*disp;
    maxVelocity=Math.max(maxVelocity,Math.hypot(vel[o],vel[o+1],vel[o+2]));
   }
   const ratios=[];let above130=0,degenerate=0;
   const edges=topology.edges;
   for(let i=0;i<edges.length.length;i++){const a=edges.pairs[2*i]*3,b=edges.pairs[2*i+1]*3,len=Math.hypot(pos[a]-pos[b],pos[a+1]-pos[b+1],pos[a+2]-pos[b+2]);const ratio=len/edges.length[i];ratios.push(ratio);above130+=+(ratio>1.3);}
   ratios.sort((a,b)=>a-b);const minRestRatio=ratios[0],maxRestRatio=ratios[ratios.length-1],p95=ratios[Math.floor(.95*(ratios.length-1))];
   for(let i=0;i<input.index.length;i+=3){const a=input.index[i]*3,b=input.index[i+1]*3,c=input.index[i+2]*3;
    const u=new Vector3(pos[b]-pos[a],pos[b+1]-pos[a+1],pos[b+2]-pos[a+2]),v=new Vector3(pos[c]-pos[a],pos[c+1]-pos[a+1],pos[c+2]-pos[a+2]);degenerate+=+(u.cross(v).lengthSq()<4e-24);
   }
   if(pinMax>.001||minVertexVisible<-.0005||!Number.isFinite(p95)||minRestRatio<.15||maxRestRatio>2||above130/ratios.length>.01||maxVelocity>20||degenerate)throw Error('actual native frame failed frozen pin/body/strain/nondegenerate gate');
   const full=frame===1||frame%12===0||frame===60;
   let minEdgeVisible=null,minCentroidVisible=null,minEdgeRuntime=null,minCentroidRuntime=null,negativeEdgeCount=0,negativeCentroidCount=0;
   if(full){
    minEdgeVisible=Infinity;minCentroidVisible=Infinity;minEdgeRuntime=Infinity;minCentroidRuntime=Infinity;
    for(let i=0;i<edges.pairs.length;i+=2){const a=edges.pairs[i]*3,b=edges.pairs[i+1]*3,d=probe((pos[a]+pos[b])/2,(pos[a+1]+pos[b+1])/2,(pos[a+2]+pos[b+2])/2);minEdgeVisible=Math.min(minEdgeVisible,d.visible);minEdgeRuntime=Math.min(minEdgeRuntime,d.runtime);negativeEdgeCount+=+(d.visible<0);}
    for(let i=0;i<input.index.length;i+=3){const a=input.index[i]*3,b=input.index[i+1]*3,c=input.index[i+2]*3,d=probe((pos[a]+pos[b]+pos[c])/3,(pos[a+1]+pos[b+1]+pos[c+1])/3,(pos[a+2]+pos[b+2]+pos[c+2])/3);minCentroidVisible=Math.min(minCentroidVisible,d.visible);minCentroidRuntime=Math.min(minCentroidRuntime,d.runtime);negativeCentroidCount+=+(d.visible<0);}
    if(minEdgeVisible<-.0005||minCentroidVisible<-.0005)throw Error('actual native frame failed full edge/centroid physical body clearance');
    lastFullyAudited=pos.slice();lastFullFrame=frame;
   }
   const rmsDisplacement=Math.sqrt(sumDelta/n);
   late.push({maxDisplacement,rmsDisplacement,maxVelocity,positions:pos.slice()});if(late.length>30)late.shift();previous=pos.slice();
   // Calm requires genuine observed free movement plus every vertex's short
   // displacement and rolling-window maximum excursion, not merely mean RMS.
   let windowMaxExcursion=0;
   if(late.length===30){const base=late[0].positions;for(const state of late)for(let i=0;i<n;i++)if(!input.pinned[i]){const o=i*3;windowMaxExcursion=Math.max(windowMaxExcursion,Math.hypot(state.positions[o]-base[o],state.positions[o+1]-base[o+1],state.positions[o+2]-base[o+2]));}}
   const calm=full&&late.length===30&&observedFreeMovement>.001&&windowMaxExcursion<.001&&late.every(x=>x.maxDisplacement<.001&&x.maxVelocity<.025);
   return {frame,positions:pos.slice(),actualGpuReadback:true,pinMax,minVertexVisible,minVertexRuntime:Number.isFinite(minVertexRuntime)?minVertexRuntime:null,vertexNegative,maxVelocity,maxDisplacement,rmsDisplacement,observedFreeMovement,windowMaxExcursion:late.length===30?windowMaxExcursion:null,calm,calmScope:'actual native finite/readback convergence candidate; not global zero intersection proof',lastFullFrame,displayPolicy:full?'full native sampled audit passed':'partial native vertex/constraint audit, next full audit pending',actualContactCount:solver.contacts.touched.filter(x=>x!==0).length,fullTriangleAudit:full,meshSurfaceAudit:'actual vertex/edge/centroid samples, not mathematical zero intersection proof',minEdgeVisible,minCentroidVisible,minEdgeRuntime:Number.isFinite(minEdgeRuntime)?minEdgeRuntime:null,minCentroidRuntime:Number.isFinite(minCentroidRuntime)?minCentroidRuntime:null,negativeEdgeCount,negativeCentroidCount,minRestRatio,p95,maxRestRatio,above130,degenerate};
  }catch(e){held=true;throw e}
 }
 return {solver,contact,topology,crevice,selfDistance:solver.selfDistance,step,lastFullyAudited:()=>({positions:lastFullyAudited.slice(),frame:lastFullFrame}),dispose:()=>solver.dispose(),rawGeometryOnly:true,bodyIdentity:context.id};
}
