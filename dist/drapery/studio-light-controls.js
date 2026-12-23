import {
 LIGHT_PRESETS,LIGHT_TYPES,MAX_LIGHTS,createLightRig,applyLightPreset,
 addLight,removeLight,editLight,flipLight,LIGHT_LIBRARY_KEY,parseLightLibrary,
 makeLightRecord,applyLightRecord,LUMA_LIGHT_LIBRARY_KEY,parseLumaSavedLights,
} from './light-rig.js';

let refreshVisibleLibrary;
window.addEventListener('storage',event=>{
 if(event.key===LUMA_LIGHT_LIBRARY_KEY||event.key===LIGHT_LIBRARY_KEY||event.key===null)refreshVisibleLibrary?.();
});

const QUICK_PRESETS=['Studio','Rembrandt','Overcast','Hard Window','Golden Hour','Moonlight'];
const BACKDROPS=[
 ['Chalk','#f4f0ea'],['Graphite','#25262b'],['Warm gray','#736864'],
 ['Sand','#bcb6aa'],['Sage','#637766'],['Slate blue','#445f87'],['Crimson','#a44849'],
];
const FIELD_LABELS={power:'Intensity',az:'Azimuth',el:'Elevation',angle:'Cone angle'};
const hex=/^#[0-9a-f]{6}$/i;
function element(tag,cls=''){const el=document.createElement(tag);if(cls)el.className=cls;return el;}

export function colorControl(parent,name,value,fallback,onInput){
 const label=element('label','studio-color'),title=element('span'),valueLabel=element('span','studio-color-value'),input=element('input');
 title.textContent=name;
 input.type='color';
 input.setAttribute('aria-label',name);
 input.dataset.focus=name;
 valueLabel.setAttribute('aria-hidden','true');
 function paint(color){
  input.value=hex.test(color)?color:fallback;
  valueLabel.textContent=hex.test(color)?color.toUpperCase():'Default';
 }
 paint(value);
 input.addEventListener('input',()=>{paint(input.value);onInput(input.value);});
 label.append(title,valueLabel,input);
 parent.append(label);
 return {input,paint};
}

