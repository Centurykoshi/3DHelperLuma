// Planes of the head Asaro by IdonKorch, CC BY 4.0. See asaro-credit.txt.
// BodyParts3D skull with Blender Studio nasal geometry. See skull-credit.txt.
import {asset,packed} from './progressive.js?v=2'
const cache=new Map()

// Keep the authored silhouette and triangle order. Average adjacent faces
// only within a sculpted plane, using corner angles to avoid tiny triangles
// pulling the normals away from a broad forehead or cheek. Split vertices
// at hard creases instead of making the entire head look faceted.
function planeNormals(xyz,faces,ao,lite){
 const n=xyz.length/3,nc=faces.length
 const groups=new Uint32Array(n),positions=new Map()
 for(let i=0;i<n;i++){
  const key=xyz[3*i]+','+xyz[3*i+1]+','+xyz[3*i+2]
  if(!positions.has(key))positions.set(key,i)
  groups[i]=positions.get(key)
 }
 const heads=new Int32Array(n).fill(-1),next=new Int32Array(nc)
 const normals=new Float32Array(nc),weights=new Float32Array(nc)
 for(let i=0;i<nc;i+=3){
  const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3
  const ux=xyz[b]-xyz[a],uy=xyz[b+1]-xyz[a+1],uz=xyz[b+2]-xyz[a+2]
  const vx=xyz[c]-xyz[a],vy=xyz[c+1]-xyz[a+1],vz=xyz[c+2]-xyz[a+2]
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.hypot(x,y,z)||1
  normals[i]=x/l;normals[i+1]=y/l;normals[i+2]=z/l
  for(let j=0;j<3;j++){
   const k=i+j,g=groups[faces[k]],p=faces[k]*3,q=faces[i+(j+1)%3]*3,r=faces[i+(j+2)%3]*3
   next[k]=heads[g];heads[g]=k
   const ax=xyz[q]-xyz[p],ay=xyz[q+1]-xyz[p+1],az=xyz[q+2]-xyz[p+2]
   const bx=xyz[r]-xyz[p],by=xyz[r+1]-xyz[p+1],bz=xyz[r+2]-xyz[p+2]
   weights[k]=Math.atan2(l,ax*bx+ay*by+az*bz)
  }
 }
 const outputXYZ=new Float32Array((n+nc)*3),outputNormals=new Float32Array((n+nc)*3)
 outputXYZ.set(xyz)
 const index=new Uint32Array(nc),variants=new Int32Array(n).fill(-1),variantNext=new Int32Array(n+nc)
 const crease=Math.cos((lite?24:14)*Math.PI/180)
 let count=n
 for(let k=0;k<nc;k++){
  const src=faces[k],f=k-k%3,nx=normals[f],ny=normals[f+1],nz=normals[f+2]
  let x=0,y=0,z=0
  for(let j=heads[groups[src]];j!==-1;j=next[j]){
   const other=j-j%3,ox=normals[other],oy=normals[other+1],oz=normals[other+2]
   if(nx*ox+ny*oy+nz*oz<crease)continue
   const w=weights[j]
   x+=ox*w;y+=oy*w;z+=oz*w
  }
  const len=Math.hypot(x,y,z)
  if(len>1e-8){x/=len;y/=len;z/=len}else{x=nx;y=ny;z=nz}
  let dst=variants[src]
  for(;dst!==-1;dst=variantNext[dst]){
   const d=dst*3
   if(Math.abs(outputNormals[d]-x)<1e-5&&Math.abs(outputNormals[d+1]-y)<1e-5&&Math.abs(outputNormals[d+2]-z)<1e-5)break
  }
  if(dst===-1){
   dst=variants[src]===-1?src:count++
   if(dst!==src)outputXYZ.set(xyz.subarray(src*3,src*3+3),dst*3)
   const d=dst*3
   outputNormals[d]=x;outputNormals[d+1]=y;outputNormals[d+2]=z
   variantNext[dst]=variants[src];variants[src]=dst
  }
  index[k]=dst
 }
 // Crease vertices share the source cavity value on both sides.
 const color=new Uint8Array(count*3).fill(255)
 if(ao?.length===n)for(let k=0;k<nc;k++){
  const i=index[k]*3
  color[i]=color[i+1]=color[i+2]=ao[faces[k]]
 }
 return {color,xyz:outputXYZ.slice(0,count*3),faces:index,normals:outputNormals.slice(0,count*3),sourceVertexCount:n}
}
export async function importedHead(T,mode='Simplified',{preview=false,signal}={}){
 const detailed=mode==='Detailed',skull=mode==='Skeleton'
 const name=skull?'skull':detailed?'asaro-idonkorch':'asaro-original'
 const original='./'+name+'.bin'+(skull?'?v=2':detailed?'?v=31':'')
 const lite=preview&&!cache.has(name),key=lite?name+'-lite':name
 if(!cache.has(key)){
  const [data,occlusion]=await Promise.all([
   lite?packed(key,signal,'high'):asset(name,original,signal),
   skull?null:fetch('./progressive/'+key+'.ao.txt?v=1',{signal})
    .then(async response=>response.ok?Uint8Array.from(atob(await response.text()),c=>c.charCodeAt(0)):null)
    .catch(()=>null)
  ])
  signal?.throwIfAborted?.()
  const [n,t]=new Uint32Array(data,0,2)
  const valid=lite?n>0&&n<20000&&t>0&&t<30000:
   skull?n===37642&&t===75062:n===(detailed?44862:44066)&&t===(detailed?89748:85000)
  const end=8+(skull?6:12)*(n+t)
  if(!valid||data.byteLength!==end+(skull?n:0))throw Error('Incomplete head model')
  const xyz=skull?Float32Array.from(new Int16Array(data,8,3*n),v=>v/140000):new Float32Array(data,8,3*n)
  const faces=skull?new Uint16Array(data,8+6*n,3*t):new Uint32Array(data,8+12*n,3*t)
  if(!xyz.every(Number.isFinite)||!faces.every(i=>i<n))throw Error('Invalid head geometry')
  // One byte of baked cavity shading per skull vertex, in linear space.
  let color
  if(skull){
   const ao=new Uint8Array(data,end,n)
   color=new Uint8Array(n*3)
   for(let i=0;i<n;i++)color.fill(ao[i],i*3,i*3+3)
  }
  cache.set(key,skull?{xyz,faces,color,sourceVertexCount:n}:planeNormals(xyz,faces,occlusion,lite))
  if(!lite)cache.delete(name+'-lite')
 }
 const {xyz,faces,color,normals,sourceVertexCount}=cache.get(key)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(xyz,3))
 if(color)g.setAttribute('color',new T.BufferAttribute(color,3,true))
 g.setIndex(new T.BufferAttribute(faces,1))
 if(normals)g.setAttribute('normal',new T.BufferAttribute(normals,3))
 else g.computeVertexNormals()
 g.computeBoundingSphere()
 g.userData.preview=lite
 g.userData.sourceVertexCount=sourceVertexCount
 g.userData.planeNormals=!skull
 return g
}

