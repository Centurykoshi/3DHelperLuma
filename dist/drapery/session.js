/** Local study settings; there is deliberately no persistence or network I/O here. */
import {createLightRig,normalizeLightRig} from './light-rig.js';
export const topGarments=['Shirt','Coat','Down jacket','T-shirt','Sweater','Hoodie','Cardigan'];
export const bottomGarments=['Pleated skirt','Long skirt','Trousers','Shorts'];
export const materialDefaults={
  Shirt:[76,55],Coat:[50,21],'Down jacket':[63,22],
  'T-shirt':[68,37],Sweater:[54,34],Hoodie:[43,45],Cardigan:[48,34],
  'Pleated skirt':[57,45],'Long skirt':[39,18],Trousers:[50,46],Shorts:[59,32]
};
const views=['yaw','pitch','zoom','x','y','panTool','shade','light','height','lightName','threshold','lineThreshold','line','tones'];
export function snapshotView(s){return {...Object.fromEntries(views.map(key=>[key,s[key]])),lightRig:normalizeLightRig(s.lightRig,createLightRig(s.domain))}}
export function defaultView(domain,shade=2){
 return {yaw:domain==='Bottoms'?.62:0,pitch:domain==='Bottoms'?.23:domain==='Hands'?.05:.081,
 zoom:1,x:0,y:0,panTool:false,shade,light:domain==='Tops'?-28:-38,height:domain==='Tops'?44:42,
 lightName:domain==='Tops'?'':'Rembrandt',threshold:30,lineThreshold:8,line:30,tones:3,lightRig:createLightRig(domain)};
}
export function changeWorkspace(s,domain){
 if(!['Tops','Bottoms','Hands'].includes(domain)||domain===s.domain)return false;
 const old=s.domain;
 s.views[old]=snapshotView(s);
 const joints=!!s.joints;
 if(old==='Hands')s.handJoints=joints;else s.clothingJoints=joints;
 recordMaterial(s);
 s.domain=domain;
 Object.assign(s,s.views[domain]||defaultView(domain,s.shade));
 s.joints=domain==='Hands'?!!s.handJoints:!!s.clothingJoints;
 applyMaterial(s);
 return true;
}
const material=(s)=>s.domain==='Tops'?s.garment:s.domain==='Bottoms'?s.bottom:null;
const fabricColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():'';
function recordMaterial(s){const k=material(s);if(k)s.materials[k]=[s.stiff,s.crease,fabricColor(s.fabricColor)]}
function applyMaterial(s){const k=material(s);if(k){const [stiff,crease,color='']=s.materials[k]||materialDefaults[k]||materialDefaults.Shirt;Object.assign(s,{stiff,crease,fabricColor:color})}else s.fabricColor=''}
export function changeGarment(s,value){
 if(!Object.hasOwn(materialDefaults,value)||s.domain==='Hands')return false;
 const isTop=topGarments.includes(value);
 if(isTop!==(s.domain==='Tops'))return false;
 if(isTop){
  s.tailoring??={}
  s.tailoring[s.garment]=[s.cut,s.fit]
  const [cut,fit]=s.tailoring[value]??[s.cut,1]
  s.cut=cut;s.fit=fit
 }
 recordMaterial(s);s[isTop?'garment':'bottom']=value;applyMaterial(s);return true;
}

function restoredRig(value,domain,shade){
 // Older saved poses had no backdrop fill unless it was explicitly stored.
 const fallback=createLightRig(domain,0);
 if(value.lightRig&&typeof value.lightRig==='object')return normalizeLightRig(value.lightRig,fallback);
 if(Number.isFinite(value.light)&&Number.isFinite(value.height)&&fallback.lights.length){
  fallback.lights[0].az=value.light;
  fallback.lights[0].el=value.lightName==='Top'&&value.height===68?76:value.height;
 }
 fallback.background=shade===2?'#f4f0ea':'#f1f2f5';
 return normalizeLightRig(fallback);
}

