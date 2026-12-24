import {openLab} from './threadfit/lab.js'
import {fabrics} from './threadfit/runtime.js'
import {garmentIcon} from './garment-icons.js';
import {colorControl,createLightingControls} from './studio-light-controls.js';
const icons={
 Bottoms:'M6 3h12l1 18h-5l-2-11-2 11H5L6 3z M6 6h12 M12 6v4',

 Pose:'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4 M3 9l9 2 9-2 M12 11v4l-6 7 M12 15l6 7',
 Garment:'M8 3l-6 4 3 5 3-2v11h9V10l3 2 3-5-6-4c-1 4-7 4-9 0z',
 Shading:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 4v16 M14 5v14 M16 6v12 M18 8v8',
 Lighting:'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M12 1v2 M12 21v2 M1 12h2 M21 12h2 M4 4l2 2 M18 18l2 2 M4 20l2-2 M18 6l2-2',
 Wind:'M2 10h12c5 0 4-7 0-6-1 0-2 1-2 2 M4 14h15c4 0 4-5 1-5 M9 17h6c4 0 3 6-1 5',
 Model:'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
 Camera:'M2 7h5l2-3h6l2 3h5v13H2z M12 10a3 3 0 1 0 .1 0z',
 Joints:'M3 8h18 M7 5v6 M3 16h18 M16 13v6',
 Pan:'M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 4-2 7-6 7h-1c-2 0-4-2-6-5l-4-5c-1-2 1-3 3-1z',
 Fit:'M9 3H3v6 M15 3h6v6 M3 15v6h6 M21 15v6h-6',
 Save:'M3 3h14l4 4v14H3z M7 3v7h9V3 M7 21v-8h10v8',
 Open:'M2 20V5h7l3 3h8v3 M3 20l3-8h16l-3 8z'}
