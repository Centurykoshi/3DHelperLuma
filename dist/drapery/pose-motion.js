// Artist rig presets, interpolated in joint space. This does not simulate cloth.
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*t*(t*(6*t-15)+10);
export function readPose(s){
 const framing=(value,preset)=>value>=0?clamp(value,0,1):+(s.topPoseFrame===preset);
 return {arms:s.arms.map(a=>a.slice()),pronation:s.pronation.slice(),twist:s.twist,lean:s.lean,
  reachFrame:framing(s.topReachFrame,'Reach'),armFrame:framing(s.topArmFrame,'Arm up')};
}
export function holdPose(s,p){
 // Preserve array identity for currently focused slider bindings.
 s.arms.forEach((a,i)=>a.splice(0,a.length,...p.arms[i]));s.pronation.splice(0,s.pronation.length,...p.pronation);
 s.twist=p.twist;s.lean=p.lean;s.topReachFrame=p.reachFrame;s.topArmFrame=p.armFrame;s.pose='';
}
export function makePoseMotion(from,to,now){
 const travel=to.arms.flatMap((arm,i)=>arm.map((angle,j)=>(angle-from.arms[i][j])*[1,1,.84,.59][j]));
 travel.push((to.twist-from.twist)*.92,to.lean-from.lean,...to.pronation.map((a,i)=>(a-from.pronation[i])*.44));
 const dominant=travel.reduce((max,x)=>Math.abs(x)>Math.abs(max)?x:max,0);
 const camera=Math.max(Math.abs(to.reachFrame-from.reachFrame),Math.abs(to.armFrame-from.armFrame));
 const radians=Math.max(Math.abs(dominant),camera*45);
 if(radians<.05)return null;
 return {from,to,start:now,duration:clamp(420+3*radians,455,820),dominant};
}
export function samplePoseMotion(m,now){
 const progress=clamp((now-m.start)/m.duration,0,1),t=ease(progress);
 if(progress>=1)return {pose:m.to,progress:1,moving:false,followThrough:0};
 // A small signed envelope applied only to free cloth edges by the garment builder.
 const followThrough=Math.sign(m.dominant)*clamp(Math.abs(m.dominant)/62,0,1)*Math.sin(Math.PI*2*progress)*Math.sin(Math.PI*progress)**2;
 const {from:a,to:b}=m, scalar=k=>lerp(a[k],b[k],t);
 return {pose:{arms:b.arms.map((r,i)=>r.map((v,j)=>lerp(a.arms[i][j],v,t))),pronation:b.pronation.map((v,i)=>lerp(a.pronation[i],v,t)),
  twist:scalar('twist'),lean:scalar('lean'),reachFrame:scalar('reachFrame'),armFrame:scalar('armFrame')},
  progress,moving:true,followThrough};
}

// A short authored release for free fabric edges only; the manipulated pose stays fixed.
export const dragSettleMs=240;
export function jointImpulse(before,after){
 const values=after.arms.flatMap((a,i)=>a.map((v,j)=>(v-before.arms[i][j])*[1,1,.86,.59][j]));
 values.push(after.twist-before.twist,after.lean-before.lean,...after.pronation.map((v,i)=>(v-before.pronation[i])*.66));
 const dominant=values.reduce((max,v)=>Math.abs(v)>Math.abs(max)?v:max,0);
 return Math.abs(dominant)<.16?0:clamp(dominant/13,-.87,.87);
}
export function sampleJointSettle(amplitude,elapsed){
 const p=clamp(elapsed/dragSettleMs,0,1);
 return p===1?0:amplitude*Math.sin(p*Math.PI*2)*4.2*p*(1-p)**2;
}
