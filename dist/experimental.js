import {studioReflection} from './reflection.js?v=54-cloth-actual'
// Experimental drawing workspace. All additions belong to the lab group.
// Camera and display overrides last only for the duration of a render.
import {catalog} from './object-list.js?v=54'
import * as T from './three.js'
const V=(...v)=>new T.Vector3(...v), Y=V(0,1,0)
const rad=Math.PI/180, clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const defaults=()=>({lines:12,grid:false,horizon:false,perspective:false,ink:70,spacing:20,rotation:0,fit:true})
// Project homogeneous world directions. Parallel directions stay finite even
// when the vanishing point is at infinity or outside the current crop.
export function guideLines(camera,w,h,rotation,count=12){
 const vp=angle=>{
  const v=new T.Vector4(Math.sin(angle),0,Math.cos(angle),0)
   .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
  return [(v.x+v.w)*w/2,(v.w-v.y)*h/2,v.w]
 }
 const dirs=[vp(rotation*rad),vp(rotation*rad+Math.PI/2)]
 const [x,y,z]=dirs[0],[u,v,t]=dirs[1]
 const a=y*t-z*v,b=z*u-x*t,d=x*v-y*u
 const lines=[]
 function clip(A,B,C,kind,row=false){
  const pts=[]
  function push(x,y){if(x>=0&&x<=w&&y>=0&&y<=h&&Number.isFinite(x+y))pts.push([x,y])}
  if(Math.abs(B)>1e-8){push(0,-C/B);push(w,-(C+A*w)/B)}
  if(Math.abs(A)>1e-8){push(-C/A,0);push(-(C+B*h)/A,h)}
  if(pts.length>1){
   const p=pts[0],q=pts.find(r=>Math.hypot(r[0]-p[0],r[1]-p[1])>1)
   if(q)lines.push({kind,p,q,row})
  }
 }
 if(camera.isPerspectiveCamera)clip(a,b,d,'horizon')
 // Full drawing guides are infinite lines. Only the viewport clips them.
 // Use the more frontal direction for the fan, the other for transversals.
 const depth=Math.abs(z)>=Math.abs(t)?0:1
 function through(kind,px,py,row){
  const [X,Y,Z]=dirs[kind]
  clip(Y-Z*py,Z*px-X,X*py-Y*px,kind,row)
 }
 for(const i of [depth,1-depth]){
  const [X,Y,Z]=dirs[i],row=i!==depth
  const dx=X-w*.5*Z,dy=Y-h*.5*Z
  const inside=Math.abs(dx)<Math.abs(Z)*w*.5&&Math.abs(dy)<Math.abs(Z)*h*.5
  if(inside&&!row){
   // A pencil through a visible VP covers the whole sheet, including both sides.
   for(let j=0;j<count;j++){
    const angle=(j+.5)*Math.PI/count
    through(i,X/Z+w*Math.cos(angle),Y/Z+h*Math.sin(angle),false)
   }
   continue
  }
  const wide=Math.abs(dx)*h>Math.abs(dy)*w
  const edge=wide?(dx*Z>0?0:w):(dy*Z>0?0:h)
  const draw=f=>through(i,wide?edge:f*w,wide?f*h:edge,row)
  // On a vertical measuring edge, equal steps into depth project to
  // y = horizon + (start - horizon) / (1 + step * n).
  if(row&&camera.isPerspectiveCamera&&wide&&Math.abs(b)>1e-8){
   const eye=-(a*edge+d)/(b*h)
   const split=eye<=0?0:eye>=1?count:clamp(Math.round(count*eye),1,count-1)
   for(const [side,n] of [[0,split],[1,count-split]]){
    const start=side?1-.3/count:.3/count
    const end=clamp(eye,.3/count,1-.3/count)
    const reach=Math.abs(start-eye),stop=Math.abs(end-eye)
    const stride=Math.min(5/Math.max(n-1,1),stop?Math.max(0,reach/stop-1)/Math.max(n-1,1):Infinity)
    for(let j=0;j<n;j++)draw(eye+(start-eye)/(1+stride*j))
   }
  }else for(let j=0;j<count;j++)draw((j+.5)/count)
 }
 return lines
}
function backdrop(){
 const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d')
 const texture=new T.CanvasTexture(sheet)
 texture.generateMipmaps=false;texture.minFilter=T.LinearFilter
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:true,depthFunc:T.LessEqualDepth,
  uniforms:{ink:{value:texture}},
  vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,1.,1.);}',
  fragmentShader:'varying vec2 coord;uniform sampler2D ink;void main(){gl_FragColor=texture2D(ink,coord);}'
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material)
 mesh.frustumCulled=false;mesh.renderOrder=-10
 function update(c,w,h,px,state){
  mesh.visible=!!(state.horizon||state.perspective )
  if(!mesh.visible)return
  if(sheet.width!==Math.round(w*px)||sheet.height!==Math.round(h*px)){
   sheet.width=Math.round(w*px);sheet.height=Math.round(h*px)
  }
  ctx.setTransform(px,0,0,px,0,0);ctx.clearRect(0,0,w,h)
  ctx.save()
  for(const {kind,p,q,row} of guideLines(c,w,h,state.rotation,state.lines)){
   const horizon=kind==='horizon'
   if(!(horizon?state.horizon:state.perspective))continue
   ctx.globalAlpha=state.ink/100*(horizon?1:.72)
   ctx.strokeStyle=horizon?'#ffe2a6':row?'#ffc3aa':'#adf5ef'
   ctx.lineWidth=horizon?1.6:1.15;ctx.setLineDash(horizon?[8,5]:[])
   ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.stroke()
  }
  ctx.restore()
  texture.needsUpdate=true
 }
 return {mesh,update}
}
export function objectGeometry(bytes,[,offset,n,count,paint]){
 const g=new T.BufferGeometry()
 const data=new T.InterleavedBuffer(new Float32Array(bytes,offset,n*6),6)
 g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
 g.setAttribute('normal',new T.InterleavedBufferAttribute(data,3,3))
 g.setIndex(new T.BufferAttribute(new Uint16Array(bytes,offset+n*24,count),1))
 if(paint){
  g.userData.paint=paint
  g.setAttribute('trim',new T.BufferAttribute(new Uint8Array(bytes,offset+n*24+Math.ceil(count/2)*4,n*4),4,true))
 }
 g.computeBoundingBox()
 return g
}
const finishes=[
 ['Chalk','#ede6db',0,80],['Oak','#ce9861',0,54],['Walnut','#80503b',0,43],
 ['Terracotta','#c4785d',0,74],['Sage','#849884',0,66],['Slate','#506479',0,57],
 ['Brass','#dfb56a',91,27],['Steel','#c9d1da',96,24]
]
function makeSurface(surface,car){

 const m=new T.MeshStandardMaterial()
 // Local coordinates keep the grain attached when a prop is moved or turned.
 const grain={value:0}
 m.onBeforeCompile=shader=>{
  studioReflection(shader)
  if(car){
   shader.vertexShader='attribute vec4 trim; varying vec4 carTrim;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n carTrim=trim;')
   shader.fragmentShader='varying vec4 carTrim;\n'+shader.fragmentShader
    .replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb=mix(carTrim.rgb,diffuseColor.rgb,carTrim.a);')
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor*=carTrim.a;')
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.52,roughnessFactor,carTrim.a);')
  }
  shader.uniforms.grainStrength=grain
  shader.vertexShader='varying vec3 grainPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n grainPos=position;')
  shader.fragmentShader='varying vec3 grainPos; uniform float grainStrength;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 woodP=grainPos*vec3(11.,97.,85.);
   float woodRing=length(woodP.yz+vec2(31.,17.))+.52*sin(woodP.x+woodP.z*.16)+.24*sin(woodP.x*2.3);
   float woodWave=sin(woodRing*3.)*.13+sin(woodRing*6.1)*.052;
   diffuseColor.rgb*=1.+grainStrength*woodWave*(1.-smoothstep(.3,1.25,fwidth(woodRing)));
  `)
 }
 m.customProgramCacheKey=()=>car?"car54":"prop54"
 m.userData.apply=()=>{
  m.color.set(surface.color)
  m.metalness=surface.metal/100;m.roughness=surface.rough/100
  m.envMapIntensity=1.05
  grain.value=surface.wood?1:0
 }
 m.userData.apply()
 return m
}

// Measure in world coordinates after auto-framing. The reference figure
// occupies one scene unit, with no inherent conversion to physical length.
function ruler(api,root,objects){
 const canvas=api.canvas,ray=new T.Raycaster()
 let enabled=false,unit='%',scale=170,groundOnly=false,view=null,down=null,anchors=[]
 let report,undo,clear,hint
 const sheet=backdrop(),overlay=sheet.mesh
 overlay.material.depthTest=false;overlay.renderOrder=10000;overlay.visible=false
 root.add(overlay)
 const texture=overlay.material.uniforms.ink.value,paper=texture.image,ctx=paper.getContext('2d')
 const active=()=>enabled&&!!view&&document.body.classList.contains('lab-open')
 function format(d){
  const value=d*(unit==='%'?100:unit==='cm'?scale:scale/2.54)
  return value.toFixed(value<10?2:1)+(unit==='%'?'%':' '+unit)
 }
 function refresh(points=anchors.map(a=>a.node?a.node.localToWorld(a.local.clone()):a.local)){
  if(!report)return
  report.textContent=points.length===2?format(points[0].distanceTo(points[1])):points.length?'Select second point':'Select first point'
  undo.disabled=clear.disabled=!points.length
  hint.textContent=points.length===2?'Tap to start again. Drag to orbit.':groundOnly?'Tap the floor plane, even through objects.':'Tap a surface or the floor. Drag to orbit.'
 }
 function reset(){anchors=[];down=null;overlay.visible=false;refresh();api.dirty()}
 function pick(e){
  const {camera,w,h,dx,dy,model,floor}=view
  const rect=canvas.getBoundingClientRect()
  let x=e.clientX-rect.left,y=e.clientY-rect.top
  if(dx&&x>=w)x-=dx
  if(dy&&y>=h)y-=dy
  if(x<0||x>w||y<0||y>h)return
  ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera)
  const nodes=objects.map(o=>o.node)
  if(model)nodes.push(model)
  const hit=groundOnly?null:ray.intersectObjects(nodes,true).find(h=>{
   if(!h.object.isMesh)return false
   for(let n=h.object;n&&n!==root;n=n.parent)if(!n.visible)return false
   return true
  })
  if(hit)return {node:hit.object,local:hit.object.worldToLocal(hit.point.clone())}
  const point=ray.ray.intersectPlane(new T.Plane(Y,-floor.position.y),V())
  if(point&&point.distanceTo(ray.ray.origin)<camera.far)return {local:point}
 }
 canvas.addEventListener('pointerdown',e=>{
  down=active()&&e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
 },true)
 canvas.addEventListener('pointermove',e=>{
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)down=null
 },true)
 canvas.addEventListener('pointercancel',()=>{down=null},true)
 canvas.addEventListener('pointerup',e=>{
  const start=down;down=null
  if(!active()||start?.id!==e.pointerId||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)return
  const hit=pick(e)
  if(!hit){if(hint)hint.textContent='No intersection. Aim at a model or below the horizon.';return}
  if(anchors.length===2)anchors=[]
  anchors.push(hit);refresh();api.dirty()
 },true)
 function panel(parent,{el,button,row}){
  const bar=row(parent)
  button(bar,'Measure',()=>{enabled=!enabled;down=null;api.ui();api.dirty()},enabled)
  if(!enabled)return
  button(bar,'Floor only',()=>{groundOnly=!groundOnly;api.ui();api.dirty()},groundOnly)
  report=el(parent,'output','','measure-result');report.setAttribute('aria-live','polite')
  hint=el(parent,'small')
  const choices=row(parent)
  for(const [key,label] of [['%','Height %'],['cm','cm'],['in','in']])button(choices,label,()=>{unit=key;api.ui();api.dirty()},unit===key)
  if(unit!=='%'){
   const line=el(parent,'label','','measure-scale')
   el(line,'span','1 scene unit (cm)')
   const input=el(line,'input');Object.assign(input,{type:'number',min:1,max:100000,step:'any',value:scale})
   input.oninput=()=>{if(input.value&&input.validity.valid){scale=Number(input.value);refresh();api.dirty()}}
   input.onchange=()=>{input.value=scale}
   el(parent,'small','Estimated from your scale. One unit is approximately a standing figure.')
  }else el(parent,'small','100% = one scene unit, about one standing figure.')
  const edits=row(parent)
  undo=button(edits,'Undo point',()=>{anchors.pop();refresh();api.dirty()})
  clear=button(edits,'Clear ruler',reset)
  refresh()
 }
 function hide(){view=null;overlay.visible=false;down=null;canvas.classList.remove('measuring')}
 function draw(camera,w,h,px,viewport,model,floor){
  canvas.classList.toggle('measuring',enabled)
  view={camera,w,h,dx:viewport?.dx,dy:viewport?.dy,model,floor}
  overlay.visible=false
  if(!enabled||!anchors.length)return
  const points=[]
  for(const a of anchors){
   if(a.node){
    let n=a.node
    while(n&&n!==root&&n!==model)n=n.parent
    if(!n){reset();return}
   }
   points.push(a.node?a.node.localToWorld(a.local.clone()):a.local)
  }
  refresh(points)
  const projected=points.map(p=>p.clone().project(camera))
  if(projected.some(p=>Math.abs(p.z)>1))return
  const [a,b]=projected.map(p=>[(p.x+1)*w/2,(1-p.y)*h/2])
  const W=Math.round(w*px),H=Math.round(h*px)
  if(paper.width!==W||paper.height!==H){paper.width=W;paper.height=H}
  ctx.setTransform(px,0,0,px,0,0);ctx.clearRect(0,0,w,h)
  ctx.lineCap='round'
  if(b){
   ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b)
   ctx.lineWidth=4;ctx.strokeStyle='#0009';ctx.stroke()
   ctx.lineWidth=1.6;ctx.strokeStyle='white';ctx.stroke()
  }
  for(const pt of b?[a,b]:[a]){
   ctx.beginPath();ctx.arc(...pt,5,0,Math.PI*2)
   ctx.fillStyle='white';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#151515';ctx.stroke()
  }
  if(b){
   ctx.font='600 13px system-ui';ctx.textAlign='center';ctx.textBaseline='middle'
   const label=format(points[0].distanceTo(points[1])),half=ctx.measureText(label).width/2+11
   const x=clamp((a[0]+b[0])/2,half+3,w-half-3),y=clamp((a[1]+b[1])/2-21,16,h-16)
   ctx.fillStyle='#181818e8';ctx.beginPath();ctx.roundRect(x-half,y-13,half*2,26,13);ctx.fill()
   ctx.fillStyle='white';ctx.fillText(label,x,y)
  }
  texture.needsUpdate=true;overlay.visible=true
 }
 return {active,panel,reset,draw,hide}
}

export function createLab(api){
 const root=new T.Group(),objects=[],state=defaults()
 root.visible=false;api.scene.add(root)
 let category=0,choice=0,packs={},loading=false,error='',generation=0
 const categories=Object.keys(catalog)
 async function insert(entry){
  if(loading)return
  const id=generation
  loading=true;error='';redraw()
  try{
   const pack=entry[4]?'vehicles':'objects'
   if(!packs[pack]){
    const res=await fetch('./'+pack+'.bin?v=54')
    if(!res.ok)throw Error()
    packs[pack]=await res.arrayBuffer()
   }
   if(id===generation)add(entry[0],objectGeometry(packs[pack],entry),true)
  }catch{if(id===generation)error='Object unavailable. Try again.'}
  finally{loading=false;redraw()}
 }
 let grid,active,fitAnchor,serial=0,changed=true
 const paper=backdrop();root.add(paper.mesh)
 const measure=ruler(api,root,objects)
 const contacts=['L ','R '].map(side=>{
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{strength:{value:0}},
   vertexShader:'varying vec2 coords;void main(){coords=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
   fragmentShader:'varying vec2 coords;uniform float strength;void main(){float d=dot(coords,coords);gl_FragColor=vec4(0.03,0.025,0.02,strength*pow(max(0.,1.-d),2.));}'
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(.112,.225),material)
  mesh.rotation.order='YXZ';mesh.rotation.x=-Math.PI/2;mesh.renderOrder=2
  root.add(mesh);return {side,mesh}
 })
 let hiddenModel=null,placedRevision=0,resetPlacement=null
 let visible=false
 function invalidate(){changed=true;api.dirty()}
 function redraw(){invalidate();api.ui()}
 function detachPlaced(item){
  item.node.removeFromParent()
  const materials=new Set()
  item.node.traverse(m=>{if(m.geometry)m.geometry.dispose();if(m.material)materials.add(m.material)})
  materials.forEach(m=>m.dispose())
 }
 function forgetPlacedReset(){resetPlacement=null}
 function changePlacement(){forgetPlacedReset();placedRevision++}
 function remove(item){
  detachPlaced(item)
  objects.splice(objects.indexOf(item),1);active=objects.at(-1);changePlacement()
 }
 function clearPlacedForReset(){
  measure.reset()
  generation++ // A request in flight must not repopulate a freshly reset scene.
  if(!objects.length)return
  resetPlacement={revision:placedRevision,items:objects.splice(0),active}
  active=undefined;placedRevision++
  // Free renderer resources now; a single Undo can reattach the same CPU meshes.
  resetPlacement.items.forEach(detachPlaced)
  invalidate()
 }
 function restorePlacedAfterReset(revision){
  if(!resetPlacement||resetPlacement.revision!==revision||objects.length)return false
  const {items,active:selection}=resetPlacement
  changePlacement()
  objects.push(...items);active=selection
  items.forEach(item=>root.add(item.node))
  invalidate()
  return true
 }
 function clear(){
  measure.reset()
  hiddenModel=null;generation++;changePlacement();category=choice=0;error=""
  while(objects.length)remove(objects.at(-1))
  Object.assign(state,defaults());serial=0;redraw()
 }
 function add(type,geometry,prop=false,copy=null){
  const surface=copy?{...copy.surface}:{color:prop?'#d5c7b7':'#baaba9',metal:0,rough:68,wood:false}
  const car=geometry.userData.paint
  if(car&&!copy)Object.assign(surface,{color:car,metal:38,rough:28})
  const node=new T.Mesh(geometry,makeSurface(surface,car))
  node.castShadow=node.receiveShadow=true
  geometry.computeBoundingBox()
  const item={node,surface,type,prop,name:type+' '+(++serial),x:objects.length%2?-42:42,y:0,z:0,turn:-25,size:100}
  if(prop){
   const width=geometry.boundingBox.max.x
   item.x=(objects.length%2?-1:1)*Math.min(155,Math.round(30+width*100))
   item.turn=state.rotation
   if(car){item.size=78;item.turn=35;item.x=140}
   if(objects.length>1)item.z=-Math.min(150,Math.floor(objects.length/2)*48)
  }
  if(copy)Object.assign(item,{x:clamp(copy.x+(copy.x>0?-30:30),-160,160),y:copy.y,z:copy.z,size:copy.size,turn:copy.turn})
  if(hiddenModel&&hiddenModel===api.read().model&&!objects.length)item.x=0
  root.add(node);objects.push(item);active=item;changePlacement();redraw()
  globalThis.requestAnimationFrame?.(()=>{
   const edit=document.getElementById('lab-placement')
   if(!edit)return
   if(edit.classList.contains('folded'))edit.querySelector('.disclosure')?.click()
   edit.scrollIntoView({block:'nearest'})
  })
 }
 function panel(host){
  const {human,subject,ready,poses,saved}=api.read()
  const el=(parent,type,title,cls)=>{
   const e=document.createElement(type);if(cls)e.className=cls
   if(title)e.textContent=title
   parent.append(e);return e
  }
  function button(parent,label,fn,on){
   const b=el(parent,'button',label);b.type='button';b.onclick=fn
   if(on!==undefined){b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))}
   return b
  }
  const row=p=>el(p,'div','','row')
  function range(p,name,obj,k,min,max,unit='',step=1,change=invalidate){
   const label=el(p,'label');el(label,'span',name)
   const i=el(label,'input'),out=el(label,'output')
   Object.assign(i,{type:'range',min,max,step,value:obj[k]})
   out.textContent=i.value+unit
   i.oninput=()=>{obj[k]=+i.value;out.textContent=i.value+unit;change()}
  }
  function section(name){
   const e=el(host,'section');el(e,'h3',name);return e
  }
  function choose(p,list,fn,label='Pose',index=0){
   const picker=el(p,'details','','scene-picker')
   const head=el(picker,'summary')
   el(head,'span',label)
   const title=el(head,'strong',list[index])
   const menu=el(picker,'div','','scene-menu')
   const search=list.length>7?el(menu,'input'):null
   if(search){search.type='search';search.placeholder='Filter '+label.toLowerCase();search.setAttribute('aria-label',search.placeholder)}
   const items=el(menu,'div','','scene-options')
   const buttons=list.map((name,i)=>button(items,name,()=>{
    picker.selectedIndex=i;title.textContent=name;picker.open=false
    buttons.forEach((b,j)=>{b.classList.toggle('active',i===j);b.setAttribute('aria-pressed',String(i===j))})
    if(search){search.value='';search.oninput()}
    head.focus?.({preventScroll:true});fn(i)
   },i===index))
   const empty=el(menu,'small','No matches');empty.hidden=true
   if(search)search.oninput=()=>{
    const query=search.value.toLowerCase().trim()
    buttons.forEach((b,j)=>b.hidden=!list[j].toLowerCase().includes(query))
    empty.hidden=buttons.every(b=>b.hidden)
   }
   picker.ontoggle=()=>{
    if(!picker.open)return
    for(const other of host.querySelectorAll('.scene-picker[open]'))if(other!==picker)other.open=false
    buttons[picker.selectedIndex]?.scrollIntoView({block:'nearest'})
   }
   picker.onkeydown=e=>{
    if(e.key==='Escape'&&picker.open){e.stopPropagation();picker.open=false;head.focus()}
    if(['ArrowDown','ArrowUp'].includes(e.key)){
     e.preventDefault();picker.open=true
     const visible=buttons.filter(b=>!b.hidden),i=visible.indexOf(e.target)
     visible[i<0?0:(i+(e.key==='ArrowDown'?1:-1)+visible.length)%visible.length]?.focus()
    }
   }
   picker.selectedIndex=index
   return picker
  }
  function surfacePanel(p,item){
   const s=item.surface,m=item.node.material
   const line=el(p,'label','','finish-color')
   el(line,'span','Colour')
   const value=el(line,'output',s.color.toUpperCase())
   const custom=el(line,'input');custom.type='color';custom.value=s.color
   const palette=el(p,'div','','finish-list')
   function update(){
    value.textContent=s.color.toUpperCase()
    m.userData.apply()
    api.reflect?.()
    invalidate()
   }
   const swatches=finishes.map(([name,color,metal,rough],i)=>{
    const b=button(palette,'',()=>{
     Object.assign(s,{color,metal,rough,wood:i===1||i===2})
     update();redraw()
    },s.color===color&&s.metal===metal&&s.rough===rough&&s.wood===(i===1||i===2))
    b.classList.toggle('finish-dot',true)
    b.setAttribute('style','--tone:'+color)
    b.title=name;b.setAttribute('aria-label',name)
    return b
   })
   function edit(){
    swatches.forEach(b=>{b.classList.toggle('active',false);b.setAttribute('aria-pressed','false')})
    update()
   }
   custom.oninput=()=>{s.color=custom.value;edit()}
   range(p,'Metallic',s,'metal',0,100,'%',1,edit)
   range(p,'Roughness',s,'rough',0,100,'%',1,edit)
   button(p,'Wood grain',()=>{s.wood=!s.wood;update();redraw()},s.wood)
  }
  const note=(p,t)=>el(p,'small',t)
  const toggle=(p,k,label)=>button(p,label,()=>{state[k]=!state[k];redraw()},state[k])
  const main=api.read().model,sceneControls=section('Scene'),controls=row(sceneControls)
  const hidden=!!main&&hiddenModel===main
  button(controls,hidden?'Restore model':'Hide model',()=>{hiddenModel=hidden?null:main;redraw()}).disabled=!main
  button(controls,'Clear scene',()=>{
   if(objects.length&&!window.confirm('Remove all added figures and objects and hide the main model?'))return
   generation++;changePlacement();while(objects.length)remove(objects.at(-1))
   hiddenModel=main;measure.reset();redraw()
  }).disabled=hidden&&!objects.length&&!loading
  measure.panel(section('Measurement'),{el,button,row})
  const ground=section('Perspective floor'),toggles=row(ground)
  toggle(toggles,'grid','Grid')
  toggle(toggles,'horizon','Horizon')
  toggle(toggles,'perspective','Perspective')
  if(state.perspective)range(ground,'Lines per axis',state,'lines',2,32)
  if(state.grid)range(ground,'Spacing',state,'spacing',5,50,'%')
  if(state.grid||state.perspective)range(ground,'Rotation',state,'rotation',-90,90,'°')
  if(state.grid||state.perspective||state.horizon)range(ground,'Opacity',state,'ink',0,100,'%')
  if((state.horizon||state.perspective)&&api.read().cam.isOrthographicCamera)note(ground,'Choose Standard in View for depth and a horizon.')
  const library=section('Objects')
  const entries=catalog[categories[category]]
  choose(library,categories.map(k=>k+' · '+catalog[k].length),i=>{category=i;choice=0;redraw()},'Category',category)
  choose(library,entries.map(e=>e[0]),i=>{choice=i},'Object',choice)
  button(library,loading?'Loading…':'Add object',()=>insert(entries[choice])).disabled=loading
  if(error)note(library,error)
  note(library,'Furniture, Nature & Car Kit · Kenney · CC0')
  if(human&&ready===subject){
   const cast=section('Additional figures')
   const choices=[['Current pose',null],...Object.entries(poses),...saved.filter(o=>o.subject===subject).map(o=>['Saved · '+o.n,o.a])]
   const sel=choose(cast,choices.map(c=>c[0]),()=>{})
   button(cast,'Add '+subject.toLowerCase()+' figure',()=>add(subject,api.snapshot(choices[sel.selectedIndex][1])))
  }
  if(active){
   const edit=section('Placement');edit.id='lab-placement'
   choose(edit,objects.map(o=>o.name),i=>{active=objects[i];redraw()},'Selected',objects.indexOf(active))
   for(const [label,k,min,max,suffix] of [['Across','x',-160,160,'%'],['Depth','z',-160,160,'%'],['Raise','y',-100,160,'%'],['Turn','turn',-180,180,'°'],['Scale','size',15,220,'%']])range(edit,label,active,k,min,max,suffix)
   surfacePanel(edit,active)
   const actions=row(edit);toggle(actions,'fit','Fit scene')
   button(actions,'Duplicate',()=>add(active.type,active.node.geometry.clone(),active.prop,active))
   button(actions,'Remove',()=>{remove(active);redraw()})
  }
 }
 function render(guides=true,fit=true,viewport,draw){
  const {r,scene,cam,ctrl,canvas,model,floor,human,ready,subject}=api.read()
  const W=viewport?.w??canvas.clientWidth,H=viewport?.h??canvas.clientHeight
  if(!W||!H)return
  const omit=!!model&&hiddenModel===model&&fit
  const rig=!omit&&human&&ready===subject?api.rig():null
  const px=canvas.width/canvas.clientWidth;visible=true
  if(!grid||grid.userData.spacing!==state.spacing){
   if(grid){grid.removeFromParent();grid.geometry.dispose();grid.material.dispose()}
   const divisions=Math.ceil(10/state.spacing*100)*2
   grid=new T.GridHelper(state.spacing/100*divisions,divisions,0xffcf85,0xa3c6ca)
   grid.userData.spacing=state.spacing
   Object.assign(grid.material,{transparent:true,opacity:.46,depthWrite:false,toneMapped:false})
   grid.material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n gl_Position.z=gl_Position.w;')
   }
   root.add(grid)
  }
  grid.position.y=floor.position.y+.001;grid.rotation.y=state.rotation*rad
  grid.visible=guides&&state.grid;grid.material.opacity=state.ink*.0065
  for(const {side,mesh} of contacts){
   mesh.visible=!!rig&&grid.visible
   if(!mesh.visible)continue
   const heel=rig[side+'foot'],toe=rig[side+'toe']
   const gap=Math.min(heel.y-.045,toe.y-.016)-floor.position.y
   mesh.material.uniforms.strength.value=.46*clamp(1-Math.max(0,gap)/.075,0,1)
   mesh.position.copy(heel).lerp(toe,.4);mesh.position.y=grid.position.y+.0006
   mesh.rotation.y=Math.atan2(toe.x-heel.x,toe.z-heel.z)
  }
  const environment=api.environment?.()||null
  for(const o of objects){
   const m=o.node.material
   if(m.envMap!==environment){m.envMap=environment;m.needsUpdate=true}
   o.node.scale.setScalar(o.size/100);o.node.rotation.y=o.turn*rad
   const bottom=o.node.geometry.boundingBox.min.y*o.size/100
   o.node.position.set(o.x/100,floor.position.y+o.y/100-bottom,o.z/100)
  }
  if(changed){api.syncLights?.();r.shadowMap.needsUpdate=true;changed=false}
  const background=[api.read().sphere?.material,floor.material].filter(Boolean)
  const writes=background.map(m=>m.depthWrite)
  background.forEach(m=>m.depthWrite=false)
  root.visible=true
  const prior=model?.visible
  if(omit)model.visible=false
  try{
   let camera=cam
   if(fit&&objects.length&&state.fit&&model){
    const bounds=omit?new T.Box3():new T.Box3().setFromObject(model)
    for(const o of objects)bounds.expandByObject(o.node)
    const target=bounds.getCenter(V()),radius=bounds.getSize(V()).length()*.52
    const aspect=W/H,span=radius/Math.min(1,aspect)
    const ortho=cam.isOrthographicCamera
    const distance=ortho?Math.max(5,2*radius):span/Math.sin(cam.getEffectiveFOV()*rad/2)
    // Keep auto-framing in the render camera, without discarding OrbitControls'
    // dolly and pan. Capture the source view once; gestures are relative to it.
    const orbitDistance=cam.position.distanceTo(ctrl.target)
    const viewScale=ortho?(cam.top-cam.bottom)/(2*cam.zoom):orbitDistance
    if(fitAnchor?.cam!==cam)fitAnchor={cam,target:ctrl.target.clone(),scale:Math.max(1e-6,viewScale)}
    const ratio=viewScale/fitAnchor.scale
    const panScale=(ortho?span:distance)/fitAnchor.scale
    target.addScaledVector(V().subVectors(ctrl.target,fitAnchor.target),panScale)
    const half=span*ratio
    camera=ortho?new T.OrthographicCamera(-half*aspect,half*aspect,half,-half,.005,200)
     :new T.PerspectiveCamera(cam.getEffectiveFOV(),aspect,.005,200)
    camera.position.copy(cam.position).sub(ctrl.target).setLength(ortho?distance:distance*ratio).add(target)
    camera.lookAt(target);camera.updateMatrixWorld()
   }else fitAnchor=null
   camera.updateMatrixWorld()
   if(guides)paper.update(camera,W,H,px,state)
   else paper.mesh.visible=false
   if(guides)measure.draw(camera,W,H,px,viewport,omit?null:model,floor);else measure.hide()
   if(draw)draw(camera);else r.render(scene,camera)
  }finally{
   if(omit)model.visible=prior
   background.forEach((m,i)=>m.depthWrite=writes[i])
   root.visible=false
  }
 }
 // Fit remains a render-camera adjustment. Reset its anchor without
 // clearing objects, placement or guides or editing OrbitControls itself.
 function fitView(){
  return fitAnchor?{target:fitAnchor.target.toArray(),scale:fitAnchor.scale}:null
 }
 function restoreFitView(value){
  const {cam}=api.read()
  fitAnchor=value?{cam,target:V().fromArray(value.target),scale:value.scale}:null
  invalidate()
 }
 function recenterFitView(){
  const {cam,ctrl,model}=api.read()
  const scale=cam.isOrthographicCamera?(cam.top-cam.bottom)/(2*cam.zoom):cam.position.distanceTo(ctrl.target)
  restoreFitView(model&&state.fit&&objects.length?{target:ctrl.target.toArray(),scale:Math.max(1e-6,scale)}:null)
 }
 function center(item){
  const {node}=item
  return node.localToWorld(node.geometry.boundingBox.getCenter(V()))
 }
 // Transfer independent buffers and material settings once on unlink.
 function captureStudy(){
  return {state,serial,hidden:!!hiddenModel&&hiddenModel===api.read().model,
   items:objects.map(({node,...item})=>({...item,id:node.uuid,geometry:node.geometry.toJSON()}))}
 }
 function restoreStudy(snapshot){
  Object.assign(state,snapshot.state);serial=snapshot.serial
  const loader=new T.BufferGeometryLoader()
  for(const {geometry,id,...item} of snapshot.items){
   const g=loader.parse(geometry)
   g.computeBoundingBox()
   const node=new T.Mesh(g,makeSurface(item.surface,!!g.attributes.trim))
   node.uuid=id;node.castShadow=node.receiveShadow=true
   root.add(node);objects.push({...item,node})
  }
  active=objects.at(-1)
  hiddenModel=snapshot.hidden?api.read().model:null
  invalidate()
 }
 return {measuring:measure.active,captureStudy,restoreStudy,panel,render,fitView,restoreFitView,recenterFitView,placedRevision:()=>placedRevision,
  clearPlacedForReset,restorePlacedAfterReset,forgetPlacedReset,emptyMain:()=>!!hiddenModel&&hiddenModel===api.read().model,
  targets:()=>objects.map(o=>({id:o.node.uuid,name:o.name})),
  target(id){
   const item=objects.find(o=>o.node.uuid===id)
   return item?center(item):null
  },
  extent(origin){
   let radius=0
   for(const item of objects){
    const size=item.node.geometry.boundingBox.getSize(V()).length()*.5*item.node.scale.x
    radius=Math.max(radius,center(item).distanceTo(origin)+size)
   }
   return radius
  },
  reset(){
  if(objects.length&&!window.confirm('Remove all objects and extra figures and reset the guides?'))return false
  clear();return true
 },hide(){measure.hide();fitAnchor=null;if(visible){visible=false;api.read().r.shadowMap.needsUpdate=true;changed=true}},
 exportCanvas:()=>api.canvas}
}
