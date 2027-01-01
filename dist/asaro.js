// Planes of the head Asaro by IdonKorch, CC BY 4.0. See asaro-credit.txt.
// BodyParts3D skull with Blender Studio nasal geometry. See skull-credit.txt.
import {asset,packed} from './progressive.js?v=2'
const cache=new Map()
export async function importedHead(T,mode='Simplified',{preview=false,signal}={}){
 const detailed=mode==='Detailed',skull=mode==='Skeleton'
 const name=skull?'skull':detailed?'asaro-idonkorch':'asaro-original'
 const original='./'+name+'.bin'+(skull?'?v=2':detailed?'?v=31':'')
 const lite=preview&&!cache.has(name),key=lite?name+'-lite':name
 if(!cache.has(key)){
  const data=await (lite?packed(key,signal,'high'):asset(name,original,signal))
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
  cache.set(key,{xyz,faces,color})
  if(!lite)cache.delete(name+'-lite')
 }
 const {xyz,faces,color}=cache.get(key)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(xyz,3))
 if(color)g.setAttribute('color',new T.BufferAttribute(color,3,true))
 g.setIndex(new T.BufferAttribute(faces,1))
 g.computeVertexNormals()
 g.computeBoundingSphere()
 g.userData.preview=lite
 return g
}
