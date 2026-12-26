import {loadBody,poseBody} from './body-rig.js'
let source,latest
self.onmessage=async({data})=>{
 const {id,key,angles}=data
 latest=id
 try{
  const body=await (source??=loadBody(key))
  if(angles&&latest!==id)return
  if(!angles){
   const rows=body.rows.slice(),index=body.g.index.array.slice()
   self.postMessage({id,rows,index},[rows.buffer,index.buffer])
  }else{
   const mesh=poseBody(body,angles)
   self.postMessage({id,...mesh},[mesh.positions.buffer,mesh.normals.buffer])
  }
 }catch(error){self.postMessage({id,error:String(error)})}
}
