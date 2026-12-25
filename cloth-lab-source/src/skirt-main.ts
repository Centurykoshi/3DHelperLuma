/* Clothing-only HandRef adaptation. Original code copyright 2026 moayuisuda.
 * Apache-2.0; see LICENSE and NOTICE in the deployed /credits/ directory. */
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {SkirtApp} from './app/SkirtApp';
import {buildLegForm} from './torso/dressForm';
import {createInitialState,SKIRT_DISPLAY_DEFAULTS,Store} from './state';
import {applyLocale,tr} from './i18n';
import {readStudioPreferences,saveStudioPreferences} from './render/studioColors';
import {readFabricPreferences,saveFabricPreferences} from './render/fabricColors';
import {button,h} from './ui/controls';
import {clothTools} from './ui/TopBar';
import {freezeShortcut} from './ui/PullGesture';
import {clothNotice} from './ui/ClothNotice';
import {createToolbar} from './ui/Toolbar';
import {createSkirtPanel} from './ui/SkirtPanel';
import './style.css';
import './skirt.css';
import './studio-glass.css';

const state=createInitialState('en');
state.subject='lower';
state.garment.lower.kind='skirt';
// The approved original-repository shirt study: Women's regular long, two open buttons.
// No changes to the source pattern, mannequin, fabric defaults or worker simulation.
state.garment.upperFigure='female';
state.garment.unbuttoned=3;
state.garment.wind={speed:2.5,azimuth:0};
state.garment.pulling=false;

state.view.fov=24;
state.view.background='#5a3030';
const preferences=readStudioPreferences();
if(preferences){
 state.view.background=preferences.background;
 state.studioColors.bounce=preferences.colors.bounce;
 state.light.sources[0].color=preferences.colors.key;
 state.light.sources[1].color=preferences.colors.rim;
 if(typeof preferences.followLight==='boolean')state.skirtDisplay={...SKIRT_DISPLAY_DEFAULTS,...state.skirtDisplay,followLight:preferences.followLight};
}
state.fabricColors=readFabricPreferences();
const store=new Store(state);
store.subscribe((s,prev)=>{
 if(s.view.background!==prev.view.background||JSON.stringify(s.studioColors)!==JSON.stringify(prev.studioColors)||s.skirtDisplay?.followLight!==prev.skirtDisplay?.followLight)
  saveStudioPreferences({background:s.view.background,colors:s.studioColors,followLight:(s.skirtDisplay??SKIRT_DISPLAY_DEFAULTS).followLight});
 if(JSON.stringify(s.fabricColors)!==JSON.stringify(prev.fabricColors))saveFabricPreferences(s.fabricColors);
});
const header=document.querySelector<HTMLElement>('.top-bar')!;
const setLocale=(locale: typeof state.locale)=>{applyLocale(locale);document.title='Cloth Lab · HandRef garment study';};
setLocale(state.locale);store.subscribe((s,prev)=>{if(prev.locale!==s.locale)setLocale(s.locale)});
const viewport=document.querySelector<HTMLElement>('#viewport')!;
const loading=document.querySelector<HTMLElement>('#loading')!;
const msg=loading.querySelector('p')!;
const message=(x:string)=>{msg.textContent=x};
let app:SkirtApp|null=null;
// Optional same-origin embed contract. The standalone page never broadcasts.
const embedded=window.parent!==window;
let embedActive=true,mounted=false,bootFailed=false;
const signal=(type:string)=>{if(embedded)window.parent.postMessage({type,active:embedActive,ready:mounted,failed:bootFailed},location.origin)};
if(embedded){
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==window.parent)return;
  const type=event.data?.type;
  if(type==='cloth-lab:activate'||type==='cloth-lab:deactivate'){
   embedActive=type==='cloth-lab:activate';
   if(app)app.visible=embedActive;
   if(!embedActive&&store.get().pullFabricEnabled)store.update(s=>{s.pullFabricEnabled=false;});
  }else if(type!=='cloth-lab:status-request')return;
  signal('cloth-lab:ready');
 });
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open]'))signal('cloth-lab:close-request');
 });
}
const helpButton=h('button',{type:'button',class:'skirt-help-button','aria-label':'Help','aria-haspopup':'dialog',title:'Help'},'?');
if(embedded){
 const back=h('button',{type:'button',class:'embed-back','aria-label':'Back to Luma',title:'Back to Luma'},'Luma');
 header.append(back);
 back.addEventListener('click',()=>signal('cloth-lab:close-request'));
}
const external=(href:string,label:string)=>h('a',{href,target:'_blank',rel:'noopener'},label);
const help=h('dialog',{class:'skirt-help','aria-labelledby':'skirt-help-title'},
 h('div',{class:'skirt-help-head'},
  h('h2',{id:'skirt-help-title'},'Cloth Lab help'),
  h('form',{method:'dialog'},h('button',{type:'submit',class:'skirt-help-close','aria-label':'Close help',autofocus:''},'×')),
 ),
 h('section',{},h('h3',{},'How it works'),
  h('p',{},'Cloth Lab uses HandRef’s cloth simulator. The garment follows the pose and responds to gravity, wind and pulls. The simulation requires a browser with WebGPU support.')),
 h('section',{},h('h3',{},'Garment fit'),h('p',{},'Fit uses tested settings for A-line and Maxi on both figures, and Belted midi on the female figure. Other garment fits are pending. Choose 70 Relaxed for the original cut. Load folds preserves earlier saved shapes and the original Ivory cut. Select a style and open Fabric behavior to adjust stiffness and creases. Allow the native cloth simulation to settle after changing fit.')),
 h('section',{},h('h3',{},'Using the garments'),h('ul',{},
  h('li',{},'Choose Bottoms, Tops or Full body. For dresses, try Stride, Knee lift or Side step, or use Joints to pose the arms and legs together.'),
  h('li',{},'Drag the stage to orbit. Scroll or pinch to zoom.'),
  h('li',{},'Pick any Fabric color in the Garment panel. Reset fabric color restores the original. Colors are per garment and shown in Default shading. Reset pose returns the current garment to its canonical standing pose without changing color, view or lighting.'),
  h('li',{},'Choose Move lights and drag a number, or add a new light. Flip moves the selected light between front and back. The first active Sun, Direct or Spot casts shadows. Use Default shading to see all lights. Display controls the backdrop and simulated reflected fill.'),
  h('li',{},'Click Pull Fabric (the hand icon) to enable direct cloth dragging, and again to return to camera-only drag. Release to let the cloth settle. Press E (or Freeze folds on touch) to hold the current rendered shape; E or Resume cloth restarts simulation. Save folds stores a named study.'),
  h('li',{},'Drag empty space or use Shift, Ctrl, Alt or the right mouse button for the camera. A second touch releases the fabric and starts pinch/pan. Use Redrape to settle a new shape.'),
 )),
 h('section',{},h('h3',{},'Credits and license'),
  h('p',{},'Based on ',external('https://github.com/moayuisuda/handref','HandRef by moayuisuda'),', under the ',external('./credits/LICENSE','Apache License 2.0'),'. Read the ',external('./credits/NOTICE','original NOTICE'),'. The matching live lower-body mesh is based on ',external('https://static.makehumancommunity.org/about/license.html','MakeHuman CC0 assets'),'.'),
  h('p',{},'The data used in this project was obtained from ',external('http://mocap.cs.cmu.edu','mocap.cs.cmu.edu'),'. The database was created with funding from NSF EIA-0196217.'),
  h('p',{},external('./credits/ATTRIBUTION.txt','All acknowledgments')),
 ),
);
header.append(helpButton);
document.body.append(help);
const positionHelp=()=>help.style.setProperty('--help-right',Math.max(12,document.documentElement.clientWidth-helpButton.getBoundingClientRect().right)+'px');
helpButton.addEventListener('click',()=>{app?.garment.drag.release();positionHelp();help.showModal()});
window.addEventListener('resize',()=>{if(help.open)positionHelp()});
help.addEventListener('click',(event)=>{if(event.target!==help)return;const r=help.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)help.close()});
help.addEventListener('close',()=>helpButton.focus());