export function restoreLocalState(makeDefaults,value){
 const out=makeDefaults();
 if(!value||typeof value!=='object'||!Array.isArray(value.arms))throw Error('Invalid pose');
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const good=(x,lo,hi,f)=>Number.isFinite(x)?clamp(x,lo,hi):f;
 const tuple=(x,size)=>Array.isArray(x)&&x.length===size&&x.every(Number.isFinite);
 const matrix=(x,r,c)=>Array.isArray(x)&&x.length===r&&x.every(a=>tuple(a,c));
 const checks={arms:[2,4],legs:[2,2],fingers:[2,5]};
 for(const [k,d] of Object.entries(out)){
  const x=value[k];if(x===undefined)continue;
  if(k==='folds'){
   if(Array.isArray(x))out.folds=x.slice(-24).filter(q=>q&&typeof q.key==='string'&&q.key.length<200&&Number.isInteger(q.i)&&q.i>=0&&q.i<3000&&[q.x,q.y,q.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=.32))
   continue
  }
  if(k in checks){if(!matrix(x,...checks[k]))throw Error('Invalid joint angles');out[k]=x.map(a=>[...a]);continue;}
  if(Array.isArray(d)){
   if(k==='handPoses'){if(!Array.isArray(x)||x.length!==2||!x.every(v=>typeof v==='string'&&v.length<42))continue;}
   else if(!tuple(x,d.length))continue;
   out[k]=[...x];continue;
  }
  if(typeof d==='object'||typeof x!==typeof d||(typeof x==='number'&&!Number.isFinite(x)))continue;
  out[k]=x;
 }
 if(!['Tops','Bottoms','Hands'].includes(out.domain))throw Error('Invalid study');
 const tops=['Stand','Hands on hips','Holding','Reach','Arm up','Twist'];if(!tops.includes(value.topPoseFrame))out.topPoseFrame=tops.includes(value.pose)?value.pose:'Stand';
 if(!topGarments.includes(out.garment))out.garment='Shirt';
 if(out.bodyShape!=='Straight'&&out.bodyShape!=='Fuller')out.bodyShape='Fuller';
 out.cut=out.cut===0?0:1;
 out.threadGravity=good(out.threadGravity,0,200,100)
 out.threadDamping=good(out.threadDamping,0,100,50)
 out.threadWind=good(out.threadWind,0,100,0)
 if(!['Front','Left','Right','Back'].includes(out.threadFrom))out.threadFrom='Front'
 if(!['gauze','silk','cotton','linen','denim','winter','sheet','quilt','comforter'].includes(out.threadMaterial))out.threadMaterial='cotton'
 out.loft=good(out.loft,0,100,60);
 out.fit=Math.round(good(out.fit,0,2,1));
 out.sleeve=out.sleeve===1?1:0;
 if(!bottomGarments.includes(out.bottom))out.bottom='Long skirt';
 if(!['Realistic','BJD','Planar'].includes(out.handStyle))out.handStyle='Realistic';
 const axis=[[0,170],[-60,90],[0,145],[-110,110]];
 out.arms=out.arms.map(a=>a.map((v,i)=>clamp(v,...axis[i])));
 out.legs=out.legs.map(a=>[clamp(a[0],-45,110),clamp(a[1],0,145)]);
 out.fingers=out.fingers.map(a=>a.map(v=>clamp(v,0,100)));
 out.pronation=out.pronation.map(v=>clamp(v,-90,90));
 out.legSwing=out.legSwing.map(v=>clamp(v,-40,40));out.ankles=out.ankles.map(v=>clamp(v,-45,45));
 out.handSide=out.handSide===0?0:1;out.handCount=out.handCount===1?1:2;
 for(const k of ['side','legSide'])if(![-1,0,1].includes(out[k]))out[k]=1;
 for(const [k,lo,hi] of [['zoom',.38,5],['x',-8,8],['y',-8,8],['pitch',-1.45,1.45],['shade',0,2],['open',0,7],['stiff',0,100],['crease',0,100],['line',0,100],['lineThreshold',0,100],['threshold',0,100],['wind',0,100]])out[k]=good(out[k],lo,hi,out[k]);
 out.shade=Math.floor(out.shade);out.open=Math.floor(out.open);out.tones=out.tones===2?2:3;
 out.legBasePose=value.legBasePose||value.legPose||out.legBasePose;
 if(!['Stand','Side sit','Knees together','Squat','W-sit','Seiza'].includes(out.legBasePose))out.legBasePose='Knees together';
 for(const name of topGarments){
  const pair=value.tailoring?.[name]
  if(tuple(pair,2))out.tailoring[name]=[pair[0]===0?0:1,Math.round(clamp(pair[1],0,2))]
 }
 out.fabricColor=out.domain==='Hands'?'':fabricColor(value.fabricColor);
 out.lightRig=restoredRig(value,out.domain,out.shade);
 for(const [k,v] of Object.entries(value.materials||{}))if(Object.hasOwn(materialDefaults,k)&&Array.isArray(v)&&[2,3].includes(v.length)&&v.slice(0,2).every(Number.isFinite))out.materials[k]=[...v.slice(0,2).map(x=>clamp(x,0,100)),fabricColor(v[2])];
 for(const domain of ['Tops','Bottoms','Hands']){
  const v=value.views?.[domain];if(!v||typeof v!=='object')continue;
  const view=defaultView(domain), validLight=['Top','Rembrandt','Side','Front','Under','Backlight',''];
  const limits={yaw:[-1000,1000],pitch:[-1.45,1.45],zoom:[.38,5],x:[-8,8],y:[-8,8],shade:[0,2],light:[-180,180],height:[-60,90],threshold:[0,100],lineThreshold:[0,100],line:[0,100],tones:[2,3]};
  for(const [k,lim] of Object.entries(limits))view[k]=good(v[k],...lim,view[k]);
  view.shade=Math.floor(view.shade);view.tones=view.tones===2?2:3;view.panTool=!!v.panTool;if(validLight.includes(v.lightName))view.lightName=v.lightName;
  view.lightRig=restoredRig(v,domain,view.shade);
  out.views[domain]=view;
 }
 if(Number.isFinite(value.windPhase)&&out.windFreeze)out.windPhase=value.windPhase;
 return out;
}
