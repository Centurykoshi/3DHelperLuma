// @ts-nocheck
/** Exact approved joined female native ClothSimulation body-provider core.
 * Bounded verified upper native trajectories at .007 only. Lower source is frozen, because
 * no lower joint moves and PosedLegs recomputation would pop the approved
 * bind. Uses actual source-mask union for native ClothSurface. No generic pose, draft, cache or archives.
 * Source contact tokens are scoped to one actual solver frame. */
import {Vector3,Quaternion,BufferAttribute,BufferGeometry,Triangle,Ray,DoubleSide} from 'three';
import {MeshBVH,SAH} from 'three-mesh-bvh';
import {FIGURES} from '../torso/figures';
import {BodyShape} from '../torso/bodyShape';
import {createFrames,baseName} from '../torso/skeleton';
import {JOINED_FEMALE_ID,JOINED_BODY_SHA256} from './joined_native_draft_context';
export const JOINED_NATIVE_CONTACT_PROVIDER_ID="joined-native-contact-007-surface-mask-v1";
const CREVICE=.007,THICKNESS=.0035,REACH=.04+THICKNESS,LO=1.04,HI=1.12,CALLO=.98,CALHI=1.12;
const smooth=x=>{const s=Math.max(0,Math.min(1,x));return s*s*(3-2*s)};
const geomW=y=>smooth((y-LO)/(HI-LO)),corrW=y=>smooth((y-CALLO)/.016)*smooth((CALHI-y)/.016);
const vec=a=>new Vector3(...a),get=(p,i)=>new Vector3().fromArray(p,i*3);
const dirs=[[.741,.253,.621],[.233,.827,.513],[.579,-.704,.408],[-.712,.531,.466],[.351,.167,-.921],[.739,-.192,-.646],[.217,-.843,.493],[1,0,0],[0,1,0],[0,0,1]].map(a=>vec(a).normalize());
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const faceIds=(ix,f)=>[ix[3*f],ix[3*f+1],ix[3*f+2]];
const sumAt=(p,ids,b)=>new Vector3().addScaledVector(get(p,ids[0]),b[0]).addScaledVector(get(p,ids[1]),b[1]).addScaledVector(get(p,ids[2]),b[2]);
/** Same actual robust signed-surface and barycentric material construction as
 * audited dynamic_waist_contact_domain_proof.mjs and frozen native context.
 * Refit two fixed topology BVHs, never replace source geometry or indices. */
