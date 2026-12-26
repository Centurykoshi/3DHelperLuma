// @ts-nocheck
import assert from 'node:assert/strict';
import {Store,createInitialState,selectClothingTab} from '../src/state';
import {IntegratedModeStore} from '../src/joinedFullBody/modeStore';
import {createFullBodyFitControl} from '../src/ui/FullBodyFitControl';
class MockNode{
 children=[];attrs={};hidden=false;disabled=false;tag;data='';textContent='';value='';id='';htmlFor='';events={};styles={};style={setProperty:(k,v)=>this.styles[k]=v};
 constructor(tag){this.tag=tag}append(...n){this.children.push(...n)}setAttribute(k,v){this.attrs[k]=v}getAttribute(k){return this.attrs[k]??null}addEventListener(k,f){(this.events[k]??=[]).push(f)}
}
globalThis.Node=MockNode;globalThis.document={createElement:t=>new MockNode(t),createTextNode:data=>Object.assign(new MockNode('#text'),{data})};
const s=createInitialState('en');selectClothingTab(s,'full');s.garment.upper.kind='maxi-profile-v3';s.garment.upperFigure='female';s.garment.dressFits={'maxi-profile-v3':{female:25}};
const normal=new Store(s),orig=structuredClone(s.garment);
let approved=false,wind=true;
const mux=new IntegratedModeStore(normal,()=>true,()=>true,()=>wind,k=>approved&&['swing','aline-profile-v3'].includes(k));
const row=createFullBodyFitControl(mux,{active:()=>mux.isJoined,fitValue:()=>mux.get().garment.upper.kind==='aline-profile-v3'?50:null});
const input=row.children[1],caption=row.children[4];assert.equal(input.disabled,false);assert.equal(input.value,'25');
assert(mux.choose('experiment'));assert.equal(input.disabled,true);assert.equal(caption.textContent,'Fit testing pending');assert.equal(input.attrs['data-fixed-cut'],'true');assert.equal(row.children[0].children.at(-1).textContent,'Fixed native cut');
mux.update(s=>{s.garment.upper.kind='aline-profile-v3'});assert.equal(mux.get().garment.upper.kind,'swing');
approved=true;mux.update(s=>{s.garment.fullBodyWind={speed:4,azimuth:-90}});mux.update(s=>{s.garment.upper.kind='aline-profile-v3'});
assert.equal(mux.get().garment.upper.kind,'aline-profile-v3');assert.equal(input.disabled,true);assert.equal(input.value,'50');assert.equal(caption.textContent,'Fit testing pending');assert.equal(mux.get().garment.fullBodyWind.speed,0);
mux.update(s=>s.garment.upper.kind='maxi-profile-v3');assert.equal(mux.get().garment.upper.kind,'aline-profile-v3');
mux.update(s=>s.garment.upper.kind='swing');assert.deepEqual(mux.get().garment.fullBodyWind,{speed:4,azimuth:-90});
assert(mux.choose('full'));assert.deepEqual(normal.get().garment,orig);assert.equal(input.disabled,false);assert.equal(input.value,'25');
console.log('PASS validated style availability gate, real original Fit bar pending on joined A-line/Swing, separate Wind state on recipe change, original legacy Fit/archives exact untouched. Synthetic UI; no native dynamics claim.');
