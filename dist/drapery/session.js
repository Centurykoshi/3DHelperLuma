/** Local study settings; there is deliberately no persistence or network I/O here. */
export const materialDefaults={
  Shirt:[76,55],Coat:[50,21],'Down jacket':[63,22],
  'Pleated skirt':[57,45],'Long skirt':[39,18],Trousers:[50,46]
};
const views=['yaw','pitch','zoom','x','y','panTool','shade','light','height','lightName','threshold','lineThreshold','line','tones'];
export function snapshotView(s){return Object.fromEntries(views.map(key=>[key,s[key]]))}
export function defaultView(domain,shade=0){
 return {yaw:domain==='Bottoms'?.62:0,pitch:domain==='Bottoms'?.23:domain==='Hands'?.05:.081,
 zoom:1,x:0,y:0,panTool:false,shade,light:domain==='Tops'?-7:-38,height:domain==='Tops'?68:42,
 lightName:domain==='Tops'?'Top':'Rembrandt',threshold:30,lineThreshold:8,line:30,tones:3};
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
function recordMaterial(s){const k=material(s);if(k)s.materials[k]=[s.stiff,s.crease]}
function applyMaterial(s){const k=material(s);if(k)[s.stiff,s.crease]=s.materials[k]||materialDefaults[k]||materialDefaults.Shirt}
export function changeGarment(s,value){
 if(!Object.hasOwn(materialDefaults,value)||s.domain==='Hands')return false;
 const isTop=['Shirt','Coat','Down jacket'].includes(value);
 if(isTop!==(s.domain==='Tops'))return false;
 if(isTop){
  s.tailoring??={}
  s.tailoring[s.garment]=[s.cut,s.fit]
  const [cut,fit]=s.tailoring[value]??[s.cut,1]
  s.cut=cut;s.fit=fit
 }
 recordMaterial(s);s[isTop?'garment':'bottom']=value;applyMaterial(s);return true;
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
 if(!['Shirt','Coat','Down jacket'].includes(out.garment))out.garment='Shirt';
 if(out.bodyShape!=='Straight'&&out.bodyShape!=='Fuller')out.bodyShape='Fuller';
 out.cut=out.cut===0?0:1;
 out.loft=good(out.loft,0,100,60);
 out.fit=Math.round(good(out.fit,0,2,1));
 out.sleeve=out.sleeve===1?1:0;
 if(!['Pleated skirt','Long skirt','Trousers'].includes(out.bottom))out.bottom='Long skirt';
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
 for(const name of ['Shirt','Coat','Down jacket']){
  const pair=value.tailoring?.[name]
  if(tuple(pair,2))out.tailoring[name]=[pair[0]===0?0:1,Math.round(clamp(pair[1],0,2))]
 }
 for(const [k,v] of Object.entries(value.materials||{}))if(Object.hasOwn(materialDefaults,k)&&tuple(v,2))out.materials[k]=v.map(x=>clamp(x,0,100));
 for(const domain of ['Tops','Bottoms','Hands']){
  const v=value.views?.[domain];if(!v||typeof v!=='object')continue;
  const view=defaultView(domain), validLight=['Top','Rembrandt','Side','Front','Under','Backlight',''];
  const limits={yaw:[-1000,1000],pitch:[-1.45,1.45],zoom:[.38,5],x:[-8,8],y:[-8,8],shade:[0,2],light:[-180,180],height:[-60,90],threshold:[0,100],lineThreshold:[0,100],line:[0,100],tones:[2,3]};
  for(const [k,lim] of Object.entries(limits))view[k]=good(v[k],...lim,view[k]);
  view.shade=Math.floor(view.shade);view.tones=view.tones===2?2:3;view.panTool=!!v.panTool;if(validLight.includes(v.lightName))view.lightName=v.lightName;
  out.views[domain]=view;
 }
 if(Number.isFinite(value.windPhase)&&out.windFreeze)out.windPhase=value.windPhase;
 return out;
}
