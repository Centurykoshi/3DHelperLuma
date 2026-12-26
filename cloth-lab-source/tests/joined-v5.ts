import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hydrateJoinedRecipe,JOINED_PACKETS} from '../src/joinedFullBody/recipePackets';
import {gatherSwing} from '../src/joinedFullBody/swingCut';
import {ASSETS} from '../src/joinedSwing/assets';
import {createNativeStandEvaluation} from '../src/experiment/nativeStandEvaluation';
import {createJoinedNativeClothBodyProvider} from '../src/joinedSwing/createJoinedNativeClothBodyProvider';
import {createFrames} from '../src/torso/skeleton';
import {clothTopology} from '../src/garment/clothTopology';
const raw=(f:string)=>{const b=readFileSync('skirt-public/joined/native/'+f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
const recipe=await hydrateJoinedRecipe('swing',{seed:raw(JOINED_PACKETS.swing.filename),body:raw(ASSETS.body[0]),index:raw(ASSETS.index[0]),weights:raw(ASSETS.weights[0])});
const m=recipe.mesh,before=m.gather.slice(),topo=()=>clothTopology(recipe.input,m.positions,recipe.input.collarStart,recipe.fabric).edges;
const old=topo();gatherSwing(recipe);const after=topo();
assert(m.gather.some((v,i)=>v>before[i]*1.1));
assert(m.gather.every((v,i)=>m.positions[3*m.cut.vertex[i]+1]<1.01||v===before[i]));
assert(after.length.every((v,i)=>v>=old.length[i]*.99999&&v<=old.length[i]*1.106));
const config=await createNativeStandEvaluation(recipe,raw('../../models/legs.glb'));
const provider=createJoinedNativeClothBodyProvider(recipe,config);
const body=provider.createBody(.007,.0035),stand=provider.standingFrames();
for(const s of [1,.5,0,.5,1]){
 const pose=provider.interpolate(recipe.pattern,stand,s,createFrames(stand.figure));
 const from=body.pose;
 for(const k of [.25,.5,.75,1]){
  const f=provider.interpolate(from,pose,k,createFrames(stand.figure));
  body.setPose(f);
  assert.deepEqual(body.currentBodyPositions(),recipe.bodyPositions);
  assert(Number.isFinite(body.visibleDistance(0,1.2,.2)));
 }
 assert(body.travelTo(pose)<1e-8);
 console.log('pose',s,body.renderFrame().share);
}
provider.dispose();
console.log('PASS V5 Swing weft ease, original bodice, unchanged anatomical torso, both directions');
