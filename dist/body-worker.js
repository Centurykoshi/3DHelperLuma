import {Vector3} from './three.js'
import {bodyField} from './body-types.js?v=116'

// Structured cloning sends numeric coordinates, not Vector3 methods.
function buildShape([values,rig,...axes]){
 const vector=v=>new Vector3(v.x,v.y,v.z)
 for(const k of Object.keys(rig))rig[k]=vector(rig[k])
 const transform=bodyField(values,rig,...axes.map(vector)),v=new Vector3()
 return (p,rows)=>{
  for(let j=0,k=0;j<p.length;j+=3,k+=5)
   transform(v.fromArray(p,j),rows[k],rows[k+1],rows[k+3]).toArray(p,j)
 }
}
import {loadBody,poseBody} from './body-rig.js?v=121'
let source,latest
self.onmessage=async({data})=>{
 const {id,key,angles,shape}=data
 latest=id
 try{
  const body=await (source??=loadBody(key))
  if(angles&&latest!==id)return
  if(!angles){
   const rows=body.rows.slice(),index=body.g.index.array.slice()
   self.postMessage({id,rows,index},[rows.buffer,index.buffer])
  }else{
   const mesh=poseBody(body,angles,shape?buildShape(shape):null)
   self.postMessage({id,...mesh},[mesh.positions.buffer,mesh.normals.buffer])
  }
 }catch(error){self.postMessage({id,error:String(error)})}
}
