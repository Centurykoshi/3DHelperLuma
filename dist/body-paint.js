import * as T from './three.js'

// A stroke is a chain of tapered capsules in the body's undeformed coordinates.
// Both the interactive and the refined meshes carry these same coordinates.
const brushes=['Hard','Soft','Airbrush','Pencil','Smudge','Eraser','Blur','Blend']
const swatches=['#f7f4ed','#292731','#bc4542','#ef9169','#eec36c','#699c86','#467ddb','#a682cf']
const v=()=>new T.Vector3()
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
function texture(w,h,red=false){
 const t=new T.DataTexture(new Float32Array(w*h*(red?1:4)),w,h,red?T.RedFormat:T.RGBAFormat,T.FloatType)
 t.needsUpdate=true
 return t
}
const fragment=`
varying vec3 paintXYZ;
uniform highp sampler2D paintHeads,paintLinks,paintMarks;
uniform vec2 paintStrength;
vec4 markAt(int i){return texelFetch(paintMarks,ivec2(i%256,i/256),0);}
void pigment(inout vec4 layer, float amount, vec4 ink){
 float a=(1.-layer.a)*amount;
 layer+=vec4(ink.rgb*step(0.,ink.a),1.)*a;
}
vec4 readPaint(vec3 atPoint,int layerID,vec3 normalRest,int cutoff,out vec4 front,out vec4 mask,out float topOpacity){
 front=vec4(0.);mask=vec4(0.);topOpacity=0.;
 float selectedMask=0.;
 ivec3 g=clamp(ivec3(floor((atPoint+vec3(.64,.14,.64))*31.25)),ivec3(0),ivec3(39));
 int k=g.x+40*g.y+1600*g.z;
 int ptr=int(texelFetch(paintHeads,ivec2(k%256,k/256),0).r);
 vec4 accum=vec4(0.), ink=vec4(0.);
 float strength=0.,groupId=0.;

 float coverage=0.;
 while(ptr>0){
  vec2 link=texelFetch(paintLinks,ivec2(ptr%256,ptr/256),0).rg;
  ptr=int(link.y);
  if(cutoff>0&&int(link.x)+1>=cutoff)continue;
  int i=int(link.x)*5;
  vec4 opts=markAt(i+3);
  if((int(opts.z)%2)!=layerID)continue;
  bool filtering=opts.z>=2.;
  if(filtering&&(cutoff>0||(selectedMask>0.&&selectedMask!=opts.x)))continue;
  if(opts.x!=groupId){
   if(strength>0.){
    coverage+=(1.-accum.a)*strength*step(0.,ink.a);
    pigment(accum,strength,ink);
    if(accum.a>.999)break;
   }
   strength=0.;groupId=opts.x;
  }
  vec4 a=markAt(i),b=markAt(i+1);
  vec3 ab=b.xyz-a.xyz;
  float f=clamp(dot(atPoint-a.xyz,ab)/max(dot(ab,ab),1.e-12),0.,1.);
  vec4 q=mix(a,b,f);
  float d=length(atPoint-q.xyz);
  if(d>q.w+.001)continue;
  vec4 n=markAt(i+4);
  if(dot(n.xyz,normalRest)<-.12)continue;
  float falloff=1.-smoothstep(min(q.w*opts.y,q.w-.00025),q.w+.00012,d);
  vec4 c=markAt(i+2);
  float power=falloff*abs(c.a)*mix(opts.w,n.w,f);
  if(filtering){
   if(power>mask.x){
    if(selectedMask==0.){
     front=vec4(accum.rgb,coverage);topOpacity=accum.a;
     accum=vec4(0.);coverage=0.;selectedMask=opts.x;
    }
    mask=vec4(power,q.w*.48,link.x+1.,opts.z>=4.?1.:0.);
   }
   continue;
  }
  if(power>strength){strength=power;ink=c;}
 }
 if(strength>0.&&accum.a<=.999){
  coverage+=(1.-accum.a)*strength*step(0.,ink.a);
  pigment(accum,strength,ink);
 }
 return vec4(accum.rgb,coverage);
}

// Filter opacity is a mask, never a new pigment. Neighbour samples read
// only earlier marks, so a later pencil stroke stays sharp over a blur.
vec4 bodyPaint(int layerID){
 vec3 dx=dFdx(paintXYZ),dy=dFdy(paintXYZ);
 vec3 normalRest=normalize(cross(dx,dy));
 vec4 front,mask;float topOpacity;
 vec4 base=readPaint(paintXYZ,layerID,normalRest,0,front,mask,topOpacity);
 if(mask.x<=0.)return base;
 vec3 u=normalize(dx);
 vec3 v=cross(normalRest,u);
 vec4 sum=base*4.;
 for(int j=0;j<12;j++){
  float phi=float(j)*2.39996323;
  float radius=sqrt((float(j)+.5)/12.)*mask.y;
  vec3 q=paintXYZ+(cos(phi)*u+sin(phi)*v)*radius;
  vec4 unused,skip;float ignored;
  sum+=readPaint(q,layerID,normalRest,int(mask.z),unused,skip,ignored);
 }
 vec4 filtered=sum/16.;
 if(mask.w>0.5){
  // Blend mixes pigments but keeps the original layer coverage.
  filtered=vec4(sum.rgb*(base.a/max(.00001,sum.a)),base.a);
 }
 return vec4(front.rgb,front.a)+mix(base,filtered,mask.x)*(1.-topOpacity);
}

`
// Index capsules by small rest-space cells. Unpainted pixels only need a lookup.
function atlas(){
 const heads=texture(256,256,true)
 let links=texture(256,16),marks=texture(256,16),count=0,end=0
 const uniforms={paintHeads:{value:heads},paintLinks:{value:links},paintMarks:{value:marks},paintStrength:{value:new T.Vector2(1,1)}}
 function grow(t,i,u){
  if(i*4<t.image.data.length)return t
  const larger=texture(256,t.image.height*2)
  larger.image.data.set(t.image.data);t.dispose();u.value=larger
  return larger
 }
 function append(stroke,a,b,n,opacity,group,color){
  const radius=Math.max(a[3],b[3])+.0002
  marks=grow(marks,count*5+4,uniforms.paintMarks)
  marks.image.data.set([...a.slice(0,4),...b.slice(0,4),...color,opacity,group,stroke.hard,stroke.layer+(stroke.filter||0),a[4],...n,b[4]],count*20)
  const bins=(i,offset)=>[Math.min(a[i],b[i])-radius,Math.max(a[i],b[i])+radius].map(x=>clamp(Math.floor((x+offset)*31.25),0,39))
  const [x,X]=bins(0,.64),[y,Y]=bins(1,.14),[z,Z]=bins(2,.64)
  const cells=heads.image.data
  for(let w=z;w<=Z;w++)for(let j=y;j<=Y;j++)for(let u=x;u<=X;u++){
   const key=u+40*j+1600*w
   links=grow(links,++end,uniforms.paintLinks)
   links.image.data[end*4]=count;links.image.data[end*4+1]=cells[key];cells[key]=end
  }
  count++
 }
 function add(s,i,id){
  const b=s.points[i],a=i&&!b[8]?s.points[i-1]:b
  const n=b.slice(5,8),c=b[9]||s.color
  const group=s.flow?-(count+1):id+1
  append(s,a,b,n,s.opacity,group,c)
  if(s.mirror){
   const flip=p=>[-p[0],...p.slice(1)]
   append(s,flip(a),flip(b),flip(n),s.opacity,group,c)
  }
 }
 function upload(){heads.needsUpdate=marks.needsUpdate=links.needsUpdate=true}
 function rebuild(strokes){
  heads.image.data.fill(0);count=end=0
  strokes.forEach((s,j)=>s.points.forEach((p,i)=>add(s,i,j)))
  upload()
 }
 function dispose(){heads.dispose();marks.dispose();links.dispose()}
 return {add,rebuild,upload,dispose,uniforms}
}

