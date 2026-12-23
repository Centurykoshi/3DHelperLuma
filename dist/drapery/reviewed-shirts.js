// The fitted cuts are authored samples for one measured long-shirt pose.
// The body is reconstructed from Luma's existing same-origin stock assets.
// Everything outside this calibrated configuration uses the original garment.
const names=Object.freeze(['Tight','Medium','Baggy']),sizes=names.map(n=>n.toLowerCase());
const stand=[[17,3,15,-68],[16,2,13,-69]],eq=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-6;
const subjects={female:{coords:[-.99,-.985,-.335,.99,.902,.509]},male:{coords:[-.91,-1.01,-.52,.91,1.02,.61]}};
function subject(s){return s.cut===1&&s.bodyShape==='Fuller'?'female':s.cut===0&&s.bodyShape==='Straight'?'male':null;}
export function reviewedShirtKey(s,phase='still'){
 if(phase!=='still'||s.domain!=='Tops'||s.garment!=='Shirt'||s.sleeve!==0||s.pose!=='Stand'||s.open!==2||s.stiff!==76||s.crease!==55||s.seed!==0||!Number.isInteger(s.fit)||!sizes[s.fit]||!eq(s.twist,0)||!eq(s.lean,0))return null;
 if(!Array.isArray(s.pronation)||s.pronation.length!==2||!s.pronation.every(x=>eq(x,0))||!stand.every((r,i)=>r.every((a,j)=>eq(s.arms?.[i]?.[j],a))))return null;
 const who=subject(s),style=s.shade===2&&s.line===30&&s.lineThreshold===8?'line':s.shade===0?'shaded':null;
 return who&&style?`${who}-${style}-${sizes[s.fit]}`:null;
}
const read=async(url,type)=>{const r=await fetch(url,{credentials:'same-origin'});if(!r.ok)throw Error('Fitted shirt resource unavailable');return r[type]();};
export function makeReviewedShirts({T,mats,onUpdate}){
 const partsPath=new URL('./stock-samples/',import.meta.url),forms=new Map(),fits=new Map();
 let modules;
 const getModules=()=>modules??=Promise.all([import('./stock-pattern.js'),import('./stock-fit.js'),import('./stock-display.js')]);
 const boxFor=who=>{const a=subjects[who].coords;return new T.Box3(new T.Vector3(...a.slice(0,3)),new T.Vector3(...a.slice(3)))};
 function loadForm(who){
  if(!forms.has(who))forms.set(who,getModules().then(async([,,display])=>{
   const {positions,indices}=await display.loadStockDisplay(who==='female'?'Female':'Male');
   if(!(positions instanceof Float32Array)||!ArrayBuffer.isView(indices)||positions.length<30000||positions.length%3||indices.length%3||indices.length<30000)throw Error('Invalid stock display geometry');
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();g.userData.sharedFitForm=true;return g;
  }));
  return forms.get(who);
 }
 function loadCut(key){
  if(fits.has(key))return fits.get(key);
  const [who,mode,fitName]=key.split('-'),fitIndex=sizes.indexOf(fitName),record={data:null,failed:false};fits.set(key,record);
  const local=(ext,type)=>read(new URL(`${key}.${ext}`,partsPath),type);
  Promise.all([getModules(),loadForm(who),local('json','json'),local('fit','arrayBuffer')]).then(([[pattern,fitter],body,meta,blob])=>{
   const cfg=Array.isArray(meta.meshParts)&&meta.meshParts;
   if(meta.subject!==who||meta.mode!==mode||meta.fitName!==fitName||meta.fitIndex!==fitIndex||meta.pose!=='Stand'||meta.baseFit!==(who==='female'?fitIndex:1)||meta.pattern!==(who==='female'?'female-native':null)||!cfg||!cfg.length||cfg.some(p=>!Number.isInteger(p.role)||!Number.isInteger(p.n)||!(p.count===0||p.count===p.n))||blob.byteLength!==12*cfg.reduce((a,p)=>a+p.count,0))throw Error('Invalid fitted cut metadata');
   const delta=new Float32Array(blob);if(!delta.every(Number.isFinite))throw Error('Invalid fitted geometry');
   record.data={pattern:pattern.buildGarment,fitter:fitter.applyStockFit,body,meta,delta,framing:boxFor(who)};onUpdate(key);
  }).catch(()=>{record.failed=true;onUpdate(key)});
  return record;
 }
 function selection(s,phase){const key=reviewedShirtKey(s,phase);return key&&loadCut(key).data;}
 function fail(s){const key=reviewedShirtKey(s);if(key&&fits.has(key)){const record=fits.get(key);record.failed=true;record.data=null;}}
 function build(sample,s,ctx,group){
  const {pattern,fitter,body,meta,delta}=sample;
  pattern({...ctx,s:{...s,fit:meta.baseFit,stockPattern:meta.pattern},trackDrive:false});
  if(!s.showForm)fitter(T,group.children,meta,delta);
  for(const o of [...group.children]){
   if(s.showForm||o.userData.role===1&&o.geometry.type!=='SphereGeometry'){
    group.remove(o);if(!o.geometry.userData.sharedFitForm)o.geometry.dispose();
   }
  }
  const b=new T.Mesh(body,mats[1]);b.userData={role:1,outline:true};group.add(b);
 }
 function notice(s){
  if(s.domain!=='Tops'||s.garment!=='Shirt'||s.sleeve!==0)return null;
  const name=subject(s);
  if(!name)return 'Fitted Stand pairs: Women’s with Fuller bust, or Men’s with Straight.';
  const key=reviewedShirtKey(s),record=key&&fits.get(key);
  if(!key)return 'Showing the original shirt for this pose or setup. Fitted cuts return with the supported Stand setup.';
  if(record?.failed)return 'The fitted cut couldn’t load. Showing the original shirt.';
  if(!record?.data)return 'Loading the fitted standing shirt…';
  return 'Fitted Stand. Other poses use the original shirt.';
 }
 return {selection,build,fail,notice,labels:s=>{const key=reviewedShirtKey(s);return key&&!fits.get(key)?.failed?names:null;}};
}
