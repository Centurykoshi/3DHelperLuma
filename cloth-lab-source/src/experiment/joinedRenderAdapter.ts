/** Actual original native source mesh render adapter. Isolated Experiment only.
 * No new collider, cloth, controls, app route, or publication. */
import {BufferAttribute,BufferGeometry,Color,Group,Mesh,Quaternion,Vector3,type Material} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildDressForm,buildLegForm,DRESS_FORM_COLOR,type LegForm} from '../torso/dressForm';
import {FIGURES,type Figure} from '../torso/figures';
import {articulate,createFrames,TORSO_JOINT_COUNT,TORSO_PARENT,type TorsoFrames} from '../torso/skeleton';
import rest from './exactJoinRest.json';
export const EXPERIMENT_JOIN_RENDER_ID='experiment-native-female-join-v1';
export const EXPERIMENT_JOIN_RENDER_VERSION='source-rim-loft-v1';
export const EXPERIMENT_JOIN_REST_SHA='9ad6f590e6cae67e1cf92b49592f4e60901e7b03fff7eb7d8e992d0c369e6f1b';
export const EXPERIMENT_SUPPORT_RADIUS=.47;
export const EXPERIMENT_PROOF_CREVICE=.007; // Actual Fixture source donor proof only, not generic garment crevice.
export const EXPERIMENT_BOUND_ROOT_RISE=.003232;
const N=10642,LOW=2521,UPPER=6825,BRIDGE=LOW+UPPER,TAU=2*Math.PI;
const donor=FIGURES.lower,upper=FIGURES.upper.female;
const LEGS_GEOMETRY_SHA='04af6a7af4721bad50696b4e463ed49668d5fe35df8d023a064ba0611aa35bed';
const P=Float64Array.from(rest.positions),I=Uint32Array.from(rest.indices),mapped=Float64Array.from(rest.lowerSourceEdge),upperMapped=Float64Array.from(rest.upperChestSourceEdge);
const point=(arr:ArrayLike<number>,i:number,out=new Vector3())=>out.fromArray(arr,i*3);
const finite=(x:ArrayLike<number>)=>Array.prototype.every.call(x,Number.isFinite);
const isUpper=(j:number)=>j>=1&&j<=8;
const angle=(i:number)=>((Math.atan2(P[i*3+2],P[i*3])+TAU)%TAU);
const alignedRest=Array.from({length:TORSO_JOINT_COUNT},(_,j)=>point(rest.alignedRest,j));
// This Figure is private **forward kinematics only**. Empty primitives deliberately
// prevent anyone interpreting it as an accepted joined native collision body.
const renderFkFigure:Figure={...upper,grounded:true,support:donor.support,rest:alignedRest,offsets:alignedRest.map((p,j)=>TORSO_PARENT[j]<0?p.clone():p.clone().sub(alignedRest[TORSO_PARENT[j]])),primitives:[]};