// Project once per view or pose. Each subsequent sample only tests the local
// screen tile, with perspective-correct interpolation back to rest space.
function picker(mesh,camera){
 const g=mesh.geometry,p=g.attributes.position,r=g.attributes.paintRest,idx=g.index.array
 const m=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
 const e=m.elements,N=48,tiles=Array.from({length:N*N},()=>[]),points=new Float32Array(p.count*4)
 const cell=x=>clamp(Math.floor((x+1)*N*.5),0,N-1)
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),j=i*4
  const w=1/(e[3]*x+e[7]*y+e[11]*z+e[15])
  for(let k=0;k<3;k++)points[j+k]=(e[k]*x+e[k+4]*y+e[k+8]*z+e[k+12])*w
  points[j+3]=w
 }
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i]*4,b=idx[i+1]*4,c=idx[i+2]*4
  const x=points[a],y=points[a+1],u=points[b],v=points[b+1],s=points[c],t=points[c+1]
  if((u-x)*(t-y)<=(v-y)*(s-x)||points[a+3]<=0||points[b+3]<=0||points[c+3]<=0)continue
  const lo=Math.min(x,u,s),hi=Math.max(x,u,s),bot=Math.min(y,v,t),top=Math.max(y,v,t)
  if(lo>1||hi< -1||bot>1||top< -1)continue
  for(let j=cell(bot);j<=cell(top);j++)for(let k=cell(lo);k<=cell(hi);k++)tiles[j*N+k].push(i)
 }
 function sample(x,y){
  let depth=1,result=null
  for(const i of tiles[cell(y)*N+cell(x)]){
   const a=idx[i]*4,b=idx[i+1]*4,c=idx[i+2]*4
   const u=points[b]-points[a],v=points[b+1]-points[a+1],s=points[c]-points[a],t=points[c+1]-points[a+1]
   const dx=x-points[a],dy=y-points[a+1],det=u*t-v*s
   const B=(dx*t-dy*s)/det,C=(dy*u-dx*v)/det,A=1-B-C
   if(A<0||B<0||C<0)continue
   const z=A*points[a+2]+B*points[b+2]+C*points[c+2]
   if(z>=depth||z< -1)continue
   depth=z
   const aa=A*points[a+3],bb=B*points[b+3],cc=C*points[c+3],sum=aa+bb+cc
   const l=v3(a),q=v3(b),o=v3(c),normal=new T.Vector3().subVectors(q,l).cross(new T.Vector3().subVectors(o,l)).normalize()
   result={xyz:l.multiplyScalar(aa).addScaledVector(q,bb).addScaledVector(o,cc).divideScalar(sum).toArray(),normal:normal.toArray(),scale:sum*camera.projectionMatrix.elements[5]}
  }
  return result
 }
 function v3(i){return v().fromBufferAttribute(r,i/4)}
 return {sample,m,g,version:p.version}
}

