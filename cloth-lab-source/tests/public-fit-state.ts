import assert from 'node:assert/strict';
import {garmentSpec,GARMENT_KINDS,SHIRT_FITS,SHIRT_SLEEVES,defaultTuning,FINISHES} from '../src/garment/garments';
import {FIT_TRIAL_ENABLED,FIT_RECIPE_VERSION,MAXI_FIT_RECIPE_VERSION,MIDI_FIT_RECIPE_VERSION,resolveFitValue} from '../src/garment/fullBodyFit';
import {IVORY,LEGACY_IVORY_KINDS,VISIBLE_DRESS_KINDS} from '../src/garment/garmentVisibility';
import {createInitialState,selectClothingTab,setUpperFigure,activeFullBodyFit,hasFullBodyFit} from '../src/state';
import {recordKey,garmentArchiveChoices,applyGarmentArchiveChoice,readCloth,canApplyDressFitRecord,type ClothRecord} from '../src/garment/clothArchive';
import {defaultFabricColor} from '../src/render/fabricColors';
import {torsoAnglesById} from '../src/torso/presets';
assert(FIT_TRIAL_ENABLED);assert.equal(GARMENT_KINDS.length,21);assert.equal(VISIBLE_DRESS_KINDS.length,11);
for(const sex of ['female','male'] as const){
 const accepted=sex==='female'?['aline','maxi','midi','aline-profile-v3','maxi-profile-v3'] as const:['aline','maxi','aline-profile-v3','maxi-profile-v3'] as const;
 for(const kind of accepted){for(const n of resolveFitValue(kind,sex,50).values){assert.equal(resolveFitValue(kind,sex,n).effective,n);assert.equal(garmentSpec(kind,'regular',sex,'long',n),garmentSpec(kind,'regular',sex,'long',n))}assert.equal(garmentSpec(kind,'regular',sex,'long',70),garmentSpec(kind,'regular',sex));}
 for(const kind of GARMENT_KINDS)if(!accepted.some(k=>k===kind))assert(!resolveFitValue(kind,sex,30).supported);
}
assert.equal(defaultFabricColor(IVORY),'#e6d8b6');
const s=createInitialState('en');selectClothingTab(s,'full');s.garment.upper.kind='aline';setUpperFigure(s,'female');assert(hasFullBodyFit(s));assert.equal(activeFullBodyFit(s),50);
const mk=(kind:any,sex:'female'|'male',n?:number,version?:string,p=0):ClothRecord=>({options:{kind,upperFigure:sex,fit:'regular',sleeve:'long',pleatedLength:null,tuning:defaultTuning(kind),unbuttoned:0,...(n===undefined?{}:{fullBodyFit:n}),...(version===undefined?{}:{fullBodyFitVersion:version})},angles:torsoAnglesById('stand'),presetId:'stand',wind:{...s.garment.wind},shape:{pattern:p,particles:new Float32Array(),pose:{q:new Float32Array(),p:new Float32Array(),stool:0,board:false,fixedSeat:false}}});
const old=mk('aline','female',undefined,undefined,10),alt=mk('aline','female',30,FIT_RECIPE_VERSION,20),maxi=mk('maxi','female',30,MAXI_FIT_RECIPE_VERSION,30),midi=mk('midi','female',50,MIDI_FIT_RECIPE_VERSION,40),oldIvory=mk(LEGACY_IVORY_KINDS[0],'female',undefined,undefined,50),front=mk(IVORY,'female',undefined,undefined,60);
assert(canApplyDressFitRecord(old.options)&&canApplyDressFitRecord(alt.options)&&canApplyDressFitRecord(maxi.options)&&canApplyDressFitRecord(midi.options));
assert(!canApplyDressFitRecord({...midi.options,upperFigure:'male'}));assert(!canApplyDressFitRecord({...alt.options,fullBodyFitVersion:MAXI_FIT_RECIPE_VERSION}));
assert.deepEqual(recordKey('aline',undefined,old.options),['aline','draft']);assert.deepEqual(recordKey('aline',undefined,alt.options),['aline','draft-fit-version','female',FIT_RECIPE_VERSION,'30']);
const records=new Map<string,ClothRecord>(),key=(v:unknown)=>JSON.stringify(v);
for(const r of [old,alt,maxi,midi,oldIvory,front]){records.set(key(recordKey(r.options.kind,'same-'+r.shape.pattern)),r);records.set(key(recordKey(r.options.kind,undefined,r.options)),r)}
const before=[...records.keys()];
function request<T>(result:T){const r={result,onsuccess:()=>{}};queueMicrotask(()=>r.onsuccess());return r}
Object.defineProperty(globalThis,'indexedDB',{value:{open:()=>request({transaction:()=>({objectStore:()=>({getAllKeys:()=>request([...records.keys()].map(k=>JSON.parse(k))),get:(k:string[])=>request(records.get(key(k)))})})})}});
const choices=await garmentArchiveChoices('aline');assert(choices);assert.equal(choices.length,4);assert(choices.some(c=>c.original70));assert(choices.some(c=>c.fit?.fullBodyFit===30));
for(const c of choices){const r=await readCloth(c.kind,c.name,c.fit);assert(r);assert(applyGarmentArchiveChoice(s,c.kind,r));assert.equal(activeFullBodyFit(s),r.options.fullBodyFit??70)}
const draft=choices.find(c=>c.original70)!;const rec=await readCloth(draft.kind,draft.name,draft.fit);assert.equal(rec?.shape.pattern,10);assert(rec&&applyGarmentArchiveChoice(s,draft.kind,rec));assert.equal(activeFullBodyFit(s),70);
s.garment.upper.kind=IVORY;const iv=await garmentArchiveChoices(IVORY);assert(iv);assert.equal(iv.length,3);const legacy=iv.find(c=>c.kind===LEGACY_IVORY_KINDS[0]&&c.name===undefined)!;const beforeDraft=await readCloth(legacy.kind,legacy.name,legacy.fit);assert.equal(beforeDraft?.shape.pattern,50);assert(beforeDraft&&applyGarmentArchiveChoice(s,legacy.kind,beforeDraft));assert.equal(s.garment.upper.kind,LEGACY_IVORY_KINDS[0]);
assert.deepEqual([...records.keys()],before);
console.log('PASS exact tested-fit state, unsupported no fit and no private other IDs, original old70/draft+named and new versioned autosave exact accessible via Load, one visible Ivory, no keys deleted or rebound.');
