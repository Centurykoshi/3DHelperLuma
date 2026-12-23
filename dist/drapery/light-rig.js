/** Studio lighting data and pure state operations, without DOM or storage I/O. */
export const MAX_LIGHTS=12;
export const LIGHT_TYPES=Object.freeze(['Sun','Direct','Spot','Point']);
export const LIGHT_LIBRARY_KEY='luma-drapery.savedLighting.v1';
export const LUMA_LIGHT_LIBRARY_KEY='luma.savedLighting.v1';
const MAX_SAVED=60;
const RAD=Math.PI/180;
const DEFAULT_BACKGROUND='#f4f0ea';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const bounded=(value,min,max,fallback)=>Number.isFinite(value)?clamp(value,min,max):fallback;
const wrap=(degrees)=>((degrees+180)%360+360)%360-180;
const record=(value)=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const hex=(value,fallback)=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():fallback;

function source(type='Sun',color='#ffffff',power=180,az=0,el=25,additional={}){
 return {type,color,power,az,el,angle:25,on:true,...additional};
}
function recipe(background,ambient,shadowRadius,lights,caption='',options={}){
 return Object.freeze({background,ambient,shadowRadius,lights:Object.freeze(lights.map(Object.freeze)),caption,...options});
}

// Recipes are adapted from Luma3D's live Lights workspace. Preset Direct
// sources keep their broad directional behavior; a manually chosen Direct
// source is a nearby wide-cone studio key (see manualKind).
export const LIGHT_PRESETS=Object.freeze({
 Studio:recipe('#736864',1,1,[source('Sun','#ffe4bf',340,-42,38),source('Direct','#b6d8ff',125,53,15),source('Direct','#ffe3bf',390,152,32)]),
 Dusk:recipe('#694e52',1,1,[source('Sun','#ff934a',430,-75,8),source('Direct','#859fff',185,60,35)]),
 Neon:recipe('#28243d',1,4,[source('Direct','#ff448f',340,-70,12),source('Direct','#36dbff',390,72,25)]),
 Overcast:recipe('#81909d',.90,9,[source('Direct','#d7e8ff',74,-25,66),source('Direct','#e6efff',58,-72,38),source('Direct','#dbeaff',61,64,37),source('Direct','#d9e5f6',44,164,39)],'Soft sky light from several directions, with low contrast.',{shadowSize:512}),
 'Hard Window':recipe('#596b7b',.33,.8,[source('Sun','#fff1d3',405,-61,41),source('Direct','#adccf4',29,42,23)],'Hard light from the side with a little cool fill.'),
 'Rim Light':recipe('#414751',.20,1.7,[source('Direct','#eef1ff',575,144,30),source('Direct','#adc6e8',16,-12,16)],'A bright edge from behind the model, with minimal fill.'),
 'Warm Lamp':recipe('#493b35',.26,2.4,[source('Spot','#ffcb8d',103,47,33,{angle:42,mount:.82,penumbra:.60})],'A close amber spotlight with fast falloff.'),
 Rembrandt:recipe('#433632',.15,2,[source('Direct','#ffdeb4',345,-49,39),source('Direct','#bcd5ff',23,53,5)],'A high side key with a weak fill.'),
 Butterfly:recipe('#897878',.49,5,[source('Direct','#fff0da',285,0,46),source('Direct','#ffe0cc',47,0,-36),source('Direct','#fff6ef',95,172,36)],'A high centered key, warm under-fill and a soft rim.'),
 Split:recipe('#323338',.10,1,[source('Direct','#fff9ef',380,90,4)],'One side light creates a strong light–shadow divide.'),
 'Top Light':recipe('#28292c',.18,3,[source('Direct','#f2f6ff',425,0,83),source('Direct','#ccdfff',24,0,6)],'Overhead light emphasizes the shoulders and upper folds.'),
 Moonlight:recipe('#162038',.18,3,[source('Sun','#98bfff',475,-133,47),source('Direct','#809fff',77,24,14)],'Cool backlight with soft blue fill.'),
 Firelight:recipe('#301d1b',.13,5,[source('Spot','#ff9348',183,-29,-38,{mount:1.12,angle:46,penumbra:.7}),source('Direct','#97bfff',67,135,23)],'A low amber glow contrasted with a cool edge light.'),
 'Pink Sunset':recipe('#c97c9a',.48,3,[source('Sun','#ffad78',400,-115,10),source('Direct','#ffa5d0',96,28,24),source('Direct','#9fafff',68,92,41)]),
 'Peach Dawn':recipe('#e4ad91',.63,3,[source('Sun','#ffca8e',278,65,14),source('Direct','#ffd7db',108,-28,28),source('Direct','#aedaff',77,-140,52)]),
 'Blue Hour':recipe('#425789',.32,3,[source('Sun','#879bff',240,119,20),source('Direct','#aecbff',91,-42,46),source('Direct','#ff8d70',93,-100,4)]),
 'Golden Hour':recipe('#c18454',.38,3,[source('Sun','#ffb351',430,-60,12),source('Direct','#ffdfa2',63,10,8),source('Direct','#84baff',98,140,55)]),
 'Lavender Sky':recipe('#9482bd',.59,3,[source('Sun','#d2bcff',255,-32,40),source('Direct','#ff9bd6',183,130,18),source('Direct','#92ddff',85,61,8)]),
 'Coral Horizon':recipe('#9c465a',.24,3,[source('Sun','#ff6544',492,164,5),source('Direct','#ff9697',105,-56,8),source('Direct','#8476fd',131,28,62)]),
});

