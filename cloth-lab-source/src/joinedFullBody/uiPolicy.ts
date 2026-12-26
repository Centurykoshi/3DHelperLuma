/** Scope disabled controls to the actual joined mode. Existing normal controls
 * and original callbacks are not rebound. No unsupported legacy model fallback. */
import type {Store,AppState} from '../state';
import {watch} from '../ui/controls';
import type {GarmentKind} from '../garment/garments';
export interface JoinedUiPolicy {
 active():boolean;
 style(kind:GarmentKind):boolean;
 fitValue():number|null;
 pose(id:string):boolean;
 selectedPose():string;
 fuller?():boolean;
 setFuller?(full:boolean):void;
 choosePose(id:string):void;
 capture():boolean;
 wind():boolean;
 windStatus():string;
 status():string;
}
const original=new WeakMap<HTMLElement,{disabled:boolean;title:string|null;reason:string}>();
type Toggleable=HTMLButtonElement|HTMLInputElement|HTMLSelectElement|HTMLOptionElement;
export function joinedDisabled(e:Toggleable,disabled:boolean,reason:string){
 if(disabled){if(!original.has(e))original.set(e,{disabled:e.disabled,title:e.getAttribute('title'),reason});e.disabled=true;e.title=reason;e.setAttribute('aria-disabled','true');}
 else if(original.has(e)){const old=original.get(e)!;e.disabled=old.disabled;if(e.getAttribute('title')===old.reason){if(old.title===null)e.removeAttribute('title');else e.title=old.title;}e.removeAttribute('aria-disabled');original.delete(e);}
}
export function protectControl(store:Store<AppState>,el:HTMLElement,policy:JoinedUiPolicy|undefined,reason:string,allowed:()=>boolean=()=>false){
 if(!policy)return el;
 const controls=el.matches('button,input,select')?[el as Toggleable]:[...el.querySelectorAll<Toggleable>('button,input,select')];
 watch(store,()=>{const block=policy.active()&&!allowed();controls.forEach(c=>joinedDisabled(c,block,reason))});return el;
}
