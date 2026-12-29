// Shape the already posed skin in bone-local frames. The same surface drives
// both the atlas binding and the garment sampler. Never mutate the rest data.
export const fields=['Height','Head size','Shoulders','Chest','Waist','Hips','Arm length','Leg length','Torso length','Muscle','Body fat','Forearm balance','Shin balance','Pelvis width']
export const standard=()=>fields.map(()=>0)
const shared={
 Average:standard(), Slim:[0,0,-24,-35,-45,-20,0,8,0,-30,-40],
 Athletic:[12,-5,35,22,-26,0,8,10,0,55,-24],
 Tall:[75,-30,0,0,0,0,28,38,8,0,0]
}
export const presets={
 Female:{...shared,Curvy:[0,0,0,48,-34,65,0,0,0,0,15],
 Muscular:[10,-6,55,35,-6,6,0,0,0,90,-12],
 'Plus-size':[0,0,16,35,52,42,0,0,0,4,90],
 Petite:[-75,32,-20,-10,-10,-12,-18,-24,-8,0,0]},
 Male:{...shared,Muscular:[15,-10,52,40,-5,4,0,0,0,78,-12],
 Bodybuilder:[15,-14,80,60,-14,5,0,0,0,100,12],
 Heavyset:[0,0,20,30,60,30,0,0,0,10,90],
 Stocky:[-46,8,44,28,34,18,-14,-26,0,40,32]}
}
for(const list of Object.values(presets))for(const v of Object.values(list))while(v.length<fields.length)v.push(0)
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const bell=(v,mid,r)=>smooth(1-Math.abs(v-mid)/r)
const limited=v=>Math.max(-.22,Math.min(.32,v))
export const headRatio=a=>(1+a[0]*.0011)*(1+a[1]*.0012)

export function bodyField(values,rig,offset,side,front,hipAxis){
 const [height,head,shoulder,chest,waist,hips,arms,legs,torso,muscle,fat,armSplit=0,legSplit=0,pelvisWidth=0]=values.map(v=>v/100)
 const scale=1+height*.11,leg=legs*.115,arm=arms*.105
 const center=k=>rig[k].clone().sub(offset)
 const skull=center('Head'),rib=center('Chest'),pelvis=center('Pelvis')
 const rise=rib.clone().sub(pelvis).addScaledVector(front,-.065).multiplyScalar(.145*torso)
 const limbs=['R ','L '].map(s=>({
  arm:center(s+'shoulder'),elbow:center(s+'elbow'),hand:center(s+'hand'),
  hip:center(s+'hip'),knee:center(s+'knee'),foot:center(s+'foot')
 }))
 const lift=Math.max(...limbs.map(l=>leg*(l.hip.y-l.foot.y)+.075*legSplit*(2*l.knee.y-l.hip.y-l.foot.y)))
 const blend=skull.clone(),axis=skull.clone(),delta=skull.clone(),lateral=skull.clone()
 function segment(p,a,b){
  axis.subVectors(b,a)
  const t=Math.min(1,Math.max(0,delta.subVectors(p,a).dot(axis)/(axis.lengthSq()||1)))
  return delta.addScaledVector(axis,-t)
 }
 function radiusAt(p,a,b,c,y,joint){
  const t=smooth((joint+.025-y)/.05)
  if(t===1)return segment(p,b,c)
  if(!t)return segment(p,a,b)
  blend.copy(segment(p,a,b))
  return blend.lerp(segment(p,b,c),t)
 }
 function deform(v,x,y,w){
  const sign=x<0?-1:1,b=limbs[x<0?0:1]
  const neck=smooth((y-.805)/.073),upper=smooth((y-.52)/.24)
  const lower=(1-w)*smooth((.515-y)/.105)*smooth((Math.abs(x)+Math.max(0,.431-y))/.032)
  const core=(1-w)*(1-lower)*(1-neck)
  const shoulderBand=bell(y,.777,.099),chestBand=bell(y,.704,.102)
  const waistBand=bell(y,.59,.117),hipBand=bell(y,.486,.115)
  const width=limited(shoulder*.15*shoulderBand+chest*.145*chestBand+waist*.21*waistBand+
   hips*.17*hipBand+fat*(.12+.072*waistBand)+muscle*(.08*chestBand+.05*shoulderBand))
  const depth=limited(chest*.19*chestBand+waist*.23*waistBand+hips*.16*hipBand+
   fat*(.16+.12*waistBand)+muscle*.11*chestBand)
  lateral.copy(hipAxis).lerp(side,upper).normalize()
  delta.copy(pelvis).lerp(rib,upper).addScaledVector(front,-.065*upper).sub(v).negate()
  const d=delta.dot(front),u=delta.dot(lateral)
  v.addScaledVector(lateral,u*width*core).addScaledVector(front,d*depth*core)
  if(neck)v.addScaledVector(delta.subVectors(v,skull),neck*head*.12)
  if(w){
   const bulge=limited(muscle*(.26*bell(y,.706,.112)+.16*bell(y,.59,.075))+.16*fat)
   const radius=radiusAt(v,b.arm,b.elbow,b.hand,y,.635)
   v.addScaledVector(radius,bulge*w*smooth((y-.50)/.067)*smooth((.815-y)/.068))
   v.addScaledVector(side,sign*w*(.016*shoulder+.006*muscle+.009*fat))
   v.addScaledVector(delta.copy(b.elbow).lerp(b.hand,smooth((.64-y)/.139)).sub(b.arm),
    arm*w*smooth((.79-y)/.16))
   if(armSplit){
    const upper=smooth((.79-y)/.16),lower=smooth((.64-y)/.13)
    v.addScaledVector(delta.subVectors(b.elbow,b.arm),-.075*armSplit*w*upper)
    v.addScaledVector(delta.subVectors(b.hand,b.elbow),.075*armSplit*w*lower)
   }
  }
  if(lower){
   const bulge=limited(muscle*(.2*bell(y,.397,.145)+.17*bell(y,.18,.104))+.14*fat+.065*hips*bell(y,.445,.133))
   const radius=radiusAt(v,b.hip,b.knee,b.foot,y,.269)
   v.addScaledVector(radius,bulge*lower*smooth((y-.048)/.07))
   v.addScaledVector(hipAxis,sign*lower*(.009*hips+.006*fat)*smooth((y-.22)/.2))
   v.addScaledVector(delta.copy(b.knee).lerp(b.foot,smooth((.269-y)/.221)).sub(b.hip),
    leg*lower*smooth((.502-y)/.233))
   if(legSplit){
    v.addScaledVector(delta.subVectors(b.knee,b.hip),-.075*legSplit*lower*smooth((.502-y)/.233))
    v.addScaledVector(delta.subVectors(b.foot,b.knee),.075*legSplit*lower*smooth((.269-y)/.221))
   }
  }
  // Move hip sockets laterally without changing the depth or radius of the thighs.
  if(pelvisWidth){
   const band=(1-w)*smooth(Math.abs(x)/.047)*smooth((.615-y)/.115)*smooth((y-.269)/.21)
   v.addScaledVector(hipAxis,sign*.012*pelvisWidth*band)
  }
  v.addScaledVector(rise,upper+(1-upper)*w)
  v.y+=lift
  return v.multiplyScalar(scale)
 }
 return deform
}
