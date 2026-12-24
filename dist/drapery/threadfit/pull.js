// Ray hits are converted to material coordinates, never to a disposable
// display vertex. Captures survive camera changes and drag-preview LOD.
export function installPull({T,s,model,canvas,camera,stage,renderOnly},cloth){
 const ray=new T.Raycaster(),bar=document.createElement('div')
 let enabled=false,drag=null,last=null
 bar.className='pull-strip';bar.hidden=true;stage.append(bar)
 const hint=document.createElement('span')
 hint.setAttribute('role','status');bar.append(hint)
 function button(label,action){
  const b=document.createElement('button')
  b.type='button';b.textContent=label;b.onclick=action;bar.append(b);return b
 }
 const save=button('Keep fold',keep),undo=button('Undo fold',remove)
 button('Done',()=>toggle(false))
 function refresh(){
  const active=cloth.active()
  if(!enabled)return
  if(last&&last.key!==active?.key)last=null
  save.disabled=!last
  undo.disabled=!s.folds.some(q=>q.key===active?.key)
  hint.textContent=drag?'Press E to keep':last?'Pull again or keep':undo.disabled?'Drag fabric':'Fold kept'
 }
 function release(){
  drag=null;cloth.pull(null);canvas.style.cursor=enabled?'grab':''
  refresh();renderOnly()
 }
 function keep(){
  if(!last||last.key!==cloth.active()?.key)return
  const q=last
  s.folds=s.folds.filter(f=>f.key!==q.key||f.i!==q.i).slice(-23)
  s.folds.push({...q});last=null
  if(drag)drag.kept=true
  cloth.pull(null);refresh();renderOnly()
  hint.textContent='Fold kept'
 }
 function remove(){
  const key=cloth.active()?.key
  const i=s.folds.findLastIndex(q=>q.key===key)
  if(i>=0)s.folds.splice(i,1)
  last=null;release()
 }
 function toggle(value){
  enabled=value;bar.hidden=!enabled
  for(const b of stage.ownerDocument.querySelectorAll('[data-cloth-pull]')){
   b.setAttribute('aria-pressed',String(value))
   b.textContent=value?'Finish pulling':'Pull fabric'
  }
  last=null;release()
 }
 function locate(e){
  const scene=cloth.active()
  if(!scene)return
  const rect=canvas.getBoundingClientRect()
  ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera)
  const meshes=model.children.filter(o=>scene.panels.some(p=>p.g===o.geometry))
  const hit=ray.intersectObjects(meshes,false)[0]
  if(!hit)return
  const p=scene.panels.find(p=>p.g===hit.object.geometry),{R,C,cols,rows,start}=p
  const point=hit.object.worldToLocal(hit.point.clone()),a=p.g.attributes.position
  let best=Infinity,idx=0
  for(const i of [hit.face.a,hit.face.b,hit.face.c]){
   const d=point.distanceToSquared(new T.Vector3().fromBufferAttribute(a,i))
   if(d<best){best=d;idx=i}
  }
  const t=(Math.floor(idx/C)/(R-1)-p.from)/(1-p.from)
  const r=Math.min(rows-2,Math.max(2,Math.round(t*rows)))
  const j=Math.max(p.wrapped?0:1,Math.min(p.wrapped?cols:cols-1,Math.round((idx%C)*cols/(C-1))))
  if(t<-.02)return
  const local=new T.Matrix4().copy(model.matrixWorld).invert().multiply(camera.matrixWorld)
  const axis=(x,y,z)=>new T.Vector3(x,y,z).transformDirection(local)
  return {id:e.pointerId,key:scene.key,i:start+r*(cols+1)+j,x:e.clientX,y:e.clientY,
   right:axis(1,0,0),up:axis(0,1,0),toward:axis(0,0,1),
   scale:(camera.top-camera.bottom)/(camera.zoom*rect.height)}
 }
 const listen=(type,fn)=>canvas.addEventListener(type,fn,true)
 listen('pointerdown',e=>{
  if(!enabled||drag||e.button!==0||e.shiftKey)return
  const found=locate(e)
  if(!found)return
  e.stopImmediatePropagation();e.preventDefault();canvas.setPointerCapture(e.pointerId)
  drag=found;last=null;canvas.style.cursor='grabbing';canvas.focus({preventScroll:true});refresh()
 })
 listen('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return
  e.stopImmediatePropagation()
  if(drag.kept||drag.key!==cloth.active()?.key)return
  const dx=(e.clientX-drag.x)*drag.scale,dy=(drag.y-e.clientY)*drag.scale
  const v=drag.right.clone().multiplyScalar(dx).addScaledVector(drag.up,dy)
  v.addScaledVector(drag.toward,Math.min(.11,v.length()*.62)).clampLength(0,.31)
  last={key:drag.key,i:drag.i,x:v.x,y:v.y,z:v.z}
  cloth.pull(last);renderOnly();refresh()
 })
 for(const name of ['pointerup','pointercancel','lostpointercapture'])listen(name,e=>{
  if(drag&&drag.id===e.pointerId){e.stopImmediatePropagation();release()}
 })
 window.addEventListener('keydown',e=>{
  if(!enabled||e.altKey||e.ctrlKey||e.metaKey||e.repeat||document.querySelector('dialog[open]'))return
  if(e.key==='Escape'){toggle(false);return}
  if(e.key.toLowerCase()==='e'&&last&&!e.target.matches?.('input,textarea,select')){e.preventDefault();keep()}
 })
 window.addEventListener('blur',()=>{if(drag)release()})
 window.addEventListener('luma-drapery:deactivate',()=>toggle(false))
 function redrape(){
  const key=cloth.active()?.key
  toggle(false)
  s.folds=s.folds.filter(h=>h.key!==key)
  s.seed+=1.75
 }
 return {toggle,refresh,redrape,get enabled(){return enabled}}
}