export function createLightingControls({s,box,btn,range,ui,renderOnly,lightViewNormal}){
 const rig=s.lightRig??(s.lightRig=createLightRig(s.domain));
 const redraw=()=>{ui();renderOnly();};
 const heading=(label)=>{const el=element('h3','studio-subheading');el.textContent=label;box.append(el);return el;};
 const grid=(label)=>{const el=element('div','grid studio-grid');el.setAttribute('role','group');el.setAttribute('aria-label',label);box.append(el);return el;};
 const tip=(body)=>{const el=element('p','studio-tip');el.textContent=body;box.append(el);return el;};
 const renderPreset=(name)=>{if(applyLightPreset(rig,name))redraw();};

 heading('Presets');
 const quick=grid('Quick lighting presets');
 for(const name of QUICK_PRESETS)btn(quick,name,()=>renderPreset(name),name===rig.preset);
 const chooser=element('label','studio-select'),caption=element('span'),presets=element('select');
 caption.textContent='Lighting preset';
 presets.dataset.focus='Lighting:preset';
 presets.setAttribute('aria-label','Lighting preset');
 presets.append(new Option('Custom',''));
 presets.options[0].disabled=true;
 for(const name of Object.keys(LIGHT_PRESETS))presets.append(new Option(name,name));
 presets.value=Object.hasOwn(LIGHT_PRESETS,rig.preset)?rig.preset:'';
 presets.addEventListener('change',()=>renderPreset(presets.value));
 chooser.append(caption,presets);
 box.append(chooser);
 const description=tip(LIGHT_PRESETS[rig.preset]?.caption||'Choose a preset or build your own lighting setup.');
 function showCurrentPreset(){
  const preset=Object.hasOwn(LIGHT_PRESETS,rig.preset)?rig.preset:'';
  presets.value=preset;
  for(const b of quick.children)b.setAttribute('aria-pressed',String(b.textContent===preset));
  description.textContent=LIGHT_PRESETS[preset]?.caption||'Choose a preset or build your own lighting setup.';
 }

 heading('Light sources');
 const sources=grid('Light sources');
 for(const [i,l] of rig.lights.entries()){
  const name=(i+1)+' · '+l.type+(l.on?'':' · Off');
  const b=btn(sources,name,()=>{rig.selected=i;redraw();},i===rig.selected);
  b.dataset.focus='Lighting:source-'+i;
  b.dataset.lightIndex=String(i);
 }
 const add=btn(box,'Add light',()=>{if(addLight(rig,lightViewNormal?.()))redraw();});
 add.className='wide';
 add.disabled=rig.lights.length>=MAX_LIGHTS;
 add.setAttribute('aria-description',rig.lights.length+' of '+MAX_LIGHTS+' lights added');

 const i=rig.selected,source=()=>rig.lights[i];
 heading('Source '+(i+1));
 const types=grid('Light type');
 types.classList.add('studio-light-types');
 for(const type of LIGHT_TYPES)btn(types,type,()=>{editLight(rig,{type},i);redraw();},source().type===type);
 function continuousEdit(key,value){
  editLight(rig,{[key]:value},i);
  showCurrentPreset();
 }
 colorControl(box,'Light color',source().color,'#ffffff',value=>{continuousEdit('color',value);renderOnly();});
 // Read the live source after every edit. This works whether editLight replaces
 // or mutates the source, without moving focus away from the slider mid-drag.
 function slider(key,min,max,ends){
  const prop={};
  Object.defineProperty(prop,key,{get:()=>source()[key],set:value=>continuousEdit(key,value)});
  const input=range(FIELD_LABELS[key],prop,key,min,max,ends);
  input.dataset.lightField=key;
  if(key!=='power')input.setAttribute('aria-valuetext',input.value+' degrees');
  input.addEventListener('input',()=>{if(key!=='power')input.setAttribute('aria-valuetext',input.value+' degrees');});
 }
 slider('power',0,800,['Dim','Bright']);
 slider('az',-180,180,['−180°','180°']);
 slider('el',-90,90,['−90°','90°']);
 if(source().type==='Spot')slider('angle',5,80,['Narrow','Wide']);
 const ops=grid('Source actions');
 btn(ops,'Flip',()=>{flipLight(rig,i,lightViewNormal?.());redraw();});
 const toggle=btn(ops,source().on?'Turn off':'Turn on',()=>{editLight(rig,{on:!source().on},i);redraw();});
 toggle.dataset.focus='Lighting:toggle-source';
 if(rig.lights.length>1)btn(ops,'Remove',()=>{removeLight(rig,i);redraw();});

 const environment=heading('Environment');
 const bg=colorControl(box,'Background color',rig.background,'#f4f0ea',value=>{rig.background=value;renderOnly();});
 const swatches=element('div','studio-swatches');
 swatches.setAttribute('role','group');
 swatches.setAttribute('aria-label','Background swatches');
 for(const [name,value] of BACKDROPS){
  const b=btn(swatches,name,()=>{rig.background=value;bg.paint(value);markSwatch();renderOnly();},value===rig.background);
  b.className='studio-swatch';
  b.dataset.color=value;
  b.setAttribute('aria-label',name+' background');
  b.style.setProperty('--swatch',value);
 }
 function markSwatch(){
  for(const b of swatches.children)b.setAttribute('aria-pressed',String(b.dataset.color===rig.background));
 }
 bg.input.addEventListener('input',markSwatch);
 box.append(swatches);
 range('Bounce light',rig,'bounce',0,100,['None','Strong']);
 range('Exposure',rig,'exposure',10,250,['Darker','Brighter']);
 tip('Bounce adds soft fill tinted by the backdrop, even when the direct lights are off. Set Bounce to 0 to change only the background.');

 const savedLighting=heading('Saved lighting');
 createLibrary({box,btn,rig,redraw,grid});
 return {environment,savedLighting};
}

