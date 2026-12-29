// Two closed soft-tissue volumes. Coordinates are normalized by the height
// of Luma's rest figure. The oblique section planes follow the rib cage.
export function breastLayer(T,items,parts,info){
 const geo=new T.BufferGeometry()
 const pec=items.find(m=>info[m.userData.id]?.name.endsWith('Pectoralis major'))
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.83,
  emissive:0xb16a58,emissiveIntensity:.23,toneMapped:false})
 if(pec)material.onBeforeCompile=pec.material.onBeforeCompile
 const mesh=new T.Mesh(geo,material)
 const clamp=x=>Math.min(1,Math.max(0,x))
 const fade=x=>{x=clamp(x);return x*x*(3-2*x)}
 const ringSize=48,steps=32,samples=[],colors=[],faces=[]
 const c=2/Math.sqrt(5),s=c/2
 // Anterior chest depth samples from the rest atlas in the oblique
 // section, at 1% height intervals, medial to lateral, inferior to superior.
 const bed=[
  [-5,-3,-2,0,-1,-3,-6,-14,-25],
  [-6,-3,0,0,0,-1,-6,-11,-21],
  [-8,-1,1,1,2,-1,-4,-10,-17],
  [-7,-4,-1,0,2,-1,-5,-10,-16],
  [-11,-7,-5,-1,-1,-1,-2,-10,-17],
  [-13,-10,-6,-3,-2,-2,-4,-6,-15],
  [-16,-13,-10,-6,-5,-5,-5,-6,-11],
  [-20,-15,-13,-10,-8,-7,-7,-8,-11],
  [-26,-21,-18,-14,-12,-10,-9,-10,-13],
  [-32,-27,-24,-19,-16,-14,-12,-14,-16]
 ]
 function wall(u,y){
  const col=clamp((u+.035)/.08)*8,row=clamp((y-.69)/.09)*9
  const i=Math.min(7,Math.floor(col)),j=Math.min(8,Math.floor(row))
  const line=k=>bed[k][i]+(bed[k][i+1]-bed[k][i])*(col-i)
  return (line(j)*(1-row+j)+line(j+1)*(row-j))*.001
 }
 for(const sign of [1,-1]){
  const first=samples.length
  function node(h,v,w){
   const u=.004+.040*h+.005*v, y=.725+v*(v>0?.053:.036)+.003*h
   const depth=wall(u,y)
   // Fuller inferior pole, tapered superior slope and a lateral extension.
   // The posterior cap sits just inside the chest to avoid a visible seam.
   const front=w>0?Math.pow(w,1.15):0
   const rise=.0245*(1+.26*h-.27*v)*front
   const z=depth-.0016+rise-.002*Math.max(0,-w)
   const x=sign*(.047+c*u+s*z),forward=.074-s*u+c*z
   const weight=fade(front*1.45)
   samples.push({x,y,z:forward,weight,ax:sign*(.047+c*u+s*depth),az:.074-s*u+c*depth})
   const tint=new T.Color(0xc47665).lerp(new T.Color(0xe8a080),.18+.82*weight)
   tint.multiplyScalar(.84+.16*fade((v+1)*2.5))
   colors.push(tint.r,tint.g,tint.b)
  }
  node(0,0,1)
  for(let k=1;k<steps;k++){
   const angle=Math.PI*k/steps,r=Math.sin(angle)
   for(let i=0;i<ringSize;i++){
    const a=2*Math.PI*i/ringSize
    node(r*Math.cos(a),r*Math.sin(a),Math.cos(angle))
   }
  }
  const last=samples.length
  node(0,0,-1)
  function triangle(a,b,d){if(sign>0)faces.push(a,b,d);else faces.push(a,d,b)}
  for(let i=0;i<ringSize;i++){
   const next=(i+1)%ringSize
   triangle(first,first+1+i,first+1+next)
   for(let k=0;k<steps-2;k++){
    const a=first+1+k*ringSize+i,b=a+next-i
    triangle(a,a+ringSize,b);triangle(b,a+ringSize,b+ringSize)
   }
   triangle(last,last-ringSize+next,last-ringSize+i)
  }
 }
 geo.setIndex(faces)
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const position=new T.BufferAttribute(new Float32Array(samples.length*3),3)
 geo.setAttribute('position',position)
 // Bind in rest space only. Live deltas come from the deformed atlas at
 // the root and the selected body's posed surface over the free volume.
 const cell=.014
 function key(x,y,z){return Math.floor(x/cell)*65536+Math.floor(y/cell)*256+Math.floor(z/cell)}
 function grid(){
  const buckets=new Map()
  return {
   add(x,y,z,index,source){
    if(y<.667||y>.81||Math.abs(x)>.116||z<.012)return
    const k=key(x,y,z)
    if(!buckets.has(k))buckets.set(k,[])
    buckets.get(k).push({x,y,z,index,source})
   },
   bind(x,y,z){
    const nearby=[],base=key(x,y,z)
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let d=-1;d<=1;d++){
     const list=buckets.get(base+a*65536+b*256+d)
     if(!list)continue
     for(const p of list){
      const r=(p.x-x)**2+(p.y-y)**2+(p.z-z)**2
      if(r>=.00055||nearby.length===12&&r>=nearby[11].r)continue
      let j=Math.min(nearby.length,11)
      while(j>0&&nearby[j-1].r>r){nearby[j]=nearby[j-1];j--}
      nearby[j]={p,r}
     }
    }
    const anchors=nearby
    let total=0
    for(const a of anchors)total+=a.scale=1/(.000045+a.r)**2
    for(const a of anchors)a.scale/=total
    return anchors
   }
  }
 }
 const atlas=grid()
 for(let i=0;i<items.length;i++){
  const item=items[i],name=info[item.userData.id].name
  if(!/Pectoralis major|Abdominal wall|Abdominal aponeurosis|External oblique/.test(name))continue
  const rest=parts[i].rest,source=item.geometry.attributes.position.array
  for(let j=0;j<rest.length;j+=4)atlas.add(rest[j],rest[j+1],rest[j+2],j/4*3,source)
 }
 const roots=samples.map(p=>atlas.bind(p.ax,p.y,p.az))
 const cache=new WeakMap()
 function skinBindings(g,rows){
  const surface=grid()
  for(let j=0;j<rows.length;j+=5)surface.add(rows[j],rows[j+1],rows[j+2],j/5*3,null)
  const bindings=samples.map(p=>p.weight?surface.bind(p.x,p.y,p.z):[])
  cache.set(g,bindings)
  return bindings
 }
 function offset(i,list,skin,w){
  if(!w)return
  for(const a of list){
   const p=a.p,j=p.index,src=p.source||skin,t=a.scale*w
   position.array[i]+=(src[j]-p.x)*t
   position.array[i+1]+=(src[j+1]-p.y)*t
   position.array[i+2]+=(src[j+2]-p.z)*t
  }
 }
 return {mesh,update(g,rows){
  const bindings=cache.get(g)||skinBindings(g,rows)
  const skin=g.attributes.position.array
  for(let i=0;i<samples.length;i++){
   const p=samples[i],w=bindings[i].length?p.weight:0
   position.setXYZ(i,p.x,p.y,p.z)
   offset(3*i,roots[i],null,1-w)
   offset(3*i,bindings[i],skin,w)
  }
  position.needsUpdate=true
  geo.computeVertexNormals();geo.computeBoundingSphere()
 }}
}