function digest(bytes:ArrayBuffer){return crypto.subtle.digest('SHA-256',bytes).then(b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join(''));}
export async function verifyOriginalLegGeometry(legs:LegForm):Promise<void>{
 const position=legs.attributes.position?.array,index=legs.index?.array,joints=legs.attributes.skinIndex?.array,weights=legs.attributes.skinWeight?.array;
 if(!(position instanceof Float32Array)||!(index instanceof Uint16Array)||!(joints instanceof Uint8Array)||!(weights instanceof Uint8Array)||position.length!==2912*3||index.length!==16956||joints.length!==2912*4||weights.length!==2912*4)throw Error('Experiment requires exact original lower source geometry');
 const bytes=new Uint8Array(position.byteLength+index.byteLength+joints.byteLength+weights.byteLength);let at=0;
 for(const a of [position,index,joints,weights]){bytes.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),at);at+=a.byteLength;}
 if(await digest(bytes.buffer)!==LEGS_GEOMETRY_SHA)throw Error('Original lower source geometry fingerprint differs');
}
interface Sample {left:number;right:number;w:number}
function angularLookup(ring:readonly number[]):Sample[]{
 const sorted=ring.map(id=>({id,theta:angle(id)})).sort((a,b)=>a.theta-b.theta);
 const result:Sample[]=[];
 for(let i=BRIDGE;i<N;i++){
  const theta=angle(i);let next=sorted.findIndex(v=>v.theta>theta);if(next===-1)next=0;
  const prev=(next+sorted.length-1)%sorted.length,a=sorted[prev],b=sorted[next];
  let start=a.theta,end=b.theta,x=theta;if(end<=start)end+=TAU;if(x<start)x+=TAU;
  result.push({left:a.id,right:b.id,w:(x-start)/(end-start)});
 }
 return result;
}
function interpolateRing(a:Sample,positions:ArrayLike<number>,out:Vector3):Vector3{
 const l=a.left*3,r=a.right*3,w=a.w;return out.set(positions[l]*(1-w)+positions[r]*w,positions[l+1]*(1-w)+positions[r+1]*w,positions[l+2]*(1-w)+positions[r+2]*w);
}
const lowSamples=angularLookup(rest.lowerCutRing),upSamples=angularLookup(rest.upperCutRing),fractions=Array.from({length:N-BRIDGE},(_,j)=>(P[(BRIDGE+j)*3+1]-1.04)/.08);
const residuals=fractions.map((f,j)=>point(P,BRIDGE+j).sub(interpolateRing(lowSamples[j],P,new Vector3()).multiplyScalar(1-f).addScaledVector(interpolateRing(upSamples[j],P,new Vector3()),f)));
function validateRestData():void{
 if(rest.bodyId!==EXPERIMENT_JOIN_RENDER_ID||rest.loftVersion!==EXPERIMENT_JOIN_RENDER_VERSION||rest.restArtifactSha!==EXPERIMENT_JOIN_REST_SHA||P.length!==N*3||I.length!==21280*3||rest.lowerKeptCount!==LOW||rest.upperKeptCount!==UPPER||rest.bridgeFaceStart!==18405||mapped.length!==LOW*3||upperMapped.length!==UPPER*3||!finite(P)||I.some(x=>x>=N)||lowSamples.length!==1296||upSamples.length!==1296||fractions.some(x=>x<=0||x>=1)||Math.abs(rest.upperZShift-.05088922363176078)>1e-12)throw Error('Approved Experiment rest geometry differs');
 for(let j=0;j<TORSO_JOINT_COUNT;j++){
  const expected=(isUpper(j)?upper.rest[j]:donor.rest[j]).clone();if(isUpper(j))expected.z+=rest.upperZShift;
  if(expected.distanceTo(alignedRest[j])>1e-12)throw Error('Approved Experiment joint rest differs from native donor');
 }
}
/** Actual render output and synchronized world joint transforms. Does NOT
 * expose the private FK Figure as a native collision shape. */
