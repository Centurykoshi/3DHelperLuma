// One bounded Stock Female Long Shirt preset transition. All other input uses
// Drapery's original path. Authored cloth samples are not a cloth simulation.
const neutral=[[17,3,15,-68],[16,2,13,-69]],reach=[[36,69,17,-10],[36,69,17,-10]];
const POINTS=Array.from({length:17},(_,i)=>i/16),baseBounds=[-.99,-.985,-.335,.99,.902,.509];
const enabledStyles=new Set(['line','shaded']);
// These decorative Stand marks fade to exact zero width as the raised
// sleeve takes over. Quantization must not turn a dormant stroke back on.
// The welded garment and the continuing elbow/cap marks never use this mask.
const retiringInk=new Map([[41,.6875],[57,.6875],[42,.75],[43,.75],[44,.75],[58,.75],[59,.75],[60,.75]]);
const inkLimit=(data,p)=>data.key==='line'&&p.length===243?retiringInk.get(p.meshOriginal)??null:null;
const eq=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-6;
const mix=(a,b,t)=>a+(b-a)*t;
const armMatch=(a,b)=>b.every((r,i)=>r.every((v,j)=>eq(a?.[i]?.[j],v)));
const exact=(p,m)=>eq(p.twist,0)&&eq(p.lean,0)&&p.pronation?.length===2&&p.pronation.every(a=>eq(a,0))&&armMatch(p.arms,m);
function mode(s){
 if(s.domain!=='Tops'||s.garment!=='Shirt'||s.cut!==1||s.bodyShape!=='Fuller'||s.fit!==1||s.sleeve!==0||s.open!==2||s.stiff!==76||s.crease!==55||s.seed!==0||s.showForm||s.joints||!eq(s.twist,0)||!eq(s.lean,0)||s.pronation?.length!==2||!s.pronation.every(x=>eq(x,0)))return null;
 const k=s.shade===0?'shaded':s.shade===2&&s.line===30&&s.lineThreshold===8?'line':null;
 return enabledStyles.has(k)?k:null;
}
function worker(file,message){
 return new Promise((ok,bad)=>{
  const w=new Worker(new URL(file,import.meta.url),{type:'module'});
  const timer=setTimeout(()=>done(Error('Fitted shirt preparation timed out')),28000);
  const done=(error,value)=>{clearTimeout(timer);w.terminate();error?bad(error):ok(value);};
  w.onerror=e=>done(Error(e.message||'Fitted shirt setup failed'));
  w.onmessage=({data})=>data.error?done(Error(data.error)):done(null,data);
  w.postMessage(message);
 });
}
export function makeReachFit({T,mats,onReady,getState,available=()=>true}){
 let stock=null,jobs=new Map(),scheduled='',lastSample=null,pattern=null;
 function warm(s){
  const key=mode(s);if(!available()||!key||jobs.has(key)||scheduled||typeof Worker!=='function'||typeof DecompressionStream!=='function'||!crypto.subtle)return;
  if(s.pose!=='Stand'&&s.pose!=='Reach')return;
  scheduled=key;
  const begin=()=>{
   scheduled='';const current=getState();if(mode(current)!==key){warm(current);return;}if(current.pose!=='Stand'&&current.pose!=='Reach')return;
   const record={data:null,failed:false};jobs.set(key,record);
   const assets=new URL('./reach-fits/',import.meta.url);
   const meta=fetch(new URL(key+'-motion.json',assets),{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Fitted shirt unavailable');return r.json()});
   stock??=worker('./reach-body.worker.js',{points:POINTS});
   pattern??=import('./stock-pattern.js');
   Promise.all([stock,worker('./reach-cloth.worker.js',{style:key}),meta,pattern]).then(([b,c,m,p])=>{
    if(!(b.index instanceof Uint32Array)||b.frames.length!==POINTS.length||c.frames.length!==POINTS.length||m.parts.length<40||m.samples.length!==POINTS.length||m.samples.some((x,i)=>x!==POINTS[i]))throw Error('Incomplete fitted shirt setup');
    const size=b.frames[0].positions.length,clothSize=m.scalarCount;
    for(const [i,x] of c.frames.entries())if(x.t!==POINTS[i]||x.cloth.length!==clothSize||x.clothNormal.length!==clothSize||b.frames[i].positions.length!==size||b.frames[i].normal.length!==size)throw Error('Incomplete fitted shirt buffers');
    record.data={b,c,m,build:p.buildGarment,key};onReady(key);
   }).catch(()=>{record.failed=true;onReady(key)});
  };
  if(typeof requestIdleCallback==='function')requestIdleCallback(begin,{timeout:900});else setTimeout(begin,220);
 }
 const ready=s=>{const k=mode(s);return available()&&k&&jobs.get(k)?.data||null;};
 function matches(s,which){return !!mode(s)&&exact(s,which==='Stand'?neutral:reach);}
 function choose(s,from,to,wasFitted){
  const data=ready(s);if(!data)return null;
  if(to==='Reach'&&exact(from,neutral))return data;
  if(to==='Stand'&&wasFitted&&exact(from,reach))return data;
  return null;
 }
 const drawKey=(s,consented)=>consented&&s.pose==='Reach'&&matches(s,'Reach')&&ready(s)?'reach-fit:'+mode(s):null;
 function mount(data,s,ctx,group){
  data.build({...ctx,s:{...s,arms:structuredClone(neutral),stockPattern:'female-native',showForm:false,joints:false},trackDrive:false,quality:'still',followThrough:0});
  const parts=data.m.parts;
  const entries=parts.map(p=>{
   const o=group.children[p.meshOriginal],g=o?.geometry;
   if(g?.type!==p.type||o.userData.role!==p.role||g?.attributes.position.array.length!==p.length||g?.index.array.length!==p.indices)throw Error('Invalid fitted garment topology');
   g.boundingBox=null;g.boundingSphere=null;
   return {g,o,offset:p.off,length:p.length,cutoff:inkLimit(data,p)};
  });
  for(const o of [...group.children])if(o.userData.role===1&&o.geometry.type!=='SphereGeometry'){
   group.remove(o);if(!o.geometry.userData.sharedFitForm)o.geometry.dispose();
  }
  const g=new T.BufferGeometry(),size=data.b.frames[0].positions.length;
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(size),3));
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(size),3));
  g.setIndex(new T.BufferAttribute(data.b.index,1));
  const body=new T.Mesh(g,mats[1]);body.userData={role:1,outline:true};group.add(body);
  lastSample={data,group,entries,body,framing:new T.Box3(new T.Vector3(...baseBounds.slice(0,3)),new T.Vector3(...baseBounds.slice(3))),t:-1};
  return lastSample;
 }
 function takeStand(data,group){
  const plan=data.m.parts,skin=group.children.at(-1);
  if(group.children.length!==plan.length+1||skin?.userData.role!==1||!skin.geometry?.userData.sharedFitForm||skin.geometry.attributes.position.array.length!==data.b.frames[0].positions.length)return null;
  const entries=plan.map((p,i)=>{
   const o=group.children[i],g=o?.geometry;
   if(!g||g.type!==p.type||o.userData.role!==p.role||g.attributes.position.array.length!==p.length||g.index?.array.length!==p.indices)return null;
   return {g,o,offset:p.off,length:p.length,cutoff:inkLimit(data,p)};
  });
  if(entries.some(e=>!e))return null;
  // Cloth buffers are already instance-owned. Clone only the shared static
  // stock geometry before the motion route writes any vertex positions.
  skin.geometry=skin.geometry.clone();skin.geometry.userData={};
  lastSample={data,group,entries,body:skin,framing:new T.Box3(new T.Vector3(...baseBounds.slice(0,3)),new T.Vector3(...baseBounds.slice(3))),t:-1};
  return lastSample;
 }
 function paint(track,t){
  if(lastSample!==track||!track.body.parent)throw Error('Inactive fitted path');
  if(track.t===t)return;
  const {data,entries,body,framing}=track,scaled=t*16,i=Math.min(15,Math.floor(scaled)),v=scaled-i,u=1-v;
  const A=data.c.frames[i],B=data.c.frames[i+1],H=data.b.frames[i],J=data.b.frames[i+1];
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  function attrs(g,offset,len,qa,qb,na,nb,visible=true){
   const p=g.attributes.position,n=g.attributes.normal,pos=p.array,norm=n.array;
   let l=Infinity,b=Infinity,k=Infinity,r=-Infinity,h=-Infinity,w=-Infinity;
   for(let x=0;x<len;x+=3){
    const j=offset+x,z0=pos[x]=u*qa[j]+v*qb[j],z1=pos[x+1]=u*qa[j+1]+v*qb[j+1],z2=pos[x+2]=u*qa[j+2]+v*qb[j+2];
    norm[x]=u*na[j]+v*nb[j];norm[x+1]=u*na[j+1]+v*nb[j+1];norm[x+2]=u*na[j+2]+v*nb[j+2];
    l=Math.min(l,z0);b=Math.min(b,z1);k=Math.min(k,z2);r=Math.max(r,z0);h=Math.max(h,z1);w=Math.max(w,z2);
   }
   const box=g.boundingBox??(g.boundingBox=new T.Box3()),sphere=g.boundingSphere??(g.boundingSphere=new T.Sphere());
   box.min.set(l,b,k);box.max.set(r,h,w);box.getCenter(sphere.center);sphere.radius=.5*Math.hypot(r-l,h-b,w-k)+1e-6;
   if(visible){x0=Math.min(x0,l);y0=Math.min(y0,b);z0=Math.min(z0,k);x1=Math.max(x1,r);y1=Math.max(y1,h);z1=Math.max(z1,w);}
   p.needsUpdate=true;n.needsUpdate=true;
  }
  for(const {g,o,offset,length,cutoff} of entries){
   const visible=cutoff===null||t<cutoff;
   o.visible=visible;
   attrs(g,offset,length,A.cloth,B.cloth,A.clothNormal,B.clothNormal,visible);
  }
  attrs(body.geometry,0,H.positions.length,H.positions,J.positions,H.normal,J.normal);
  // Interpolate away from the approved Stand framing only with pose progress.
  const ease=t*t*(3-2*t);
  framing.min.set(mix(baseBounds[0],x0,ease),mix(baseBounds[1],y0,ease),mix(baseBounds[2],z0,ease));
  framing.max.set(mix(baseBounds[3],x1,ease),mix(baseBounds[4],y1,ease),mix(baseBounds[5],z1,ease));
  track.t=t;
 }
 function fail(s){
  const k=mode(s);if(k&&jobs.has(k)){const rec=jobs.get(k);rec.failed=true;rec.data=null;}
  lastSample=null;
 }
 function notice(s,allowed){
  const k=mode(s);if(!available()||!k)return null;
  if(s.pose==='Stand'&&matches(s,'Stand')&&ready(s))return 'Fitted Medium also available in Reach.';
  if(s.pose!=='Reach'||!matches(s,'Reach'))return null;
  if(drawKey(s,allowed))return 'Fitted Medium Reach. For other fits and poses, Drapery uses the original shirt.';
  if(!ready(s)&&!jobs.get(k)?.failed)return 'Showing the original shirt while the fitted Reach prepares.';
  if(ready(s))return 'Let Stand settle, then choose Reach for the fitted shirt.';
  return null;
 }
 return {warm,choose,matches,drawKey,ready,mount,takeStand,paint,fail,notice,mode};
}
