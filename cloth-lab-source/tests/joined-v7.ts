import './joined-fullbody-mode-store';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JoinedForm} from '../src/torso/joinedForm';
import {FIGURES} from '../src/torso/figures';
import {FULL_PRESETS,presetSeat,torsoAnglesById} from '../src/torso/presets';
import {torsoFrames} from '../src/torso/reach';
import {applyTorsoPreset,Store,createInitialState} from '../src/state';
import {IntegratedModeStore} from '../src/joinedFullBody/modeStore';
const read=(name:string)=>new Uint8Array(readFileSync('skirt-public/joined/native/actual-joined-'+name)).buffer;
const form=new JoinedForm({positions:new Float32Array(read('positions.f32')),weights:new Float32Array(read('weights.f32')),index:new Uint32Array(read('index.u32'))});
const store=new IntegratedModeStore(new Store(createInitialState('en')),()=>true,()=>true);
assert(store.choose('experiment'));
for(const {id} of FULL_PRESETS){
 store.update(s=>applyTorsoPreset(s,'upper',id));
 assert.equal(store.get().garment.upper.presetId,id);
 form.update(torsoFrames(FIGURES.dress.female,torsoAnglesById(id),presetSeat(id,'female')));
 const g=form.geometry;
 assert(g.attributes.position.array.every(Number.isFinite));assert(g.attributes.normal.array.every(Number.isFinite));
 g.computeBoundingBox();
 const b=g.boundingBox!;
 console.log(id,b.min.y,b.max.y);
 assert(b.min.y>=0&&b.max.y<2&&b.max.y>.45);
}
import {DressedForm} from '../src/garment/DressedForm';
import {loadAnatomy} from '../src/torso/joinedForm';
globalThis.fetch=async url=>new Response(readFileSync('dist/'+String(url)));
// The seam canvas is allocated but never painted in this geometry test.
Object.defineProperty(globalThis,"document",{value:{createElement:()=>({})},configurable:true});
const visual=new DressedForm(FIGURES.dress.female,()=>{throw Error('Unexpected lower body')},true);
await loadAnatomy();
assert(visual.joinedVisible);
visual.stand(FIGURES.dress.male);
assert(!visual.joinedVisible);
visual.stand(FIGURES.dress.female);
await loadAnatomy();
assert(visual.joinedVisible);
console.log('PASS Experiment loads the joined geometry from the production assets and handles figure changes');