function createLibrary({box,btn,rig,redraw,grid}){
 function read(key,parse){
  try{return parse(localStorage.getItem(key));}catch{return [];}
 }
 const actions=grid('Save lighting');
 const formSlot=element('div','studio-library-form'),list=element('div','studio-library-list'),status=element('p','studio-tip');
 status.setAttribute('role','status');
 let trigger=null;
 const saveSetup=btn(actions,'Save setup',()=>openForm(false,saveSetup));
 const saveLight=btn(actions,'Save selected light',()=>openForm(true,saveLight));
 for(const b of [saveSetup,saveLight])b.setAttribute('aria-expanded','false');
 box.append(formSlot,list,status);
 function store(updated){
  try{localStorage.setItem(LIGHT_LIBRARY_KEY,JSON.stringify(updated));return true;}
  catch{status.textContent='Lighting could not be saved on this device.';return false;}
 }
 function closeForm(restoreFocus){
  formSlot.replaceChildren();
  if(!trigger)return;
  const old=trigger;
  trigger=null;
  old.setAttribute('aria-expanded','false');
  if(restoreFocus)old.focus();
 }
 function openForm(single,button){
  if(trigger===button){closeForm(true);return;}
  closeForm(false);
  trigger=button;
  button.setAttribute('aria-expanded','true');
  const form=element('form'),label=element('label'),input=element('input'),submit=element('button'),cancel=element('button');
  const kind=single?'Light':'Setup';
  form.setAttribute('aria-label','Save '+kind.toLowerCase());
  label.textContent=kind+' name';
  input.type='text';input.required=true;input.maxLength=64;
  label.append(input);
  submit.textContent='Save';submit.type='submit';
  cancel.textContent='Cancel';cancel.type='button';cancel.onclick=()=>closeForm(true);
  form.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeForm(true);}});
  form.addEventListener('submit',event=>{
   event.preventDefault();
   const record=makeLightRecord(input.value,rig,single);
   if(!record){input.setCustomValidity('Enter a name for this '+kind.toLowerCase()+'.');input.reportValidity();return;}
   if(store([record,...read(LIGHT_LIBRARY_KEY,parseLightLibrary)].slice(0,40))){closeForm(true);renderList();status.textContent='Saved on this device.';}
  });
  input.addEventListener('input',()=>input.setCustomValidity(''));
  form.append(label,submit,cancel);formSlot.append(form);input.focus();
 }
 function renderList(){
  const previous=list.querySelector('select');
  const previousID=previous?.selectedOptions[0]?.dataset.identity;
  const hadListFocus=list.contains(document.activeElement);
  list.replaceChildren();
  const entries=read(LIGHT_LIBRARY_KEY,parseLightLibrary);
  const shared=read(LUMA_LIGHT_LIBRARY_KEY,parseLumaSavedLights);
  if(!entries.length&&!shared.length)return;
  const pick=element('select'),label=element('label','studio-select'),caption=element('span'),ops=element('div','grid studio-grid');
  caption.textContent='Saved light or setup';
  pick.setAttribute('aria-label','Saved light or setup');
  pick.dataset.focus='Lighting:saved-choice';
  function group(name,kind,items){
   if(!items.length)return;
   const group=element('optgroup');group.label=name;
   items.forEach((entry,i)=>{
    const option=new Option((entry.single?'Light: ':'Setup: ')+entry.name,kind+':'+i);
    option.dataset.identity=kind+JSON.stringify(entry);group.append(option);
   });
   pick.append(group);
  }
  group('Drapery saves','local',entries);
  group('From Luma Studio','luma',shared);
  const previousOption=Array.from(pick.options).find(option=>option.dataset.identity===previousID);
  if(previousOption)pick.value=previousOption.value;
  label.append(caption,pick);
  const load=btn(ops,'Apply saved lighting',()=>{
   const [kind,i]=pick.value.split(':');
   if(applyLightRecord(rig,(kind==='luma'?shared:entries)[+i]))redraw();
  });
  load.dataset.focus='Lighting:apply-saved';
  const del=btn(ops,'Delete saved item',()=>{
   if(del.disabled)return;
   const i=+pick.value.split(':')[1],target=entries[i];
   const latest=read(LIGHT_LIBRARY_KEY,parseLightLibrary);
   if(JSON.stringify(latest[i])!==JSON.stringify(target)){renderList();return;}
   if(store(latest.filter((_,index)=>index!==i))){
    renderList();status.textContent='Deleted from this device.';list.querySelector('select')?.focus();
   }
  });
  const help=element('p','studio-tip');help.textContent='Shared from Luma Studio. Manage this saved light in Luma.';
  function syncActions(){
   del.disabled=pick.value.startsWith('luma:');
   help.hidden=!del.disabled;
  }
  pick.addEventListener('change',syncActions);syncActions();
  list.append(label,ops,help);
  if(hadListFocus)pick.focus({preventScroll:true});
 }
 refreshVisibleLibrary=()=>{if(list.isConnected)renderList();};
 renderList();
}
