import {h,watch,type Binding} from './controls';
import type {Store,AppState} from '../state';
import {parseHex,type HexColor} from '../render/studioColors';

/** A native picker with a keyboard-accessible hex field. Invalid text never
 * reaches the scene, and Escape cancels without closing the embedded viewer. */
export function studioColorField(store:Store<AppState>, label:string, bind:Binding<AppState,HexColor>) {
  const picker=h('input',{type:'color',class:'studio-color-picker','aria-label':label,title:label});
  const hex=h('input',{type:'text',class:'studio-hex',maxlength:'7','aria-label':label+' hex',spellcheck:'false',autocapitalize:'off',autocomplete:'off'});
  const error=h('span',{class:'studio-hex-error',role:'status'});
  let displayed:HexColor|undefined;
  function display(color:HexColor) {
    displayed=color;picker.value=color;hex.value=color.toUpperCase();
    hex.removeAttribute('aria-invalid');error.textContent='';
  }
  function commit() {
    const next=parseHex(hex.value);
    if(!next){hex.setAttribute('aria-invalid','true');error.textContent='Use six hex digits.';return;}
    if(next!==bind.get(store.get()))store.update(s=>bind.set(s,next));
    display(next);
  }
  picker.addEventListener('input',()=>{const c=parseHex(picker.value);if(c){store.update(s=>bind.set(s,c));display(c);}});
  picker.addEventListener('change',()=>{const c=parseHex(picker.value);if(c&&c!==bind.get(store.get()))store.update(s=>bind.set(s,c));});
  hex.addEventListener('change',commit);
  hex.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();commit();}
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();display(bind.get(store.get()));}
  });
  watch(store,s=>{const color=bind.get(s);if(color!==displayed)display(color);});
  return h('div',{class:'studio-color-control'},h('div',{class:'studio-color-inputs'},picker,hex),error);
}