const E=(tag,cls='')=>{const e=document.createElement(tag);if(cls)e.className=cls;return e}
function glyph(name){const ns='http://www.w3.org/2000/svg',v=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');v.setAttribute('viewBox','0 0 24 24');v.setAttribute('aria-hidden','true');v.setAttribute('fill','none');v.setAttribute('stroke','currentColor');v.setAttribute('stroke-width','1.6');p.setAttribute('d',icons[name]);v.append(p);return v}
let fine=false,stream=null,request=0,cameraNote='',lastDomain='',pendingCamera=false
// Navigation is independent of rendering: an inspector edit is not a page transition.
let lastTab=-1,entrance=null;
const scrollPositions=new Map(),lightingEdits=new Map(),studioJumpOpen=new Map();
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
const motionPreferenceChanged=()=>{if(reducedMotion.matches)entrance?.cancel()};
if(reducedMotion.addEventListener)reducedMotion.addEventListener('change',motionPreferenceChanged);
else reducedMotion.addListener?.(motionPreferenceChanged);
function saveScroll(panel){if(lastTab>=0)scrollPositions.set(lastDomain+':'+lastTab,panel.scrollTop)}
function captureEdit(panel){
 const form=panel.querySelector('.studio-library-form form'),input=form?.querySelector('input');
 const choice=panel.querySelector('[data-focus="Lighting:saved-choice"] option:checked');
 return {
  draft:input&&{name:form.getAttribute('aria-label'),value:input.value,start:input.selectionStart,end:input.selectionEnd,direction:input.selectionDirection},
  choice:choice&&{value:choice.value,label:choice.textContent}
 };
}
function restoreEdit(page,{draft,choice}){
 const pick=page.querySelector('[data-focus="Lighting:saved-choice"]');
 if(pick&&choice){
  const options=Array.from(pick.options);
  const match=options.find(o=>o.value===choice.value&&o.textContent===choice.label)||options.find(o=>o.textContent===choice.label);
  if(match)pick.value=match.value;
 }
 if(!draft)return;
 // The page is detached here. Reopen the matching editor without stealing focus.
 const buttons=page.querySelector('[aria-label="Save lighting"]')?.children;
 const trigger=draft.name==='Save setup'?'Save setup':'Save selected light';
 Array.from(buttons||[]).find(b=>b.textContent===trigger)?.click();
 const input=page.querySelector('.studio-library-form input');
 if(input){input.value=draft.value;input.setSelectionRange(draft.start,draft.end,draft.direction)}
}
function revealStudioJump(panel,bar,target,align=false){
 const rect=target.getBoundingClientRect(),top=bar.getBoundingClientRect().bottom+10,bottom=panel.getBoundingClientRect().bottom-6;
 const delta=align||rect.top<top?rect.top-top:rect.bottom>bottom?rect.bottom-bottom:0;
 if(delta)panel.scrollTo({top:panel.scrollTop+delta,behavior:'instant'});
}
function studioJump(panel,bar,open,destinations){
 const details=E('details','studio-jump'),summary=E('summary'),links=E('div','studio-jump-links');
 details.open=open;
 summary.textContent='Jump to Studio controls';summary.dataset.focus='Studio jump:summary';
 for(const [label,target] of destinations){
  target.tabIndex=-1;target.dataset.focus='Studio jump:destination:'+label;target.classList.add('studio-jump-target');
  const button=E('button');button.type='button';button.textContent=label;button.dataset.focus='Studio jump:button:'+label;
  button.onclick=()=>{
   details.open=false;
   revealStudioJump(panel,bar,target,true);
   target.focus({preventScroll:true});
  };
  links.append(button);
 }
 details.append(summary,links);
 details.onkeydown=e=>{
  if(e.key!=='Escape'||e.defaultPrevented||!details.open)return;
  e.preventDefault();
  details.open=false;summary.focus({preventScroll:true});revealStudioJump(panel,bar,summary);
 };
 return details;
}
function stopCam(){request++;pendingCamera=false;stream?.getTracks().forEach(t=>t.stop());stream=null;document.querySelector('#local-camera')?.remove()}
window.addEventListener('pagehide',stopCam)
export function suspendCameraPreview(){
 const active=!!stream||pendingCamera;
 stopCam();cameraNote='';
 return active;
}
const statusEl=document.querySelector('#status');let statusTimer
if(statusEl)new MutationObserver(()=>{clearTimeout(statusTimer);statusEl.classList.toggle('notice',!!statusEl.textContent);statusTimer=setTimeout(()=>statusEl.classList.remove('notice'),2200)}).observe(statusEl,{childList:true,characterData:true,subtree:true})
export function syncControls(s){
 const panel=document.getElementById('panel');panel?.querySelectorAll('input[type=range]').forEach(e=>e.refreshDraperyValue?.());
 const name=s.domain==='Bottoms'?s.legPose:s.domain==='Hands'?s.handPoses[s.handSide]:s.pose;
 panel?.querySelectorAll('[data-pose]').forEach(e=>e.setAttribute('aria-pressed',e.dataset.pose===name));
}
export function createUI(ctx){
 const {s,ui,update,renderOnly=update,presets,actions={}}=ctx, panel=document.getElementById('panel'),views=document.getElementById('views'),tools=document.getElementById('tools');const domain=s.domain||'Tops',hands=domain==='Hands',bottom=domain==='Bottoms',tr=n=>n
 const shirt=domain==='Tops'&&(!s.garment||s.garment==='Shirt');
 if(hands)fine=!!s.joints
 saveScroll(panel);
 const active=document.activeElement,focus=active?.dataset.focus,oldSection=active?.closest('section')?.dataset.name;
 const inPanel=panel.contains(active),form=active?.closest('.studio-library-form form'),formIndex=form?Array.from(form.elements).indexOf(active):-1;
 const openGuides=lastDomain===domain?Array.from(panel.querySelectorAll('details.guide[open]'),el=>el.closest('section').dataset.name):[];
 if(lastDomain){
  lightingEdits.set(lastDomain,captureEdit(panel));
  studioJumpOpen.set(lastDomain,panel.querySelector('.studio-jump')?.open||false);
 }
 if(!hands&&(stream||cameraNote)){stopCam();cameraNote=''}
 tools.replaceChildren();views.replaceChildren();tools.classList.toggle('hand-tools',hands);
 const bar=panel.querySelector('.inspector')||E('div','inspector');
 const switcher=bar.querySelector('.workspace')||E('div','workspace');
 switcher.setAttribute('role','group');switcher.setAttribute('aria-label','Reference type');
 for(const [i,name] of ['Tops','Bottoms','Hands'].entries()){
  const b=switcher.children[i]||btn(switcher,name,null,null,{Tops:'Garment',Bottoms:'Bottoms',Hands:'Pan'}[name]);
  b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',domain===name);
  b.onclick=()=>{if(name!==domain){stopCam();cameraNote='';actions.selectWorkspace(name);panel.dataset.tab=name==='Hands'?0:1;ui();update()}};
 }
 const jumpbar=bar.querySelector('.work-tabs')||E('nav','work-tabs');
 jumpbar.setAttribute('role','tablist');jumpbar.setAttribute('aria-label','Workspace settings');
 if(!bar.isConnected){bar.append(switcher,jumpbar);panel.append(bar)}
 const groups=hands?[['Pose'],['Model','Camera'],['Shading','Lighting']]:[['Pose'],['Garment','Wind'],['Shading','Lighting']];
 const names=['Pose',hands?'Model':'Garment','Studio'],contents=groups.map(()=>document.createDocumentFragment());
 const pages=names.map((n,i)=>{
  const id='drapery-page-'+i,page=document.getElementById(id)||E('div','inspector-page');
  page.id=id;page.setAttribute('role','tabpanel');page.setAttribute('aria-labelledby','drapery-tab-'+i);
  if(!page.isConnected){page.hidden=true;panel.append(page)}
  const button=jumpbar.children[i]||E('button');
  button.type='button';button.id='drapery-tab-'+i;button.dataset.focus='tab:'+i;
  button.setAttribute('role','tab');button.setAttribute('aria-controls',page.id);
  if(button.getAttribute('aria-label')!==n){
   button.setAttribute('aria-label',n);button.replaceChildren(glyph(['Pose',hands?'Model':'Garment','Lighting'][i]),tr(n));
  }
  if(!button.isConnected)jumpbar.append(button);
  button.onclick=()=>selectTab(i);
  return page;
 });
 jumpbar.onkeydown=e=>{
  if(!e.target.matches('[role=tab]')||e.altKey||e.ctrlKey||e.metaKey)return;
  const i=Array.from(jumpbar.children).indexOf(e.target);
  const next={ArrowLeft:(i+2)%3,ArrowRight:(i+1)%3,Home:0,End:2}[e.key];
  if(next===undefined)return;
  e.preventDefault();jumpbar.children[next].focus({preventScroll:true});selectTab(next);
 };
 function selectTab(i,redraw=false){
  const changed=lastTab!==i||lastDomain!==domain;
  if(!redraw&&!changed)return;
  if(!redraw){
   saveScroll(panel);
   if(pages[lastTab]?.contains(document.activeElement))jumpbar.children[i].focus({preventScroll:true});
  }
  const animate=changed&&lastTab>=0;
  panel.dataset.tab=i;
  pages.forEach((page,j)=>{
   const chosen=i===j,button=jumpbar.children[j];
   page.hidden=!chosen;
   // The stage overlay also reads the visibility of the Lighting section itself.
   for(const section of page.children)section.hidden=!chosen;
   button.tabIndex=chosen?0:-1;button.setAttribute('aria-selected',chosen);
  });
  jumpbar.style.setProperty('--tab-index',i);
  const scroll=scrollPositions.get(domain+':'+i)||0;
  if(panel.scrollTop!==scroll)panel.scrollTop=scroll;
  lastDomain=domain;lastTab=i;
  if(animate){
   entrance?.cancel();
   if(!reducedMotion.matches)entrance=pages[i].animate?.(
    [{opacity:.88,transform:'translateY(3px)'},{opacity:1,transform:'none'}],
    {id:'drapery-section-enter',duration:150,easing:'cubic-bezier(.2,.7,.25,1)'});
  }
 }
 let box=null
 function refresh(f){return ()=>{f();ui();update()}}
 function btn(el,n,f,selected,icon=null,onlyIcon=false){let b=E('button');b.type='button';b.dataset.focus=(el.closest('section')?.dataset.name||el.id||'')+':'+n;b.title=tr(n);if(icon)b.append(glyph(icon));if(!onlyIcon)b.append(tr(n));else b.setAttribute('aria-label',tr(n));if(selected!==null&&selected!==undefined)b.setAttribute('aria-pressed',!!selected);b.onclick=f;el.append(b);return b}
 function section(n,aside){box=E('section');box.dataset.name=n;let h=E('h2');h.append(glyph(n),tr(n));if(aside){let a=E('small');a.textContent=tr(aside);h.append(a)}box.append(h);contents[groups.findIndex(group=>group.includes(n))].append(box)
 }
 function row(names,active,set,kind='seg'){let el=E('div',kind);box.append(el);names.forEach((n,i)=>btn(el,n,refresh(()=>set(i,n)),typeof active==='function'?active(i,n):i===active));return el}
 function grouped(names,active,set,cols=3,pose=false){for(let i=0;i<names.length;i+=cols){
 let r=row(names.slice(i,i+cols),(j,n)=>n===active,(_,n)=>set(n),'grid');if(pose)[...r.children].forEach((b,j)=>b.dataset.pose=names[i+j]);
 }}
 function title(t,spaced=false){let p=E('span','field-title'+(spaced?' spaced':''));p.textContent=tr(t);box.append(p)}
 function guide(t){const help=E('details','guide'),head=E('summary'),p=E('p');head.textContent='How to pose';head.dataset.focus=box.dataset.name+':guide';help.open=openGuides.includes(box.dataset.name);p.textContent=tr(t);help.append(head,p);box.append(help)}
 function range(n,obj,key,min=0,max=100,ends=[],onInput,wide=false,render=update){let lab=E('label','range'+(ends.length?' paired':'')+(wide?' wide-label':'')),cap=E('span');cap.textContent=tr(n);lab.append(cap);const hint=v=>{let t=E('small');t.textContent=tr(v);lab.append(t)};if(ends[0])hint(ends[0]);let input=E('input');input.type='range';input.min=min;input.max=max;input.step=1;input.value=obj[key]??min;input.setAttribute('aria-label',tr(n));input.dataset.focus=box.dataset.name+':range:'+n;let pct=()=>{input.style.setProperty('--fill',(100*(input.value-min)/(max-min))+'%');if(ends.length)cap.dataset.amount=input.value};pct();input.refreshDraperyValue=()=>{input.value=obj[key]??min;pct()};lab.append(input);if(ends[1])hint(ends[1]);box.append(lab);if(shirt&&onInput===poseClear)input.dataset.poseDirect='';input.oninput=()=>{const value=+input.value;if(input.hasAttribute('data-pose-direct'))actions.interruptPose?.();obj[key]=value;input.value=value;pct();onInput?.();render()};return input}
 function wideButton(n,f,active){const b=btn(box,n,f,active);b.classList.add('wide');return b}
 function applyPreset(n){if(hands||bottom){actions.setStudyPose(s,n);return}if(actions.setTopPose){actions.setTopPose(n);return}s.pose=n;s.topPoseFrame=n;s.arms=structuredClone(presets[n]);s.pronation=[0,0];s.twist=n==='Twist'?38:0;s.lean=0}
 const poseClear=()=>{if(bottom)s.legPose='';else s.pose='';syncControls(s)}
 const boxInPose=()=>panel.querySelector('[data-name="Pose"]')
 if(hands){
 section('Camera','Preview only · no pose tracking');
 let cameraButton=btn(box,stream?'Stop camera':pendingCamera?'Opening camera…':'Start camera',async()=>{
  if(stream){stopCam();cameraNote='';ui();return}if(pendingCamera)return;
  const id=++request;pendingCamera=true;cameraNote='';ui();
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera requires a secure browser context');
   const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640}},audio:false});
   if(id!==request||s.domain!=='Hands'){next.getTracks().forEach(t=>t.stop());return}
   pendingCamera=false;stream=next;const video=E('video');video.id='local-camera';video.playsInline=true;video.muted=true;video.autoplay=true;video.srcObject=stream;
   video.setAttribute('aria-label',tr('Preview only · no pose tracking'));document.getElementById('stage').append(video);
   for(const track of next.getVideoTracks())track.addEventListener('ended',()=>{if(stream===next){stopCam();cameraNote='This browser could not open the camera. Check site permission, or use the manual hand poses.';ui()}});
   ui();
  }catch{if(id===request){pendingCamera=false;cameraNote='This browser could not open the camera. Check site permission, or use the manual hand poses.';ui()}}
 },!!stream);cameraButton.dataset.focus='Camera:preview';cameraButton.classList.add('wide','camera-primary');if(!stream)cameraButton.setAttribute('aria-description',tr('Preview only · no pose tracking'));cameraButton.disabled=pendingCamera;if(cameraNote)guide(cameraNote);
 section('Model');row(['One hand','Both hands'],(s.handCount??2)-1,i=>s.handCount=i+1);title('Style',true);row(['Realistic','BJD','Planar'],['Realistic','BJD','Planar'].indexOf(s.handStyle??'Realistic'),(_,n)=>s.handStyle=n);range('Boniness',s,'boniness')
 section('Pose');row(['Left','Right'],s.handSide??1,i=>s.handSide=i,'underline');grouped(['Relaxed','Open','Flat','Fist','Point','Victory','OK','Like','Rock','Gun','Call me','Pinch','Claw','Cup grip','Pen grip','Blade'],s.handPoses?.[s.handSide??1],applyPreset,4,true);let fold=btn(box,'Fine-tune joints',()=>{s.joints=!fine;ui();update()},null);fold.className='fine';fold.setAttribute('aria-expanded',fine);if(fine){['Thumb','Index','Middle','Ring','Pinky'].forEach((n,i)=>range(n,s.fingers[s.handSide],i,0,100,[],()=>{s.handPoses[s.handSide]='';boxInPose().querySelectorAll('.grid button').forEach(b=>b.setAttribute('aria-pressed','false'))}));range('Spread',s,'spread')}
 }else{
 section('Pose');grouped(bottom?['Stand','Side sit','Knees together','Squat','W-sit','Seiza']:Object.keys(presets),bottom?s.legPose:s.pose,applyPreset,2,true)
 if(!s.joints){const edit=btn(box,'Edit joints',refresh(()=>s.joints=true),null,'Joints');edit.className='pose-enable'}
 if(s.joints){guide(bottom?'Drag the knee to move the thigh, the ankle to move the shin, or the toes to tilt the foot. Select the ankle and drag the red arc to bend the knee or the green arc to swing the leg sideways. The seat stays at the same height.':'Drag a dot to pose, along an arc to turn one way, or along a ring to twist; they end where the joint does. The wrist moves the forearm, the elbow moves the upper arm. Dashed means behind the body')
 if(bottom){row(['Torso','R leg','L leg'],s.legSide+1,i=>s.legSide=i-1,'underline');if(s.legSide>=0){let legJoint=s.legPart??1;row(['Hip','Knee','Ankle'],legJoint,i=>s.legPart=i);if(legJoint===2){s.ankles??=[0,0];range('Flex',s.ankles,s.legSide,-45,45,[],poseClear)}else{range(legJoint===1?'Bend':'Raise front',s.legs[s.legSide],legJoint,legJoint===1?0:-45,legJoint===1?145:110,[],poseClear);if(legJoint===0)range('Swing',s.legSwing,s.legSide,-40,40,[],poseClear)}}else{range('Twist',s,'twist',-80,80,[],poseClear);range('Lean',s,'lean',-35,35,[],poseClear)}}
 else{row(['Torso','R arm','L arm'],s.side+1,i=>s.side=i-1,'underline');if(s.side<0){range('Twist',s,'twist',-80,80,[],poseClear);range('Lean',s,'lean',-35,35,[],poseClear)}else{row(['Shoulder','Elbow'],s.jointPart??0,i=>s.jointPart=i);let a=s.arms[s.side];if(!s.jointPart){range('Raise front',a,1,-60,90,[],poseClear,true);range('Raise side',a,0,0,170,[],poseClear,true);range('Inward turn',a,3,-110,110,[],poseClear,true)}else{range('Bend',a,2,0,145,[],poseClear,true);range('Pronation',s.pronation,s.side,-90,90,[],poseClear,true)}
  if(domain==='Tops'&&(s.side===0||s.side===1)&&typeof actions.mirrorTopArm==='function')
   wideButton(s.side===0?'Mirror right arm to left':'Mirror left arm to right',()=>actions.mirrorTopArm())
 }}}
 section('Garment');let clothes=bottom?['Pleated skirt','Long skirt','Trousers','Shorts']:['Shirt','Coat','Down jacket','T-shirt','Sweater','Hoodie','Cardigan'];const cards=row(clothes,clothes.indexOf((bottom?s.bottom:s.garment)??clothes[0]),(_,n)=>actions.selectGarment(n),'wardrobe')
 Array.from(cards.children).forEach((b,i)=>{b.setAttribute('aria-label',tr(clothes[i]));b.prepend(garmentIcon(bottom,i))})
 if(!bottom){if(['Shirt','Coat','Down jacket'].includes(s.garment??'Shirt')){title('Cut',true);const cut=row(['Men’s','Women’s'],s.cut??1,i=>s.cut=i);if(shirt){const note=tr('Changes shirt tailoring, not the form.');cut.title=note;cut.setAttribute('role','group');cut.setAttribute('aria-label',tr('Cut'));cut.setAttribute('aria-description',note)}}
 title('Fit',true);row(ctx.fitChoiceNames?.(s)??['Slim','Regular','Loose'],s.fit,i=>s.fit=i)
 if(shirt){const message=ctx.fitChoiceNotice?.(s);if(message){const hint=E('p','field-note');hint.dataset.fitStatus='';hint.textContent=message;box.append(hint);}}
 if(s.garment==='Coat'){const belt=btn(box,'Belt',refresh(()=>s.belt=!s.belt),s.belt);belt.className='toggle belt'}
 if(s.garment==='Down jacket')range('Down fill',s,'loft',0,100,['Light','Plush'])
 if(shirt){title('Sleeves');row(['Long','Short'],s.sleeve,i=>s.sleeve=i);title('Unbutton (collar to hem)');row(['1','2','3','4','5','6','7'],i=>i<(s.open??2),i=>s.open=i+1===s.open?i:i+1,'grid')}}
 const simulation=E('div','tf-physics')
 const heading=E('div','fabric-label');heading.textContent='Cloth motion';simulation.append(heading)
 const toggle=E('button','toggle');toggle.type='button';toggle.textContent='ThreadFit'
 toggle.setAttribute('aria-pressed',!!s.threadMode)
 toggle.onclick=refresh(()=>{ctx.pull.toggle(false);s.threadMode=!s.threadMode})
 simulation.append(toggle);box.append(simulation)
 if(s.threadMode){
  if(ctx.panels.ready&&!reducedMotion.matches){
   const grab=wideButton(ctx.pull.enabled?'Finish pulling':'Pull fabric',()=>ctx.pull.toggle(!ctx.pull.enabled),ctx.pull.enabled)
   grab.dataset.clothPull=''
  }
  const fabric=E('select','tf-material');fabric.setAttribute('aria-label','Material')
  for(const name of Object.keys(fabrics))fabric.add(new Option(name[0].toUpperCase()+name.slice(1),name))
  fabric.value=s.threadMaterial;fabric.onchange=()=>{s.threadMaterial=fabric.value;update()}
  box.append(fabric)
  if(reducedMotion.matches||!ctx.panels.ready){
   const msg=E('small');msg.textContent=reducedMotion.matches?'Paused for reduced motion':ctx.panels.failed?'ThreadFit unavailable. Standard drape is active.':'Loading ThreadFit…';box.append(msg)
  }else{
   range('Gravity',s,'threadGravity',0,200,['Zero','2×'],null,false,renderOnly)
   range('Damping',s,'threadDamping',0,100,['Loose','Still'],null,false,renderOnly)
   wideButton('Gust of wind',ctx.pull.gust)
  }
  if(ctx.panels.ready&&!reducedMotion.matches&&!bottom){
   range('Wind',s,'threadWind',0,100,['Calm','Strong'])
   row(['Front','Left','Back','Right'],['Front','Left','Back','Right'].indexOf(s.threadFrom),(_,n)=>s.threadFrom=n)
   wideButton(s.threadFreeze?'Resume wind':'Freeze wind',refresh(()=>s.threadFreeze=!s.threadFreeze),s.threadFreeze)
  }
 }
 wideButton('Fabric cutting study',()=>openLab(s.threadMaterial))
 const divider=E('div','fabric-label');divider.textContent=tr('Fabric');box.append(divider)
 const fabric=colorControl(box,'Fabric color',s.fabricColor,'#dcd2c4',value=>{s.fabricColor=value;resetFabric.disabled=false;renderOnly();});
 const resetFabric=btn(box,'Restore default fabric color',()=>{s.fabricColor=null;fabric.paint(null);resetFabric.disabled=true;renderOnly();});
 resetFabric.className='studio-fabric-reset';
 resetFabric.disabled=!s.fabricColor;
 range('Stiffness',s,'stiff',0,100,['Soft','Crisp']);range('Creases',s,'crease',0,100,['Round','Sharp']);wideButton('Redrape',refresh(ctx.pull.redrape))
 if(shirt){
  const body=E('div','body-controls'),header=E('div','body-controls-header'),label=E('span','field-title'),options=E('div','seg');
  body.dataset.name='Body';options.setAttribute('role','group');options.setAttribute('aria-label',tr('Body'));
  label.textContent=tr('Body');header.append(label);
  const toggle=btn(header,'Show form',refresh(()=>s.showForm=!s.showForm),!!s.showForm);
  toggle.className='form-toggle';toggle.dataset.focus='Garment:form-visibility';toggle.setAttribute('aria-controls','stage');
  btn(options,'Straight',refresh(()=>s.bodyShape='Straight'),s.bodyShape!=='Fuller');
  btn(options,'Fuller bust',refresh(()=>s.bodyShape='Fuller'),s.bodyShape==='Fuller');
  body.append(header,options);
  if(s.showForm){const hint=E('p','form-hint');hint.id='form-visibility-hint';hint.textContent=tr('Turn off Show form to see the shirt.');toggle.setAttribute('aria-describedby',hint.id);body.append(hint)}
  box.append(body);
 }
 if(bottom){section('Wind');range('Speed',s,'wind',0,100,['Calm','Strong']);title('From');row(['Front','Left','Back','Right'],['Front','Left','Back','Right'].indexOf(s.windFrom||'Front'),(_,n)=>s.windFrom=n);let sw=btn(box,'Freeze',refresh(()=>s.windFreeze=!s.windFreeze),s.windFreeze??false);sw.className='toggle'}
 }
 section('Shading');const shadeOrder=[2,0,1];row(['Line art','Shaded','Shadow regions'],shadeOrder.indexOf(s.shade),i=>s.shade=shadeOrder[i],'grid')
 if(s.shade===2){title('Tones',true);row(['2 tones','3 tones'],(s.tones??3)-2,i=>s.tones=i+2);range('Line width',s,'line',0,100)}
 if(s.shade===1||s.shade===2)range(s.shade===2?'Line threshold':'Shadow threshold',s,s.shade===2?'lineThreshold':'threshold',0,100,s.shade===2?['More','Fewer']:['Less','More'])
 section('Lighting');
 const {environment,savedLighting}=createLightingControls({s,box,btn,ui,renderOnly,lightViewNormal:ctx.lightViewNormal,
  range:(label,obj,key,min,max,ends)=>range(label,obj,key,min,max,ends,null,false,renderOnly)});
 contents[2].prepend(studioJump(panel,bar,studioJumpOpen.get(domain)||false,[['Environment',environment],['Saved lighting',savedLighting]]));
 if(ctx.reset)wideButton('Reset workspace',ctx.reset)
 const divide=()=>views.append(E('i'))
 if(!hands){btn(views,'Joints',refresh(()=>{s.joints=!s.joints;panel.dataset.tab=0}),s.joints,'Joints');divide();}
 btn(tools,'Pan',refresh(()=>s.panTool=!s.panTool),!!s.panTool,'Pan',true);
 if(!hands){btn(tools,'Save pose locally',ctx.savePose,null,'Save',true);btn(tools,'Restore saved pose',ctx.restorePose,null,'Open',true);}
 btn(tools,'Fit view',()=>{ctx.fitView();},null,'Fit',true).classList.add('phone-fit');
 ;(hands?['Palm','Back','Thumb','Pinky']:['Front','3/4','Back','Left','Right']).forEach(n=>{
  const view=btn(views,n,()=>ctx.setView(n),null);
  if(n==='3/4'){view.className='three-quarter';view.title=tr('Three-quarter view');view.setAttribute('aria-label',tr('Three-quarter view'))}
 });divide();btn(views,'Save PNG',ctx.savePNG,null,'Camera',true)
 const edit=lightingEdits.get(domain);
 if(edit)restoreEdit(contents[2],edit);
 pages.forEach((page,i)=>page.replaceChildren(contents[i]));
 const targetTab=Number(panel.dataset.tab||0);
 selectTab(Number.isInteger(targetTab)&&pages[targetTab]?targetTab:0,true);
 if(active&&!active.isConnected){
  const visible=el=>el&&!el.closest('[hidden],.studio-jump:not([open]) .studio-jump-links')&&!el.disabled;
  let target=formIndex>=0?panel.querySelector('.studio-library-form form')?.elements[formIndex]:null;
  if(!visible(target)&&focus)target=Array.from(document.querySelectorAll('[data-focus]')).find(el=>
   el.dataset.focus===focus&&el.closest('section')?.dataset.name===oldSection&&visible(el));
  let reveal=false;
  if(!visible(target)&&active.classList.contains('pose-enable')){
   target=pages[0].querySelector('.underline button[aria-pressed=true]');reveal=visible(target);
  }
  if(!visible(target)&&inPanel)target=jumpbar.children[lastTab];
  if(visible(target)){
   target.focus({preventScroll:true});
   if(target.matches('.studio-jump-target,.studio-jump summary,.studio-jump-links button'))revealStudioJump(panel,bar,target);
   if(reveal){
    const rect=target.getBoundingClientRect(),top=bar.getBoundingClientRect().bottom+4,bottom=panel.getBoundingClientRect().bottom-4;
    if(rect.top<top)panel.scrollTop+=rect.top-top;
    else if(rect.bottom>bottom)panel.scrollTop+=rect.bottom-bottom;
   }
  }
 }
}