export function createLightRig(domain='Tops',bounce=35){
 const top=domain==='Tops';
 return {preset:'',background:DEFAULT_BACKGROUND,bounce,exposure:100,ambient:.36,
  shadowRadius:2,shadowSize:512,selected:0,lights:[source('Sun','#ffffff',100,top?-28:-38,top?44:42)]};
}

export function normalizeLightSource(value,fallback=source()){
 const v=record(value)?value:{};
 if(!record(fallback))fallback=source();
 const type=LIGHT_TYPES.includes(v.type)?v.type:LIGHT_TYPES.includes(fallback.type)?fallback.type:'Sun';
 const out={type,color:hex(v.color,hex(fallback.color,'#ffffff')),
  power:bounded(v.power,0,800,bounded(fallback.power,0,800,180)),
  az:bounded(v.az,-180,180,bounded(fallback.az,-180,180,0)),
  el:bounded(v.el,-90,90,bounded(fallback.el,-90,90,25)),
  angle:bounded(v.angle,5,80,bounded(fallback.angle,5,80,25)),
  on:typeof v.on==='boolean'?v.on:fallback.on!==false};
 if(type==='Sun'||type==='Direct'){
  if(v.manualKind===type||(v.manualKind===undefined&&fallback.manualKind===type))out.manualKind=type;
 }
 if(type==='Spot'){
  if(Number.isFinite(v.mount)||Number.isFinite(fallback.mount))out.mount=bounded(v.mount,.35,5,bounded(fallback.mount,.35,5,1.5));
  if(Number.isFinite(v.penumbra)||Number.isFinite(fallback.penumbra))out.penumbra=bounded(v.penumbra,0,1,bounded(fallback.penumbra,0,1,.45));
 }
 return out;
}

export function normalizeLightRig(value,fallback=createLightRig('Tops',0)){
 const v=record(value)?value:{};
 const baseline=createLightRig('Tops',0);
 if(!record(fallback))fallback=baseline;
 const preset=[v.preset,fallback.preset,''].find(x=>x===''||Object.hasOwn(LIGHT_PRESETS,x));
 const old=Array.isArray(fallback.lights)?fallback.lights.filter(record):[];
 const supplied=Array.isArray(v.lights)?v.lights.filter(record):[];
 const lights=(supplied.length?supplied:old.length?old:baseline.lights).slice(0,MAX_LIGHTS).map(light=>normalizeLightSource(light));
 return {preset,background:hex(v.background,hex(fallback.background,baseline.background)),
  bounce:bounded(v.bounce,0,100,bounded(fallback.bounce,0,100,baseline.bounce)),
  exposure:bounded(v.exposure,10,250,bounded(fallback.exposure,10,250,baseline.exposure)),
  ambient:bounded(v.ambient,0,1,bounded(fallback.ambient,0,1,baseline.ambient)),
  shadowRadius:bounded(v.shadowRadius,0,12,bounded(fallback.shadowRadius,0,12,baseline.shadowRadius)),
  shadowSize:v.shadowSize===512||v.shadowSize===1024?v.shadowSize:fallback.shadowSize===1024?1024:512,
  selected:Math.floor(bounded(v.selected,0,lights.length-1,bounded(fallback.selected,0,lights.length-1,0))),lights};
}

// Legacy saved angle/height values can keep the neutral one-source rig.
export function legacyLightRig(domain,az,el){
 const rig=createLightRig(domain,0);
 const first=rig.lights[0];
 first.az=bounded(az,-180,180,first.az);first.el=bounded(el,-90,90,first.el);
 return rig;
}

export function applyLightPreset(rig,name){
 if(!Object.hasOwn(LIGHT_PRESETS,name))return false;
 const {background,ambient,shadowRadius,shadowSize=1024,lights}=LIGHT_PRESETS[name];
 Object.assign(rig,{preset:name,background,ambient,shadowRadius,shadowSize,selected:0,lights:lights.map(light=>({...light}))});
 return true;
}

