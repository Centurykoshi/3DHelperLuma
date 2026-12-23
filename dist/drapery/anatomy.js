import {hand,legs,pivots} from './anatomy-data.js'

// Blend positions in bone-local frames. Baking a posed geometry keeps the
// software canvas, WebGL, joint handles and PNG export on the same surface.
function bake({T,V,mesh},source,frames,place,material,mirror=false,filter=null){
 const out=new Float32Array(source.pos.length),v=V(),local=V(),sum=V()
 const keep=filter?new Uint8Array(out.length/3):null
 for(let i=0;i<out.length/3;i++){
  v.fromArray(source.pos,3*i)
  if(filter&&!filter(v)){continue}
  if(keep)keep[i]=1
  sum.set(0,0,0)
  let total=0
  for(let k=i*4;k<i*4+4;k++){
   const weight=source.weights[k],f=frames[source.joints[k]]
   if(!f||!weight)continue
   local.copy(v).sub(f.origin).multiply(f.scale).applyQuaternion(f.rotation).add(f.target)
   sum.addScaledVector(local,weight); total+=weight
  }
  if(total)sum.multiplyScalar(1/total)
  place(sum).toArray(out,i*3)
 }
 const faces=[]
 for(let i=0;i<source.faces.length;i+=3){
  const a=source.faces[i],b=source.faces[i+1],c=source.faces[i+2]
  if(keep&&!(keep[a]&&keep[b]&&keep[c]))continue
  faces.push(a,mirror?c:b,mirror?b:c)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(out,3));g.setIndex(faces)
 mesh(g,material)
}

export function poseHand(ctx,wp,mark,i){
 const {T,V,s}=ctx,rot=()=>new T.Quaternion(),p=pivots.map(v=>V(...v))
 const fs=s.fingers[i],pose=s.handPoses[i],spread=s.spread/100*(pose==='Victory'?1.8:['Flat','Blade'].includes(pose)?.1:1)
 const frames=p.map(o=>({origin:o,target:o.clone(),rotation:rot(),scale:V(1,1,1)}))
 const thickness=1+(.32-s.boniness/100)*.18
 for(let n=0;n<5;n++){
  const root=n?1+5*n:1,curl=fs[n]*Math.PI/180
  let target=p[root].clone()
  for(let k=0;k<4;k++){
   const id=root+k,f=frames[id]
   f.target=target.clone()

   if(k===3)break
   const d=p[id+1].clone().sub(p[id])
   const twist=n?[.85,1.90,2.57][k]*curl:[.49,.86,1.18][k]*curl
   const yaw=n?[0,-.37,-.10,.12,.33][n]*(spread-.27):.85*curl-.2*spread
   f.rotation.setFromEuler(new T.Euler(twist,n?0:-.30*curl,yaw,'ZXY'))
   f.scale.set(thickness,1,thickness)
   target.add(d.applyQuaternion(f.rotation))
  }
 }
 // Bring the two contact pads together, retaining each thumb segment length.
 if((pose==='OK'||pose==='Pinch')&&fs[0]===(pose==='OK'?68:78)&&fs[1]===(pose==='OK'?72:63)){
  const chain=frames.slice(1,5).map(f=>f.target)
  const base=chain[0].clone(),goal=frames[9].target.clone().add(V(.01,-.08,0))
  const lengths=chain.slice(1).map((v,k)=>v.distanceTo(chain[k]))
  const place=(a,b,d)=>a.sub(b).setLength(d).add(b)
  for(let j=0;j<10;j++){
   chain[3].copy(goal)
   for(let k=2;k>=0;k--)place(chain[k],chain[k+1],lengths[k])
   chain[0].copy(base)
   for(let k=0;k<3;k++)place(chain[k+1],chain[k],lengths[k])
  }
  for(let k=0;k<3;k++)frames[k+1].rotation.setFromUnitVectors(p[k+2].clone().sub(p[k+1]).normalize(),chain[k+1].clone().sub(chain[k]).normalize())
 }
 for(let n=0;n<5;n++)for(let k=0;k<4;k++){
  const v=frames[(n?1+5*n:1)+k].target
  mark(wp(v.x,v.y,v.z),i,n*4+k)
 }
 bake(ctx,hand,frames,v=>wp(v.x,v.y,v.z),0,!i)
}

export function poseLegs(ctx,rig,garment){
 const {V,T}=ctx,frames=[]
 const frame=(origin,target,rotation,scale)=>({origin,target,rotation,scale})
 frames[0]=frame(V(0,.88,.018),V(0,rig.hipHeight,0),new T.Quaternion(),V(2.18,1.9,1.92))
 frames[1]=frames[0]
 for(let i=0;i<2;i++){
  const [hip,knee,ankle]=rig.legs[i],sign=i?1:-1,base=i?13:9
  const along=(p,q)=>new T.Quaternion().setFromUnitVectors(V(0,-1,0),q.clone().sub(p).normalize())
  frames[base]=frame(V(.091*sign,.88,.01),hip,along(hip,knee),V(1.73,hip.distanceTo(knee)/.41,1.65))
  frames[base+1]=frame(V(.068*sign,.47,0),knee,along(knee,ankle),V(1.87,knee.distanceTo(ankle)/.389,1.85))
  frames[base+2]=frame(V(.07*sign,.081,0),ankle,new T.Quaternion().setFromAxisAngle(V(0,1,0),rig.feet[i].yaw??0)
   .multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),rig.feet[i].pitch)),V(1.94,1.21,1.68))
 }
 bake(ctx,legs,frames,v=>v,1,false,v=>v.y>.985||v.y<(garment==='Shorts'?.63:garment.endsWith('skirt')?.62:.136))
 // Close the open waist plane independently to keep its normals flat.
 const rim=[]
 for(let i=0;i<legs.pos.length;i+=3){
  const v=V().fromArray(legs.pos,i)
  if(v.y>1.186){v.y=1.19;rim.push(v.sub(frames[0].origin).multiply(frames[0].scale).add(frames[0].target))}
 }
 const angle=v=>Math.atan2(v.x,v.z-.046)
 rim.sort((a,b)=>angle(a)-angle(b))
 const center=V(0,rig.hipHeight+.589,.046),vertices=[]
 rim.forEach((v,i)=>vertices.push(...center.toArray(),...v.toArray(),...rim[(i+1)%rim.length].toArray()))
 const cap=new T.BufferGeometry()
 cap.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 cap.setIndex([...Array(vertices.length/3).keys()])
 ctx.mesh(cap,1)
}
