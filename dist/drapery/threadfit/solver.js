// ThreadFit garment dynamics adapted from Dynamics.h and Flow.cpp, MIT.
// Cut.wasm handles stretch, shear, bending, gravity, airflow and cloth contact.
// Base motion and soft attachment are applied through its velocity API.
import {runtime,material,fabrics} from './runtime.js'
let map,visits,handle,c,version,count,base,fixed,seams,rim,delta,velocity,push,stiffness,damping,previous
try{
 c=await runtime()
 c.cut_settings(2,3,1)
 c.cut_rod(0,0,0,0,0)
 self.postMessage({ready:true})
}catch(error){self.postMessage({error:error.message})}
const cap=(x,m)=>Math.max(-m,Math.min(m,x))
function step(d,fraction){
 // Apply the gravity difference as a velocity increment at 60 Hz.
 // Default settings preserve the original fitted garment equilibrium.
 const gravityDelta=(100-(d.gravity??100))*.01*9.81/60
 const resistance=damping*2**(((d.drag??50)-50)/25)
 const pos=new Float32Array(c.memory.buffer,c.cut_view(0),3*count)
 const vel=new Float32Array(c.memory.buffer,c.cut_view(5),3*count)
 for(let i=0;i<base.length;i++){
  const move=(d.guide[3*map[Math.floor(i/3)]+i%3]-base[i])*fraction
  delta[i]=pos[i]-base[i]
  base[i]+=move
  const v=cap(move*60,4)
  velocity[i]=vel[i]-previous[i]
  // Pose acceleration drives inertia. The posed surface bears the static weight.
  push[i]=v-.36*cap(v-previous[i],95/60)+(i%3===2?.065+gravityDelta:0)
  previous[i]=v
 }
 // The flat chart is split at one column. Pull its sides together by
 // their relative displacement so the original circumference is retained.
 for(let i=0;i<seams.length;i+=2)for(let j=0;j<3;j++){
  const a=seams[i]+j,b=seams[i+1]+j
  const impulse=cap(26*(delta[b]-delta[a])+.28*(velocity[b]-velocity[a]),.9)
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
   push[a]+=cap((velocity[a]+acc/60)/(1+resistance/60),6)-vel[a]
  }
  // Moving tapered limb colliders share the solver's metre, Z-up frame.
  for(const o of d.colliders){
   const x=pos[k]-o[0],y=pos[k+1]-o[1],z=pos[k+2]-o[2]
   const t=Math.min(1,Math.max(0,(x*o[3]+y*o[4]+z*o[5])*o[6]))
   const a=x-o[3]*t,b=y-o[4]*t,e=z-o[5]*t,r=o[7]+o[8]*t
   const q=a*a+b*b+e*e
   if(q>=r*r||q<1e-10)continue
   const len=Math.sqrt(q),f=Math.min(1.6,40*(r-len))/len
   push[k]+=a*f;push[k+1]+=b*f;push[k+2]+=e*f
  }
  if(d.floor&&pos[k+2]<.888)push[k+2]=Math.max(push[k+2],(.888-pos[k+2])*48-vel[k+2])
  c.cut_impulse(i,push[k],push[k+1],push[k+2])
 }
 // The live grip uses the solver's native tool. Earlier captures get
 // compliant constraints on the same material points each tick.
 for(let j=0;j<d.targets.length-1;j++){
  const {i,x,y,z}=d.targets[j],k=handle[i]*3
  c.cut_impulse(handle[i],cap(24*(.48*x-delta[k]),1.8),cap(24*(-.48*z-delta[k+1]),1.8),cap(24*(.48*y-delta[k+2]),1.8))
 }
 if(d.targets.length){
  const {i,x,y,z}=d.targets.at(-1),k=handle[i]*3
  c.cut_grip(handle[i],base[k]+.48*x,base[k+1]-.48*z,base[k+2]+.48*y)
 }else c.cut_grip(-1,0,0,0)
 if(c.cut_step(d.x,d.y,0)!==1)throw Error('Invalid cloth step')
}
self.onmessage=({data:d})=>{
 try{
  if(d.input){
   version=d.version;count=d.input.length/9;rim=d.rim;seams=d.seams
   map=d.map;visits=new Uint8Array(d.n);handle=new Int32Array(d.n)
   for(let i=0;i<count;i++){visits[map[i]]++;handle[map[i]]=i}
   base=new Float32Array(3*count);fixed=new Uint8Array(count)
   delta=base.slice();velocity=base.slice();push=base.slice();previous=base.slice()
   for(let i=0;i<count;i++){
    base.set(d.input.subarray(9*i,9*i+3),3*i)
    fixed[i]=d.input[i*9+8]
   }
   if(d.warm)for(let i=0;i<count;i++){
    const k=map[i]*3
    d.input[i*9]+=d.warm[k]*.48;d.input[i*9+1]-=d.warm[k+2]*.48;d.input[i*9+2]+=d.warm[k+1]*.48
   }
   const mat=fabrics[d.material]||fabrics.cotton
   damping=mat[3]+4;stiffness=165+3.8*d.stiff+Math.min(410,mat[0]*.72)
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
  const raw=new Float32Array(c.memory.buffer,c.cut_view(0),3*count)
  const points=new Float32Array(visits.length*3)
  for(let i=0;i<count;i++){
   const k=3*i,j=map[i]*3,w=.48*visits[map[i]]
   points[j]+=(raw[k]-base[k])/w
   points[j+1]+=(raw[k+2]-base[k+2])/w
   points[j+2]-=(raw[k+1]-base[k+1])/w
  }
  // Weld paired chart boundaries for the display after the compliant solve.
  for(let i=0;i<seams.length;i+=2){
   const a=3*map[seams[i]/3],b=3*map[seams[i+1]/3]
   for(let j=0;j<3;j++)points[a+j]=points[b+j]=(points[a+j]+points[b+j])*.5
  }
  self.postMessage({version,steps:d.steps,points,ms:performance.now()-start,contacts:c.cut_metric(4)+c.cut_metric(5)},[points.buffer])
 }catch(error){self.postMessage({error:error.message})}
}
