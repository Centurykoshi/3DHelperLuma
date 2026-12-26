/** Verified original native pattern/solver inputs for the joined body provider.
 * No legacy Figure collision constructor may consume context.figure: it is
 * exact joined bind metadata with separate lower/upper source mask domains.
 * The runner must inject the approved joined provider, exact initial guards,
 * and context.frames. No ordinary buildGarment/standingFrames fallback. */
import type {GarmentMesh} from '../garment/pattern';
import type {ClothInput,Anchors} from '../garment/ClothSolver';
import type {CutSheet} from '../garment/cut';
import type {Fabric} from '../garment/garments';
import type {Figure} from '../torso/figures';
import {ASSETS,BODY_ID,BODY_SHA} from '../joinedSwing/assets';
import {createJoinedNativeDraftContext} from '../joinedSwing/joined_native_draft_context';
export type JoinedNativeKind='swing'|'aline-profile-v3';
export const JOINED_PACKETS=Object.freeze({
 swing:Object.freeze({kind:'swing' as const,recipeId:'joined-native-swing-female-a40-side-paper-measured-support-v3',filename:'native-swing-measured-support-v3-candidate.json',sha:'4bf287c4cc75fddbd718ec0ae13651c7c9d693a80eb5201acca1cfad85f388e3',vertices:4070,triangles:7880,pins:6,paperVertices:4162,panels:2,cell:.016,rigidity:1.2e-5,fit:null}),
 'aline-profile-v3':Object.freeze({kind:'aline-profile-v3' as const,recipeId:'joined-native-aline-female-a40-profile50-local-metric-v3',filename:'native-aline-metric-v3-candidate.json',sha:'d9d0b88e97ada8c0b92c759bfa0ac27e9f3f02380ee6bdbfdd43964985bee808',vertices:3470,triangles:6780,pins:34,paperVertices:3728,panels:6,cell:.019,rigidity:1.6e-5,fit:50})
});
export type JoinedNativePacket=typeof JOINED_PACKETS[JoinedNativeKind];
export interface NativeRecipeBuffers {seed:ArrayBuffer;body:ArrayBuffer;index:ArrayBuffer;weights:ArrayBuffer}
const float=(a:unknown,n:number,name:string)=>{if(!Array.isArray(a)||a.length!==n||!a.every(x=>typeof x==='number'&&Number.isFinite(x)))throw Error('Invalid exact '+name);return Float32Array.from(a)};
const integer=(a:unknown,n:number,max:number,name:string)=>{if(!Array.isArray(a)||a.length!==n||!a.every(x=>Number.isSafeInteger(x)&&x>=0&&x<max))throw Error('Invalid exact '+name);return a as number[]};
const u=(a:unknown,n:number,max:number,name:string)=>Uint32Array.from(integer(a,n,max,name));
const b=(a:unknown,n:number,max:number,name:string)=>Uint8Array.from(integer(a,n,max,name));
async function hash(a:ArrayBuffer){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('')}
function pureSheet(r:any,n:number):CutSheet{
 if(!r||!Array.isArray(r.size)||r.size.length!==2||r.size.some((v:unknown)=>typeof v!=='number'||!Number.isFinite(v)||v<=0)||r.quilting!==null||!Array.isArray(r.outlines)||r.outlines.length!==n)throw Error('Invalid exact native paper sheet');
 return {size:[r.size[0],r.size[1]],quilting:null,outlines:r.outlines.map((x:any)=>{
  if(!x||!Array.isArray(x.points)||x.points.length%2||x.points.length<6||!Array.isArray(x.runs)||x.quilt!==null||x.holes!==null||!Array.isArray(x.marks))throw Error('Invalid exact native paper outline');
  const points=float(x.points,x.points.length,'outline points');
  const runs=x.runs.map((v:any)=>{if(!Number.isSafeInteger(v.start)||!Number.isSafeInteger(v.segments)||v.start<0||v.segments<1||v.start>=points.length/2||v.segments>points.length/2||typeof v.stitched!=='boolean'||typeof v.lapped!=='boolean'||typeof v.fold!=='boolean'||(v.dart!==undefined&&typeof v.dart!=='boolean'))throw Error('Invalid native outline run');return {...v}});
  const marks=x.marks.map((m:any)=>{if(!Array.isArray(m.points)||m.points.length%2||typeof m.groove!=='boolean'||typeof m.stitched!=='boolean')throw Error('Invalid native paper mark');return {points:float(m.points,m.points.length,'mark'),groove:m.groove,stitched:m.stitched}});
  return {points,runs,quilt:null,holes:null,marks};
 })};
}
function validateFabric(raw:any,packet:JoinedNativePacket):Fabric{
 const expected={density:.18,stretch:1e-7,rigidity:packet.rigidity,sharpness:.48,thickness:.0035,friction:.4,damping:3};
 if(!raw||Object.keys(raw).length!==Object.keys(expected).length||Object.entries(expected).some(([k,v])=>raw[k]!==v))throw Error('Wrong exact per-recipe native fabric');
 return {...expected};
}
export async function hydrateJoinedRecipe(kind:JoinedNativeKind,raw:NativeRecipeBuffers){
 const packet=JOINED_PACKETS[kind];if(!packet)throw Error('No actual validated joined recipe');
 for(const [a,h] of [[raw.seed,packet.sha],[raw.body,ASSETS.body[1]],[raw.index,ASSETS.index[1]],[raw.weights,ASSETS.weights[1]]] as const)if(await hash(a)!==h)throw Error('Native joined recipe/body asset identity mismatch');
 const j=JSON.parse(new TextDecoder().decode(raw.seed));
 const N=packet.vertices,F=packet.triangles,P=packet.paperVertices;
 if(j.proof?.bodyID!==BODY_ID||j.proof?.bodySHA256!==BODY_SHA||j.proof?.recipeID!==packet.recipeId||j.proof?.spec?.cell!==packet.cell||!Array.isArray(j.folds)||j.folds.length||!Array.isArray(j.fasteners)||j.fasteners.length||!Array.isArray(j.overlap)||j.overlap.length)throw Error('Wrong native recipe proof');
 const fabric=validateFabric(j.fabric,packet);
 const positions=float(j.positions,N*3,'positions'),index=u(j.index,F*3,N,'index'),pinned=b(j.pinned,N,2,'pins'),cuff=b(j.cuff,N,2,'cuffs');
 if(pinned.reduce((a,b)=>a+b,0)!==packet.pins||cuff.some(x=>x!==0))throw Error('Wrong verified native supports');
 const cut={vertex:u(j.cut.vertex,P,N,'cut vertex'),index:u(j.cut.index,F*3,P,'cut index'),uv:float(j.cut.uv,P*2,'cut UV')};
 if(cut.index.some((i,k)=>cut.vertex[i]!==index[k]))throw Error('Native cut index does not reproduce physical index');
 const gather=float(j.gather,P,'gather'),stiffness=float(j.stiffness,F,'stiffness'),panel=b(j.panel,F,packet.panels,'panel'),anchors=float(j.anchors,N*3,'anchors');
 const joints=Uint16Array.from(integer(j.joints,N*4,17,'joints')),weights=float(j.weights,N*4,'weights');
 for(let i=0;i<N;i++){let sum=0;for(let k=0;k<4;k++){const w=weights[i*4+k];if(w<0||w>1)throw Error('Invalid native skin weight');sum+=w}if(Math.abs(sum-1)>1e-6)throw Error('Native skin weights not normalized');}
 const leash=float(j.leash,N,'leash'),clearance=float(j.clearance,N,'clearance'),depth=float(j.backstop,N,'backstop'),normals=float(j.anchorNormal,N*3,'anchor normals'),slide=float(j.slide,N*3,'anchor slide');
 if(leash.some(x=>x<=0)||clearance.some(x=>x<0)||depth.some(x=>x<0))throw Error('Invalid exact native guard bounds');
 const bodyPositions=new Float32Array(raw.body),bodyIndex=new Uint32Array(raw.index),bodyWeights=new Float32Array(raw.weights);
 const context=createJoinedNativeDraftContext({positions:bodyPositions,index:bodyIndex,weights:bodyWeights});
 if(context.id!==BODY_ID||context.bodySHA256!==BODY_SHA)throw Error('Wrong actual joined body provider identity');
 const mesh:GarmentMesh={figure:context.figure as Figure,cell:packet.cell,positions,index,cut,gather,stiffness,panel,pinned,cuff,anchors,leash,clearance,joints,weights,sheet:pureSheet(j.sheet,packet.panels),folds:[],fasteners:[],overlap:new Uint32Array(),collar:null,standTop:[],buttons:new Uint32Array(),belt:null,lap:null};
 const input:ClothInput={...mesh,collarStart:N,fabric,open:new Set(),grounded:true,backstop:depth};
 const guards={normals,slide,depth};
 const preparedAnchors:Anchors={position:anchors,normal:normals,slide,carried:new Float32Array(N*3)};
 return {packet,mesh,input,fabric,context,pattern:context.frames,guards,preparedAnchors,bodyPositions,bodyIndex,identity:{bodyId:BODY_ID,bodySHA256:BODY_SHA,recipeId:packet.recipeId,seedSHA256:packet.sha}};
}
export async function fetchJoinedRecipe(kind:JoinedNativeKind,base:string){
 const r=JOINED_PACKETS[kind];if(!r)throw Error('No actual validated joined recipe');
 const dir=new URL(base);if(dir.origin!==location.origin||!dir.pathname.endsWith('/native/'))throw Error('Native joined recipe assets must be same-origin');
 const paths={seed:r.filename,body:ASSETS.body[0],index:ASSETS.index[0],weights:ASSETS.weights[0]};
 const result=Object.fromEntries(await Promise.all(Object.entries(paths).map(async([k,f])=>{const response=await fetch(new URL(f,dir));if(!response.ok)throw Error('Native asset unavailable '+k);return [k,await response.arrayBuffer()]}))) as unknown as NativeRecipeBuffers;
 return hydrateJoinedRecipe(kind,result);
}
export type HydratedJoinedRecipe=Awaited<ReturnType<typeof hydrateJoinedRecipe>>;