class Surface {
 constructor(array,index,materialY=null){
  this.pos=new Float32Array(array);this.ix=index;this.restY=materialY;
  this.geo=new BufferGeometry().setAttribute('position',new BufferAttribute(this.pos,3)).setIndex(new BufferAttribute(index,1));
  this.geo.computeBoundingBox();
  this.tree=new MeshBVH(this.geo,{strategy:SAH,targetLeafSize:8,indirect:true});
  this.hit={point:new Vector3(),distance:Infinity,faceIndex:-1};this.ray=new Ray();
  if(materialY)this.frameForVertices();
 }
 update(array){this.pos.set(array);this.geo.attributes.position.needsUpdate=true;this.tree.refit();if(this.restY)this.frameForVertices();}
 triangle(face){return faceIds(this.ix,face).map(i=>get(this.pos,i));}
 faceNormal(face){return Triangle.getNormal(...this.triangle(face),new Vector3());}
 frameForVertices(){
  const n=new Float64Array(this.pos.length),g=new Float64Array(this.pos.length),ix=this.ix,ry=this.restY;
  for(let f=0;f<ix.length/3;f++){
   const ids=faceIds(ix,f),[a,b,c]=ids.map(i=>get(this.pos,i)),e1=b.sub(a),e2=c.sub(a),cr=new Vector3().crossVectors(e1,e2),area=cr.length();
   const A=e1.dot(e1),B=e1.dot(e2),C=e2.dot(e2),det=A*C-B*B,du=ry[ids[1]]-ry[ids[0]],dv=ry[ids[2]]-ry[ids[0]];
   if(det<=1e-25||!Number.isFinite(det))throw Error('degenerate actual posed triangle '+f);
   const grad=e1.multiplyScalar((du*C-dv*B)/det).addScaledVector(e2,(dv*A-du*B)/det).multiplyScalar(area);
   for(const i of ids)for(let k=0;k<3;k++){n[3*i+k]+=cr.getComponent(k);g[3*i+k]+=grad.getComponent(k);}
  }
  this.vn=new Float64Array(this.pos.length);this.vt=new Float64Array(this.pos.length);
  for(let i=0;i<this.pos.length/3;i++){
   const N=get(n,i).normalize(),T=get(g,i).addScaledVector(N,-get(g,i).dot(N));
   if(T.lengthSq()<1e-18){
    if(ry[i]>=CALLO-.01&&ry[i]<=CALHI+.01)throw Error('invalid actual waist material tangent '+i);
    T.set(0,1,0).addScaledVector(N,-N.y);if(T.lengthSq()<1e-18)T.set(1,0,0).addScaledVector(N,-N.x);
   }
   N.toArray(this.vn,3*i);T.normalize().toArray(this.vt,3*i);
  }
 }
 query(p,exact=false){
  const h=this.tree.closestPointToPoint(p,this.hit);if(!h)throw Error('actual body nearest query missing');
  const face=h.faceIndex,ids=faceIds(this.ix,face),point=h.point.clone(),[a,b,c]=ids.map(i=>get(this.pos,i));
  const bary=Triangle.getBarycoord(point,a,b,c,new Vector3());if(!bary)throw Error('actual bary invalid');
  const b0=bary.toArray();if(b0.some(x=>x<-.00001||x>1.00001))throw Error('actual bary out of range');
  const normal=Triangle.getNormal(a,b,c,new Vector3()),dot=p.clone().sub(point).dot(normal);
  let inside=dot<0;
  if(h.distance<=1e-7)inside=false;
  else if(exact||Math.abs(dot)<Math.max(1e-7,.12*h.distance)){
   let yes=0,no=0;this.ray.origin.copy(p);
   for(const dir of dirs){this.ray.direction.copy(dir);const hits=this.tree.raycast(this.ray,DoubleSide,1e-7,4).sort((x,y)=>x.distance-y.distance);let bad=false,last=-Infinity;
    for(const q of hits){if(q.distance-last<=1e-5||Math.abs(this.faceNormal(q.faceIndex).dot(dir))<1e-7){bad=true;break;}last=q.distance;}
    if(bad)continue;if(hits.length&1)yes++;else no++;
   }
   if(yes+no<3||Math.max(yes,no)/(yes+no)<.8)throw Error('actual posed mesh ambiguous parity '+p.toArray());
   if(exact&&Math.abs(dot)>=Math.max(1e-7,.12*h.distance)&&inside!==(yes>no))throw Error('actual nearest sign disagrees with exact parity');
   inside=yes>no;
  }
  const mat=this.restY?ids.reduce((s,id,k)=>s+this.restY[id]*b0[k],0):null;
  return {face,ids,b:b0,materialY:mat,point,distance:h.distance<=1e-7?0:(inside?-h.distance:h.distance),normal};
 }
 local(face,b){
  const ids=faceIds(this.ix,face),N=sumAt(this.vn,ids,b).normalize(),T=sumAt(this.vt,ids,b);T.addScaledVector(N,-T.dot(N)).normalize();
  if(N.lengthSq()<.99||T.lengthSq()<.99)throw Error('invalid actual material frame');
  return {N,T,B:new Vector3().crossVectors(N,T).normalize(),q:sumAt(this.pos,ids,b)};
 }
}
function materialCarry(prev,curr,q,p){
 const o=prev.local(q.face,q.b),n=curr.local(q.face,q.b),r=p.clone().sub(o.q);
 return n.q.clone().addScaledVector(n.N,r.dot(o.N)).addScaledVector(n.T,r.dot(o.T)).addScaledVector(n.B,r.dot(o.B));
}
export function createJoinedNativeProviderContact(context,restInput,initialMeta){
 if(initialMeta.step!==0||initialMeta.time!==0||initialMeta.rootRise!==0||context.id!==JOINED_FEMALE_ID||context.bodySHA256!==JOINED_BODY_SHA256)throw Error('unapproved joined moving body');
 const {positions:rest,index:ix}=restInput;if(!(rest instanceof Float32Array)||!(ix instanceof Uint32Array)||rest.length!==10642*3||ix.length!==21280*3)throw Error('unapproved joined body arrays');
 const restY=Float64Array.from({length:rest.length/3},(_,i)=>rest[3*i+1]);
 const lower=FIGURES.lower,origU=FIGURES.upper.female,upper={...origU,primitives:origU.primitives.filter(p=>baseName(p.joint)!=='pelvis')};
 const L=new BodyShape(lower,CREVICE),L0=new BodyShape(lower,0),U=new BodyShape(upper,CREVICE);
 const lr=L.parts,ur=U.parts,lLeg=lr.leg.left|lr.leg.right,uArm=ur.limb.left|ur.limb.right,hipY=lower.rest[9].y,sl={mask:0,distance:0},su={mask:0,distance:0};
 const frames=(fig,meta,upperSource)=>{
  const f=createFrames(fig),ps=upperSource?meta.alignedP:meta.lowerNativeP,qs=upperSource?meta.alignedQ:meta.lowerNativeQ;
  if(ps?.length!==17||qs?.length!==17||meta.stool!==0||meta.board!==false)throw Error('only actual standing chest route');
  for(let i=0;i<17;i++){if(ps[i].length!==3||qs[i].length!==4||!ps[i].every(Number.isFinite)||!qs[i].every(Number.isFinite)||Math.abs(Math.hypot(...qs[i])-1)>1e-7)throw Error('invalid native route joint frame');f.p[i].fromArray(ps[i]);f.q[i].fromArray(qs[i]);}
  f.stool=meta.stool;f.board=meta.board;return f;
 };
 const lower0=frames(lower,initialMeta,false),upper0=frames(upper,initialMeta,true);
 for(let i=0;i<17;i++){
  if(lower0.p[i].distanceTo(lower.rest[i])>1e-12||Math.abs(lower0.q[i].w-1)>1e-12||Math.hypot(lower0.q[i].x,lower0.q[i].y,lower0.q[i].z)>1e-12)throw Error('lower actual source does not equal approved frozen bind');
  if(upper0.p[i].distanceTo(context.frames.p[i])>1e-12||1-Math.abs(upper0.q[i].dot(context.frames.q[i]))>1e-12)throw Error('actual upper source does not match frozen bind');
 }
 const lowerP0=initialMeta.lowerNativeP.flat(),lowerQ0=initialMeta.lowerNativeQ.flat(),basePose=frames(context.figure,initialMeta,true);
 L.setPose(lower0).setPose(lower0);L0.setPose(lower0).setPose(lower0);U.setPose(upper0).setPose(upper0);
 let curr=new Surface(rest,ix,restY),prev=new Surface(rest,ix,restY),currentUpper=upper0,previousUpper=upper0,pose=basePose,frame=0,stationary=true,vertexMotion=0,transportBound=0;
 let tuples=[null],ids=new Map(),lastCarry=null;
 const upperParts=context.upperActualParts.map(p=>({joint:p.joint,surface:new Surface(p.positions,p.index),bindP:upper0.p[p.joint].clone(),bindQ:upper0.q[p.joint].clone()}));
 function toPartBind(p,part,f){
  return p.clone().sub(f.p[part.joint]).applyQuaternion(f.q[part.joint].clone().invert()).applyQuaternion(part.bindQ).add(part.bindP);
 }
 function nearestUpper(p,f,exact=false,d=Infinity){
  for(const part of upperParts){
   const q=toPartBind(p,part,f);
   // Signed distances can be negative only inside the bounding box.
   if(part.surface.geo.boundingBox.distanceToPoint(q)>Math.max(0,d))continue;
   d=Math.min(d,part.surface.query(q,exact).distance);
  }return d;
 }
 function visibleDistance(x,y,z,exact=false){
  const p=new Vector3(x,y,z);return nearestUpper(p,currentUpper,exact,curr.query(p,exact).distance);
 }
 function sourceMasks(p,near=curr.query(p),r=REACH){
  L.sample(p.x,p.y,p.z,r,sl);U.sample(p.x,p.y,p.z,r,su);let lm=sl.mask,um=su.mask;
  const left=lm&lr.leg.left,right=lm&lr.leg.right,t=lm&lr.trunk;
  if(left&&right&&t&&near.materialY>=hipY&&near.materialY<LO&&Math.abs(near.distance)<=r){
   const {x,y,z}=p,dl=L.distance(x,y,z,left),dr=L.distance(x,y,z,right),dt=L.distance(x,y,z,t),after=lm&~lLeg;
   if(dl>r+L.moved(left)&&dr>r+L.moved(right)&&dt<=r&&Math.abs(L0.distance(x,y,z,lm)-L0.distance(x,y,z,after))<=1e-9)lm=after;
  }
  return {lm,um};
 }
 function query(p,c,near=curr.query(p)){
  const q=c??sourceMasks(p,near),{x,y,z}=p,s=near.materialY;
  const a=L.distance(x,y,z,q.lm),b=U.distance(x,y,z,q.um),lt=L.distance(x,y,z,q.lm&lr.trunk),ut=U.distance(x,y,z,q.um&ur.trunk),legs=L.distance(x,y,z,q.lm&lLeg),arms=U.distance(x,y,z,q.um&uArm),t=geomW(s),base=s<=LO?a:s>=HI?b:(1-t)*lt+t*ut,raw=s<=LO?Math.min(base,arms):s>=HI?Math.min(base,legs):Math.min(base,legs,arms);
  if(!Number.isFinite(raw))return {distance:raw,context:q,materialY:s,near};
  const alpha=corrW(s)*(1-smooth((Math.abs(near.distance)-REACH)/.085));
  if(!alpha||!Number.isFinite(base))return {distance:raw,context:q,materialY:s,near};
  // The actual signed mesh used by this calibration is the MAIN torso/lower
  // domain, NOT the separate original arms. A lowered arm may be much
  // closer than this mesh to a sample in the waist material band. Blending
  // the already-composed min(main,arms) with the far main mesh erased the
  // real arm collision. Calibrate main domain BEFORE actual independent
  // source limb union, preserve native original raw field outside the band.
  const main=base+alpha*(near.distance-.003-base);
  const distance=s<=LO?Math.min(main,arms):s>=HI?Math.min(main,legs):Math.min(main,legs,arms);
  return {distance,context:q,materialY:s,near};
 }
 function gradient(p,c,out){
  const h=.0005,a=query(p.clone().add(vec([h,-h,-h])),c).distance,b=query(p.clone().add(vec([-h,-h,h])),c).distance,e=query(p.clone().add(vec([-h,h,-h])),c).distance,d=query(p.clone().add(vec([h,h,h])),c).distance;
  out.set((a-b-e+d)/(4*h),(-a-b+e+d)/(4*h),(-a+b-e+d)/(4*h));
  if(!out.toArray().every(Number.isFinite)||out.lengthSq()<.01)throw Error('invalid actual moving fixed source-mask normal '+p.toArray());
  return (a+b+e+d)/4;
 }
 function carried(p,r){
  lastCarry=null;const q=prev.query(p),s=q.materialY,a=corrW(s);
  // A visibly nearer original upper rigid source limb is not a waist/leg.
  if(s<CALHI&&nearestUpper(p,previousUpper,false,Math.abs(q.distance))<Math.abs(q.distance))return U.carry(p.x,p.y,p.z,r,new Vector3());
  if(s<=CALLO)return L.carry(p.x,p.y,p.z,r,new Vector3());
  if(s>=CALHI)return U.carry(p.x,p.y,p.z,r,new Vector3());
  if(Math.abs(q.distance)>r+1e-6)return null;
  const mesh=materialCarry(prev,curr,q,p);if(a>=1-1e-10){lastCarry=mesh.clone();return mesh;}
  const w=geomW(s),l=w<1?L.carry(p.x,p.y,p.z,r,new Vector3()):null,u=w>0?U.carry(p.x,p.y,p.z,r,new Vector3()):null;
  if((w<1&&!l)||(w>0&&!u))return null;
  const source=w===0?l:w===1?u:l.lerp(u,w);const result=source.lerp(mesh,a);lastCarry=result.clone();return result;
 }
 function tokenTuple(c,mesh){
  const key=c.lm+':'+c.um+':'+(+mesh);let id=ids.get(key);
  if(id!==undefined)return id;id=tuples.length;if(id>=65536)throw Error('moving contact token cap');tuples.push({...c,mesh});ids.set(key,id);return id;
 }
 function token(c,mat,usedMaterial=false){return tokenTuple(c,usedMaterial||(mat>CALLO&&mat<CALHI));}
 function mergeContactMasks(a,b){
  if(!validContactMask(a)||!validContactMask(b))throw Error('stale native source contact mask');if(!a)return b;if(!b)return a;if(a===b)return a;
  const x=tuple(a),y=tuple(b);return tokenTuple({lm:x.lm|y.lm,um:x.um|y.um},x.mesh||y.mesh);
 }
 function validContactMask(mask){return mask===0||Number.isInteger(mask)&&!!tuples[mask];}
 function tuple(mask){const c=tuples[mask];if(!c)throw Error('invalid current native contact token');return c;}
 const body={
  get stationary(){return stationary;},get pose(){return pose;},figure:context.figure,crevice:CREVICE,
  sample(x,y,z,r,out){if(Math.abs(r-REACH)>1e-7&&Math.abs(r-.04)>1e-7)throw Error('wrong exact native solver/surface reach');const p=new Vector3(x,y,z),usedMaterial=!!lastCarry&&lastCarry.distanceToSquared(p)<1e-18;lastCarry=null;const near=curr.query(p),q=query(p,sourceMasks(p,near,r),near);out.distance=q.distance;out.mask=(q.context.lm||q.context.um)&&Number.isFinite(q.distance)&&q.distance<=r?token(q.context,q.materialY,usedMaterial):0;},
  carry(x,y,z,r,out){if(Math.abs(r-REACH)>1e-7)throw Error('wrong actual Swing native carry reach');const q=carried(new Vector3(x,y,z),r);return q?out.copy(q):null;},
  normal(x,y,z,mask,out){gradient(new Vector3(x,y,z),tuple(mask),out);return out.normalize();},
  gradient(x,y,z,mask,out){return gradient(new Vector3(x,y,z),tuple(mask),out);},
  distance(x,y,z,mask){return query(new Vector3(x,y,z),mask?tuple(mask):undefined).distance;},
  moved(mask){if(!mask)return 0;const c=tuple(mask);return stationary?0:Math.max(L.moved(c.lm),U.moved(c.um),c.mesh?transportBound:0);},
  travelTo(f){if(f!==pose)throw Error('only verified route frame');return 0;},
  setPose(f){if(f!==pose)throw Error('only verified evaluated source frame');return body;},
  mergeContactMasks,validContactMask,
 };
 function setFrame(meta,positions){
  if(meta.step!==frame+1||meta.rootRise!==0)throw Error('wrong verified next chest route frame');
  if(!(positions instanceof Float32Array)||positions.length!==rest.length||!positions.every(Number.isFinite))throw Error('bad actual native posed geometry');
  if(!same(meta.lowerNativeP.flat(),lowerP0)||!same(meta.lowerNativeQ.flat(),lowerQ0))throw Error('lower source must remain exactly approved frozen domain');
  for(let i=0;i<2521*3;i++)if(!Object.is(positions[i],rest[i]))throw Error('frozen actual lower source changed');
  const next=frames(upper,meta,true),nextPose=frames(context.figure,meta,true);
  const old=curr;if(!same(prev.pos,positions))prev.update(positions);curr=prev;prev=old;previousUpper=currentUpper;currentUpper=next;pose=nextPose;
  U.setPose(next);L.setPose(lower0);L0.setPose(lower0);
  vertexMotion=0;for(let i=0;i<positions.length;i+=3)vertexMotion=Math.max(vertexMotion,Math.hypot(curr.pos[i]-prev.pos[i],curr.pos[i+1]-prev.pos[i+1],curr.pos[i+2]-prev.pos[i+2]));
  stationary=vertexMotion===0&&U.moved(ur.all)===0;
  // Conservative bound for any same-face material point and any transported
  // offset inside reach. This is broader than necessary but never misses.
  transportBound=stationary?0:vertexMotion+2*REACH;
  frame++;tuples=[null];ids=new Map();lastCarry=null;
  return {frame,stationary,vertexMotion,transportBound};
 }
 function holdPose(){
  U.setPose(currentUpper);L.setPose(lower0);L0.setPose(lower0);
  if(vertexMotion!==0)prev.update(curr.pos);previousUpper=currentUpper;stationary=true;vertexMotion=transportBound=0;tuples=[null];ids=new Map();lastCarry=null;
 }
 return {body,runtime:{query:(x,y,z,c)=>query(new Vector3(x,y,z),c),distance:(x,y,z)=>query(new Vector3(x,y,z)).distance,reach:REACH,crevice:CREVICE,thickness:THICKNESS},visibleDistance,setFrame,holdPose,currentPositions:()=>curr.pos.slice(),actualSurface:(x,y,z,exact)=>curr.query(new Vector3(x,y,z),exact),previousSurface:(x,y,z,exact)=>prev.query(new Vector3(x,y,z),exact),materialPoint:(which,face,b)=>(which==='prev'?prev:curr).local(face,b),transportMaterial:(face,b,p)=>materialCarry(prev,curr,{face,b},p),maskTuples:()=>tuples.slice(),frameInfo:()=>({frame,stationary,vertexMotion,transportBound}),bodyIdentity:context.id,sourceMeshSHA256:context.bodySHA256};
}
