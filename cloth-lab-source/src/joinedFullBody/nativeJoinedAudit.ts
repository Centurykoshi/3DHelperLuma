/** Audits actual original native solver and ClothSurface readbacks. No GPU
 * fallback, no image/geometry synthesis. Full audits during canonical prepare
 * and periodic actual frames; intermediate surface frames explicitly partial. */
import {Vector3} from 'three';
import {clothTopology} from '../garment/clothTopology';
import type {ClothSolver} from '../garment/ClothSolver';
import type {NativeClothPoseBody} from '../joinedSwing/nativeClothBodyProvider.types';
import type {HydratedJoinedRecipe} from './recipePackets';
import type {ClothSurface} from '../garment/ClothSurface';
import type {ClothSurface as JoinedSurface} from '../garment/NativeJoinedClothSurface';
export interface JoinedNativeAuditReceipt{
 passed:true;full:boolean;actualGpuReadback:true;frame:number;phase:'advance'|'standing'|'redrape';
 pinMax:number;minRawVisible:number;minRawRuntime:number|null;minEdgeVisible:number|null;minCentroidVisible:number|null;
 minRestRatio:number;maxRestRatio:number;p95:number;maxVelocity:number;negative:number;
 surfaceMinVisible:number|null;surfaceProbes:number;source:'actual native solver and rendered surface';
}
export class JoinedContactError extends Error {}
const FULL_INTERVAL=8;
export class JoinedNativeAudit{
 private readonly topology:ReturnType<typeof clothTopology>;private steps=0;private preparing=true;private latest:JoinedNativeAuditReceipt|null=null;private latestParticles:Float32Array|null=null;
 constructor(private readonly recipe:HydratedJoinedRecipe,private readonly visibleDistance:(x:number,y:number,z:number)=>number){
  const x=recipe.input;this.topology=clothTopology(x,x.positions,x.collarStart,x.fabric);
 }
 readback(solver:ClothSolver,body:NativeClothPoseBody,phase:'advance'|'standing'|'redrape'){
  const {positions:pos,velocity:vel}=solver,input=this.recipe.input,n=input.positions.length/3;
  if(pos.length!==n*3||vel.length!==n*3||!pos.every(Number.isFinite)||!vel.every(Number.isFinite))throw Error('Actual native joined GPU readback not finite');
  if(phase==='advance'||phase==='redrape')this.steps++;
  if(this.steps<1)throw Error('Cannot audit as simulated before an actual native step');
  // Hidden frames still run every native collision and finite-value check.
  // Only the final reset state is rendered and needs a full surface audit.
  if(phase==='standing')this.preparing=false;
  if(this.preparing&&phase==='advance')return;
  const full=phase!=='advance'||this.steps===1||this.steps%FULL_INTERVAL===0;
  let pinMax=0,minRawVisible=Infinity,minRawRuntime=Infinity,maxVelocity=0,negative=0;
  const probe=(x:number,y:number,z:number)=>{const visible=this.visibleDistance(x,y,z),runtime=body.distance(x,y,z);
   if(!Number.isFinite(visible)||(!Number.isFinite(runtime)&&visible<=input.fabric.thickness+.04))throw Error('Missing actual visible-near native contact field');
   if(Number.isFinite(runtime)&&runtime<-.005&&visible<input.fabric.thickness+.003)throw new JoinedContactError('Body contact depth '+(-1000*runtime).toFixed(2)+' mm');
   return {visible,runtime};};
  for(let i=0;i<n;i++){const o=3*i,x=pos[o],y=pos[o+1],z=pos[o+2];
   if(Math.abs(x)>2.5||Math.abs(z)>2.5||y<-.1||y>2.5)throw Error('Gross actual cloth bounds');
   const q=probe(x,y,z);minRawVisible=Math.min(minRawVisible,q.visible);minRawRuntime=Math.min(minRawRuntime,q.runtime);negative+=Number(q.visible<0);
   if(input.pinned[i])pinMax=Math.max(pinMax,Math.hypot(x-solver.anchors.position[o],y-solver.anchors.position[o+1],z-solver.anchors.position[o+2]));
   maxVelocity=Math.max(maxVelocity,Math.hypot(vel[o],vel[o+1],vel[o+2]));
  }
  const edges=this.topology.edges,ratios:number[]=[];let above=0,degenerate=0;
  for(let k=0;k<edges.length.length;k++){const a=3*edges.pairs[2*k],b=3*edges.pairs[2*k+1],r=Math.hypot(pos[a]-pos[b],pos[a+1]-pos[b+1],pos[a+2]-pos[b+2])/edges.length[k];if(!Number.isFinite(r))throw Error('Nonfinite actual native strain');ratios.push(r);above+=Number(r>1.3)}
  ratios.sort((a,b)=>a-b);const minRestRatio=ratios[0],maxRestRatio=ratios.at(-1)!,p95=ratios[Math.floor(.95*(ratios.length-1))];
  const v=new Vector3(),w=new Vector3();for(let i=0;i<input.index.length;i+=3){const a=3*input.index[i],b=3*input.index[i+1],c=3*input.index[i+2];v.set(pos[b]-pos[a],pos[b+1]-pos[a+1],pos[b+2]-pos[a+2]);w.set(pos[c]-pos[a],pos[c+1]-pos[a+1],pos[c+2]-pos[a+2]);degenerate+=Number(v.cross(w).lengthSq()<4e-24)}
  solver.limitJoinedTension=maxRestRatio>1.30||(solver.limitJoinedTension&&maxRestRatio>1.20);
  const violations=[
   pinMax>.001 && 'pin drift '+(1000*pinMax).toFixed(2)+' mm',
   minRawVisible<-.0005 && 'skin overlap '+(-1000*minRawVisible).toFixed(2)+' mm',
   minRestRatio<.15 && 'compressed edge '+minRestRatio.toFixed(3),
   maxRestRatio>2 && 'stretched edge '+maxRestRatio.toFixed(3),
   above/ratios.length>.01 && 'overstretched edges '+above+'/'+ratios.length,
   maxVelocity>20 && 'speed '+maxVelocity.toFixed(2)+' m/s',
   degenerate>0 && 'collapsed triangles '+degenerate,
  ].filter(Boolean);
  if(violations.length)throw new JoinedContactError(phase+' frame '+this.steps+' — '+violations.join(', '));
  let edge=Infinity,centroid=Infinity;
  if(full){
   for(let i=0;i<edges.pairs.length;i+=2){const a=3*edges.pairs[i],b=3*edges.pairs[i+1];edge=Math.min(edge,probe((pos[a]+pos[b])/2,(pos[a+1]+pos[b+1])/2,(pos[a+2]+pos[b+2])/2).visible);}
   for(let i=0;i<input.index.length;i+=3){const a=3*input.index[i],b=3*input.index[i+1],c=3*input.index[i+2];centroid=Math.min(centroid,probe((pos[a]+pos[b]+pos[c])/3,(pos[a+1]+pos[b+1]+pos[c+1])/3,(pos[a+2]+pos[b+2]+pos[c+2])/3).visible);}
   if(edge<-.0005||centroid<-.0005)throw new JoinedContactError('Edge overlap '+(-1000*Math.min(edge,centroid)).toFixed(2)+' mm');
  }
  this.latestParticles=pos.slice();
  this.latest={passed:true,full,actualGpuReadback:true,frame:this.steps,phase,pinMax,minRawVisible,minRawRuntime:Number.isFinite(minRawRuntime)?minRawRuntime:null,minEdgeVisible:full?edge:null,minCentroidVisible:full?centroid:null,minRestRatio,maxRestRatio,p95,maxVelocity,negative,surfaceMinVisible:null,surfaceProbes:0,source:'actual native solver and rendered surface'};
 }
 surface(surface:ClothSurface|JoinedSurface){
  const pos=surface.positions;
  if(!pos.every(Number.isFinite)||!surface.normals.every(Number.isFinite))throw Error('Invalid actual native rendered surface');
  // Constructor builds genuine sewn starting geometry before any GPU readback;
  // cannot assign it an actualGpuReadback receipt. Auto-dress reveals only prepared.
  if(!this.latest)return;
  const a=this.latest,full=a.full;let low=Infinity,probes=0;
  const test=(x:number,y:number,z:number)=>{const d=this.visibleDistance(x,y,z);if(!Number.isFinite(d))throw Error('Nonfinite actual native rendered surface clearance');low=Math.min(low,d);probes++};
  const n=pos.length/3,skip=full?1:Math.max(1,Math.floor(n/1024));for(let i=0;i<n;i+=skip)test(pos[3*i],pos[3*i+1],pos[3*i+2]);
  if(full){
   const ci=surface.cut.index,cv=surface.cut.vertex,edges=new Set<number>();
   for(let k=0;k<ci.length;k+=3){
    const a=cv[ci[k]],b=cv[ci[k+1]],c=cv[ci[k+2]];
    for(const [i,j]of [[a,b],[b,c],[c,a]]){const key=Math.min(i,j)*n+Math.max(i,j);if(!edges.has(key)){edges.add(key);test((pos[3*i]+pos[3*j])/2,(pos[3*i+1]+pos[3*j+1])/2,(pos[3*i+2]+pos[3*j+2])/2);}}
    test((pos[3*a]+pos[3*b]+pos[3*c])/3,(pos[3*a+1]+pos[3*b+1]+pos[3*c+1])/3,(pos[3*a+2]+pos[3*b+2]+pos[3*c+2])/3);
   }
  }
  if(low<-.0005)throw new JoinedContactError('Surface overlap '+(-1000*low).toFixed(2)+' mm');
  this.latest={...a,surfaceMinVisible:low,surfaceProbes:probes};
 }
 receipt(particles:Float32Array){if(!this.latest||!this.latestParticles||particles.length!==this.latestParticles.length||!particles.every((x,i)=>Object.is(x,this.latestParticles![i]))||this.latest.surfaceMinVisible===null||this.latest.surfaceProbes===0)throw Error('Actual native solver + surface audit not ready');return {...this.latest};}
}