const shell=document.querySelector<HTMLElement>('#app')!;
Object.defineProperty(window,'handrefSkirtLab',{value:{diagnostics:()=>app?.diagnostics()??{ready:false,preparing:true}},writable:false});
async function boot(){
 try{
  const r=await fetch('./models/legs.glb');if(!r.ok)throw new Error('The original lower-body model could not load.');
  const {scene}=await new GLTFLoader().parseAsync(await r.arrayBuffer(),'');
  const legs=buildLegForm(scene);
  app=new SkirtApp(viewport,store,legs);
  const toolbar=createToolbar(store,id=>app?.view(id),()=>app?.capture());
  const notice=clothNotice(store,()=>app?.redress());
  viewport.append(app.poseHandles.element,clothTools(store,action=>app?.archiveCloth(action),()=>app?.toggleHeld()??false,()=>app?.resetPose()),notice,h('div',{class:'viewport-tools'},toolbar));
  const aside=createSkirtPanel(store,()=>app?.redress(),app.lightHandles.controls);
  shell.append(aside);
  app.start(toolbar,null);
  app.visible=embedActive;mounted=true;signal('cloth-lab:ready');
  window.dispatchEvent(new Event('skirt-lab:mounted'));
 }catch(e){
  bootFailed=true;signal('cloth-lab:ready');
  loading.classList.add('failed');
  const detail=e instanceof Error?e.message:'';
  message(/webgl context/i.test(detail)?'3D view unavailable. Enable hardware acceleration in a browser with WebGL2 and WebGPU, then retry.':detail||'The garment viewer could not start.');
  loading.append(button(store,tr(m=>m.app.retry),()=>location.reload()));
  console.warn(e);
 }
}
document.addEventListener('keydown',event=>{
 if(!freezeShortcut(event)||!app||document.querySelector('dialog[open]'))return;
 const target=event.target;
 if(target instanceof Element&&(target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]')))return;
 const s=store.get();
 if((!s.pullFabricEnabled||s.garment.fineTuning)&&!s.garment.held)return;
 if(app.toggleHeld())event.preventDefault();
});
void boot();