export interface ExperimentRenderFrame {bodyId:typeof EXPERIMENT_JOIN_RENDER_ID;version:typeof EXPERIMENT_JOIN_RENDER_VERSION;rootRise:number;position:Float32Array;donorPosition:Float32Array;alignedP:readonly number[][];alignedQ:readonly number[][];lowerP:readonly number[][];lowerQ:readonly number[][];stool:number;board:boolean;fixedSeat:boolean;}
export class JoinedRenderAdapter {
 readonly root=new Group();readonly joined:Mesh<BufferGeometry,Material>;
 readonly parts:readonly {joint:number;mesh:Mesh<BufferGeometry,Material>}[];
 private readonly frozenDonor:Float32Array;
 private readonly actualAligned=createFrames(renderFkFigure);private readonly world=new Float64Array(P.length);private readonly display=new Float32Array(P.length);
 private readonly v=new Vector3();private readonly a=new Vector3();private readonly b=new Vector3();private readonly x=new Vector3();private readonly y=new Vector3();private readonly ownLocal=Array.from({length:TORSO_JOINT_COUNT},()=>new Quaternion());private disposed=false;
 private constructor(legs:LegForm,material:Material){
  validateRestData();this.frozenDonor=Float32Array.from(legs.attributes.position.array);
  // Actual stationary lower source must reproduce the exact approved raw cropped mesh.
  let lowerError=0;for(let i=0;i<LOW;i++){const a=mapped[3*i],b=mapped[3*i+1],t=mapped[3*i+2];for(let k=0;k<3;k++)lowerError=Math.max(lowerError,Math.abs(this.frozenDonor[3*a+k]*(1-t)+this.frozenDonor[3*b+k]*t-P[3*i+k]));}if(lowerError>2e-7)throw Error('Frozen donor source does not match approved body');
  const native=buildDressForm(upper),chest=native.find(p=>p.joint===1);
  if(!chest)throw Error('Original female source chest missing');
  const source=chest.geometry.attributes.position.array;
  let error=0;
  for(let i=0;i<UPPER;i++){
   const a=upperMapped[i*3],b=upperMapped[i*3+1],t=upperMapped[i*3+2];if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a*3+2>=source.length||b*3+2>=source.length||t<0||t>1)throw Error('Invalid exact upper source edge mapping');
   this.v.fromArray(source,a*3).lerp(this.a.fromArray(source,b*3),t).add(upper.rest[1]);this.v.z+=rest.upperZShift;
   error=Math.max(error,this.v.distanceTo(point(P,LOW+i,this.b)));
  }
  if(error>1e-9)throw Error(`Original female retained chest no longer matches approved source: ${error}`);
  const geom=new BufferGeometry().setIndex(new BufferAttribute(I.slice(),1)).setAttribute('position',new BufferAttribute(this.display,3));
  const color=new Color(DRESS_FORM_COLOR),colors=new Float32Array(P.length);for(let i=0;i<colors.length;i+=3)color.toArray(colors,i);
  geom.setAttribute('color',new BufferAttribute(colors,3));
  this.joined=new Mesh(geom,material);this.joined.name='experiment-native-joined-trunk';this.joined.castShadow=this.joined.receiveShadow=true;this.root.add(this.joined);
  this.parts=native.filter(p=>p.joint!==0&&p.joint!==1).map(p=>{const mesh=new Mesh(p.geometry,material);mesh.castShadow=mesh.receiveShadow=true;mesh.name=`experiment-native-original-upper-chunk-${p.joint}`;this.root.add(mesh);return {joint:p.joint,mesh};});
  native.filter(p=>p.joint===0||p.joint===1).forEach(p=>p.geometry.dispose());this.root.visible=false;
 }
 static async fromVerifiedLegGeometry(legs:LegForm,material:Material):Promise<JoinedRenderAdapter>{await verifyOriginalLegGeometry(legs);return new JoinedRenderAdapter(legs,material);}
 static async fromOriginalLegGlb(bytes:ArrayBuffer,material:Material):Promise<JoinedRenderAdapter>{if(await digest(bytes)!==rest.sourceLegsSha)throw Error('Original lower GLB SHA mismatch');const {scene}=await new GLTFLoader().parseAsync(bytes,'');return JoinedRenderAdapter.fromVerifiedLegGeometry(buildLegForm(scene),material);}
 /** Evaluate actual source donor transforms. No frame library, no precomputed
  * frame interpolation, no surrogate body or custom pose source. Input is exact
  * native lower-body TorsoFrames from an independently accepted route. */
 evaluate(lower:TorsoFrames):ExperimentRenderFrame{
  if(this.disposed||lower.figure!==donor||lower.q.length!==TORSO_JOINT_COUNT||lower.p.length!==TORSO_JOINT_COUNT||lower.q.some(q=>!finite(q.toArray())||Math.abs(q.lengthSq()-1)>1e-6)||lower.p.some(p=>!finite(p.toArray()))||!Number.isFinite(lower.stool)||lower.stool<0||typeof lower.board!=='boolean'||typeof lower.fixedSeat!=='boolean')throw Error('Expected actual native lower donor pose frame');
  const {ownLocal,actualAligned:f,world,v,a,b,x,y}=this;
  for(let j=0;j<TORSO_JOINT_COUNT;j++){const parent=TORSO_PARENT[j];if(parent<0)ownLocal[j].copy(lower.q[j]);else ownLocal[j].copy(lower.q[parent]).invert().multiply(lower.q[j]);}
  articulate(ownLocal,f);v.copy(lower.p[0]).sub(f.p[0]);for(const p of f.p)p.add(v);
  // This single authorized route never moves pelvis/leg joints; preserve raw
  // approved A40 lower source rather than introducing PosedLegs crevice changes
  // at a static bind. Reject unsupported lower movement instead of fake animation.
  for(const j of [0,9,10,11,12,13,14,15,16])if(lower.p[j].distanceTo(donor.rest[j])>1e-10||1-Math.abs(lower.q[j].w)>1e-12||Math.hypot(lower.q[j].x,lower.q[j].y,lower.q[j].z)>1e-10)throw Error('Frozen lower domain cannot move');
  if(lower.stool||lower.board||lower.fixedSeat)throw Error('Frozen lower domain cannot seat');
  const src=this.frozenDonor;
  if(src.length!==2912*3||!finite(src))throw Error('Invalid actual lower donor readback');
  let minY=Infinity;
  for(let i=0;i<LOW;i++){
   const u=mapped[i*3],w=mapped[i*3+1],t=mapped[i*3+2];if(!Number.isInteger(u)||!Number.isInteger(w)||u<0||w<0||u>=2912||w>=2912||t<0||t>1)throw Error('Invalid exact lower source edge');
   const k=i*3;for(let j=0;j<3;j++)world[k+j]=P[k+j];minY=Math.min(minY,Math.fround(world[k+1]));
  }
  // Actual upper retained vertices are rigid joint 1, including clipped source edges.
  for(let i=LOW;i<BRIDGE;i++)point(P,i,v).sub(alignedRest[1]).applyQuaternion(f.q[1]).add(f.p[1]).toArray(world,i*3);
  // Real moving rims evaluated each time, plus carried exact rest residual.
  for(let j=0;j<N-BRIDGE;j++){
   const t=fractions[j];interpolateRing(lowSamples[j],world,a);interpolateRing(upSamples[j],world,b);
   x.copy(residuals[j]).applyQuaternion(f.q[0]);y.copy(residuals[j]).applyQuaternion(f.q[1]);
   v.copy(a).multiplyScalar(1-t).addScaledVector(b,t).addScaledVector(x,1-t).addScaledVector(y,t).toArray(world,(BRIDGE+j)*3);
  }
  // Native A40 bind has no chest motion. Exact approved rest coordinates
  // (including roundoff-zero residual) are the actual static body at both ends.
  if(Math.abs(f.q[1].w-1)<1e-14&&Math.hypot(f.q[1].x,f.q[1].y,f.q[1].z)<1e-14&&f.p[1].distanceTo(alignedRest[1])<1e-13)world.set(P);
  const rise=Math.max(0,-minY);if(!Number.isFinite(rise)||rise>EXPERIMENT_BOUND_ROOT_RISE||!finite(world))throw Error('Experiment render exceeds independently sampled root correction bounds');
  // Pure relative to visible mesh and chunks. Compute the exact actual output
  // into a fresh immutable-to-renderer snapshot; diagnostics never present it.
  const position=new Float32Array(P.length);
  for(let i=0;i<N;i++){const o=i*3;position[o]=world[o];position[o+1]=Math.fround(world[o+1])+rise;position[o+2]=world[o+2];}
  const shifted=(ps:Vector3[])=>ps.map(p=>[p.x,p.y+rise,p.z]);return {bodyId:EXPERIMENT_JOIN_RENDER_ID,version:EXPERIMENT_JOIN_RENDER_VERSION,rootRise:rise,position,donorPosition:Float32Array.from(src,(v,k)=>v+(k%3===1?rise:0)),alignedP:shifted(f.p),alignedQ:f.q.map(q=>q.toArray()),lowerP:shifted(lower.p),lowerQ:lower.q.map(q=>q.toArray()),stool:lower.stool,board:lower.board,fixedSeat:lower.fixedSeat};
 }
 private present(frame:ExperimentRenderFrame):void{
  if(this.disposed)throw Error('Experiment renderer disposed');this.display.set(frame.position);
  const attr=this.joined.geometry.attributes.position;attr.needsUpdate=true;this.joined.geometry.computeVertexNormals();this.joined.geometry.boundingSphere=null;this.joined.geometry.boundingBox=null;
  for(const {joint,mesh} of this.parts){mesh.position.fromArray(frame.alignedP[joint]);mesh.quaternion.fromArray(frame.alignedQ[joint]);mesh.updateMatrix();}
 }
 /** Future authoritative native route/controller must supply the approved gate.
  * No external callback or public method can present low-level QA diagnostics. */
 createSession():ExperimentRenderSession{
  const adapter=this;let revision=0,active=false,ready=false;
  return {enter(){active=true;ready=false;adapter.root.visible=false;return ++revision;},leave(){active=false;ready=false;revision++;adapter.root.visible=false;},
   update(token,input){if(adapter.disposed||!active||token!==revision||input.bodyId!==EXPERIMENT_JOIN_RENDER_ID||input.loftVersion!==EXPERIMENT_JOIN_RENDER_VERSION||input.routeGate!=='approved-native-render-route')return null;
    try{const frame=adapter.evaluate(input.frames);adapter.present(frame);ready=true;adapter.root.visible=true;return frame;}catch(error){ready=false;adapter.root.visible=false;throw error;}},
   diagnostics(){return {active,ready,revision,bodyId:EXPERIMENT_JOIN_RENDER_ID,colliderVerified:false};}
  };
 }

 dispose():void{if(this.disposed)return;this.disposed=true;this.root.visible=false;this.joined.geometry.dispose();this.parts.forEach(p=>p.mesh.geometry.dispose());this.root.removeFromParent();}
}
/** Only isolated Experiment renderer gets state events. Controller is not yet mounted. */
export interface ExperimentRenderEnvelope {bodyId:string;loftVersion:string;routeGate:'approved-native-render-route'|'diagnostic-hold';frames:TorsoFrames;}
export interface ExperimentRenderSession {enter():number;leave():void;update(revision:number,input:ExperimentRenderEnvelope):ExperimentRenderFrame|null;diagnostics():{active:boolean;ready:boolean;revision:number;bodyId:typeof EXPERIMENT_JOIN_RENDER_ID;colliderVerified:false};}
