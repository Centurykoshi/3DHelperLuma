import type {ClothInput,Anchors} from '../garment/ClothSolver';
import {createJoinedNativeDraftContext} from './joined_native_draft_context';
export const ASSETS={
  seed:['native-swing-side-paper-candidate.json','cda974979d059aefcaae5486baa6c2c28c6ec9a2ba7ead0818f16a932d9fbf0a'],
  body:['actual-joined-positions.f32','366da87e668ede8e178e19def5c5fa5dd62cad1e36ce1d495b43d741526206e6'],
  index:['actual-joined-index.u32','70b2f1308165c7a27650e9fc98020cd0dfb228e6ec0f51b7130fd90d11269adb'],
  weights:['actual-joined-weights.f32','408a7b259cfc5d112426de240668b0f8bbd92aa1cb5f9a652c13dfce303cde23']
} as const;
export const BODY_ID='experimental-original-female-join-aligned-v2';
export const BODY_SHA='9ad6f590e6cae67e1cf92b49592f4e60901e7b03fff7eb7d8e992d0c369e6f1b';
export const RECIPE_ID='joined-native-swing-female-a40-side-paper-v2';
export const LIMIT=60,DT=.02,N=4070,F=7880;
export type AssetBuffers=Record<keyof typeof ASSETS,ArrayBuffer>;
export async function verifyBuffers(raw:AssetBuffers){
 for(const k of Object.keys(ASSETS) as (keyof typeof ASSETS)[]){
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw[k])),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==ASSETS[k][1])throw Error('Native asset integrity mismatch: '+k);
 }
}
export function hydrate(raw:AssetBuffers) {
 const q=JSON.parse(new TextDecoder().decode(raw.seed));
 if(q.proof.bodyID!==BODY_ID||q.proof.bodySHA256!==BODY_SHA||q.proof.recipeID!==RECIPE_ID)throw Error('Wrong native body or garment identity');
 const f=(x:ArrayLike<number>)=>Float32Array.from(x),u=(x:ArrayLike<number>)=>Uint32Array.from(x),b=(x:ArrayLike<number>)=>Uint8Array.from(x);
 const positions=f(q.positions),index=u(q.index),pinned=b(q.pinned);
 const input:ClothInput={positions,index,cut:{vertex:u(q.cut.vertex),index:u(q.cut.index),uv:f(q.cut.uv)},gather:f(q.gather),stiffness:f(q.stiffness),folds:q.folds,pinned,cuff:b(q.cuff),overlap:u(q.overlap),fasteners:q.fasteners,collarStart:N,fabric:q.fabric,leash:f(q.leash),backstop:f(q.backstop),grounded:true,open:new Set()};
 const anchors:Anchors={position:f(q.anchors),normal:f(q.anchorNormal),slide:f(q.slide),carried:new Float32Array(N*3)};
 if(positions.length!==N*3||index.length!==F*3||pinned.reduce((a,b)=>a+b,0)!==6||q.folds.length!==0||index.some(x=>x>=N)||!positions.every(Number.isFinite)||input.cut.index.length!==F*3||input.cut.vertex.length!==4162||input.cut.uv.length!==8324)throw Error('Wrong approved native mesh counts');
 const bodyPositions=new Float32Array(raw.body),bodyIndex=new Uint32Array(raw.index),weights=new Float32Array(raw.weights);
 if(bodyIndex.some(x=>x>=10642)||!bodyPositions.every(Number.isFinite)||!weights.every(Number.isFinite))throw Error('Invalid actual joined geometry arrays');
 const context=createJoinedNativeDraftContext({positions:bodyPositions,index:bodyIndex,weights});
 return {input,anchors,bodyPositions,bodyIndex,context,verifiedIdentity:{bodyId:BODY_ID,bodySHA256:BODY_SHA,seedSHA256:ASSETS.seed[1],recipeId:RECIPE_ID}};
}
export async function fetchExact(base:string){
 const dir=new URL(base);
 if(dir.origin!==location.origin||!dir.pathname.endsWith('/native/'))throw Error('Native assets must be same-origin');
 const pairs=await Promise.all((Object.keys(ASSETS) as (keyof typeof ASSETS)[]).map(async k=>{
  const r=await fetch(new URL(ASSETS[k][0],dir));if(!r.ok)throw Error('Missing native asset '+k);return [k,await r.arrayBuffer()] as const;
 }));
 const raw=Object.fromEntries(pairs) as AssetBuffers;await verifyBuffers(raw);return hydrate(raw);
}
export type Hydrated=ReturnType<typeof hydrate>;
