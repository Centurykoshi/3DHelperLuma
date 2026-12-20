// planes of the head Asaro by IdonKorch, CC BY 4.0. See asaro-credit.txt.
const cache=new Map()
export async function importedHead(T,mode='Simplified'){
 const detailed=mode==='Detailed'
 let pending=cache.get(mode)
 if(!pending)pending=fetch(detailed?'./asaro-idonkorch.bin?v=31':'./asaro-original.bin').then(async response=>{
  if(!response.ok)throw Error('Head download failed')
  const data=await response.arrayBuffer()
  const [n,t]=new Uint32Array(data,0,2)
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
