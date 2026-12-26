// @ts-nocheck
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Store,createInitialState,selectClothingTab} from '../src/state';
import {IntegratedModeStore} from '../src/joinedFullBody/modeStore';
import {createIntegratedClothingModeBar} from '../src/joinedFullBody/clothingModeBar';
class MockNode {
 children=[];attrs={};disabled=false;title='';events={};tag;classList={add:x=>this.attrs.class=(this.attrs.class??'')+' '+x};
 constructor(tag){this.tag=tag}append(...nodes){this.children.push(...nodes)}setAttribute(k,v){this.attrs[k]=v}getAttribute(k){return this.attrs[k]??null}addEventListener(k,f){(this.events[k]??=[]).push(f)}
 click(){if(!this.disabled)for(const f of this.events.click??[])f({})}
}
globalThis.Node=MockNode;globalThis.document={createElement:tag=>new MockNode(tag),createTextNode:data=>Object.assign(new MockNode('#text'),{data})};
const legacy=new Store(createInitialState('en'));legacy.update(s=>selectClothingTab(s,'full'));
let ready=false;const mux=new IntegratedModeStore(legacy,()=>ready,()=>true);
const bar=createIntegratedClothingModeBar(mux),el=bar.element;
assert.equal(el.children.length,4);assert.equal(el.attrs['role'],'group');assert.equal(el.attrs['aria-label'],'Clothing');assert(el.attrs.class.includes('segmented joined-clothing-tabs'));
assert.deepEqual(el.children.map(x=>x.children[0].data),['Bottoms','Tops','Full Body','Experiment']);
assert.deepEqual(el.children.map(x=>x.attrs['aria-pressed']),['false','false','true','false']);assert(el.children[3].disabled);
el.children[3].click();assert.equal(mux.mode,'full');
ready=true;bar.reflect();assert(!el.children[3].disabled);
for(const i of [3,0,1,2,3,2]){el.children[i].click();assert.equal(el.children[i].attrs['aria-pressed'],'true');assert.equal(el.children.filter(x=>x.attrs['aria-pressed']==='true').length,1)}
assert.equal(mux.mode,'full');
const css=readFileSync('src/joinedFullBody/clothingModeBar.css','utf8');assert(css.includes('flex-wrap:nowrap'));assert(css.includes('overflow-x:auto'));assert(css.includes('white-space:nowrap'));assert(css.includes('text-overflow:clip'));assert(css.includes('min-height:44px'));assert(css.includes('min-width:max-content'));
bar.dispose();mux.dispose();
console.log('PASS actual reused segmented control renders exactly four labels/order, one selected, mode clicks, disabled admission, compact nonwrap/overflow + touch CSS. Synthetic DOM/source only, no browser computed dimensions.');
