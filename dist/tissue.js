// Illustrative soft-tissue envelope. Sample the native figure's surface in
// rest space so the outline follows the actual torso even in preview LOD.
export function breastLayer(T,base,pectoral){
 // Match the atlas' diffuse floor so exposure and light direction read as
 // one continuous form. The warmer core still distinguishes soft tissue.
 const material=new T.MeshStandardMaterial({color:0xffffff,emissive:0xc06b5c,
  emissiveIntensity:.25,roughness:.83,transparent:true,depthWrite:false,
  vertexColors:true,toneMapped:false})
 if(pectoral)material.onBeforeCompile=pectoral.onBeforeCompile
 const rim=new T.Color(0xd47463),core=new T.Color(0xe39078)
 const mesh=new T.Mesh(new T.BufferGeometry(),material)
 mesh.renderOrder=2
 let source,indices,inset
 const topology=new WeakMap()
 const ramp=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
 function build(g,subset,base){
  const count=g.attributes.position.count,alpha=new Float32Array(count)
  for(let i=0;i<count;i++){
   const j=5*(subset?subset[i]:i),x=Math.abs(base[j]),y=base[j+1],z=base[j+2]
   if(y<.674||y>.806||x>.112||z<.019)continue
   // Follow the lower fold and carry the upper lateral margin toward
   // the axillary fold. Fade near the sternum and before the upper arm.
   const lateral=ramp((x-.05)/.049)
   const lower=.679+.014*lateral+.009*ramp((.032-x)/.03)
   const upper=.78+.018*lateral
   const vertical=ramp((y-lower)/.021)*ramp((upper-y)/.054)
   const front=ramp((z-.019)/.035)*ramp((.112-x)/.024)
   const sternum=.18+.82*ramp((x-.001)/.024)
   alpha[i]=vertical*front*sternum
  }
  const ids=[],lookup=new Map(),faces=[],colors=[],depth=[],tri=g.index.array
  const tint=new T.Color()
  for(let i=0;i<tri.length;i+=3){
   if(!(alpha[tri[i]]||alpha[tri[i+1]]||alpha[tri[i+2]]))continue
   for(let j=i;j<i+3;j++){
    const id=tri[j]
    if(!lookup.has(id)){
     lookup.set(id,ids.length);ids.push(id)
     const j=5*(subset?subset[id]:id),y=base[j+1],z=base[j+2],a=alpha[id]
     const support=ramp((z-.05)/.044)*ramp((y-.686)/.027)*ramp((.776-y)/.045)
     tint.copy(rim).lerp(core,support*a)
     tint.multiplyScalar(.84+.16*ramp((y-.69)/.02))
     colors.push(tint.r,tint.g,tint.b,a)
     // Tuck the perimeter into the posed chest using the current skin
     // normal, keeping the central volume and avoiding a floating rim.
     depth.push((.0035+.0025*ramp((Math.abs(base[j])-.06)/.032))*(1-a)**2)
    }
    faces.push(lookup.get(id))
   }
  }
  return {ids,faces,colors,depth}
 }
 function rebuild(g,subset,rows){
  if(!topology.has(g))topology.set(g,build(g,subset,rows))
  const {ids,faces,colors,depth}=topology.get(g)
  indices=ids;source=g;inset=depth
  mesh.geometry.dispose()
  const geo=mesh.geometry=new T.BufferGeometry()
  geo.setIndex(faces)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  for(const key of ['position','normal'])geo.setAttribute(key,new T.BufferAttribute(new Float32Array(ids.length*3),3))
 }
 return {mesh,update(g,subset,rows=base){
  if(g!==source)rebuild(g,subset,rows)
  const {position,normal}=mesh.geometry.attributes
  const pos=g.attributes.position.array,norm=g.attributes.normal.array
  for(let i=0;i<indices.length;i++){
   const j=3*indices[i],d=inset[i]
   for(let axis=0;axis<3;axis++){
    const n=norm[j+axis]
    normal.array[3*i+axis]=n
    position.array[3*i+axis]=pos[j+axis]-n*d
   }
  }
  normal.needsUpdate=position.needsUpdate=true
  mesh.geometry.computeBoundingSphere()
 },set(enabled,opacity){
  mesh.visible=enabled&&opacity>0
  material.opacity=opacity/100
 }}
}
