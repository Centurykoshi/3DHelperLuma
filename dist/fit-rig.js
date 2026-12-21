import * as T from './three.js'
const V=T.Vector3
const parent=[-1,0,1,2,2,4,5,0,7,8,2,10,11,0,13,14]
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))

// Bake node transforms once so separate clothing, eyes and body share a bind space.
export function prepareStatic(scene,materials){
 scene.updateMatrixWorld(true)
 const meshes=[],bounds=new T.Box3()
 let count=0
 scene.traverseVisible(n=>{
  if(!n.isMesh)return
  const a=n.geometry.attributes.position
  if(!a||n.isInstancedMesh||n.isSkinnedMesh||(count+=a.count)>650000)
   throw Error('Choose a static humanoid under 650,000 vertices without instancing or partial skinning.')
  const g=n.geometry.clone()
  const xyz=new T.BufferAttribute(new Float32Array(a.count*3),3)
  const v=new V()
  for(let i=0;i<a.count;i++){
   n.getVertexPosition(i,v).applyMatrix4(n.matrixWorld)
   xyz.setXYZ(i,v.x,v.y,v.z);bounds.expandByPoint(v)
  }
  g.morphAttributes={}
  g.setAttribute('position',xyz)
  if(g.attributes.normal)g.attributes.normal.applyNormalMatrix(new T.Matrix3().getNormalMatrix(n.matrixWorld))
  else g.computeVertexNormals()
  g.deleteAttribute('tangent')
  if(n.matrixWorld.determinant()<0){
   if(!g.index)g.setIndex(Array.from({length:a.count},(_,i)=>i))
   const idx=g.index.array
   for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]]
  }
  meshes.push(new T.SkinnedMesh(g,n.material))
 })
 const height=bounds.max.y-bounds.min.y
 if(!(height>0&&Number.isFinite(height)))throw Error('Invalid model height.')
 const center=bounds.getCenter(new V());center.y=bounds.min.y
 const root=new T.Group()
 for(const n of materials.keys())n.geometry.dispose()
 materials.clear()
 for(const n of meshes){
  n.geometry.translate(-center.x,-center.y,-center.z).scale(1/height,1/height,1/height)
  n.frustumCulled=false;n.castShadow=n.receiveShadow=true
  root.add(n);materials.set(n,n.material)
 }
 return root
}
export function suggest(root,turn=0){
 const sample=[],v=new V()
 for(const n of root.children){
  const a=n.geometry.attributes.position
  for(let i=0;i<a.count;i+=Math.max(1,Math.floor(a.count/30000))){
   v.fromBufferAttribute(a,i).applyAxisAngle(axis,turn)
   sample.push(v.toArray())
  }
 }
 const width=sample.reduce((w,p)=>Math.max(w,Math.abs(p[0])),0)
 const points=[[0,.52,0],[0,.62,0],[0,.75,0],[0,.88,0]]
 for(const sign of [1,-1]){
  const edge=sample.filter(([x,y])=>sign*x>width*.88&&y>.26&&y<.94).map(p=>p[1]).sort((a,b)=>a-b)
  const y=clamp(edge[Math.floor(edge.length*.5)]??.46,.31,.84)
  const x=clamp(width-.048,.145,.62)
  points.push([sign*.105,.806,0],[sign*(.105+x)*.5,(.806+y)*.5,0],[sign*x,y,0])
  for(const h of [.51,.285,.055]){
   const xs=sample.filter(([x,y])=>sign*x>0&&Math.abs(y-h)<.025&&Math.abs(x)<.18).map(p=>Math.abs(p[0])).sort((a,b)=>a-b)
   points.push([sign*clamp(xs[Math.floor(xs.length*.5)]??.06,.034,.16),h,0])
  }
 }
 for(const p of points){
  const zs=sample.filter(([x,y])=>Math.abs(x-p[0])<.045&&Math.abs(y-p[1])<.035).map(t=>t[2]).sort((a,b)=>a-b)
  if(zs.length)p[2]=(zs[Math.floor(zs.length*.08)]+zs[Math.floor(zs.length*.92)])*.5
 }
 return {points,turn}
}
const axis=new V(0,1,0)
export function bindStatic(root,fit,slots){
 const p=fit.points.map(a=>new V(...a))
 const bones=slots.map((name,i)=>{
  const b=new T.Bone();b.name=name;b.position.copy(p[i])
  if(parent[i]>=0)b.position.sub(p[parent[i]])
  return b
 })
 const meshes=[...root.children]
 bones.forEach((b,i)=>(parent[i]<0?root:bones[parent[i]]).add(b))
 root.updateMatrixWorld(true)
 const skeleton=new T.Skeleton(bones)
 // Each segment belongs to the joint that rotates its proximal end.
 const links=[]
 function link(id,a,b,r){
  const d=b.clone().sub(a),len=d.lengthSq()
  if(len<.000025)throw Error('Choose distinct positions for adjacent joints.')
  links.push({id,a,d,len,r:r*r})
 }
 link(0,p[0],p[1],.064);link(1,p[1],p[2],.065);link(2,p[2],p[3],.062)
 link(3,p[3],p[3].clone().add(new V(0,.11,0)),.055)
 for(const i of [4,10]){
  link(2,p[2],p[i],.041);link(0,p[0],p[i+3],.051)
  for(const j of [0,1,3,4])link(i+j,p[i+j],p[i+j+1],j<3?.029:.044)
  const tip=p[i+2].clone().sub(p[i+1]).setLength(.088).add(p[i+2])
  link(i+2,p[i+2],tip,.029)
  link(i+5,p[i+5],p[i+5].clone().add(new V(0,-.035,.092)),.037)
 }
 const v=new V(),diff=new V(),scores=new Float64Array(16)
 for(const m of meshes){
  const g=m.geometry
  g.rotateY(fit.turn)
  const pos=g.attributes.position,ids=new Uint16Array(pos.count*4),w=new Float32Array(ids.length)
  for(let i=0;i<pos.count;i++){
   v.fromBufferAttribute(pos,i);scores.fill(Infinity)
   for(const l of links){
    diff.subVectors(v,l.a)
    const t=clamp(diff.dot(l.d)/l.len,0,1)
    const d=diff.addScaledVector(l.d,-t).lengthSq()
    scores[l.id]=Math.min(scores[l.id],d-.36*l.r)
   }
   let sum=0,min
   for(let k=0;k<4;k++){
    let best=0
    for(let j=1;j<16;j++)if(scores[j]<scores[best])best=j
    if(!k)min=scores[best]
    const weight=Math.exp((min-scores[best])/.00065)
    ids[4*i+k]=best;w[4*i+k]=weight;sum+=weight;scores[best]=Infinity
   }
   for(let k=0;k<4;k++)w[4*i+k]/=sum
  }
  g.setAttribute('skinIndex',new T.BufferAttribute(ids,4))
  g.setAttribute('skinWeight',new T.BufferAttribute(w,4))
  m.bind(skeleton,new T.Matrix4())
 }
 return bones
}

