import {sourceDirection,editLight} from './light-rig.js';

const deg=180/Math.PI;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const svgNS='http://www.w3.org/2000/svg';

export function installLightHandles({stage,camera,V,s,ui,renderOnly,syncControls}){
 const panel=document.getElementById('panel');
 const overlay=document.createElement('div');
 overlay.className='light-handle-overlay';
 overlay.setAttribute('role','group');
 overlay.setAttribute('aria-label','Aim studio lights');
 const rays=document.createElementNS(svgNS,'svg');
 rays.setAttribute('aria-hidden','true');
 overlay.append(rays);
 stage.append(overlay);
 const buttons=[];
 const dimensions=()=>{
  const w=stage.clientWidth,h=stage.clientHeight;
  // Reserve the view bar and the floating scene tools.
  return {w,h,x:w/2,y:h*.49,r:.34*Math.min(w,h)};
 };
 const current=(index)=>s.lightRig?.lights[index];
 const towardsLight=(index)=>V(...sourceDirection(current(index)));
 const cameraDir=(index)=>towardsLight(index).applyQuaternion(camera.quaternion.clone().invert());
 const active=()=>!!panel.querySelector('section[data-name="Lighting"]:not([hidden])')&&!!s.lightRig;
 function aim(index,az,el){
  editLight(s.lightRig,{az,el},index);
  syncControls?.();
  renderOnly();
 }
 function makeHandle(index){
  const b=document.createElement('button');
  b.type='button';
  b.textContent=String(index+1);
  b.dataset.studioLight=String(index);
  let drag=null;
  b.onpointerdown=e=>{
   if(e.button!==0||!current(index)?.on||drag)return;
   e.preventDefault();e.stopPropagation();
   const initial=cameraDir(index);
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,initial,
    rig:s.lightRig,orientation:camera.quaternion.clone(),radius:dimensions().r};
   b.setPointerCapture(e.pointerId);
   b.focus({preventScroll:true});
   if(s.lightRig.selected!==index){s.lightRig.selected=index;ui()}
   renderOnly();
  };
  b.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId||drag.rig!==s.lightRig||!current(index)?.on||!(drag.radius>0))return;
   if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<1)return;
   const x=drag.initial.x+(e.clientX-drag.x)/drag.radius;
   const y=drag.initial.y-(e.clientY-drag.y)/drag.radius;
   const length=Math.max(1,Math.hypot(x,y));
   const u=x/length,v=y/length;
   const dir=V(u,v,Math.sign(drag.initial.z||1)*Math.sqrt(Math.max(0,1-u*u-v*v))).applyQuaternion(drag.orientation);
   aim(index,Math.atan2(dir.x,dir.z)*deg,clamp(Math.asin(clamp(dir.y,-1,1))*deg,-89.9,89.9));
  };
  b.onpointerup=b.onlostpointercapture=b.onpointercancel=e=>{
   if(drag?.id!==e.pointerId)return;
   drag=null;
   // Sync preset/editor state after the gesture without remounting sliders each frame.
   ui();
  };
  b.oncontextmenu=e=>e.preventDefault();
  b.onclick=()=>{
   if(!current(index)?.on)return;
   if(s.lightRig.selected!==index){s.lightRig.selected=index;ui();renderOnly()}
  };
  b.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)||!current(index)?.on)return;
   e.preventDefault();const d=current(index),step=e.shiftKey?15:5;
   s.lightRig.selected=index;
   const az=((d.az+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0)+540)%360)-180;
   const el=clamp(d.el+(e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0),-89.9,89.9);
   aim(index,az,el);ui();
  };
  overlay.append(b);
  return b;
 }
 function refresh(){
  const {w,h,x,y,r}=dimensions();
  overlay.hidden=!active()||w<100||h<100;
  if(overlay.hidden)return;
  const placed=[];
  rays.replaceChildren();
  for(let i=0;i<Math.max(buttons.length,s.lightRig.lights.length);i++){
   const b=buttons[i]??(buttons[i]=makeHandle(i)),d=current(i);
   b.hidden=!d?.on;
   if(b.hidden)continue;
   const dir=cameraDir(i),px=x+dir.x*r,py=y-dir.y*r;
   const place=(x,y)=>[clamp(x,24,w-55),clamp(y,25,h-61)];
   let [bx,by]=place(px,py);
   for(let k=0;k<55&&placed.some(([a,b])=>Math.hypot(a-bx,b-by)<43);k++){
    const dist=46+Math.floor(k/12)*27;
    [bx,by]=place(px+Math.cos(k*2.4)*dist,py+Math.sin(k*2.4)*dist);
   }
   placed.push([bx,by]);
   const selected=s.lightRig.selected===i;
   b.style.left=bx+'px';b.style.top=by+'px';b.style.setProperty('--lamp-color',d.color);
   b.title='Aim light '+(i+1)+' · '+d.type;
   b.setAttribute('aria-label',b.title);
   b.setAttribute('aria-pressed',String(selected));
   if(selected){
    const ray=document.createElementNS(svgNS,'path');
    ray.setAttribute('d','M '+bx+' '+by+' L '+px+' '+py+' L '+x+' '+y);
    ray.setAttribute('stroke',d.color);
    ray.setAttribute('stroke-dasharray',dir.z<0?'5 5':'10 5');
    rays.append(ray);
   }
  }
 }
 new MutationObserver(refresh).observe(panel,{attributes:true,attributeFilter:['data-tab'],childList:true});
 refresh();
 return {refresh};
}
