import assert from 'node:assert/strict';
import { DirectionalLight, PerspectiveCamera, Vector3 } from 'three';
import { GARMENT_KINDS, DRESS_KINDS, TOPS, BOTTOM_KINDS, defaultTuning, garmentSpec } from '../src/garment/garments';
import { IVORY, LEGACY_IVORY_KINDS, VISIBLE_DRESS_KINDS } from '../src/garment/garmentVisibility';
import { applyIvoryArchiveChoice, ivoryArchiveChoices, readCloth, recordKey, type ClothRecord } from '../src/garment/clothArchive';
import { createInitialState, selectClothingTab, clothingTab, SKIRT_DISPLAY_DEFAULTS, resetStudioLighting, studioLights } from '../src/state';
import { Lighting } from '../src/render/Lighting';
import { sanitizeStudio, STUDIO_COLORS_DEFAULTS, STUDIO_BACKGROUND } from '../src/render/studioColors';
import { MESSAGES } from '../src/i18n';

assert.equal(GARMENT_KINDS.length,21);assert.equal(DRESS_KINDS.length,14);assert.equal(VISIBLE_DRESS_KINDS.length,11);
assert.equal(TOPS.length,4);assert.equal(BOTTOM_KINDS.length,3);
assert.deepEqual(DRESS_KINDS.filter(k=>!VISIBLE_DRESS_KINDS.includes(k)),['aline','maxi',...LEGACY_IVORY_KINDS]);
assert(VISIBLE_DRESS_KINDS.includes(IVORY));
assert.equal(MESSAGES.en.garment.kinds[IVORY],'Ivory');
assert(!VISIBLE_DRESS_KINDS.some(k=>/test|legacy|moderate|photo/i.test(MESSAGES.en.garment.kinds[k])));
for (const kind of GARMENT_KINDS){
 if(kind==='aline-profile-v3'||kind==='maxi-profile-v3')assert.throws(()=>recordKey(kind));else assert.deepEqual(recordKey(kind),[kind,'draft']);assert.deepEqual(recordKey(kind,'same'),[kind,'manual','same']);
}
const state=createInitialState('en');selectClothingTab(state,'full');state.garment.upper.kind=IVORY;state.garment.upperFigure='female';
const names=[IVORY,...LEGACY_IVORY_KINDS];
const records=new Map<string,ClothRecord>();const key=(v:unknown)=>JSON.stringify(v);
for(const kind of names)for(const name of [undefined,'same']){
 const archive:ClothRecord={options:{kind,upperFigure:'female',fit:'regular',sleeve:'long',pleatedLength:null,tuning:defaultTuning(kind),unbuttoned:0},angles:[...state.garment.upper.angles],presetId:'stand',wind:{...state.garment.wind},shape:{pattern:0,particles:new Float32Array([0,1,2]),pose:{q:new Float32Array(),p:new Float32Array(),stool:0,board:false,fixedSeat:false}}};
 records.set(key(recordKey(kind,name)),archive);
}
records.set(key(['shirt','manual','same']),records.values().next().value!);const original=[...records.keys()];
function request<T>(result:T){const r={result,onsuccess:()=>{}};queueMicrotask(()=>r.onsuccess());return r;}
Object.defineProperty(globalThis,'indexedDB',{value:{open:()=>request({transaction:()=>({objectStore:()=>({getAllKeys:()=>request([...records.keys()].map(k=>JSON.parse(k))),get:(k:string[])=>request(records.get(key(k)))})})})}});
const choices=await ivoryArchiveChoices(IVORY);assert(choices);
assert.equal(choices.length,3);assert.equal(new Set(choices.map(c=>c.id)).size,3);
assert.equal(choices.filter(c=>c.name==='same').length,2);assert.equal(choices.filter(c=>c.name===undefined).length,1);
assert.equal(await ivoryArchiveChoices('shirt'),undefined);
for(const choice of choices){
 const archive=await readCloth(choice.kind,choice.name);assert(archive);
 assert(applyIvoryArchiveChoice(state,choice.kind,archive));
 assert.equal(state.garment.upper.kind,choice.kind);assert.equal(clothingTab(state),'full');
 assert.equal(garmentSpec(state.garment.upper.kind,'regular','female','long'),garmentSpec(choice.kind,'regular','female','long'));
 assert.deepEqual(state.garment.upper.angles,archive.angles);
}
const prior=state.garment.upper.kind;const wrong=await readCloth(IVORY,'same');assert(wrong);
assert.equal(applyIvoryArchiveChoice(state,LEGACY_IVORY_KINDS[0],wrong),false);assert.equal(state.garment.upper.kind,prior);
assert.deepEqual([...records.keys()],original);assert.equal(records.size,5);
const legacy={background:STUDIO_BACKGROUND,colors:{...STUDIO_COLORS_DEFAULTS}};
assert.equal(sanitizeStudio(legacy)?.followLight,undefined);
assert.equal(sanitizeStudio({...legacy,followLight:true})?.followLight,true);
assert.equal(sanitizeStudio({...legacy,followLight:false})?.followLight,false);
assert.equal(sanitizeStudio({...legacy,followLight:'false'})?.followLight,undefined);
assert.equal(SKIRT_DISPLAY_DEFAULTS.followLight,false);
assert.equal((createInitialState('en').skirtDisplay??SKIRT_DISPLAY_DEFAULTS).followLight,false);
state.skirtDisplay={...SKIRT_DISPLAY_DEFAULTS,grid:true,followLight:true};
resetStudioLighting(state);assert.equal(state.skirtDisplay.followLight,false);assert.equal(state.skirtDisplay.grid,true);assert.deepEqual(state.light,studioLights());
const lamp=new DirectionalLight();const lighting=Object.create(Lighting.prototype) as Lighting;
Object.assign(lighting,{lamps:[lamp],state:{...studioLights(),sources:[studioLights().sources[0]]}});
const camera=new PerspectiveCamera(), target=new Vector3(.1,.5,0);
lighting.update(camera,target);const staticPosition=lamp.position.clone();
camera.rotateY(Math.PI/2);lighting.update(camera,target);assert(lamp.position.distanceTo(staticPosition)<1e-12);
lighting.update(camera,target,true);assert(lamp.position.distanceTo(staticPosition)>.4);
lighting.update(camera,target,false);assert(lamp.position.distanceTo(staticPosition)<1e-12);
console.log('PASS exact 19 archive IDs, 11 visible Full Body incl one Ivory, 3 actual legacy/current named/draft choices, duplicate names distinct, mismatched data held, no key writes/removals, legacy light preference absent defaults OFF, explicit booleans restore, reset preserves other display controls, actual Three Lighting.update stationary when orbit OFF & rotates when ON');
