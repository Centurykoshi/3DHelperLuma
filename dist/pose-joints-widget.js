/* Modified HandRef Cloth Lab PoseHandles/Joints UI (copyright 2026 moayuisuda, Apache-2.0).
 * See ./cloth-lab/credits/NOTICE and ./cloth-lab/credits/LICENSE. Main rig is not replaced.
 */
import {Vector3,Quaternion,MathUtils} from './three.js';
import {apart,distanceTo,pointAlong,slideAlong,gripSide,usableGrip,directionAt,pathOf,headOf} from './pose-joints-arc-math.js?v=2';
const NS='http://www.w3.org/2000/svg',DEG=Math.PI/180;
const set=(el,v)=>{for(const [k,t] of Object.entries(v))el.setAttribute(k,t);return el;};
const svg=(t,v)=>set(document.createElementNS(NS,t),v??{});
const node=(t,c='',text='')=>Object.assign(document.createElement(t),{className:c,textContent:text});
const D=(name,key,color,min,max,sign=1,twist=false)=>({name,key,color,min,max,sign,twist});
const T=(pivot,tip,axes,radius)=>({pivot,tip,axes,radius});
const root='Pelvis',neck='Joints neck';
export const mainJointGroups=[
 ['Torso',[root,'Chest']],['R arm',['R shoulder','R elbow']],['L arm',['L shoulder','L elbow']],
 ['R leg',['R hip','R knee','R foot']],['L leg',['L hip','L knee','L foot']]
];
const labels={Pelvis:'Hips / Pelvis',Chest:'Waist / Chest',shoulder:'Shoulder',elbow:'Elbow',hip:'Hip',knee:'Knee',foot:'Ankle'};
export function mainJointTrack(j=''){
 if(j===root)return T(root,'Waist',[D('Front / back tilt','Pelvic pitch','x',-30,30),D('Side tilt','Pelvic tilt','z',-25,25)]);
 if(j==='Chest')return T('Waist',neck,[D('Bend','Bow','x',-38,60),D('Side bend','Lean','z',-38,38),D('Twist','Twist','y',-55,55,1,true)],.137);
 const k=a=>j[0]+' '+a;
 switch(j.slice(2)){
  case 'shoulder':return T(j,k('elbow'),[D('Raise front',k('reach'),'x',-50,110),D('Raise side',k('lift'),'z',-18,164),D('Inward turn',k('roll'),'y',-75,75,-1,true)],.054);
  case 'elbow':return T(j,k('hand'),[D('Bend',k('bend'),'x',0,135),D('Pronation',k('palm'),'y',-80,90,-1,true)],.054);
  case 'hip':return T(j,k('knee'),[D('Raise front',k('hip'),'x',-35,120),D('Raise side',k('open'),'z',-28,70),D('Inward turn',k('turnout'),'y',-60,47,-1,true)],.076);
  case 'knee':return T(j,k('foot'),[D('Bend',k('knee'),'x',0,135)]);
  case 'foot':return T(j,k('toe'),[D('Toes up',k('ankle'),'x',-60,35,-1),D('Inward turn',k('toe turn'),'y',-15,15,-1,true)],.065);
 }
}
const mark=(key,name,parent,select=key,drag=select)=>({key,name,parent,select,drag});
const markers=[
 mark(root,'Pelvis'),mark('Waist','Waist',root,'Chest'),mark('Chest','Chest','Waist'),mark(neck,'Neck base','Chest','Chest'),
 mark('Head','Head'),
 ...['R','L'].flatMap(s=>{
  const k=a=>s+' '+a,n=s==='R'?'Right':'Left';
  return [mark(k('shoulder'),n+' shoulder',neck),mark(k('elbow'),n+' elbow',k('shoulder'),k('elbow'),k('shoulder')),
   mark(k('hand'),n+' wrist',k('elbow'),k('elbow')),mark(k('hip'),n+' hip',root),mark(k('knee'),n+' knee',k('hip'),k('knee'),k('hip')),
   mark(k('foot'),n+' ankle',k('knee'),k('foot'),k('knee')),mark(k('toe'),n+' toes',k('foot'),k('foot'))];
 })
];
const keys=new Set(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','PageUp','PageDown','Home','End']);
const value=(a,m)=>(m[a.key]??0)*a.sign;
const cap=(a,n)=>MathUtils.clamp(n,a.min,a.max);
const angle=(a,m,n)=>({...m,[a.key]:cap(a,n)*a.sign});
const sub=(p,q)=>({x:p.x-q.x,y:p.y-q.y});
const add=(p,q)=>({x:p.x+q.x,y:p.y+q.y});
function follower(spec,a,rig,eye,mirrored){
 if(!a.twist)return {sample:r=>r[spec.tip],ring:null};
 const frame=r=>{
  const p=r[spec.pivot],q=r[spec.tip];return {dir:p.clone().sub(q).normalize(),center:p.clone().lerp(q,.3)};
 };
 const f=frame(rig),d=eye.clone().sub(f.center);
 d.addScaledVector(f.dir,-d.dot(f.dir));
 if(d.lengthSq()<1e-10)d.crossVectors(f.dir,new Vector3(.83,.14,.19));
 d.setLength(spec.radius);
 return {sample:(r,v)=>{
  const g=frame(r),side=mirrored?-1:1;
  return d.clone().applyQuaternion(new Quaternion().setFromUnitVectors(f.dir,g.dir)).applyAxisAngle(g.dir,v*DEG*side).add(g.center);
 },ring:{center:f.center,points:Array.from({length:73},(_,k)=>d.clone().applyAxisAngle(f.dir,k*Math.PI/36).add(f.center))}};
}
export function nativeJointsWidget(stage,api){
 const overlay=svg('svg',{id:'main-donor-joints',class:'pose-handles',hidden:'','aria-label':'Joints'});
 stage.append(overlay);
 const editor=node('div','main-joint-editor group');editor.id='main-joint-editor';
 const tabs=node('div','segmented tabs'),items=node('div','segmented'),rows=node('div','group joint-angle-rows'),notice=node('small','joint-axis-notice');
 tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Body part');items.setAttribute('role','group');items.setAttribute('aria-label','Joint');
 editor.append(node('p','hint','Click a joint point to show its controls. Drag to move it with the native rig; arcs rotate the active joint.'),tabs,items,notice,rows);
 const remembered=mainJointGroups.map(g=>g[1][0]);
 let chosen=null,picked=null,rendered=[],drag=null,range=null,empty=null,controls=[];
 // One editor and one gesture owner. Both SVG viewports use pane-local coordinates.
 function makePane(name){
 const view=svg('svg',{'aria-label':name,overflow:'hidden'});
 overlay.append(view);
 const dots=markers.map(m=>{
  const bone=svg('line',{class:'pose-bone','aria-hidden':'true'}),dot=svg('circle',{class:'pose-dot',r:6,'aria-hidden':'true'});
  const hit=svg('circle',{class:'pose-grab',r:18,role:'button',tabindex:0,'aria-label':m.name,'data-main-joint':m.key});
  const title=svg('title');title.textContent=m.name;hit.append(title);
  if(m.key==='Head')set(hit,{'data-j':'Head','data-native-head':''});
  else hit.onpointerdown=e=>begin(e,nearestMarker(e),null);
  hit.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){
   e.preventDefault();
   if(m.key==='Head'){selectHead();api.focusHead();}else select(m.select,m.key);
   hit.focus();
  }};
  return {...m,bone,dot,hit,p:null};
 });
 const shapes=Array.from({length:3},()=>{
  const g=svg('g'),ring=svg('path',{class:'ring'}),back=svg('path',{class:'range behind'}),front=svg('path',{class:'range'}),
   grip=svg('path',{class:'grip'}),head=svg('path',{class:'head'}),label=svg('text'),hit=svg('path',{class:'pose-grab',role:'slider',tabindex:0});
  g.append(ring,back,front,grip,head,label,hit);return {g,ring,back,front,grip,head,label,hit};
 });
 view.append(...dots.map(d=>d.bone),...shapes.map(x=>x.g),...dots.map(d=>d.hit),...dots.map(d=>d.dot));
 shapes.forEach((m,i)=>{
  m.hit.onpointerdown=e=>begin(e,null,nearestAxis(e));
  m.label.onpointerdown=e=>begin(e,null,rendered[i]);
  m.hit.onkeydown=e=>{
   const a=rendered[i]?.a;if(!a||!keys.has(e.key))return;e.preventDefault();startRange(a,'keyboard');applyRange(a,e.key);
  };
  m.hit.onkeyup=e=>{if(keys.has(e.key)&&range?.kind==='keyboard')stopRange(true)};
  m.hit.onblur=()=>{if(range?.kind==='keyboard')stopRange(true)};
 });
 return {view,dots,shapes};
 }
 const primary=makePane('Body'),secondary=makePane('Muscles');
 const dots=primary.dots;
 const active=()=>api.allowed()&&api.visible();
 const screen=e=>{const r=overlay.getBoundingClientRect(),p=api.panes();
  const second=drag?drag.second:secondary.view.contains(e.target);
  return {x:e.clientX-r.left-(second?p.dx:0),y:e.clientY-r.top-(second?p.dy:0)}};
 const nearestMarker=e=>{
  const p=screen(e);
  return dots.filter(m=>m.key!=='Head'&&m.p?.z<1).reduce((best,m)=>{
   if(!best)return m;const dif=apart(m.p,p)-apart(best.p,p);
   return Math.abs(dif)>.1?(dif<0?m:best):(m.p.z<best.p.z?m:best);
  },null);
 };
 const nearestAxis=e=>{
  const p=screen(e);
  return rendered.reduce((best,r)=>!r?best:!best||distanceTo(r.line,p)<distanceTo(best.line,p)?r:best,null);
 };
 function select(j,k=j){
  chosen=j;picked=k;
  const g=mainJointGroups.findIndex(x=>x[1].includes(j));if(g>=0)remembered[g]=j;
  panel();api.select(j);
 }
 function selectHead(){select(null,'Head');}
 function stop(commit){
  if(!drag)return;const d=drag;drag=null;
  if(overlay.hasPointerCapture(d.id))overlay.releasePointerCapture(d.id);
  api.orbit(true);api.finish(d.before,commit&&d.changed,d.owner);api.dirty();
 }
 function stopRange(commit){
  if(!range)return;const r=range;range=null;api.finish(r.before,commit,r.owner);refreshRows();api.dirty();
 }
 function startRange(a,kind,id){
  if(range?.a.key===a.key&&range.kind===kind)return;
  stopRange(false);
  if(api.allowed())range={a,kind,id,before:{...api.read()},owner:api.owner()};
 }
 function applyRange(a,key){
  let n=value(a,api.read());
  if(key==='Home')n=a.min;else if(key==='End')n=a.max;
  else n+=(['ArrowLeft','ArrowDown','PageDown'].includes(key)?-1:1)*(key.startsWith('Page')?10:1);
  if(range)api.apply(angle(a,api.read(),n),range.owner);
  refreshRows();
 }
 function clear(){
  stop(false);stopRange(false);
  if(chosen||picked){chosen=null;picked=null;panel();}
  overlay.setAttribute('hidden','');editor.hidden=true;
  mainJointGroups.forEach((g,i)=>{remembered[i]=g[1][0]});
 }
 function sync(){
  if(!api.allowed())clear();
  if(!active()){stop(false);overlay.setAttribute('hidden','');}
 }
 function begin(e,m,r){
  if(!active()||drag||api.busy()||!e.isPrimary||e.button!==0||(!m&&!r))return;
  e.preventDefault();e.stopPropagation();stopRange(false);overlay.setPointerCapture(e.pointerId);api.orbit(false);
  const before={...api.read()},spec=mainJointTrack(m?.drag??chosen);
  drag={second:secondary.view.contains(e.target),id:e.pointerId,owner:api.owner(),before,last:before,from:screen(e),m,r,spec,changed:false};
  drag.anchor=r?pointAlong(r.line,r.t):api.project(api.rig(before)[spec.tip]);
  if(r)drag.t=r.t;else select(m.select,m.key);
 }
 function reach(d,goal){
  const joints=d.spec.axes.filter(a=>!a.twist);
  if(d.m.drag.endsWith(' elbow'))joints.unshift(mainJointTrack(d.m.drag[0]+' shoulder').axes[2]);
  if(d.m.drag.endsWith(' knee'))joints.unshift(mainJointTrack(d.m.drag[0]+' hip').axes[2]);
  let current=d.last;
  const point=m=>api.project(api.rig(m)[d.spec.tip]);
  for(let i=0;i<4;i++){
   const p=point(current),tr=joints.map(a=>{
    const v=value(a,current),eps=v>a.max-.6?-.6:.6,u=point(angle(a,current,v+eps));return [(u.x-p.x)/eps,(u.y-p.y)/eps];
   });
   let xx=.22,xy=0,yy=.22;for(const [x,y] of tr){xx+=x*x;xy+=x*y;yy+=y*y;}
   const dx=goal.x-p.x,dy=goal.y-p.y,det=xx*yy-xy*xy,u=(yy*dx-xy*dy)/det,v=(xx*dy-xy*dx)/det;
   joints.forEach((a,j)=>{
    const [x,y]=tr[j],step=MathUtils.clamp(x*u+y*v,-13,13);
    if(Math.abs(step)>.025)current=angle(a,current,value(a,current)+step);
   });
  }
  return d.last=current;
 }
 overlay.onpointermove=e=>{
  const d=drag;if(!d||e.pointerId!==d.id)return;
  if(!active()||api.owner()!==d.owner){stop(false);return;}
  const delta=sub(screen(e),d.from);
  if(!d.changed){
   if(Math.hypot(delta.x,delta.y)<5)return;
   d.changed=true;if(d.m)select(d.m.drag,d.m.key);
  }
  const goal=add(d.anchor,delta);
  if(d.r){
   const {line,a}=d.r;d.t=slideAlong(line,d.t,goal,a.twist?2:12);
   api.apply(angle(a,d.before,MathUtils.lerp(a.min,a.max,d.t/(line.length-1))),d.owner);
  }else api.apply(reach(d,goal),d.owner);
  refreshRows();
 };
 overlay.onpointerup=e=>{if(drag?.id===e.pointerId)stop(true)};
 overlay.onpointercancel=overlay.onlostpointercapture=e=>{if(drag?.id===e.pointerId)stop(false)};
 window.addEventListener('blur',()=>{stop(false);stopRange(false)});
 const canvas=stage.querySelector('canvas');
 canvas.addEventListener('pointerdown',e=>{if(active()&&e.isPrimary&&e.button===0)empty={x:e.clientX,y:e.clientY}});
 canvas.addEventListener('click',e=>{if(active()&&empty&&apart(empty,{x:e.clientX,y:e.clientY})<5)select(null,null);empty=null});
 document.addEventListener('pointerup',e=>{if(range?.id===e.pointerId)stopRange(true)},true);
 document.addEventListener('pointercancel',e=>{if(range?.id===e.pointerId)stopRange(false)},true);
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&active()&&(chosen||picked)&&!document.querySelector('dialog[open]')){
   e.preventDefault();e.stopPropagation();stop(false);stopRange(false);select(null,null);api.focusReturn();
  }
 },true);
 function press(text,selected,click){
  const b=node('button','',text);b.type='button';b.setAttribute('aria-pressed',String(selected));b.onclick=click;return b;
 }
 function refreshRows(){
  const map=api.read(),outside=[];
  for(const {a,input,track,tip} of controls){
   const raw=value(a,map),v=Math.round(cap(a,raw));input.value=v;tip.textContent=v+'°';
   if(raw!==cap(a,raw))outside.push(a.name+' '+Math.round(raw)+'°');
   input.setAttribute('aria-valuetext',raw!==cap(a,raw)?Math.round(raw)+'° in Main, outside Joints range':v+'°');
   track.style.setProperty('--fraction',(v-a.min)/(a.max-a.min));
  }
  notice.hidden=!outside.length;
  notice.textContent=outside.length?outside.join(', ')+' outside the shared Joints range. Pose unchanged.':'';
 }
 function panel(){
  editor.hidden=false;
  const group=mainJointGroups.findIndex(g=>g[1].includes(chosen));
  tabs.replaceChildren(...mainJointGroups.map(([label],i)=>press(label,group===i,()=>{select(remembered[i]);tabs.children[i]?.focus()})));
  items.replaceChildren(...(mainJointGroups[group]?.[1]??[]).map((j,i)=>press(labels[j]??labels[j.slice(2)],j===chosen,()=>{select(j);items.children[i]?.focus()})));
  items.hidden=group<0;controls=[];
  rows.replaceChildren(...(mainJointTrack(chosen??'')?.axes??[]).map(a=>{
   const label=node('label','slider'),caption=node('span','row-label',a.name),lo=node('span','slider-end',a.min+'°'),hi=node('span','slider-end',a.max+'°'),
     track=node('span','slider-track'),input=node('input'),tip=node('span','slider-tip');
   Object.assign(input,{type:'range',min:a.min,max:a.max,step:1});
   input.dataset.nativeAxis=a.key;input.setAttribute('aria-label',a.name);
   input.onpointerdown=e=>{if(e.isPrimary&&e.button===0)startRange(a,'pointer',e.pointerId)};
   input.onlostpointercapture=e=>{if(range?.kind==='pointer'&&range.id===e.pointerId)stopRange(false)};
   input.onkeydown=e=>{if(keys.has(e.key))startRange(a,'keyboard')};
   input.onkeyup=e=>{if(keys.has(e.key)&&range?.kind==='keyboard')stopRange(true)};
   input.onblur=()=>{if(range?.kind==='keyboard')stopRange(true)};
   input.oninput=()=>{
    const single=!range;if(single)startRange(a,'assistive');
    if(range)api.apply(angle(a,api.read(),Number(input.value)),range.owner);
    refreshRows();if(single)stopRange(true);
   };
   track.append(input,tip);label.append(caption,lo,track,hi);controls.push({a,input,track,tip});return label;
  }));
  refreshRows();return editor;
 }
 function update(){
  sync();if(!active())return;
  overlay.removeAttribute('hidden');
  const now=api.read(),rig=api.rig(now),eye=api.eye();
  const {w,h,dx,dy}=api.panes(),paired=!!(dx||dy);
  const views=paired?[primary,secondary]:[primary];
  secondary.view.toggleAttribute('hidden',!paired);
  for(const pane of views){
   const second=pane===secondary;
   set(pane.view,{x:second?dx:0,y:second?dy:0,width:w,height:h});
   for(const m of pane.dots){
   const v=rig[m.key],parent=rig[m.parent];if(!v)continue;
   const p=api.project(v);m.p=p;set(m.dot,{cx:p.x,cy:p.y});set(m.hit,{cx:p.x,cy:p.y,'aria-pressed':m.key===picked});
   m.dot.classList.toggle('active',m.key===picked);
   const hidden=api.behind(v,rig,eye);m.dot.classList.toggle('behind',hidden);m.bone.classList.toggle('behind',hidden);m.bone.toggleAttribute('hidden',!parent);
   if(parent){const q=api.project(parent);set(m.bone,{x1:q.x,y1:q.y,x2:p.x,y2:p.y});}
  }
  }
  const spec=mainJointTrack(chosen??''),axes=spec?.axes??[];
  if(chosen?.endsWith(' knee'))axes.unshift({...mainJointTrack(chosen[0]+' hip').axes[2],name:'Swing',twist:false});
  rendered=[];
  primary.shapes.forEach((_,i)=>{
   const copies=views.map(pane=>pane.shapes[i]);
   const hide=()=>copies.forEach(m=>m.g.setAttribute("hidden",""));
   const a=axes[i],current=a?value(a,now):0;
   if(!a||cap(a,current)!==current||(drag&&drag.r?.a.key!==a.key)){hide();return;}
   const f=follower(spec,a,rig,eye,chosen.startsWith('L ')),count=Math.ceil((a.max-a.min)/4)+1;
   const samples=Array.from({length:count},(_,j)=>{
    const v=MathUtils.lerp(a.min,a.max,j/(count-1));return f.sample(api.rig(angle(a,now,v)),v-current);
   });
   const line=samples.map(api.project),t=(current-a.min)/(a.max-a.min)*(line.length-1);
   if(line.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))){hide();return;}
   const sides=[gripSide(line,t,1,!!f.ring),gripSide(line,t,-1,!!f.ring)].map(usableGrip);
   if(t>(line.length-1)/2)sides.reverse();
   if(sides[0].length<2&&sides[1].length>=2)sides.reverse();
   const [first,second]=sides;
   if(first.length<2){hide();return;}
   const tip=first.at(-1),d=directionAt(first);
   if(!Number.isFinite(d.x+d.y)){hide();return;}
   const grips=second.length>1&&apart(tip,second.at(-1))>24?[first,second]:[first];
   const hidden=samples.map(p=>!!f.ring&&eye.clone().sub(f.ring.center).dot(p.clone().sub(f.ring.center))<0||api.behind(p,rig,eye));
   const pieces=b=>line.slice(1).map((v,j)=>((hidden[j]&&hidden[j+1])===b?pathOf([line[j],v]):'')).join('');
   const ring=f.ring?.points.map(api.project);
   const front=pieces(false),back=pieces(true);
   for(const m of copies){
   m.g.removeAttribute('hidden');set(m.g,{class:'pose-arc axis-'+a.color});
   set(m.ring,{d:ring?.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))?pathOf(ring):''});set(m.front,{d:front});set(m.back,{d:back});
   set(m.grip,{d:grips.map(pathOf).join('')});set(m.head,{d:grips.map(headOf).join('')});
   set(m.hit,{d:pathOf(line),'aria-label':a.name,'aria-valuemin':a.min,'aria-valuemax':a.max,'aria-valuenow':Math.round(current),'data-joint-axis':a.key});
   set(m.label,{x:tip.x+d.x*18,y:tip.y+d.y*18,'text-anchor':Math.abs(d.x)<.5?'middle':d.x>0?'start':'end'});
   m.label.textContent=a.name+(drag?' '+Math.round(current)+'°':'');
   }
   rendered[i]={a,line,t};
  });
  refreshRows();
 }
 // Standalone hands and feet have digit controls instead of the full body axes.
 const tips=svg('svg',{id:'digit-joints',class:'pose-handles',hidden:'','aria-label':'Digits'});
 stage.append(tips);
 const points=new Map();
 function digits(positions,selected){
  tips.toggleAttribute('hidden',!positions);
  if(!positions){
   if(points.size){tips.replaceChildren();points.clear();}
   return;
  }
  for(const [key,pair] of points)if(!Object.hasOwn(positions,key)){
   pair.hit.remove();pair.dot.remove();pair.other.remove();pair.marker.remove();points.delete(key);
  }
  const {dx,dy}=api.panes()
  for(const [key,v] of Object.entries(positions)){
   if(!points.has(key)){
    const hit=svg('circle',{class:'pose-grab',r:18,'data-j':key,role:'button','aria-label':key,tabindex:0});
    const dot=svg('circle',{class:'pose-dot',r:6,'aria-hidden':'true'});
    hit.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();api.select(key)}};
    const other=hit.cloneNode(false),marker=dot.cloneNode(false)
    other.onkeydown=hit.onkeydown
    tips.append(hit,dot,other,marker);points.set(key,{hit,dot,other,marker});
   }
   const {hit,dot,other,marker}=points.get(key),p=api.project(v);
   other.style.display=marker.style.display=dx||dy?'':'none'
   if(dx||dy){
    set(other,{cx:p.x+dx,cy:p.y+dy,'aria-pressed':key===selected})
    set(marker,{cx:p.x+dx,cy:p.y+dy});marker.classList.toggle('active',key===selected)
   }
   set(hit,{cx:p.x,cy:p.y,'aria-pressed':key===selected});
   set(dot,{cx:p.x,cy:p.y});dot.classList.toggle('active',key===selected);
  }
 }
 return {panel,update,active,sync,clear,selectHead,digits,
  owns:el=>overlay.contains(el)&&!el.closest('[data-native-head]'),
  cancel(){stop(false);stopRange(false)}};
}
