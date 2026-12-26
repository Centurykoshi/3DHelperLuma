import assert from 'node:assert/strict';
import {GarmentController} from '../src/app/GarmentController';
import {createInitialState,selectClothingTab,setUpperFigure,Store,activeFullBodyFit,activeClothWind,selectFullBodyFit} from '../src/state';
import {garmentSpec,defaultTuning, type GarmentKind} from '../src/garment/garments';
import {resolveFitValue,setDressFit,FIT_RECIPE_VERSION,MAXI_FIT_RECIPE_VERSION} from '../src/garment/fullBodyFit';
import {ALINE_PROFILE_VERSION,MAXI_PROFILE_VERSION} from '../src/garment/danPhysicalFit';
import {recordKey, type ClothRecord} from '../src/garment/clothArchive';
import {torsoAnglesById} from '../src/torso/presets';
import {createTorsoPose} from '../src/torso/joints';
import {createFrames} from '../src/torso/skeleton';
import {FIGURES} from '../src/torso/figures';
import {CALM} from '../src/garment/Wind';
import type {DressOptions,ClothShape} from '../src/garment/clothProtocol';
// Actual GarmentController sync/matches/dress/record/restoreFor/archive methods;
// mock DOM/worker transport only, no GPU physics or visual claim.
const records=new Map<string,ClothRecord>(),key=(v:unknown)=>JSON.stringify(v),reads:string[]=[];
function req<T>(result:T){const r={result,onsuccess:()=>{}};queueMicrotask(()=>r.onsuccess());return r;}
Object.defineProperty(globalThis,'indexedDB',{value:{open:()=>req({transaction:()=>({objectStore:()=>({getAllKeys:()=>req([...records.keys()].map(k=>JSON.parse(k))),get:(k:string[])=>{reads.push(key(k));return req(records.get(key(k)));}})})})}});
const shape=(pattern:number):ClothShape=>({pattern,particles:new Float32Array([pattern,0,0]),pose:{q:new Float32Array(),p:new Float32Array(),stool:0,board:false,fixedSeat:false}});
function make(kind:GarmentKind,sex:'female'|'male',n:number|undefined,version:string|undefined,pattern:number):ClothRecord{return {options:{kind,fit:'regular',sleeve:'long',upperFigure:sex,tuning:defaultTuning(kind),pleatedLength:null,unbuttoned:0,...(n===undefined?{}:{fullBodyFit:n}),...(version?{fullBodyFitVersion:version}:{})},angles:torsoAnglesById('stand'),presetId:'stand',wind:CALM,shape:shape(pattern)};}
for(const [legacy,strong,oldVersion,newVersion] of [['aline','aline-profile-v3',FIT_RECIPE_VERSION,ALINE_PROFILE_VERSION],['maxi','maxi-profile-v3',MAXI_FIT_RECIPE_VERSION,MAXI_PROFILE_VERSION]] as const){
 const s=createInitialState('en');selectClothingTab(s,'full');setUpperFigure(s,'male');s.garment.upper.kind=strong;setDressFit(s.garment.dressFits,strong,'male',70);const store=new Store(s);
 const calls:{options:DressOptions;restore?:ClothShape}[]=[];let queued:Promise<unknown>[]=[];
 const ctrl=Object.create(GarmentController.prototype) as any;
 const model={stand:()=>{},undress:()=>{},finishFrame:()=>{},dressed:true};
 const cloth={held:false,setPendingWind:()=>{},dress:(options:DressOptions,saved:Promise<ClothShape|undefined>)=>{const c={options,restore:undefined as ClothShape|undefined};calls.push(c);queued.push(saved.then(r=>{c.restore=r;}));},restart:()=>null};
 Object.assign(ctrl,{store,model,cloth,drag:{release:()=>{}},target:createTorsoPose(),led:createTorsoPose(),current:createTorsoPose(),frames:createFrames(FIGURES.dress.male),goal:createFrames(FIGURES.dress.male),worn:null,pending:null,requested:null,dressing:false,wind:CALM,angles:null,latest:null,autosave:null,restoring:null});
 store.subscribe(x=>ctrl.sync(x));ctrl.sync(store.get());await Promise.all(queued);queued=[];assert.equal(calls.at(-1)!.options.kind,strong);assert.equal(calls.at(-1)!.options.fullBodyFitVersion,newVersion);
 const old70=make(legacy,'male',undefined,undefined,11),oldExplicit=make(legacy,'male',70,undefined,12),strong70=make(strong,'male',70,newVersion,21);const oldHigh=make(legacy,'male',100,oldVersion,13),strongHigh=make(strong,'male',100,newVersion,23);
 for(const [name,r] of [['legacy70',old70],['legacyHigh',oldHigh],['strong70',strong70],['strongHigh',strongHigh]] as const){records.set(key(recordKey(r.options.kind,name)),r);records.set(key(recordKey(r.options.kind,undefined,r.options)),r);}
 assert.equal(garmentSpec(strong,'regular','male','long',70),garmentSpec(legacy,'regular','male','long',70));assert.equal(garmentSpec(strong,'regular','male','long',100),garmentSpec(legacy,'regular','male','long',100));
 ctrl.dressing=false;ctrl.latest=shape(20);assert.equal(ctrl.record().options.kind,strong);assert(!ctrl.matches(old70),'equal native spec must not match cross old/new identity');
 await ctrl.archive('load',async(_kind:GarmentKind,_names:string[],choices:any[])=>choices.find(c=>c.name==='legacy70'&&c.kind===legacy).id);await Promise.all(queued);queued=[];
 assert.equal(store.get().garment.upper.kind,legacy);assert.equal(calls.at(-1)!.options.kind,legacy);assert.equal(calls.at(-1)!.restore?.pattern,11);assert.equal(activeFullBodyFit(store.get()),70);assert.deepEqual(activeClothWind(store.get()),CALM);assert(ctrl.matches(oldExplicit));assert(!ctrl.matches(strong70));ctrl.dressing=false;ctrl.latest=shape(11);assert.equal(ctrl.record().options.kind,legacy);
 store.update(x=>{x.garment.upper.kind=strong;setDressFit(x.garment.dressFits,strong,'male',70)});await Promise.all(queued);queued=[];
 assert.equal(calls.at(-1)!.options.kind,strong);assert.equal(calls.at(-1)!.options.fullBodyFitVersion,newVersion);assert(!ctrl.matches(old70));ctrl.dressing=false;ctrl.latest=shape(21);assert.equal(ctrl.record().options.kind,strong);assert.equal(ctrl.record().options.fullBodyFitVersion,newVersion);
 await ctrl.archive('load',async(_k:GarmentKind,_n:string[],choices:any[])=>choices.find(c=>c.name==='legacyHigh'&&c.kind===legacy).id);await Promise.all(queued);queued=[];assert.equal(calls.at(-1)!.options.kind,legacy);assert.equal(calls.at(-1)!.restore?.pattern,13);ctrl.dressing=false;ctrl.latest=shape(13);assert(!ctrl.matches(strongHigh));
 store.update(x=>{x.garment.upper.kind=strong;setDressFit(x.garment.dressFits,strong,'male',100);});await Promise.all(queued);queued=[];assert.equal(calls.at(-1)!.options.kind,strong);assert.equal(calls.at(-1)!.options.fullBodyFitVersion,newVersion);assert.equal(calls.at(-1)!.restore?.pattern,23);assert(!ctrl.matches(oldHigh));ctrl.dressing=false;ctrl.latest=shape(23);assert.equal(ctrl.record().options.kind,strong);
 console.log('PASS actual GarmentController same-shared-spec old↔new70 & male100, exact real archive load/restore/worn/save record identity',legacy,strong,calls.map(c=>[c.options.kind,c.options.fullBodyFit,c.options.fullBodyFitVersion,c.restore?.pattern]));
}
