// Experimental drawing workspace. All additions belong to the lab group.
// Camera and display overrides last only for the duration of a render.
import * as T from './three.js'
const V=(...v)=>new T.Vector3(...v), Y=V(0,1,0)
const rad=Math.PI/180, clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const defaults=()=>({construction:false,opacity:100,grid:false,spacing:20,rotation:25,fit:true})
const links=[['shoulder','elbow','Upper arm'],['elbow','hand','Forearm'],['hip','knee','Thigh'],['knee','foot','Shin']]
function between(a,b){return a.clone().lerp(b,.5)}
function unit(a,b){return b.clone().sub(a).normalize()}
function basis(x,y){
 const z=x.clone().cross(y).normalize()
 if(z.lengthSq()<.5)return [V(1,0,0),Y,V(0,0,1)]
 return [y.clone().cross(z).normalize(),y,z]
}
export function construction(s){
 const forms=[],mid=between(s['L shoulder'],s['R shoulder'])
 const frame=basis(unit(s['R shoulder'],s['L shoulder']),unit(s.Pelvis,mid))
 const hip=basis(unit(s['R hip'],s['L hip']),unit(s.Pelvis,s.Waist))
 function add(name,kind,p,axes,w,h,d,tint='bone'){
  forms.push({name,kind,p,axes,size:V(w,h,d),tint})
 }
 function segment(name,kind,a,b,w,d,tint){
  const axis=unit(a,b)
  const ref=Math.abs(axis.dot(frame[2]))<.96?frame[2]:frame[0]
  add(name,kind,between(a,b),basis(ref.clone().cross(axis).normalize(),axis),w,a.distanceTo(b),d,tint)
 }
 const hips=between(s['L hip'],s['R hip'])
 const rib=mid.clone().lerp(hips,.235)
 const skull=s.Head.clone().addScaledVector(s.face[2],-.036)
 const shoulderWidth=s['R shoulder'].distanceTo(s['L shoulder'])
 add('Ribcage','rib',rib,frame,shoulderWidth*.94,.185,.142)
 add('Pelvis','hip',s.Pelvis,hip,.184,.119,.142,'sand')
 segment('Waist','core',s.Pelvis,rib,.137,.117,'joint')
 segment('Neck','core',mid,skull,.067,.072,'joint')
 add('Head','skull',skull,s.face,.135,.148,.156)
 add('Head','jaw',skull.clone().addScaledVector(s.face[1],-.032).addScaledVector(s.face[2],.035),s.face,.094,.081,.09,'sand')
 for(const side of ['L ','R ']){
  const n=side==='L '?'Left ':'Right '
  for(const [i,[a,b,title]] of links.entries()){
   const width=[.055,.047,.098,.068][i]
   segment(n+title.toLowerCase(),['upper','fore','thigh','shin'][i],s[side+a],s[side+b],width,width,i%2?'sand':'bone')
  }
  for(const [joint,r] of [['shoulder',.069],['elbow',.046],['hip',.088],['knee',.069],['hand',.031],['foot',.039]]){
   const name=joint==='hand'?'wrist':joint==='foot'?'ankle':joint
   add(n+name,'ball',s[side+joint],joint==='hip'?hip:frame,r,r,r,'joint')
  }
  const hand=s[side+'hand'],tip=s[side+'tip'],foot=s[side+'foot'],toe=s[side+'toe']
  add(n+'hand','hand',between(hand,tip),basis(s[side+'palm'],unit(hand,tip)),.049,hand.distanceTo(tip),.029)
  add(n+'foot','foot',between(foot,toe),basis(s[side+'ankleAxis'],unit(foot,toe)),.059,foot.distanceTo(toe)+.046,.049)
 }
 return forms
}
function primitive(kind){
 const tapers={upper:.76,fore:.59,thigh:.7,shin:.53,core:.95}
 if(kind in tapers)return new T.CylinderGeometry(.5*tapers[kind],.5,1,12)
 if(kind==='ball')return new T.SphereGeometry(.5,20,14)
 if(kind==='skull'){
  const g=new T.SphereGeometry(.5,32,24),p=g.attributes.position
  for(let i=0;i<p.count;i++)p.setXYZ(i,clamp(p.getX(i),-.414,.414),p.getY(i),Math.min(.39,p.getZ(i)))
  g.computeVertexNormals();return g
 }
 const g=new T.BoxGeometry(1,1,1,10,10,10),p=g.attributes.position
 const v=V(),q=V(),r=kind==='rib'?.19:kind==='hip'?.12:.08
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i);q.copy(v).clampScalar(-.5+r,.5-r)
  v.sub(q).setLength(r).add(q)
  if(kind==='rib'){v.x*=.94+.16*v.y;v.z*=.96+.08*v.y}
  if(kind==='hip'||kind==='jaw')v.x*=.87+.25*v.y
  if(kind==='hand'||kind==='foot'){
   v.x*=.89+.22*v.y
   v.z*=.78-.44*v.y
  }
  v.toArray(p.array,i*3)
 }
 g.computeVertexNormals()
 return g
}
export function makeMannequin(){
 const root=new T.Group(),shapes=new Map(),colors={bone:0xe4dac8,sand:0xc9ad91,joint:0x899494}
 root.visible=false
 function update(rig,selection){
  construction(rig).forEach(({name,kind,p,axes,size,tint},i)=>{
   let m=root.children[i]
   if(!m){
    if(!shapes.has(kind))shapes.set(kind,primitive(kind))
    m=new T.Mesh(shapes.get(kind),new T.MeshStandardMaterial({roughness:.81,flatShading:kind!=='ball'}))
    m.name=name;m.castShadow=m.receiveShadow=true;root.add(m)
   }
   m.position.copy(p);m.scale.copy(size)
   m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(...axes)).normalize()
   m.material.color.set(selection===name?0x67d8c8:colors[tint])
  })
  root.updateMatrixWorld(true)
 }
 return {root,update}
}
// Only extend the outermost edge pair along each of the two most legible
// local directions. Each line follows the true projected parallel in 3D.
export function guidePairs(mesh,c,w,h){
 const center=mesh.position.clone().project(c)
 const project=p=>{
  const v=p.applyMatrix4(mesh.matrixWorld).project(c)
  return [(1+v.x)*w/2,(1-v.y)*h/2,v.z]
 }
 if(center.z< -1||center.z>1)return []
 const vertices=Array.from({length:8},(_,i)=>project(V(i&1?.5:-.5,i&2?.5:-.5,i&4?.5:-.5)))
 const groups=[]
 for(const bit of [1,2,4]){
  const edges=[]
  for(let i=0;i<8;i++)if(!(i&bit)){
   const a=vertices[i],b=vertices[i|bit],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)
   if(a[2]<-1||b[2]<-1||len<5)continue
   const offset=((a[0]-(1+center.x)*w/2)*dy-(a[1]-(1-center.y)*h/2)*dx)/len
   edges.push({a,b,len,offset})
  }
  edges.sort((a,b)=>a.offset-b.offset)
  if(edges.length>1)groups.push([edges[0],edges.at(-1)])
 }
 return groups.sort((a,b)=>b[0].len-a[0].len).slice(0,2)
}
function drawSelection(ctx,mesh,c,w,h){
 const ext=Math.min(115,w*.18,h*.18)
 ctx.save()
 ctx.lineWidth=1.4
 guidePairs(mesh,c,w,h).forEach((edges,i)=>{
  ctx.strokeStyle=i?'#ffd391':'#a6fff0'
  ctx.shadowColor='#071821';ctx.shadowBlur=3
  for(const {a,b,len} of edges){
   const x=(b[0]-a[0])/len,y=(b[1]-a[1])/len
   ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()
   ctx.setLineDash([5,5]);ctx.beginPath()
   for(const [p,d] of [[a,-1],[b,1]]){
    ctx.moveTo(p[0],p[1]);ctx.lineTo(p[0]+d*x*ext,p[1]+d*y*ext)
   }
   ctx.stroke()
  }
 })
 ctx.restore()
}
// Draw the same projected shapes on the live HUD and the PNG export.
function guides(ctx,c,w,h,state,ground){
 const project=p=>{
  const v=p.clone().project(c)
  return v.z< -1||v.z>1||!Number.isFinite(v.x+v.y)?null:[(v.x+1)*w/2,(1-v.y)*h/2]
 }
 const path=(pts,close=false)=>{
  if(pts.some(p=>!p))return
  ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p)
  if(close)ctx.closePath()
  ctx.stroke()
 }
 const line=(p,q)=>path([project(p),project(q)])
 function tag(text,x,y){
  ctx.font='600 12px system-ui';const width=ctx.measureText(text).width+16
  x=clamp(x,4,w-width-4);y=clamp(y,4,h-26)
  ctx.fillStyle='rgba(16,24,30,.86)';ctx.beginPath();ctx.roundRect(x,y,width,22,7);ctx.fill()
  ctx.fillStyle='#f5fffc';ctx.fillText(text,x+8,y+15)
 }
 ctx.lineWidth=1.25
 if(state.grid){
  ctx.strokeStyle='#f8d897';ctx.setLineDash([6,5])
  if(c.isPerspectiveCamera){
   const forward=c.getWorldDirection(V());forward.y=0
   const horizon=project(c.position.clone().addScaledVector(forward.normalize(),10))
   if(horizon&&horizon[1]>0&&horizon[1]<h){
    const y=horizon[1];path([[0,y],[w,y]])
    for(const [axis,n] of [['X',Math.PI/2],['Z',0]]){
     const dir=V(Math.sin(n+state.rotation*rad),0,Math.cos(n+state.rotation*rad)).transformDirection(c.matrixWorldInverse)
     if(Math.abs(dir.z)<1e-6)continue
     const x=(1-c.projectionMatrix.elements[8]-c.projectionMatrix.elements[0]*dir.x/dir.z)*w/2
     tag((x<0?'← ':'')+axis+' VP'+(x>w?' →':''),x-23,y-25)
     if(x>=0&&x<=w){ctx.fillStyle='#ffe3ac';ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill()}
    }
   }
  }
  ctx.setLineDash([])
  const origin=V(-.34,ground,0)
  line(origin,origin.clone().add(Y))
  for(let i=0;i<=10;i++){
   const a=origin.clone().addScaledVector(Y,i/10)
   line(a,a.clone().addScaledVector(V(1,0,0),i%5?.02:.045))
  }
 }
}
export function createLab(api){
 const root=new T.Group(),objects=[],state=defaults()
 root.visible=false;api.scene.add(root)
 let grid,active,serial=0,changed=true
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
 const hud=document.createElement('canvas')
 hud.id='lab-hud';hud.hidden=true;api.canvas.after(hud)
 const mannequin=makeMannequin(),picker=new T.Raycaster()
 api.scene.add(mannequin.root)
 let selected='',lastCamera=null,press=null,selectionText,clearButton
 function select(name){
  selected=name
  if(selectionText)selectionText.textContent=name||'Tap a form for perspective guides. Drag to orbit.'
  if(clearButton)clearButton.hidden=!name
  api.dirty()
 }
 const canvas=api.canvas
 canvas.addEventListener('pointerdown',e=>{
  press=!hud.hidden&&lastCamera&&e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
 })
 canvas.addEventListener('pointermove',e=>{
  if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>5)press=null
 })
 canvas.addEventListener('pointercancel',()=>press=null)
 canvas.addEventListener('pointerup',e=>{
  const start=press;press=null
  if(!start||!lastCamera||hud.hidden||start.id!==e.pointerId||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)return
  const rect=canvas.getBoundingClientRect()
  picker.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},lastCamera)
  const hit=picker.intersectObjects([...mannequin.root.children,...objects.map(o=>o.node)],false)[0]
  const name=hit?.object.parent===mannequin.root?hit.object.name:''
  select(name===selected?'':name)
 })
 function invalidate(){changed=true;api.dirty()}
 function redraw(){invalidate();api.ui()}
 function remove(item){
  item.node.removeFromParent()
  const materials=new Set()
  item.node.traverse(m=>{if(m.geometry)m.geometry.dispose();if(m.material)materials.add(m.material)})
  materials.forEach(m=>m.dispose())
  objects.splice(objects.indexOf(item),1);active=objects.at(-1)
 }
 function clear(){
  while(objects.length)remove(objects.at(-1))
  select('');Object.assign(state,defaults());serial=0;redraw()
 }
 function add(type,geometry){
  const node=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0xbaaba9,roughness:.68}))
  node.castShadow=node.receiveShadow=true
  geometry.computeBoundingBox()
  const item={node,name:type+' '+(++serial),x:objects.length%2?-42:42,y:0,z:0,turn:-25,size:100}
  root.add(node);objects.push(item);active=item;redraw()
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
  function range(p,name,obj,k,min,max,unit='',step=1){
   const label=el(p,'label');el(label,'span',name)
   const i=el(label,'input'),out=el(label,'output')
   Object.assign(i,{type:'range',min,max,step,value:obj[k]})
   out.textContent=i.value+unit
   i.oninput=()=>{obj[k]=+i.value;if(k==='opacity'&&!obj[k])select('');out.textContent=i.value+unit;invalidate()}
  }
  function section(name){
   const e=el(host,'section');el(e,'h3',name);return e
  }
  function choose(p,list,fn){
   const sel=el(p,'select');sel.setAttribute('aria-label','Choose a pose or figure')
   list.forEach(name=>el(sel,'option',name));sel.onchange=()=>fn(sel.selectedIndex);return sel
  }
  const note=(p,t)=>el(p,'small',t)
  const toggle=(p,k,label)=>button(p,label,()=>{state[k]=!state[k];redraw()},state[k])
  const intro=section('Drawing studies')
  note(intro,'These tools appear only in Experimental. Switch tabs to hide them. Your setup stays until reload.')
  button(intro,'Construction',()=>{
   state.construction=!state.construction
   select('')
   if(state.construction&&!state.opacity)state.opacity=100
   redraw()
  },state.construction)
  if(!human)note(intro,'Choose a female or male figure in Pose to use the body guides and figure copies.')
  if(state.construction&&human){
   range(intro,'Blend',state,'opacity',0,100,'%')
   const ends=el(intro,'div','','lab-ends')
   el(ends,'span','Anatomy');el(ends,'span','Solid forms')
   const pick=el(intro,'div','','lab-pick')
   selectionText=el(pick,'span');selectionText.setAttribute('aria-live','polite')
   clearButton=button(pick,'Clear',()=>select(''))
   select(selected)
  }
  const ground=section('Perspective floor')
  toggle(ground,'grid','Grid and horizon')
  if(state.grid){
   range(ground,'Spacing',state,'spacing',5,50,'%')
   range(ground,'Turn grid',state,'rotation',-90,90,'°')
   note(ground,'One ruler spans a standing figure. Grid spacing uses the same scale. Arrows mark offscreen vanishing points.')
  }
  const cast=section('Additional figures')
  note(cast,'Add a clay copy of the current body or a pose from the list. Change the main pose in Pose and return to build a scene.')
  if(human&&ready===subject){
   const choices=[['Current pose',null],...Object.entries(poses),...saved.filter(o=>o.subject===subject).map(o=>['Saved · '+o.n,o.a])]
   const sel=choose(cast,choices.map(c=>c[0]),()=>{})
   button(cast,'Add '+subject.toLowerCase()+' figure',()=>add(subject,api.snapshot(choices[sel.selectedIndex][1])))
  }
  if(active){
   const edit=section('Placement');edit.id='lab-placement'
   const sel=choose(edit,objects.map(o=>o.name),i=>{active=objects[i];redraw()});sel.selectedIndex=objects.indexOf(active)
   for(const [label,k,min,max,suffix] of [['Across','x',-160,160,'%'],['Depth','z',-160,160,'%'],['Raise','y',-100,160,'%'],['Turn','turn',-180,180,'°'],['Scale','size',15,220,'%']])range(edit,label,active,k,min,max,suffix)
   note(edit,'Distances are relative to a standing figure. Positive depth moves toward the front of the studio.')
   const actions=row(edit);toggle(actions,'fit','Fit scene')
   button(actions,'Remove',()=>{remove(active);redraw()})
  }
  const end=section('Workspace')
  button(end,'Reset Experimental',()=>{if(!objects.length||window.confirm('Remove all experimental figures and reset these guides?'))clear()})
  note(end,'Export saves the visible study, including its guides. Your main figure and saved poses are unchanged by reset.')
 }
 function render(){
  const {r,scene,cam,ctrl,canvas,model,floor,human,ready,subject}=api.read()
  const W=canvas.clientWidth,H=canvas.clientHeight
  if(!W||!H)return
  const rig=human&&ready===subject?api.rig():null
  const px=canvas.width/W,ctx=hud.getContext('2d')
  if(hud.width!==canvas.width||hud.height!==canvas.height){hud.width=canvas.width;hud.height=canvas.height}
  ctx.setTransform(px,0,0,px,0,0);ctx.clearRect(0,0,W,H);hud.hidden=false
  if(!grid||grid.userData.spacing!==state.spacing){
   if(grid){grid.removeFromParent();grid.geometry.dispose();grid.material.dispose()}
   const divisions=Math.ceil(10/state.spacing*100)*2
   grid=new T.GridHelper(state.spacing/100*divisions,divisions,0xffcf85,0xa3c6ca)
   grid.userData.spacing=state.spacing
   Object.assign(grid.material,{transparent:true,opacity:.46,depthWrite:false,toneMapped:false})
   root.add(grid)
  }
  grid.position.y=floor.position.y+.001;grid.rotation.y=state.rotation*rad
  grid.visible=state.grid
  for(const {side,mesh} of contacts){
   mesh.visible=!!rig&&grid.visible
   if(!mesh.visible)continue
   const heel=rig[side+'foot'],toe=rig[side+'toe']
   const gap=Math.min(heel.y-.045,toe.y-.016)-floor.position.y
   mesh.material.uniforms.strength.value=.46*clamp(1-Math.max(0,gap)/.075,0,1)
   mesh.position.copy(heel).lerp(toe,.4);mesh.position.y=grid.position.y+.0006
   mesh.rotation.y=Math.atan2(toe.x-heel.x,toe.z-heel.z)
  }
  for(const o of objects){
   o.node.scale.setScalar(o.size/100);o.node.rotation.y=o.turn*rad
   const bottom=o.node.geometry.boundingBox.min.y*o.size/100
   o.node.position.set(o.x/100,floor.position.y+o.y/100-bottom,o.z/100)
  }
  if(changed){r.shadowMap.needsUpdate=true;changed=false}
  root.visible=true
  try{
   let camera=cam
   if(objects.length&&state.fit&&model){
    const bounds=new T.Box3().setFromObject(model)
    for(const o of objects)bounds.expandByObject(o.node)
    const target=bounds.getCenter(V()),radius=bounds.getSize(V()).length()*.52
    const aspect=W/H,span=radius/Math.min(1,aspect)
    const ortho=cam.isOrthographicCamera
    const distance=ortho?Math.max(5,2*radius):span/Math.sin(cam.getEffectiveFOV()*rad/2)
    camera=ortho?new T.OrthographicCamera(-span*aspect,span*aspect,span,-span,.005,200)
     :new T.PerspectiveCamera(cam.getEffectiveFOV(),aspect,.005,200)
    camera.position.copy(cam.position).sub(ctrl.target).setLength(distance).add(target)
    camera.lookAt(target);camera.updateMatrixWorld()
   }
   const mix=rig&&state.construction?state.opacity/100:0
   lastCamera=null
   if(mix<1){
    if(state.construction)r.shadowMap.needsUpdate=true
    r.render(scene,camera)
    if(mix>0){
     ctx.save();ctx.globalAlpha=1-mix
     ctx.drawImage(canvas,0,0,W,H);ctx.restore()
    }
   }
   if(mix>0){
    mannequin.update(rig,selected)
    const visible=model.visible
    try{
     model.visible=false;mannequin.root.visible=true
     r.shadowMap.needsUpdate=true
     r.render(scene,camera)
     lastCamera=camera
    }finally{
     model.visible=visible;mannequin.root.visible=false
     r.shadowMap.needsUpdate=true
    }
   }
   ctx.save()
   try{
    guides(ctx,camera,W,H,state,grid.position.y)
    if(mix>0&&selected){
     const chosen=mannequin.root.children.find(m=>m.name===selected)
     if(chosen)drawSelection(ctx,chosen,camera,W,H)
    }
   }finally{ctx.restore()}
  }finally{root.visible=false}
 }
 return {panel,render,hide(){lastCamera=null;press=null;if(!hud.hidden){hud.hidden=true;api.read().r.shadowMap.needsUpdate=true;changed=true}},
 exportCanvas(){const out=document.createElement('canvas'),{canvas}=api.read();out.width=canvas.width;out.height=canvas.height
 const ctx=out.getContext('2d');ctx.drawImage(canvas,0,0);ctx.drawImage(hud,0,0);return out}}
}
