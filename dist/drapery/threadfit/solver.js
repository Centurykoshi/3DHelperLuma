// One WASM world, shared by all panels. Input messages are ordered and
// results are versioned so a late solve cannot move a different garment.
import {runtime,material} from './runtime.js'
let c,indices,version,count
try{
 c=await runtime()
 c.cut_settings(2,3,1)
 c.cut_rod(0,0,0,0,0)
 self.postMessage({ready:true})
}catch(error){self.postMessage({error:error.message})}
self.onmessage=({data:d})=>{
 try{
  if(d.input){
   version=d.version;indices=d.indices;count=d.input.length/9
   material(c,d.material,d.stiff)
   c.cut_stage(count,d.tri.length/3)
   new Float32Array(c.memory.buffer,c.cut_view(7),d.input.length).set(d.input)
   new Int32Array(c.memory.buffer,c.cut_view(8),d.tri.length).set(d.tri)
   if(c.cut_import()!==1)throw Error('Panel import failed')
   return
  }
  if(d.version!==version)throw Error('Unexpected panel generation')
  const start=performance.now()
  for(let i=0;i<indices.length;i++){
   const k=i*3
   if(!c.cut_pin(indices[i],d.pins[k],d.pins[k+1],d.pins[k+2]))throw Error('Invalid seam')
  }
  for(let i=0;i<d.steps;i++)if(c.cut_step(d.x,d.y,0)!==1)throw Error('Invalid cloth step')
  const ms=performance.now()-start,points=new Float32Array(c.memory.buffer,c.cut_view(0),3*count).slice()
  self.postMessage({version,steps:d.steps,points,ms,contacts:c.cut_metric(4)+c.cut_metric(5)},[points.buffer])
 }catch(error){self.postMessage({error:error.message})}
}