export function fitPanel(box,state,el,btn,apply,cancel){
 const {root,slots}=state
 const row=()=>el(box,'div','','row')
 el(box,'small','Fit skeleton · Use an upright A or T pose. Turn the model to face you, then drag joints into place.')
 const controls=row()
 const canvas=el(box,'canvas')
 canvas.width=640;canvas.height=640
 canvas.style.cssText='display:block;width:100%;height:auto;touch-action:none;border-radius:14px;background:rgba(0,0,0,.2);cursor:crosshair'
 const ctx=canvas.getContext('2d'),base=document.createElement('canvas')
 base.width=base.height=640
 const info=el(box,'small')
 let side=false,active=2,drag=false,scale
 const project=([x,y,z])=>[320+scale*(side?-z:x),320+scale*(.5-y)]
 function outline(){
  const c=base.getContext('2d'),v=new V(),parts=[]
  let width=.5
  for(const m of root.children){
   const g=m.geometry,a=g.attributes.position,vs=[]
   for(let i=0;i<a.count;i++){
    v.fromBufferAttribute(a,i).applyAxisAngle(axis,state.fit.turn)
    width=Math.max(width,Math.abs(side?v.z:v.x));vs.push(v.toArray())
   }
   parts.push([vs,g.index?.array])
  }
  scale=286/width
  c.clearRect(0,0,640,640);c.fillStyle='#aeaaa4'
  for(const [vs,idx] of parts){
   const pts=vs.map(project)
   for(let i=0;i<(idx?.length??pts.length);i+=3){
    if(i%3000===0)c.beginPath()
    const a=pts[idx?.[i]??i],b=pts[idx?.[i+1]??i+1],d=pts[idx?.[i+2]??i+2]
    if(!a||!b||!d)continue
    const cw=(b[0]-a[0])*(d[1]-a[1])>(b[1]-a[1])*(d[0]-a[0])
    c.moveTo(...a);c.lineTo(...(cw?b:d));c.lineTo(...(cw?d:b));c.closePath()
    if(i%3000===2997)c.fill('nonzero')
   }
   c.fill()
  }
  draw()
 }
 function draw(){
  ctx.clearRect(0,0,640,640);ctx.drawImage(base,0,0)
  const pts=state.fit.points.map(project)
  ctx.strokeStyle='#fff';ctx.lineWidth=4
  pts.forEach((p,i)=>{
   if(!i)return
   ctx.beginPath();ctx.moveTo(...pts[parent[i]]);ctx.lineTo(...p);ctx.stroke()
  })
  for(const i of [...pts.keys(),active]){
   ctx.fillStyle=i===active?'#ffae84':i>=10?'#306568':'#27313d'
   ctx.beginPath();ctx.arc(...pts[i],i===active?14:10,0,Math.PI*2);ctx.fill();ctx.stroke()
  }
  info.textContent=slots[active]+' · '+(side?'Side view':'Front view')
 }
 const xy=e=>{const b=canvas.getBoundingClientRect();return [(e.clientX-b.left)*640/b.width,(e.clientY-b.top)*640/b.height]}
 canvas.onpointerdown=e=>{
  const [x,y]=xy(e)
  let best=48
  state.fit.points.forEach((p,i)=>{
   const [a,b]=project(p),d=Math.hypot(a-x,b-y)
   if(d<best){active=i;best=d}
  })
  if(best===48)return
  drag=true;canvas.setPointerCapture(e.pointerId);draw()
 }
 canvas.onpointermove=e=>{
  if(!drag)return
  const [x,y]=xy(e),p=state.fit.points[active]
  p[side?2:0]=clamp((x-320)/scale,-.8,.8)*(side?-1:1)
  p[1]=clamp(.5+(320-y)/scale,0,1);draw()
 }
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>drag=false
 btn(controls,'Turn 90°',()=>{state.fit=suggest(root,state.fit.turn+Math.PI/2);side=false;outline()})
 btn(controls,'Front',()=>{side=false;outline()})
 btn(controls,'Side',()=>{side=true;outline()})
 const change=row()
 btn(change,'Previous',()=>{active=(active+15)%16;draw()})
 btn(change,'Next joint',()=>{active=(active+1)%16;draw()})
 btn(change,'Reset',()=>{state.fit=suggest(root,state.fit.turn);draw()})
 const actions=row()
 btn(actions,'Apply rig',()=>apply(state.fit),true);btn(actions,'Cancel',cancel)
 outline()
}
