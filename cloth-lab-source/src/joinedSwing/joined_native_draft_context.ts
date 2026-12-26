// @ts-nocheck
/** Explicit isolated frozen Experiment female native pattern A40 context.
 * Exact approved combined rest body and original upper native source chunks.
 * This is a draft/visible clearance/runtime FIELD adapter, NOT production
 * ClothSimulation, arbitrary moving pose or an alternate solver. */
import { Vector3, BufferGeometry, BufferAttribute, Triangle, Ray, DoubleSide } from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';
import { FIGURES } from '../torso/figures';
import { BodyShape } from '../torso/bodyShape';
import { buildDressForm } from '../torso/dressForm';
import { createFrames, articulate, baseName, TORSO_PARENT } from '../torso/skeleton';
import { createTorsoPose, torsoPoseFromAngles } from '../torso/joints';
import { torsoAnglesFromSpec } from '../torso/presets';

export const JOINED_FEMALE_ID='experimental-original-female-join-aligned-v2';
export const JOINED_BODY_SHA256='9ad6f590e6cae67e1cf92b49592f4e60901e7b03fff7eb7d8e992d0c369e6f1b';
export const SHIFT_Z=.05088922363176078;
export const DRAFT_PARTS={all:31,trunk:1,arm:{right:2,left:4},leg:{right:8,left:16},limb:{right:10,left:20},presses:[]};
const w=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
const v=(p:ArrayLike<number>,i:number)=>new Vector3(p[3*i],p[3*i+1],p[3*i+2]);
const dirs=[[.741,.253,.621],[.233,.827,.513],[.579,-.704,.408],[-.712,.531,.466],[.351,.167,-.921],[.739,-.192,-.646],[.217,-.843,.493],[1,0,0],[0,1,0],[0,0,1]].map(d=>new Vector3(...d).normalize());
export interface JoinedInput {positions:Float32Array; index:Uint32Array; weights:Float32Array}
function exactSurface(positions:Float32Array,index:Uint32Array) {
 const geo=new BufferGeometry().setAttribute('position',new BufferAttribute(positions,3)).setIndex(new BufferAttribute(index,1));
 const tree=new MeshBVH(geo,{strategy:SAH,targetLeafSize:8,indirect:true});
 const hit={point:new Vector3(),distance:Infinity,faceIndex:-1},n=new Vector3(),ray=new Ray(),p=new Vector3();
 const faceNormal=(f:number)=>Triangle.getNormal(v(positions,index[f*3]),v(positions,index[f*3+1]),v(positions,index[f*3+2]),n);
 function query(x:number,y:number,z:number,forceParity=false){
  p.set(x,y,z);const h=tree.closestPointToPoint(p,hit);if(!h)throw Error('exact native visible mesh nearest missing');
  const i=h.faceIndex*3,ids=[index[i],index[i+1],index[i+2]],b=Triangle.getBarycoord(h.point,v(positions,ids[0]),v(positions,ids[1]),v(positions,ids[2]),new Vector3())!.toArray();
  const normal=faceNormal(h.faceIndex).clone(),dot=p.clone().sub(h.point).dot(normal);
  let inside=dot<0;
  if(h.distance<=1e-7)inside=false;
  else if(forceParity||Math.abs(dot)<Math.max(1e-7,.12*h.distance)){
   let a=0,b=0;ray.origin.copy(p);
   for(const dir of dirs){ray.direction.copy(dir);const hits=tree.raycast(ray,DoubleSide,1e-7,4).sort((x,y)=>x.distance-y.distance);let bad=false,last=-Infinity;for(const q of hits){if(q.distance-last<=1e-5||Math.abs(faceNormal(q.faceIndex).dot(dir))<1e-7){bad=true;break}last=q.distance}if(bad)continue;if(hits.length&1)a++;else b++}
   if(a+b<3||Math.max(a,b)/(a+b)<.8)throw Error('ambiguous actual native visible surface '+[x,y,z].join(','));
   if(forceParity&&Math.abs(dot)>=Math.max(1e-7,.12*h.distance)&&inside!==(a>b))throw Error('actual native mesh sign disagrees');
   inside=a>b;
  }
  return {distance:h.distance<=1e-7?0:(inside?-h.distance:h.distance),ids,b,face:h.faceIndex,point:h.point.clone(),normal,materialY:ids.reduce((s,k,j)=>s+positions[3*k+1]*b[j],0)};
 }
 return {geometry:geo,query};
}
export function createJoinedNativeDraftContext(input:JoinedInput){
 const {positions,index,weights}=input;
 if(positions.length!==10642*3||index.length!==21280*3||weights.length!==10642*17)throw Error('wrong joined approved mesh lengths');
 const lower=FIGURES.lower,sourceUpper=FIGURES.upper.female;
 const upper={...sourceUpper,primitives:sourceUpper.primitives.filter(p=>baseName(p.joint)!=='pelvis')};
 const sharedRest=sourceUpper.rest.map((p,i)=>p.clone().add(new Vector3(0,0,i>=1&&i<=8?SHIFT_Z:0)));
 // Exact lower source and exact shifted upper source primitives for native
 // draft/framing metadata. Never pass this >31 list into legacy BodyShape.
 const upperPrimitives=upper.primitives.map(p=>{
  const d=new Vector3(0,0,SHIFT_Z);const shape=p.shape.kind==='cone'?{...p.shape,a:p.shape.a.clone().add(d),b:p.shape.b.clone().add(d)}:{...p.shape,c:p.shape.c.clone().add(d),r:p.shape.r.clone()};
  return {...p,shape,center:p.center.clone().add(d),cut:p.cut?{point:p.cut.point.clone().add(d),normal:p.cut.normal.clone()}:null};
 });
 const figure={...sourceUpper,half:'upper',grounded:true,rest:sharedRest,offsets:sharedRest.map((p,i)=>TORSO_PARENT[i]<0?p.clone():p.clone().sub(sharedRest[TORSO_PARENT[i]])),support:lower.support,primitives:[...lower.primitives,...upperPrimitives]};
 const frames=articulate(torsoPoseFromAngles(torsoAnglesFromSpec({both:{shoulder:{sideways:40}}}),createTorsoPose()),createFrames(figure));
 const lf=createFrames(lower),uf=createFrames(upper);
 for(let i=0;i<frames.p.length;i++){lf.p[i].copy(frames.p[i]);lf.q[i].copy(frames.q[i]);uf.p[i].copy(frames.p[i]);uf.q[i].copy(frames.q[i])}
 // The lower source's own chest pivot differs; recreate original lower frame
 // in its own bind domain (A40 leaves lower torso/legs at native rest).
 lower.rest.forEach((p,i)=>lf.p[i].copy(p));
 lf.q.forEach(q=>q.identity());
 const L=new BodyShape(lower).setPose(lf),U=new BodyShape(upper).setPose(uf);
 const mesh=exactSurface(positions,index);
 const others=buildDressForm(sourceUpper).filter(p=>p.joint!==0&&p.joint!==1).map(({joint,geometry})=>{
  const a=geometry.attributes.position.array;const pos=new Float32Array(a.length);
  for(let k=0;k<a.length;k+=3)new Vector3(a[k],a[k+1],a[k+2]).applyQuaternion(frames.q[joint]).add(frames.p[joint]).toArray(pos,k);
  const ix=Uint32Array.from(geometry.index.array);
  return {joint,positions:pos,index:ix,surface:exactSurface(pos,ix)};
 });
 const lLeg=L.parts.leg.left|L.parts.leg.right,uArm=U.parts.limb.left|U.parts.limb.right;
 const trunkNative=(x,y,z)=>{
  const a=L.distance(x,y,z,L.parts.trunk),b=U.distance(x,y,z,U.parts.trunk),t=w((y-1.04)/.08);
  return (1-t)*a+t*b;
 };
 function trunk(x,y,z){
  const raw=trunkNative(x,y,z);
  // Original torso chart field near armpits retains the actual source
  // shoulder/neck primitives; exact skin field through actual waist/hip.
  if(y<=.88||y>=1.24)return raw;
  const q=mesh.query(x,y,z);
  if(q.materialY<.86)return raw;
  const a=w((y-.88)/.035)*w((1.24-y)/.04);
  return raw+(q.distance-raw)*a;
 }
 function draftDistance(x,y,z,mask=DRAFT_PARTS.all){
  if(mask===0)throw Error('explicit draft region required');
  if(mask===31)return visibleDistance(x,y,z,false);
  let d=Infinity;
  if(mask&1)d=Math.min(d,trunk(x,y,z));
  if(mask&2)d=Math.min(d,U.distance(x,y,z,U.parts.arm.right));
  if(mask&4)d=Math.min(d,U.distance(x,y,z,U.parts.arm.left));
  if(mask&8)d=Math.min(d,L.distance(x,y,z,L.parts.leg.right));
  if(mask&16)d=Math.min(d,L.distance(x,y,z,L.parts.leg.left));
  return d;
 }
 function visibleDistance(x,y,z,exact=false){
  let d=mesh.query(x,y,z,exact).distance;
  for(const p of others)d=Math.min(d,p.surface.query(x,y,z,exact).distance);
  return d;
 }
 function nativeUpperClearance(x,y,z){return U.distance(x,y,z,U.parts.all);}
 function skin(x,y,z,mask=DRAFT_PARTS.all){
  if((mask&6)&&!(mask&1)){
   const um=(mask&2?U.parts.arm.right:0)|(mask&4?U.parts.arm.left:0);return U.skin(x,y,z,um);
  }
  if((mask&24)&&!(mask&1)){
   const lm=(mask&8?L.parts.leg.right:0)|(mask&16?L.parts.leg.left:0);return L.skin(x,y,z,lm);
  }
  const q=mesh.query(x,y,z);
  // Original native arm/shoulder/collar binding at the source upper shoulder;
  // torso/pelvis material skin from same actual approved triangle IDs.
  if(y>1.18)return U.skin(x,y,z,(mask&1)?U.parts.trunk:U.parts.all);
  const W=new Float64Array(17);
  for(let k=0;k<3;k++)for(let j=0;j<17;j++)W[j]+=q.b[k]*weights[q.ids[k]*17+j];
  const ids=[...W.keys()].sort((a,b)=>W[b]-W[a]).slice(0,4).filter(i=>W[i]>1e-9),sum=ids.reduce((a,i)=>a+W[i],0);
  if(!sum)throw Error('invalid actual mesh skin');
  return ids.map(i=>[i,W[i]/sum]);
 }
 function gradient(x,y,z,mask,out){const h=.0005,a=draftDistance(x+h,y-h,z-h,mask),b=draftDistance(x-h,y-h,z+h,mask),c=draftDistance(x-h,y+h,z-h,mask),d=draftDistance(x+h,y+h,z+h,mask);out.set((a-b-c+d)/(4*h),(-a-b+c+d)/(4*h),(-a+b-c+d)/(4*h));return (a+b+c+d)/4}
 const body={parts:DRAFT_PARTS,pose:frames,figure,stationary:true,crevice:0,distance:draftDistance,skin,gradient,normal(x,y,z,mask,out){gradient(x,y,z,mask,out);return out.normalize()}};
 function createRuntimeField(crevice:number,thickness:number){
  if(!(crevice>0&&crevice<=.012&&thickness>0&&thickness<=.008))throw Error('explicit actual native solver crevice and fabric thickness required');
  const LR=new BodyShape(lower,crevice).setPose(lf),UR=new BodyShape(upper,crevice).setPose(uf);
  const lr=LR.parts,ur=UR.parts,reach=.04+thickness,sl={mask:0,distance:0},su={mask:0,distance:0};
  function masks(x,y,z,near,r=reach){
   LR.sample(x,y,z,r,sl);UR.sample(x,y,z,r,su);let lm=sl.mask,um=su.mask;
   const left=lm&lr.leg.left,right=lm&lr.leg.right,t=lm&lr.trunk;
   if(left&&right&&t&&near.materialY>=lower.rest[9].y&&near.materialY<1.04&&Math.abs(near.distance)<=r){
    const dl=LR.distance(x,y,z,left),dr=LR.distance(x,y,z,right),dt=LR.distance(x,y,z,t);
    const after=lm&~(lr.leg.left|lr.leg.right);
    if(dl>r&&dr>r&&dt<=r&&Math.abs(L.distance(x,y,z,lm)-L.distance(x,y,z,after))<=1e-9)lm=after;
   }
   return {lm,um};
  }
  function query(x,y,z,context?,near=mesh.query(x,y,z)){
   const q=context??masks(x,y,z,near),s=near.materialY;
   const a=LR.distance(x,y,z,q.lm),b=UR.distance(x,y,z,q.um),lt=LR.distance(x,y,z,q.lm&lr.trunk),ut=UR.distance(x,y,z,q.um&ur.trunk);
   const legs=LR.distance(x,y,z,q.lm&(lr.leg.left|lr.leg.right)),arms=UR.distance(x,y,z,q.um&(ur.limb.left|ur.limb.right));
   const t=w((s-1.04)/.08),base=s<=1.04?a:s>=1.12?b:(1-t)*lt+t*ut;
   const raw=s<=1.04?Math.min(base,arms):s>=1.12?Math.min(base,legs):Math.min(base,legs,arms);
   if(!Number.isFinite(raw))return {distance:raw,context:q,materialY:s};
   const band=w((s-.98)/.016)*w((1.12-s)/.016);
   return {distance:raw+band*(1-w((Math.abs(near.distance)-reach)/.085))*(near.distance-.003-raw),context:q,materialY:s};
  }
  // Explicit frozen static CPU field API, no dynamic setPose or fake solver.
  return {query,distance:(x,y,z)=>query(x,y,z).distance,crevice,thickness,reach,sourceMasks:masks};
 }
 return {id:JOINED_FEMALE_ID,bodySHA256:JOINED_BODY_SHA256,figure,frames,body:body as unknown as BodyShape,visibleDistance,nativeUpperClearance,exactJoinedSurface:mesh.query,upperActualParts:others.map(({joint,positions,index})=>({joint,positions,index})),createRuntimeField};
}
