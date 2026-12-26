import assert from 'node:assert/strict';
import { applyRecord, clothRecordWind, recordKey, type ClothRecord } from '../src/garment/clothArchive';
import { defaultTuning } from '../src/garment/garments';
import { CALM, DEFAULT_WIND, WIND_FROM, WIND_SPEED, Wind } from '../src/garment/Wind';
import { activeClothWind, createInitialState, resetClothPose, selectClothingTab, setClothWind, setSubject, windClothingTab } from '../src/state';

const front=WIND_FROM.find(({id})=>id==='front');
assert.equal(front?.azimuth,0);
assert.deepEqual(WIND_FROM.map(({id})=>id),['front','left','back','right']);
const fullBodyDefault={speed:2.5,azimuth:0};
assert(fullBodyDefault.speed>WIND_SPEED.min&&fullBodyDefault.speed<WIND_SPEED.max);
const s=createInitialState('en');
assert.equal(windClothingTab(s),null);assert.deepEqual(activeClothWind(s),CALM);
selectClothingTab(s,'lower');assert.deepEqual(activeClothWind(s),DEFAULT_WIND);
setClothWind(s,{speed:4,azimuth:0});const bottoms={...s.garment.wind};
selectClothingTab(s,'full');
assert.equal(s.subject,'upper');assert.equal(windClothingTab(s),'full');assert.deepEqual(activeClothWind(s),fullBodyDefault);
assert.equal(s.garment.held,false);assert.deepEqual(s.garment.wind,bottoms);
const back={speed:3,azimuth:180};
setClothWind(s,back);
selectClothingTab(s,'upper');assert.equal(windClothingTab(s),null);assert.deepEqual(activeClothWind(s),CALM);
setClothWind(s,{speed:6});assert.deepEqual(s.garment.fullBodyWind,back);
setSubject(s,'hands');assert.equal(windClothingTab(s),null);assert.deepEqual(activeClothWind(s),CALM);
selectClothingTab(s,'lower');assert.deepEqual(activeClothWind(s),bottoms);
resetClothPose(s);assert.deepEqual(activeClothWind(s),bottoms);
selectClothingTab(s,'full');assert.deepEqual(activeClothWind(s),back);
s.garment.held=true;setClothWind(s,{speed:0});assert.equal(s.garment.held,false);
const offBack={speed:0,azimuth:180};
assert.deepEqual(activeClothWind(s),offBack);
resetClothPose(s);assert.deepEqual(activeClothWind(s),offBack);
selectClothingTab(s,'lower');selectClothingTab(s,'full');assert.deepEqual(activeClothWind(s),offBack);
setClothWind(s,back);resetClothPose(s);assert.deepEqual(activeClothWind(s),back);
assert.deepEqual(s.garment.wind,bottoms);

assert.equal(s.garment.upper.kind,'maxi-profile-v3');
// Explicitly test the original legacy maxi record, while new fresh selections
// use the separately versioned stronger Maxi cut.
s.garment.upper.kind='maxi';
const garment=s.garment.upper.kind;
assert.equal(garment,'maxi');
const base:ClothRecord={options:{kind:garment,fit:'regular',sleeve:'long',upperFigure:'male',pleatedLength:null,tuning:defaultTuning(garment),unbuttoned:0},
  angles:s.garment.upper.angles.slice(),presetId:s.garment.upper.presetId,wind:{speed:5,azimuth:0},
  shape:{pattern:1,particles:new Float32Array(0),pose:{q:new Float32Array(0),p:new Float32Array(0),stool:0,board:false,fixedSeat:false}}};
assert(!('fullBodyWind' in base));
assert.deepEqual(clothRecordWind(base),CALM);
applyRecord(s,base);assert.deepEqual(activeClothWind(s),CALM);assert.deepEqual(s.garment.wind,bottoms);
const explicitlyOff={...base,wind:CALM,fullBodyWind:offBack};
applyRecord(s,explicitlyOff);assert.deepEqual(activeClothWind(s),offBack);
resetClothPose(s);assert.deepEqual(activeClothWind(s),offBack);
const newSaved={...base,wind:CALM,fullBodyWind:back};
applyRecord(s,newSaved);assert.deepEqual(activeClothWind(s),back);
assert.deepEqual(s.garment.wind,bottoms);assert.deepEqual(recordKey(garment,'saved',base.options),recordKey(garment,'saved',newSaved.options));
selectClothingTab(s,'lower');
const oldBottoms={...base,options:{...base.options,kind:'skirt' as const,tuning:defaultTuning('skirt')},wind:{speed:1.5,azimuth:90}};
applyRecord(s,oldBottoms);assert.deepEqual(activeClothWind(s),oldBottoms.wind);assert.deepEqual(clothRecordWind(oldBottoms),oldBottoms.wind);
assert.deepEqual(s.garment.fullBodyWind,newSaved.fullBodyWind);
const independentFresh=createInitialState('en');
selectClothingTab(independentFresh,'full');
assert.deepEqual(activeClothWind(independentFresh),fullBodyDefault);

const mesh={positions:new Float32Array([0,0,0,1,0,0,0,1,0]),velocity:new Float32Array(9),push:new Float32Array(9)};
const force=new Wind(0.2,9),ix=new Uint32Array([0,1,2]);
force.blow(activeClothWind(independentFresh),.01,mesh,ix);assert(mesh.push[2]<0);assert(mesh.push[5]<0);
force.blow(back,.01,mesh,ix);assert(mesh.push[2]>0);assert(mesh.push[5]>0);
force.blow(offBack,.01,mesh,ix);assert(mesh.push.every(x=>x===0));
console.log('PASS fresh Full Body 2.5 m/s From Front, native axial force and explicit Off, independent modes, pose-only reset, Freeze→Off, and legacy/saved archives');
