// All image coordinates use the longest image side as one unit.
export const modes=['Hybrid','Pose only','Match reference']
const segments=[[0,1],[6,7],[0,6],[1,7],[0,2],[1,3],[2,4],[3,5],[6,8],[7,9],[8,10],[9,11]]
const bound=(v,a,b)=>Math.min(b,Math.max(a,v))
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
const sq=a=>a.reduce((s,v)=>s+v*v,0)
export function projectJoints(rig,keys,a){
 const yaw=-a.Yaw*Math.PI/180,el=a.Camera*Math.PI/180
 const c=Math.cos(yaw),s=Math.sin(yaw),ce=Math.cos(el),se=Math.sin(el)
 return keys.map(key=>{
  const {x,y,z}=rig[key],d=c*z-s*x,t=y-.5
  const f=a.scale*a.D/(a.D-t*se-d*ce)
  return {x:a.dx+(c*x+s*z)*f,y:a.dy+(d*se-t*ce)*f}
 })
}
function observed(target,weights){
 return segments.filter(([i,j])=>Math.min(weights[i],weights[j])>.34&&distance(target[i],target[j])>.022)
}
// Re-estimate crop and camera scale at each trial. Short projected limbs
// and low visibility contribute less, so a bent limb needn't become short.
export function fitBuild({body,measure,solve,target,weights,partial,face,headSpan}){
 const pairs=observed(target,weights)
 if(pairs.length<3)return
 const seen=i=>weights[i]>.4
 const supported=(a,b)=>pairs.some(([i,j])=>i===a&&j===b||i===a+1&&j===b+1)
 const keys=[]
 if(seen(0)&&seen(1))keys.push(2)
 if(seen(6)&&seen(7))keys.push(13)
 if(supported(0,6))keys.push(8)
 if(supported(0,2)||supported(2,4))keys.push(6)
 if(supported(0,2)&&supported(2,4))keys.push(11)
 if(!partial&&(supported(6,8)||supported(8,10)))keys.push(7)
 if(!partial&&supported(6,8)&&supported(8,10))keys.push(12)
 const faceHeight=face?.pts?.[10]&&face.pts[152]?Math.hypot(face.pts[10][0]-face.pts[152][0],face.pts[10][1]-face.pts[152][1]):0
 if(faceHeight>.035&&faceHeight<.65)keys.push(1)
 if(!keys.length)return
 const baseline=body.slice()
 function cost(){
  const pts=measure()
  const r=pairs.map(([i,j])=>{
   const expected=distance(target[i],target[j]),actual=distance(pts[i],pts[j])
   const trust=Math.min(weights[i],weights[j],1)*Math.min(1,expected/.085)
   return trust*Math.asinh((actual-expected)/.025)*.025
  })
  if(keys.includes(1)){
   // A visible face spans far fewer pixels than the torso. Account for
   // that shorter span and limit the influence of very small detections.
   const trust=bound(faceHeight/.075,.4,1)
   r.push(1.55*trust*bound(headSpan()-faceHeight,-.04,.04))
  }
  for(const k of keys)r.push((body[k]-baseline[k])*(k===1?.000055:k>=11?.00013:.0001))
  return r
 }
 for(let iter=0;iter<4;iter++){
  const before=body.slice(),r=cost()
  const J=keys.map(k=>{
   body[k]+=1
   const diff=cost().map((v,i)=>v-r[i])
   body[k]=before[k]
   return diff
  })
  const step=solve(J,r,1e-9)
  let improved=false
  for(const t of [1,.45,.2]){
   keys.forEach((k,i)=>{body[k]=Math.round(bound(before[k]+t*bound(step[i],-40,40),Math.max(-100,baseline[k]-80),Math.min(100,baseline[k]+80)))})
   if(body.every(Number.isFinite)&&sq(cost())<sq(r)){improved=true;break}
  }
  if(!improved){body.splice(0,body.length,...before);break}
 }
}
export function quality(points,target,w,source,overlap){
 const pairs=observed(target,w)
 let err=0,total=0
 const confidence=source.reduce((sum,v)=>sum+bound(v,0,1),0)/source.length
 for(let i=0;i<w.length;i++)if(w[i]>0){
  const t=Math.min(1,w[i])
  err+=t*distance(points[i],target[i]);total+=t
 }
 const lengths=pairs.map(([i,j])=>Math.abs(distance(points[i],points[j])/distance(target[i],target[j])-1))
 const pct=v=>Number.isFinite(v)?(v*100).toFixed(1)+'%':'Unavailable'
 return [['Joint error',pct(err/total)],['Silhouette overlap',pct(overlap)],['Segment length error',pct(lengths.reduce((a,b)=>a+b,0)/lengths.length)],['Detection confidence',pct(confidence)]]
}
