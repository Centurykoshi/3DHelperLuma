// planes of the head Asaro by IdonKorch, CC BY 4.0. See asaro-credit.txt.
const cache=new Map()
export async function importedHead(T,mode='Simplified'){
 const detailed=mode==='Detailed',skull=mode==='Skeleton'
 let pending=cache.get(mode)
 if(!pending)pending=fetch(skull?'./skull.bin?v=1':detailed?'./asaro-idonkorch.bin?v=31':'./asaro-original.bin').then(async response=>{
  if(!response.ok)throw Error('Head download failed')
  const data=await response.arrayBuffer()
  const [n,t]=new Uint32Array(data,0,2)
  if(skull){
   // BodyParts3D / DBCLS, CC BY-SA 2.1 Japan. See skull-credit.txt.
   if(n!==37061||t!==73974||data.byteLength!==8+6*(n+t))throw Error('Incomplete skull')
   const xyz=Float32Array.from(new Int16Array(data,8,3*n),v=>v/140000)
   const faces=new Uint16Array(data,8+6*n,3*t)
   if(!faces.every(i=>i<n))throw Error('Invalid skull geometry')
   return {xyz,faces}
  }
  if(n!==(detailed?44862:44066)||t!==(detailed?89748:85000)||data.byteLength!==8+12*(n+t))throw Error('Incomplete Asaro model')
  const xyz=new Float32Array(data,8,3*n),faces=new Uint32Array(data,8+12*n,3*t)
  if(!xyz.every(Number.isFinite)||!faces.every(i=>i<n))throw Error('Invalid Asaro geometry')
  return {xyz,faces}
 }).catch(e=>{cache.delete(mode);throw e})
 cache.set(mode,pending)
 const {xyz,faces}=await pending
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(xyz,3))
 g.setIndex(new T.BufferAttribute(faces,1))
 g.computeVertexNormals()
 g.computeBoundingSphere()
 return g
}
