import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Store,createInitialState,selectClothingTab,setUpperFigure,activeFullBodyFit} from '../src/state';
import {createFullBodyFitControl} from '../src/ui/FullBodyFitControl';
// Execute the actual control factory and listeners using a minimal DOM shim.
// This intentionally does not claim browser rendering or computed style.
class MockNode {
 children:any[]=[];attrs:Record<string,string>={};hidden=false;disabled=false;tag:string;data='';textContent='';value='';id='';htmlFor='';events:Record<string,((e:any)=>void)[]>={};styles:Record<string,string>={};
 style={setProperty:(k:string,v:string)=>this.styles[k]=v};
 constructor(tag:string){this.tag=tag}
 append(...nodes:any[]){this.children.push(...nodes)}
 setAttribute(k:string,v:string){this.attrs[k]=v}
 getAttribute(k:string){return this.attrs[k]??null}
 addEventListener(k:string,f:(e:any)=>void){(this.events[k]??=[]).push(f)}
 fire(k:string,e:any={}){for(const f of this.events[k]??[])f(e)}
}
(globalThis as any).Node=MockNode;(globalThis as any).document={createElement:(tag:string)=>new MockNode(tag),createTextNode:(data:string)=>Object.assign(new MockNode('#text'),{data})};
const s=createInitialState('en');selectClothingTab(s,'full');s.garment.upper.kind='aline';setUpperFigure(s,'female');
const store=new Store(s),row=createFullBodyFitControl(store) as unknown as MockNode;
const [label,input,markers,ticks,cap]=row.children;const output=label.children[1];
assert.equal(input.tag,'input');assert.equal(input.attrs.type,'range');assert.equal(input.attrs.class,'fit-range');
assert.equal(input.value,'50');assert.equal(input.styles['--fit-progress'],'50%');assert.equal(output.textContent,'50 · Default');
assert.equal(row.hidden,false);assert.equal(input.disabled,false);assert.equal(label.htmlFor,input.id);assert.equal(input.attrs['aria-describedby'],cap.attrs.id);
assert.equal(markers.children.length,3);assert.deepEqual(markers.children.map((m:any)=>m.attrs.style),['left:30%','left:50%','left:70%']);assert.deepEqual(markers.children.map((m:any)=>m.children[0]),['30','50','70']);assert.equal(ticks.children.length,3);for(const t of ticks.children){assert.equal(t.attrs.class,'fit-anchor');assert(!('style' in t.attrs))}
assert.equal(cap.textContent,'9 tested stops · snaps on release');
input.fire('pointerdown');input.value='31';input.fire('input');assert.equal(activeFullBodyFit(store.get()),50);assert.equal(input.styles['--fit-progress'],'31%');assert.equal(output.textContent,'31 → 30 · Tight');
input.fire('pointerup');assert.equal(activeFullBodyFit(store.get()),30);assert.equal(input.value,'30');assert.equal(input.styles['--fit-progress'],'30%');
let prevented=0;const key=(k:string)=>input.fire('keydown',{key:k,preventDefault:()=>prevented++});
key('ArrowRight');await new Promise(r=>setTimeout(r,200));assert.equal(activeFullBodyFit(store.get()),40);
key('Home');await new Promise(r=>setTimeout(r,200));assert.equal(activeFullBodyFit(store.get()),0);
key('End');await new Promise(r=>setTimeout(r,200));assert.equal(activeFullBodyFit(store.get()),100);assert.equal(prevented,3);
store.update(x=>{x.garment.upper.kind='maxi'});assert.equal(input.disabled,false);assert.equal(input.value,'50');
store.update(x=>{x.garment.upper.kind='maxi-profile-v3'});assert.equal(input.value,'50');assert.equal(cap.textContent,'21 tested stops · snaps on release');key('ArrowLeft');await new Promise(r=>setTimeout(r,200));assert.equal(activeFullBodyFit(store.get()),45);
store.update(x=>{x.garment.upper.kind='aline-profile-v3'});assert.equal(input.value,'50');assert.equal(cap.textContent,'21 tested stops · snaps on release');
store.update(x=>{x.garment.upper.kind='midi'});assert.equal(input.disabled,false);assert(cap.textContent.includes('original seam strain'));
store.update(x=>setUpperFigure(x,'male'));assert.equal(row.hidden,false);assert.equal(input.disabled,true);assert.equal(cap.textContent,'Fit testing pending');
store.update(x=>{x.garment.upper.kind='cascade'});assert.equal(row.hidden,false);assert.equal(input.disabled,true);
store.update(x=>selectClothingTab(x,'upper'));assert.equal(row.hidden,true);
const css=readFileSync('src/studio-glass.css','utf8');assert(css.includes('--fit-thumb:18px'));assert(css.includes('--fit-progress:50%'));assert(css.includes('::-webkit-slider-runnable-track{height:6px'));assert(css.includes('::-moz-range-track{height:6px'));assert(css.includes('background:#fff;border:1px solid'));assert(css.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));assert(css.includes('--fit-thumb:24px')&&css.includes('height:44px'));assert(!css.includes('.fit-ticks span{position:absolute'));
console.log('PASS actual range factory and pointer request→one verified stop, native focus label/ARIA, arrow/Home/End adjacent verified values, supported both styles + female Midi, disabled pending visible Full Body and hidden Tops, explicit track/thumb CSS and independent three-column labels. DOM shim only; browser pixels not claimed.');