function book(name){
 const key='luma.paint.v1.'+name
 let saved
 try{saved=JSON.parse(localStorage.getItem(key))}catch{}
 const state={strokes:saved?.strokes||[],alpha:saved?.alpha||[1,1],past:[],future:[],listeners:new Set()}
 let timer
 state.save=()=>{
  clearTimeout(timer)
  try{localStorage.setItem(key,JSON.stringify({strokes:state.strokes,alpha:state.alpha}));state.error=false}
  catch{state.error=true}
  state.saving=false;state.listeners.forEach(fn=>fn('status'))
 }
 state.changed=(kind='all')=>{
  if(kind!=='dab')state.saving=true
  state.listeners.forEach(fn=>fn(kind))
  if(kind!=='dab'){clearTimeout(timer);timer=setTimeout(state.save,300)}
 }
 state.record=()=>{
  state.past.push(state.strokes.slice())
  if(state.past.length>40)state.past.shift()
  state.future=[]
 }
 return state
}
export function bodyPainter({stage,canvas,material,read,redraw,books}){
 let enabled=false,brush=0,color='#bc4542',size=32,hard=88,opacity=100,mirror=false,layer=0
 let data,name,map,grid,stroke,id,last,broken=false,paused=false,refresh=()=>{},pending=[],raf=0
 const cursor=document.createElement('div')
 cursor.className='paint-cursor';cursor.hidden=true;stage.append(cursor)
 const sharedUniforms={}
 const original=material.onBeforeCompile,cache=material.customProgramCacheKey
 material.customProgramCacheKey=()=>cache()+(map?'-body-paint-v1':'')
 material.onBeforeCompile=shader=>{
  original(shader)
  if(!map)return
  Object.assign(shader.uniforms,sharedUniforms)
  shader.vertexShader='attribute vec3 paintRest; varying vec3 paintXYZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npaintXYZ=paintRest;')
  shader.fragmentShader=fragment+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec4 pigmentBase=bodyPaint(0)*paintStrength.x;
    diffuseColor.rgb=diffuseColor.rgb*(1.-pigmentBase.a)+pigmentBase.rgb;`)
   .replace('#include <tonemapping_fragment>',`#include <tonemapping_fragment>
    vec4 annotation=bodyPaint(1)*paintStrength.y;
    gl_FragColor.rgb=gl_FragColor.rgb*(1.-annotation.a)+annotation.rgb;`)
 }
 function update(kind){
  if(kind!=='status'){
   // Keep a warm shader and empty spatial index after undo or clear.
   // Changing shader variants would invalidate Three's cached uniform list.
   if(map||data.strokes.length){
    if(!map){
     material.dispose()
     map=atlas()
     for(const [key,uniform] of Object.entries(map.uniforms)){
      if(sharedUniforms[key]){
       sharedUniforms[key].value=uniform.value
       map.uniforms[key]=sharedUniforms[key]
      }else sharedUniforms[key]=uniform
     }
     material.needsUpdate=true;kind='all'
    }
    if(kind==='all')map.rebuild(data.strokes)
    if(kind==='dab'){
     const s=data.strokes.at(-1)
     map.add(s,s.points.length-1,data.strokes.length-1);map.upload()
    }
    map.uniforms.paintStrength.value.fromArray(data.alpha)
   }
   redraw()
  }
  if(kind!=='dab')refresh()
 }
 function select(next){
  if(name===next)return
  finish();grid=null
  data?.listeners.delete(update)
  if(map){map.dispose();map=null;material.dispose();material.needsUpdate=true}
  name=next;data=null;enabled=false;refresh=()=>{}
  if(name){
   if(!books.has(name))books.set(name,book(name))
   data=books.get(name);data.listeners.add(update);update('all')
  }
  sync()
 }
 function prepare(){
  if(!map&&!enabled)return
  const {model,rows}=read(),g=model?.geometry
  if(!g||g.attributes.paintRest||!rows||rows.length!==g.attributes.position.count*5)return
  const rest=new Float32Array(g.attributes.position.count*3)
  for(let i=0,j=0;i<rows.length;i+=5){rest[j++]=rows[i];rest[j++]=rows[i+1];rest[j++]=rows[i+2]}
  g.setAttribute('paintRest',new T.BufferAttribute(rest,3))
 }
 function sync(){
  const active=enabled&&!!data&&read().available
  stage.classList.toggle('painting',active)
  if(!active){cursor.hidden=true;grid=null}
  else if(!grid&&window.requestIdleCallback)window.requestIdleCallback(()=>{
   if(!enabled||grid||!read().available)return
   const rect=canvas.getBoundingClientRect()
   hit({clientX:rect.left+1,clientY:rect.top+1})
  },{timeout:500})
  redraw()
 }
 function hit(e){
  const {model,camera,panes,available}=read()
  if(!enabled||!available||!camera||!model?.visible)return null
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
  const {w,h}=panes
  if(x<0||x>=w||y<0||y>=h)return null
  prepare()
  if(!model.geometry.attributes.paintRest)return null
  const m=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(model.matrixWorld)
  if(!grid||grid.g!==model.geometry||grid.version!==model.geometry.attributes.position.version||!grid.m.equals(m))grid=picker(model,camera)
  const sample=grid.sample(2*x/w-1,1-2*y/h)
  if(!sample)return null
  const radius=clamp(size/(sample.scale*h),.00045,.05)
  return {...sample,radius,x,y}
 }
 function sampleInk(p){
  for(let j=data.strokes.length-1;j>=0;j--){
   const s=data.strokes[j]
   if(s===stroke||s.filter||s.layer!==layer)continue
   for(let i=s.points.length-1;i>=0;i--){
    const q=s.points[i]
    if(distance(p,q)<=q[3]||s.mirror&&distance([-p[0],p[1],p[2]],q)<=q[3])
     return s.opacity<0?null:q[9]||s.color
   }
  }
  return null
 }
 function dab(e,h){
  if(!h){broken=true;last=null;return}
  const pressure=e.pointerType==='pen'?clamp(e.pressure||.1,.05):1
  const radius=h.radius*(.28+.72*Math.sqrt(pressure))
  if(last&&Math.hypot(last.x-h.x,last.y-h.y)<clamp(size*.065,.85,4)&&(!stroke.flow||e.timeStamp-last.time<16))return
  h.time=e.timeStamp
  const prev=stroke.points.at(-1)
  const jump=prev&&distance(prev,h.xyz)>Math.max(radius*2.5,.006+Math.hypot(h.x-(last?.x??h.x),h.y-(last?.y??h.y))*h.radius*5/size)
  const p=[...h.xyz,radius,Math.sqrt(pressure),...h.normal].map(x=>Math.round(x*1e6)/1e6)
  p.push(broken||jump?1:0)
  if(brush===4){
   const sampled=sampleInk(h.xyz)
   if(sampled)stroke.color=stroke.color.map((c,i)=>c*.85+sampled[i]*.15)
   p.push(stroke.color.slice())
  }
  stroke.points.push(p);last=h;broken=false;data.changed('dab')
 }
 function flush(){
  cancelAnimationFrame(raf);raf=0
  if(stroke)for(const e of pending)dab(e,hit(e))
  pending=[]
 }
 function finish(){
  if(!stroke)return
  flush();stroke=null;last=null;broken=false
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
  data.changed('status')
 }
 function stop(e){e.stopImmediatePropagation();e.preventDefault()}
 function preview(e){
  if(!enabled||!read().available||e.target!==canvas||e.pointerType==='touch'){cursor.hidden=true;return}
  const rect=canvas.getBoundingClientRect(),{w,h}=read().panes
  const x=e.clientX-rect.left,y=e.clientY-rect.top
  cursor.hidden=x>w||y>h
  cursor.style.transform='translate3d('+(x-size/2)+'px,'+(y-size/2)+'px,0)'
  cursor.style.width=cursor.style.height=size+'px'
 }
 stage.addEventListener('pointerdown',e=>{
  if(!enabled||e.target!==canvas||e.button!==0||!e.isPrimary||paused||stroke)return
  const h=hit(e)
  if(!h)return
  stop(e)
  const picked=(brush===4||e.altKey)?sampleInk(h.xyz):null
  if(e.altKey){if(picked){color='#'+new T.Color(...picked).getHexString();refresh()}return}
  if(brush===4&&!picked)return
  if(brush>=6&&!data.strokes.some(s=>s.layer===layer&&!s.filter&&s.opacity>0))return
  data.record()
  stroke={points:[],layer,filter:brush===6?2:brush===7?4:0,color:picked?picked.slice():new T.Color(color).toArray(),opacity:(brush===5?-1:brush===2?.22:brush===4?.55:1)*opacity/100,hard:hard/100,flow:brush===2,mirror}
  data.strokes.push(stroke);id=e.pointerId;canvas.setPointerCapture(id)
  dab(e,h);preview(e)
 },true)
 stage.addEventListener('pointermove',e=>{
  preview(e)
  if(!stroke||e.pointerId!==id)return
  stop(e)
  const samples=e.getCoalescedEvents?.()
  if(samples?.length)pending.push(...samples);else pending.push(e)
  if(!raf)raf=requestAnimationFrame(flush)
 },true)
 for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,e=>{
  if(stroke&&e.pointerId===id){stop(e);if(type==='pointerup'&&e.pointerType!=='pen')pending.push(e);finish()}
 },true)
 stage.addEventListener('pointerleave',()=>cursor.hidden=true)
 window.addEventListener('blur',()=>{paused=false;finish();cursor.hidden=true})
 window.addEventListener('pagehide',()=>{finish();if(data)data.save()})
 function history(redo){
  finish()
  const src=redo?data.future:data.past,dest=redo?data.past:data.future
  if(!src.length)return
  dest.push(data.strokes);data.strokes=src.pop();data.changed()
 }
 window.addEventListener('keydown',e=>{
  if(!enabled||!data||!read().available||e.target.closest?.('input,textarea,button,[contenteditable]'))return
  if(e.code==='Space'){paused=true;e.preventDefault()}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){stop(e);history(e.shiftKey)}
 },true)
 window.addEventListener('keyup',e=>{if(e.code==='Space')paused=false})

 function controls(panel){
  refresh=()=>{}
  sync()
  if(!data||!read().available)return
  const make=(p,t,cls,label='')=>{const n=document.createElement(t);n.className=cls;n.textContent=label;p.append(n);return n}
  const button=(p,label,fn,title=label)=>{
   const b=make(p,'button','',label);b.type='button';b.title=title;b.onclick=fn;return b
  }
  const pressed=(b,value)=>b.setAttribute('aria-pressed',String(value))
  const root=make(panel,'div','body-paint')
  const toggle=button(root,'Paint Mode',()=>{finish();enabled=!enabled;sync();show()})
  toggle.className='paint-toggle'
  toggle.insertAdjacentHTML('afterbegin','<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M9 13 19 3a1.8 1.8 0 0 1 2 2L12 16M9 13c-5 0-3 6-7 7 7 2 11-1 10-4z"/></svg>')
  const content=make(root,'div','paint-content')
  function show(){
   pressed(toggle,enabled);content.hidden=!enabled;content.replaceChildren();refresh=()=>{}
   if(!enabled)return
   const layers=make(content,'div','paint-row')
   for(const [i,label] of ['Material','Annotation'].entries()){
    const b=button(layers,label,()=>{layer=i;show()})
    pressed(b,i===layer)
   }
   make(content,'small','paint-help',brush===6?'Soften paint and its edges on this layer.':brush===7?'Mix nearby paint colors without spreading the outline.':layer?'Unlit marks over the surface.':'Body color that responds to light.')
   const palette=make(content,'div','paint-palette')
   palette.hidden=brush>=6
   const well=make(palette,'input','');well.type='color';well.setAttribute('aria-label','Paint color')
   well.oninput=()=>{color=well.value;refresh()}
   const colors=swatches.map(c=>{
    const b=button(palette,'',()=>{color=c;refresh()},c)
    b.style.background=c;b.setAttribute('aria-label','Paint '+c);return b
   })
   const group=make(content,'div','paint-row paint-brushes')
   brushes.forEach((label,i)=>{
    const b=button(group,label,()=>{brush=i;size=[32,56,64,5,42,40,54,48][i];hard=[88,12,0,92,28,78,10,22][i];show()})
    pressed(b,i===brush)
   })
   function slider(label,value,min,max,unit,change){
    const row=make(content,'label','paint-slider')
    make(row,'span','',label)
    const input=make(row,'input','');input.type='range';input.min=min;input.max=max;input.value=value
    const output=make(row,'output','',value+unit)
    input.oninput=()=>{output.textContent=input.value+unit;change(+input.value)}
   }
   slider('Size',size,2,128,' px',x=>size=x)
   slider(brush>=6?'Strength':'Opacity',opacity,1,100,'%',x=>opacity=x)
   slider('Hardness',hard,0,100,'%',x=>hard=x)
   slider('Layer',Math.round(data.alpha[layer]*100),0,100,'%',x=>{data.alpha[layer]=x/100;data.changed('alpha')})
   const row=make(content,'div','paint-row')
   const flip=button(row,'Mirror',()=>{mirror=!mirror;refresh()},'Paint both sides of the body')
   const undo=button(row,'Undo',()=>history(false)),redo=button(row,'Redo',()=>history(true))
   const clear=button(content,'Clear layer',()=>{
    finish();data.record();data.strokes=data.strokes.filter(s=>s.layer!==layer);data.changed()
   })
   clear.className='paint-clear'
   make(content,'small','paint-help','Paint on the surface. Drag empty space to orbit. Alt-click to sample paint. Turn off to pose.')
   const status=make(content,'small','paint-status')
   refresh=()=>{
    well.value=color;colors.forEach((b,i)=>b.classList.toggle('chosen',swatches[i]===color))
    pressed(flip,mirror);undo.disabled=!data.past.length;redo.disabled=!data.future.length
    clear.disabled=!data.strokes.some(s=>s.layer===layer)
    status.textContent=data.error?'Storage full. Paint is only in this tab.':data.saving?'Saving…':data.strokes.length?'Saved on this device · '+name:''
   }
   refresh()
  }
  show()
 }
 return {select,prepare,controls,finish,sync,dispose(){select(null)}}
}