export function addLight(rig,viewNormal=[0,0,1]){
 if(!rig||!Array.isArray(rig.lights)||rig.lights.length>=MAX_LIGHTS)return false;
 // Start a new lamp where its output is immediately visible. A whole-circle
 // gap search could put the first fill behind the model and seemingly do nothing.
 const normal=Array.isArray(viewNormal)&&viewNormal.length===3&&viewNormal.every(Number.isFinite)?viewNormal:[0,0,1];
 const [nx,ny,nz]=normal,length=Math.hypot(nx,ny,nz)||1;
 const heading=Math.atan2(nx,nz)/RAD,tilt=Math.asin(clamp(ny/length,-1,1))/RAD;
 const lit=rig.lights.filter(l=>l.on&&l.power>0&&l.color!=='#000000').map(sourceDirection);
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const view=[nx/length,ny/length,nz/length];
 let best=null;
 for(const offset of [34,-34,52,-52,17,-17,0]){
  for(const rise of [20,4,36]){
   const az=wrap(heading+offset),el=clamp(tilt+rise,-76,76),dir=sourceDirection({az,el});
   const separation=lit.length?1-Math.max(...lit.map(other=>dot(dir,other))):1;
   const score=separation+.55*dot(dir,view)-.003*Math.abs(rise-20);
   if(!best||score>best.score)best={az,el,score};
  }
 }
 rig.selected=rig.lights.length;
 rig.lights.push(source('Spot','#ffffff',180,best.az,best.el));
 rig.preset='';
 return true;
}

export function removeLight(rig,index=rig?.selected){
 if(!Array.isArray(rig?.lights)||rig.lights.length<=1||!Number.isInteger(index)||!rig.lights[index])return false;
 rig.lights.splice(index,1);rig.selected=clamp(index,0,rig.lights.length-1);rig.preset='';
 return true;
}
export function editLight(rig,fields,index=rig?.selected){
 const last=rig?.lights?.[index];
 if(!Number.isInteger(index)||!last||!record(fields))return false;
 const next={...last,...fields};
 // Re-selecting Direct on a preset source intentionally switches it from
 // the recipe's directional light to the user's local studio key.
 if(Object.hasOwn(fields,'type')&&LIGHT_TYPES.includes(fields.type)){
  if(fields.type==='Direct'||fields.type==='Sun')next.manualKind=fields.type;
  else delete next.manualKind;
 }
 rig.lights[index]=normalizeLightSource(next,last);
 rig.preset='';
 return true;
}
export function sourceDirection(light){
 const az=(light?.az??0)*RAD,el=(light?.el??0)*RAD;
 return [Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)];
}
export function flipLight(rig,index=rig?.selected,normal=[0,0,1]){
 const light=rig?.lights?.[index];
 if(!light||!Number.isInteger(index))return false;
 const a=Array.isArray(normal)?normal:[normal?.x,normal?.y,normal?.z];
 if(!a.every(Number.isFinite)||a.length!==3)return false;
 const length=Math.hypot(...a);if(length<1e-8)return false;
 const n=a.map(v=>v/length),d=sourceDirection(light),k=2*d.reduce((sum,v,i)=>sum+v*n[i],0);
 const [x,y,z]=d.map((v,i)=>v-k*n[i]);
 return editLight(rig,{az:wrap(Math.atan2(x,z)/RAD),el:Math.asin(clamp(y,-1,1))/RAD},index);
}
export function getShadowSource(rig){
 return rig?.lights?.find(l=>l.on&&l.power>0&&l.type!=='Point')??null;
}

function nameOf(value){
 return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,80):'';
}
export function makeLightRecord(name,rig,single=false){
 const clean=nameOf(name);if(!clean||!record(rig))return null;
 if(single){
  const light=rig.lights?.[rig.selected];return light?{name:clean,single:true,source:normalizeLightSource(light)}:null;
 }
 return {name:clean,single:false,rig:normalizeLightRig(rig)};
}
export function parseLightLibrary(serialized){
 let input;try{input=JSON.parse(serialized||'[]')}catch{return []}
 if(!Array.isArray(input))return [];
 return input.slice(0,MAX_SAVED).flatMap(value=>{
  const name=nameOf(value?.name);
  if(!name)return [];
  if(value.single===true&&record(value.source))return [{name,single:true,source:normalizeLightSource(value.source)}];
  if(value.single===false&&record(value.rig)&&Array.isArray(value.rig.lights)&&value.rig.lights.some(record))return [{name,single:false,rig:normalizeLightRig(value.rig)}];
  return [];
 });
}
// Luma's saved individual lights use the same units and source types.
// Model-specific focus targets and Luma-only rendering state are not portable.
export function parseLumaSavedLights(serialized){
 let input;try{input=JSON.parse(serialized||'[]')}catch{return []}
 if(!Array.isArray(input))return [];
 return input.flatMap(value=>{
  const name=nameOf(value?.name),light=value?.items?.[0];
  if(!name||value.single!==true||!Array.isArray(value.items)||value.items.length!==1||
   !record(light)||!LIGHT_TYPES.includes(light.type)||![light.power,light.az,light.el].every(Number.isFinite))return [];
  return [{name,single:true,source:normalizeLightSource(light)}];
 }).slice(0,MAX_SAVED);
}
export function applyLightRecord(rig,value){
 if(!record(rig)||!record(value))return false;
 if(value.single===true){
  if(!record(value.source)||!rig.lights?.[rig.selected])return false;
  rig.lights[rig.selected]=normalizeLightSource(value.source);rig.preset='';return true;
 }
 if(value.single===false&&record(value.rig)&&Array.isArray(value.rig.lights)&&value.rig.lights.some(record)){
  Object.assign(rig,normalizeLightRig(value.rig));return true;
 }
 return false;
}
