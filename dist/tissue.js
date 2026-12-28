// Illustrative soft-tissue envelope. Sample the native figure's surface in
// rest space so the outline follows the actual torso even in preview LOD.
export function breastLayer(T,base){
 const material=new T.MeshStandardMaterial({color:0xe9ac75,emissive:0xb0653d,
  emissiveIntensity:.27,roughness:.8,transparent:true,depthWrite:false,
  vertexColors:true,toneMapped:false})
 const mesh=new T.Mesh(new T.BufferGeometry(),material)
 mesh.renderOrder=2
 let source,indices
 const topology=new WeakMap()
 const ramp=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
 function build(g,subset,base){
  const count=g.attributes.position.count,alpha=new Float32Array(count)
  for(let i=0;i<count;i++){
   const j=5*(subset?subset[i]:i),x=Math.abs(base[j]),y=base[j+1],z=base[j+2]
   if(y<.676||y>.791||x>.105||z<.031)continue
   const r=Math.hypot((x-.05)/.05,(y-.723)/(y>.723?.062:.045))
   alpha[i]=ramp((1.05-r)/.24)*ramp((z-.032)/.023)*ramp((x-.002)/.009)
  }
  const ids=[],lookup=new Map(),faces=[],colors=[],tri=g.index.array
  for(let i=0;i<tri.length;i+=3){
   if(!(alpha[tri[i]]||alpha[tri[i+1]]||alpha[tri[i+2]]))continue
   for(let j=i;j<i+3;j++){
    const id=tri[j]
    if(!lookup.has(id)){
     lookup.set(id,ids.length);ids.push(id);colors.push(1,1,1,alpha[id])
    }
    faces.push(lookup.get(id))
   }
  }
  return {ids,faces,colors}
 }
 function rebuild(g,subset,rows){
  if(!topology.has(g))topology.set(g,build(g,subset,rows))
  const {ids,faces,colors}=topology.get(g)
  indices=ids;source=g
  mesh.geometry.dispose()
  const geo=mesh.geometry=new T.BufferGeometry()
  geo.setIndex(faces)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  for(const key of ['position','normal'])geo.setAttribute(key,new T.BufferAttribute(new Float32Array(ids.length*3),3))
 }
 return {mesh,update(g,subset,rows=base){
  if(g!==source)rebuild(g,subset,rows)
  for(const key of ['position','normal']){
   const a=g.attributes[key].array,b=mesh.geometry.attributes[key]
   for(let i=0;i<indices.length;i++){
    const j=3*indices[i]
    b.array[3*i]=a[j];b.array[3*i+1]=a[j+1];b.array[3*i+2]=a[j+2]
   }
   b.needsUpdate=true
  }
  mesh.geometry.computeBoundingSphere()
 },set(enabled,opacity){
  mesh.visible=enabled&&opacity>0
  material.opacity=opacity/100
 }}
}
