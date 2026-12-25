import assert from 'node:assert/strict';
import {BufferAttribute,BufferGeometry,Color} from 'three';
import {defaultFabricColor,fabricColor,setFabricPreference,sanitizeFabricColors,paintFabricGroups,paintFabricTrim,visibleMaterialColor,type FabricColors} from '../src/render/fabricColors';
import {createInitialState,resetClothPose,setSubject,applyTorsoPreset} from '../src/state';
import {FIRST_PRESET,torsoAnglesById} from '../src/torso/presets';

const geometry=new BufferGeometry();
const positions=Float32Array.from({length:18},(_,i)=>i*.01);
const normals=new Float32Array(18).fill(.25);
const index=Uint32Array.of(0,1,2,3,4,5);
geometry.setAttribute('position',new BufferAttribute(positions,3));
geometry.setAttribute('normal',new BufferAttribute(normals,3));
geometry.setIndex(new BufferAttribute(index,1));
geometry.addGroup(0,3,0);geometry.addGroup(3,3,1);
const original=new Color(defaultFabricColor('shirt')),hardware=new Color('#8a7058');
const values=new Float32Array(18);
for(let v=0;v<6;v++)(v<3?original:hardware).toArray(values,3*v);
geometry.setAttribute('color',new BufferAttribute(values,3));
const prior=values.slice(),geometryPos=positions.slice(),geometryNorm=normals.slice(),geometryIdx=index.slice();
paintFabricGroups(geometry,'#d22b6e');
assert.equal(visibleMaterialColor(geometry,0),'#d22b6e');
assert.equal(visibleMaterialColor(geometry,1),'#8a7058');
assert.deepEqual(values.slice(9),prior.slice(9));
assert.deepEqual(positions,geometryPos);assert.deepEqual(normals,geometryNorm);assert.deepEqual(index,geometryIdx);
paintFabricGroups(geometry,defaultFabricColor('shirt'));
assert.deepEqual(values,prior,'exact default color restored');
paintFabricGroups(geometry,'#000000');assert.equal(visibleMaterialColor(geometry,0),'#000000');
paintFabricGroups(geometry,'#ffffff');assert.equal(visibleMaterialColor(geometry,0),'#ffffff');
const collar=new BufferGeometry();collar.setAttribute('color',new BufferAttribute(new Float32Array(9),3));
paintFabricTrim(collar,'#123456');const expected=new Color('#123456');
for(let v=0;v<3;v++)assert.equal('#'+new Color().fromBufferAttribute(collar.attributes.color,v).getHexString(),'#123456');
assert(expected);
const palette:FabricColors={};
setFabricPreference(palette,'shirt','#ff0000');setFabricPreference(palette,'skirt','#0000ff');
assert.equal(fabricColor(palette,'shirt'),'#ff0000');assert.equal(fabricColor(palette,'skirt'),'#0000ff');
assert.equal(fabricColor(palette,'coat'),defaultFabricColor('coat'));
setFabricPreference(palette,'shirt',defaultFabricColor('shirt'));assert.equal(palette.shirt,undefined);
assert.deepEqual(sanitizeFabricColors({shirt:'#00AA99',skirt:'broken',coat:'url(bad)',trousers:defaultFabricColor('trousers'),fake:'#ff00ff'}),{shirt:'#00aa99'});
assert.equal(defaultFabricColor('skirt'),'#a8a197');assert.equal(defaultFabricColor('shirt'),'#d9d4ca');
console.log('PASS independent per-style validated colors, exact original reset, dark/light/custom, untouched positions/normals/index and hardware color, collar tint');

for(const half of ['upper','lower'] as const){
 const s=createInitialState('en');assert(!s.pullFabricEnabled);setSubject(s,half);s.pullFabricEnabled=true;
 s.garment[half].kind=half==='upper'?'shirt':'skirt';
 s.garment.upperFigure='female';s.garment.fit='loose';s.garment.unbuttoned=3;
 s.fabricColors={shirt:'#aa0033',skirt:'#2255dd'};
 s.light.sources[0].azimuth=50;s.view.background='#445f87';s.view.fov=46;
 const other=half==='upper'?'lower':'upper';
 applyTorsoPreset(s,other,half==='upper'?'squat':'reach');
 // Current body edited away from its canonical pose, plus held/edit state.
 applyTorsoPreset(s,half,half==='upper'?'akimbo':'kneesTogether');
 s.garment[half].angles=s.garment[half].angles.map((a,i)=>a+(i===0?.02:0));s.garment[half].presetId=null;
 s.garment.fineTuning=true;s.garment[half].editing=2;s.garment.held=true;
 const before=structuredClone(s),otherPose=s.garment[other].angles.slice();
 resetClothPose(s);
 assert.equal(s.garment[half].presetId,FIRST_PRESET[half]);
 assert.deepEqual(s.garment[half].angles,torsoAnglesById(FIRST_PRESET[half]));
 assert.equal(s.garment[half].kind,before.garment[half].kind);
 assert.equal(s.garment[half].editing,null);assert(!s.garment.fineTuning);assert(!s.garment.held);
 assert.deepEqual(s.garment[other].angles,otherPose);
 assert.deepEqual(s.fabricColors,before.fabricColors);assert.deepEqual(s.light,before.light);assert.deepEqual(s.studioColors,before.studioColors);assert.deepEqual(s.view,before.view);
 assert.equal(s.pullFabricEnabled,before.pullFabricEnabled);assert.equal(s.garment.fit,before.garment.fit);assert.equal(s.garment.unbuttoned,before.garment.unbuttoned);assert.equal(s.garment.upperFigure,before.garment.upperFigure);
}
console.log('PASS upper and lower canonical Stand Reset from manual offset; garment/other pose/color/lights/view preserved');

// Jacket and dress share a swatch but keep their tonal separation after reset.
const layers = new BufferGeometry();
layers.setIndex([0,1,2,3,4,5]);
layers.addGroup(0,6,0);
layers.setAttribute('color',new BufferAttribute(new Float32Array(18),3));
layers.userData.jacketStart=3;
for (const tint of [defaultFabricColor('cropped'),'#5682c9',defaultFabricColor('cropped')] as const) {
  paintFabricGroups(layers,tint);
  assert.equal(visibleMaterialColor(layers,0),tint);
  const c=layers.getAttribute('color');
  for (const channel of ['getX','getY','getZ'] as const)
    assert.ok(Math.abs(c[channel](4)-0.56*c[channel](1))<1e-6);
}
console.log('PASS jacket tint follows the dress swatch and reset');
