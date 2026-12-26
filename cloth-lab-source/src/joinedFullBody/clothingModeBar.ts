import {Store} from '../state';
import {segmented,watch} from '../ui/controls';
import type {IntegratedClothingMode,IntegratedModeStore} from './modeStore';
import './clothingModeBar.css';
const MODES=[
 {value:'lower',label:'Bottoms'},{value:'upper',label:'Tops'},{value:'full',label:'Full Body'},{value:'experiment',label:'Experiment'}
] as const;
export function createIntegratedClothingModeBar(store:IntegratedModeStore){
 const selection=new Store<{mode:IntegratedClothingMode;ready:boolean}>({mode:store.mode,ready:store.ready});
 const bar=segmented(selection,MODES.map(x=>({...x})),{get:s=>s.mode,set:(s,mode)=>{
  // Reject unsupported mode even if invoked programmatically.
  if(mode==='experiment'&&!store.ready)return;
  if(store.choose(mode)){s.mode=store.mode;s.ready=store.ready}
 }});
 bar.classList.add('joined-clothing-tabs');
 bar.setAttribute('aria-label','Clothing');
 const button=bar.children[3] as HTMLButtonElement;
 watch(selection,s=>{button.disabled=!s.ready;button.title=s.ready?'Experiment':'Joined native cloth is not available yet'});
 const reflect=()=>selection.update(s=>{s.mode=store.mode;s.ready=store.ready});
 const dispose=store.subscribe(reflect);
 return {element:bar,reflect,dispose};
}
