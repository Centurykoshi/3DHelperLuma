// ThreadFit garment dynamics adapted from Dynamics.h and Flow.cpp, MIT.
// Cut.wasm handles stretch, shear, bending, gravity, airflow and cloth contact.
// Base motion and soft attachment are applied through its velocity API.
import {runtime,material,fabrics} from './runtime.js'
let c,version,count,base,fixed,seams,rim,delta,velocity,push,stiffness,damping,previous
try{
 c=await runtime()
 c.cut_settings(2,3,1)
 c.cut_rod(0,0,0,0,0)
 self.postMessage({ready:true})
}catch(error){self.postMessage({error:error.message})}
const cap=(x,m)=>Math.max(-m,Math.min(m,x))
function step(d,fraction){
 const pos=new Float32Array(c.memory.buffer,c.cut_view(0),3*count)
 const vel=new Float32Array(c.memory.buffer,c.cut_view(5),3*count)
 for(let i=0;i<base.length;i++){
  const move=(d.guide[i]-base[i])*fraction
  delta[i]=pos[i]-base[i]
  base[i]+=move
  const v=cap(move*60,4)
  velocity[i]=vel[i]-previous[i]
  // Pose acceleration drives inertia. The posed surface bears the static weight.
  push[i]=v-.36*cap(v-previous[i],95/60)+(i%3===2?.135:0)
  previous[i]=v
 }
 // The flat chart is split at one column. Pull its sides together by
 // their relative displacement so the original circumference is retained.
 for(let i=0;i<seams.length;i+=2)for(let j=0;j<3;j++){
  const a=seams[i]+j,b=seams[i+1]+j
  const impulse=cap(12*(delta[b]-delta[a])+.17*(velocity[b]-velocity[a]),.9)
  push[a]+=impulse;push[b]-=impulse
 }
 for(let i=0;i<count;i++){
  const k=3*i
  if(fixed[i]){
   c.cut_pin(i,base[k],base[k+1],base[k+2])
   continue
  }
  const l=rim[i*4],r=rim[i*4+1],u=rim[i*4+2],b=rim[i*4+3]
  for(let j=0;j<3;j++){
   const a=k+j
   const dd=(delta[l+j]+delta[r+j]+delta[u+j]+delta[b+j])*.25-delta[a]
   const dv=(velocity[l+j]+velocity[r+j]+velocity[u+j]+velocity[b+j])*.25-velocity[a]
   const acc=520*dd+24*dv-stiffness*delta[a]
   push[a]+=cap((velocity[a]+acc/60)/(1+damping/60),6)-vel[a]
  }
  c.cut_impulse(i,push[k],push[k+1],push[k+2])
 }
 if(c.cut_step(d.x,d.y,0)!==1)throw Error('Invalid cloth step')
}
self.onmessage=({data:d})=>{
 try{
  if(d.input){
   version=d.version;count=d.input.length/9;rim=d.rim;seams=d.seams
   base=new Float32Array(3*count);fixed=new Uint8Array(count)
   delta=base.slice();velocity=base.slice();push=base.slice();previous=base.slice()
   for(let i=0;i<count;i++){
    base.set(d.input.subarray(9*i,9*i+3),3*i)
    fixed[i]=d.input[i*9+8]
   }
   const mat=fabrics[d.material]||fabrics.cotton
   damping=mat[3]+4;stiffness=340+5*d.stiff+Math.min(410,mat[0]*.72)
   material(c,d.material,d.stiff)
   c.cut_stage(count,d.tri.length/3)
   new Float32Array(c.memory.buffer,c.cut_view(7),d.input.length).set(d.input)
   new Int32Array(c.memory.buffer,c.cut_view(8),d.tri.length).set(d.tri)
   if(c.cut_import()!==1)throw Error('Panel import failed')
   return
  }
  if(d.version!==version)throw Error('Unexpected panel generation')
  const start=performance.now()
  for(let i=d.steps;i>0;i--)step(d,1/i)
  const points=new Float32Array(c.memory.buffer,c.cut_view(0),3*count).slice()
  // Send offsets in Luma coordinates. A delayed frame must never pull a
  // rapidly moving sleeve back towards last frame's wrist.
  for(let k=0;k<points.length;k+=3){
   const y=points[k+1]-base[k+1]
   points[k]=(points[k]-base[k])/.48
   points[k+1]=(points[k+2]-base[k+2])/.48
   points[k+2]=-y/.48
  }
  self.postMessage({version,steps:d.steps,points,ms:performance.now()-start,contacts:c.cut_metric(4)+c.cut_metric(5)},[points.buffer])
 }catch(error){self.postMessage({error:error.message})}
}
