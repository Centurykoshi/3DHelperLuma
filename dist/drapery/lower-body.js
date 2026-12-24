// Stylized posed lower garments. The drape uses an authored support cage, not a cloth solver.
const {sin,cos,PI,sqrt,abs,max,min}=Math
const turn=2*PI, deg=PI/180
export const floorY=-1.077
const clamp=(x,lo=0,hi=1)=>max(lo,min(hi,x))
const smooth=(x)=>{x=clamp(x);return x*x*(3-2*x)}
const mix=(a,b,t)=>a+(b-a)*t

export const legShapes={
 Stand:[[2,4],[2,4]],'Side sit':[[74,132],[78,136]],'Knees together':[[87,88],[87,88]],
 Squat:[[108,143],[108,143]],'W-sit':[[78,142],[78,142]],Seiza:[[77,144],[77,144]]
}
// Signed angles in the sagittal plane plus preset stance and out-turn. The
// additive shin bias keeps floor-pose ankles and shin centers low before edits.
const stances={
 Stand:[.02,0,0,0,0,4],'Knees together':[.016,0,0,0,0,0],
 Squat:[.26,0,-.075,0,0,14],
 'Side sit':[.055,.37,.07,.12,-23,86],
 'W-sit':[.16,0,.46,0,-24,143],Seiza:[.016,0,0,0,-21,176]
}
function legChain(V,angles,swing,pose,i){
 const sign=i?1:-1,[spread,slide,flare,shinSlide,bias]=stances[pose]
 const hip=angles[0]*deg,shin=(angles[0]-angles[1]+bias)*deg
 const a=V(sign*.207,0,0)
 const dx=sign*spread+slide,fx=sign*flare+shinSlide
 const thigh=sqrt(max(.02,.80**2-dx*dx)),calf=sqrt(max(.02,.74**2-fx*fx))
 const b=a.clone().add(V(dx,-cos(hip)*thigh,sin(hip)*thigh))
 const c=b.clone().add(V(fx,-cos(shin)*calf,sin(shin)*calf))
 for(const joint of [b,c])joint.sub(a).applyAxisAngle(V(0,0,1),swing*deg).add(a)
 return [a,b,c]
}
// Supporting points of the actual sole, projected into its local pitch plane.
const soleEdge=[[-.08877,-.05948],[-.09291,-.05473],[-.09514,-.04803],[-.09729,-.02461],[-.09755,-.01023],[-.09801,.24024],[-.09801,.26544],[-.09680,.28897],[-.09440,.30770],[-.09078,.31982]]
function footFrame(V,ankle,angle,pose,i,fitSole=false){
 const pitch=-angle*deg,yaw=stances[pose][5]*(i?1:-1)*deg
 const rotate=v=>v.applyAxisAngle(V(1,0,0),pitch).applyAxisAngle(V(0,1,0),yaw)
 const center=rotate(V(0,-.012,.12)),toe=rotate(V(0,-.02,.295))
 const sole=ankle.y+(fitSole?Math.min(...soleEdge.map(([y,z])=>y*cos(pitch)-z*sin(pitch))):center.y-Math.hypot(.086*cos(pitch),.205*sin(pitch)))
 return {pitch,yaw,center,toe,sole}
}
export function lowerRig(V,s){
 const pose=Object.hasOwn(legShapes,s.legBasePose)?s.legBasePose:Object.hasOwn(legShapes,s.legPose)?s.legPose:'Knees together'
 const neutral=legShapes[pose].map((a,i)=>legChain(V,a,0,pose,i))
 const legs=s.legs.map((a,i)=>legChain(V,a,s.legSwing?.[i]??0,pose,i))
 const support=(chains,feet)=>Math.min(...chains.map(([,knee],i)=>Math.min(knee.y-.145,feet[i].sole)))
 const fitSole=pose==='Squat'&&s.bottom==='Shorts'
 const feet=legs.map(([, ,ankle],i)=>footFrame(V,ankle,s.ankles?.[i]??0,pose,i,fitSole))
 const usual=support(neutral,neutral.map(([, ,ankle],i)=>footFrame(V,ankle,0,pose,i)))
 const hipHeight=fitSole?floorY+.0018-support(legs,feet):floorY+.014-Math.min(usual,support(legs,feet))
 // Correct pelvis translation once, rather than cutting knee/calf lengths by
 // independently projecting each joint up out of the stage.
 for(const leg of legs)for(const p of leg)p.y+=hipHeight
 for(const foot of feet)foot.sole+=hipHeight
 return {pose,legs,feet,hipHeight}
}
function axis(V,p,q){
 const tangent=q.clone().sub(p).normalize()
 const x=abs(tangent.x)>.89?V(0,0,1):V(1,0,0)
 x.addScaledVector(tangent,-x.dot(tangent)).normalize()
 return [x,tangent.clone().cross(x)]
}
function outward(v,V,si,co){return v.add(V(si,0,co))}
function clearance(v,dir,segments){
 // Keep the hand-built skirt cage clear of simplified leg bodies independently
 // of the floor. Two iterations are a bounded visual approximation.
 let shift=0
 for(let k=0;k<2;k++)for(const [a,b,ab,den,r0,r1] of segments){
  const u=clamp(v.clone().sub(a).dot(ab)/den)
  const w=v.clone().sub(a).addScaledVector(ab,-u),r=mix(r0,r1,u)
  if(w.lengthSq()>=r*r)continue
  const q=w.dot(dir),push=sqrt(max(0,q*q+r*r-w.lengthSq()))-q
  shift+=push; v.addScaledVector(dir,push)
 }
 return shift
}
// Waist measured on the posed lower mannequin. All garments and their facing
// use the same curve so the waistband and cloth share a seam.
function waistPoint(V,up,a,t=0){
 const si=sin(a),co=cos(a)
 return V((.321+.023*t)*si,up+.323-.065*t+.009*si*si-.011*co,
  .022-.013*t+(.193+.017*t)*co+.009*si*si)
}
const softMax=(a,b,w)=>max(a,b)+max(0,w-abs(a-b))**2/(4*w)
const ridge=x=>Math.exp(-x*x)
// Radial sections from the waist to the floor. Support is sampled vertically
// over tapered limbs so knee edits never eject a vertex across the skirt.
function floorSkirt(V,s,rig,breeze){
 const {legs,feet,hipHeight:up,pose}=rig
 const floor=floorY+.003,side=pose==='Side sit',wide=pose==='W-sit'
 const seed=(s.seed||0)*.39
 const softness=(1.18-.005*(s.stiff??48))*(.56+.008*(s.crease??55))
 const supports=[]
 function support(p,q,r0,r1,reach){
  const x=q.x-p.x,z=q.z-p.z,inv=1/max(.0001,x*x+z*z)
  supports.push({p,x,z,inv,dy:q.y-p.y,r0,r1,reach})
 }
 legs.forEach(([h,k,a],i)=>{
  support(h,k,.209,.164,1.26)
  support(k,a,.168,.133,1.12)
  support(a,a.clone().add(feet[i].toe),.137,.098,1.16)
 })
 const shift=(legs[0][1].x+legs[1][1].x)*.5
 const depth=max(.76,...legs.map(l=>l[1].z))+.452
 const width=wide?1.24:side?1.07:.914
 return (t,a)=>{
  const si=sin(a),co=cos(a),w=waistPoint(V,up,a)
  const loose=smooth(t/.42),fall=smooth((t-.58)/.42)
  const theta=a+.062*sin(3*a+seed+t*2.6)+.085*sin(a-.52)*t
  const peak=ridge(2.2*sin(5.5*theta+.33*seed))
  const fan=(.048*sin(7*theta+.8)+.026*cos(13*theta+seed)+.024*peak)*softness
  const lip=.055*sin(5*a+seed)+.04*sin(9*a+.56)+.029*cos(14*a)
  const u=max(0,t-.073)/.927*(.58+.42*t)
  const spread=width+lip
  const hemX=si*spread+shift*(.79+.32*co)
  const hemZ=.24+co*(depth-.24+lip)+.028*sin(3*a)
  const band=waistPoint(V,up,a,min(1,t/.073))
  const p=V(mix(band.x,hemX,u),0,mix(band.z,hemZ,u))
  const drift=breeze(t,a)
  p.x+=si*loose*fan*.52+drift.x*.42
  p.z+=co*loose*fan*.52+drift.z*.42
  const reach=Math.hypot(p.x-w.x,p.z-w.z)
  // A snug yoke rolls into the lap. Keep a soft hollow between the knees.
  const front=smooth((co+.35)/1.35)
  let y=floor+(w.y-.038-floor)*Math.exp(-max(0,reach-.019)*(5.9-2.35*front))
  const hip=up+.143-.78*reach
  y=softMax(y,hip,.082)
  for(const o of supports){
   const dx=p.x-o.p.x,dz=p.z-o.p.z
   const v=clamp((dx*o.x+dz*o.z)*o.inv)
   const r=mix(o.r0,o.r1,v),dist2=(dx-v*o.x)**2+(dz-v*o.z)**2
   const surface=o.p.y+v*o.dy+r-.5*dist2/(r*o.reach**2)
   y=softMax(y,surface,.082)
  }
  // Tension radiates from the two knees. Slack gathers into offset ridges
  // along the floor, with a small turned edge instead of a flat disc.
  const cross=t-.37-.13*si-.044*sin(4*a+seed)
  const lap=front*(.055*ridge(cross/.056)+.028*ridge((cross-.124+.078*si)/.044))
  const gathering=.034*ridge((t-.23-.071*cos(3*a+seed))/.047)*sin(4*a+.5)**2
  const ripple=.056*peak+.017*(1+sin(7*theta-1.25))+.017*ridge((t-.76-.09*cos(4*a))/.065)
  const tuck=.053*ridge((t-.86-.061*sin(6*a+seed))/.057)*(.55+.45*cos(5*a))
  y+=softness*loose*(lap+gathering+ripple*(.4+.6*fall)+tuck)*(1-.72*smooth((t-.89)/.11))
  const hemLift=.022*peak**2+.009*max(0,sin(7*a+seed))**2
  y=mix(y,floor+hemLift,smooth((t-.82)/.18))
  p.y=mix(band.y,y,smooth((t-.073)/.115))
  return p
 }
}
export function skirtSurface(V,s,rig,breeze=()=>V()){
 const {pose,legs,hipHeight:up}=rig,pleat=s.bottom==='Pleated skirt'
 const floorPose=['W-sit','Seiza','Side sit'].includes(pose)
 const floor=floorY+.018, stiff=(s.stiff??48)/100,crease=(s.crease??55)/100,seed=(s.seed??0)*.67
 if(floorPose&&!pleat)return floorSkirt(V,s,rig,breeze)
 // On a freely hanging skirt the outer blade folds back over its return. Ease
 // out before either raised thigh loads the existing lap/contact surface.
 const free=pleat&&pose==='Stand'?smooth((min(...legs.map(([h,k])=>h.y-k.y))-.58)/.12)*
  (1-smooth((max(...legs.map(([h,k])=>Math.hypot(k.x-h.x,k.z-h.z)))-.046)/.095)):0
 const thighTops=legs.map(([p,q])=>[p,q]),calves=legs.map(([,q,r])=>[q,q.clone().lerp(r,.73)])
 const segments=[...thighTops,...(!pleat&&!floorPose?calves:[])].map(([a,b],i)=>{
  const ab=b.clone().sub(a);return [a,b,ab,max(.001,ab.lengthSq()),i<2?.189:.15,i<2?.151:.112]
 })
 return (t,a)=>{
  let release=smooth((t-.07)/.6),blade=0
  if(free){
   // Fourteen repeatable blades use eight existing mesh stations each: face,
   // tucked return, underlay. The top edge stays on the original waist seam.
   const pitch=turn/14,turns=a/pitch,u=turns-Math.floor(turns)
   let sweep
   if(u<=.625){
    const v=u/.625,q=v+.24*sin(PI*v)
    sweep=.88*q;blade=mix(-.43,1,q)
   }else if(u<=.875){
    const q=(u-.625)/.25
    sweep=mix(.88,.79,q);blade=mix(1,-.70,q)
   }else{
    const q=(u-.875)/.125
    sweep=mix(.79,1,q);blade=mix(-.70,-.43,q)
   }
   release=mix(release,.18*smooth((t-.04)/.14)+.82*release,free)
   a+=free*release*((sweep-u)*pitch+.011*sin(2*a+seed)*sin(PI*t))
  }
  const si=sin(a),co=cos(a),fore=smooth((co+.30)/1.30),aft=smooth((-co+.15)/1.15)
  const blend=smooth(.5+si*.85)
  const knee=legs[0][1].clone().lerp(legs[1][1],blend)
  const ankle=legs[0][2].clone().lerp(legs[1][2],blend)
  const reach=smooth((knee.z-.10)/.57)
  const shift=(legs[0][1].x+legs[1][1].x)*.5
  const kneeWidth=max(.454,abs(legs[0][1].x-shift)+.166,abs(legs[1][1].x-shift)+.166)
  const waist=waistPoint(V,up,a)
  // Only the front rides over raised knees. The back hangs from the pelvis.
  const crouch=smooth((knee.y-up+.055)/.29)
  const unloaded=crouch*(1-smooth((co-.08)/.61))
  const yLap=knee.y+.16-.28*unloaded
  const lap=V(shift*(.45+.55*fore)+kneeWidth*si,
   mix(yLap-.07,yLap+.012,fore)-aft*reach*.22,
   .32*co+fore*reach*(knee.z-.113))
  const soleHem=Math.min(...rig.feet.map(f=>f.sole))
  const flare=pleat?.105:mix(.12,.23,1-stiff)
  const zHem=co*(.36+flare*.37)+fore*reach*(max(knee.z,ankle.z)-.14)
  const hemX=shift*(floorPose?.86:.55)+(kneeWidth+flare-.161*unloaded)*si
  const hemY=pleat ? max(floor+.07,knee.y+(reach?.040:-.035)-reach*fore*.09-.423*unloaded) :
   max(floor+.020,min(up-.66,soleHem+.165+aft*(reach?.012:.065)))
  const hem=V(hemX,hemY,zHem+.125*unloaded*aft)
  // A round Bézier bend wraps the knee/lap, rather than a kink halfway down.
  const hinge=mix(.46,.68,pleat?.68:reach*.85)
  const lerp1=(p,q,u)=>p.clone().lerp(q,u)
  const p0=lerp1(waist,lap,.78),p1=lerp1(lap,hem,.23)
  let p
  const lo=hinge-.142,hi=hinge+.142
  if(t<lo)p=lerp1(waist,p0,t/lo)
  else if(t>hi)p=lerp1(p1,hem,(t-hi)/(1-hi))
  else{
   const u=(t-lo)/(hi-lo)
   p=p0.clone().multiplyScalar((1-u)**2).addScaledVector(lap,2*u*(1-u)).addScaledVector(p1,u*u)
  }
  const fanning=smooth((t-hinge+.08)/.38)
  const pleats=Math.asin(.92*sin(20*a+.3*sin(PI*t)+seed))*.79
  const waves=.66*sin(8*a+.52*sin(PI*t)+seed+fanning*.9*si)+.27*sin(13*a-1.65*t+seed*.71)+.07*sin(17*a+3*t)
  const keepLap=1-.52*fore*reach*(1-fanning)
  const loose=(.4+.72*crease)*(1.16-.42*stiff)
  const fold=release*loose*keepLap*(pleat?(free?mix(.037*pleats,.043*blade,free):.037*pleats):(.085+.032*fanning)*waves+.025*sin(11*a+1.8*t+seed))
  p.add(V(si*fold,.013*crease*sin(5*a+seed)*sin(PI*t),co*fold))
  // The first rows stay inside the band and turn out over the hip.
  const yoke=smooth((t-.035)/.18)
  const band=waistPoint(V,up,a,min(1,t/.065))
  p=band.lerp(p,yoke)
  // Raised knees carry radial creases over the lap. In a seated pose
  // the material normal turns upward, so radial offsets alone disappear.
  if(reach>.05){
   const sag=smooth((t-.07)/.33)*smooth((hinge+.19-t)/.32)*reach*fore
   const tuck=ridge((t-.34-.16*abs(si)-.028*sin(4*a))/.051)
   const lapFold=pleat?.042*pleats:.061*waves+.043*tuck
   p.y+=sag*loose*(.029+lapFold)
  }
  p.add(breeze(t,a).multiplyScalar(pleat?.54:.84))
  const dir=outward(V(),V,si,co)
  if(t>.10){
   // Project onto a rounded lap before the hanging panel clears the knee.
   if(reach>.1&&t<hinge+.09&&fore>.01){
    for(const [h,k,ab,den,r0,r1] of segments.slice(0,2)){
     const dx=p.x-h.x,dz=p.z-h.z,v=clamp((dx*ab.x+dz*ab.z)/max(.001,ab.x**2+ab.z**2))
     const r=mix(r0,r1,v),d2=(dx-v*ab.x)**2+(dz-v*ab.z)**2
     const support=h.y+ab.y*v+r-.5*d2/r
     p.y=mix(p.y,softMax(p.y,support,.045),smooth((hinge+.09-t)/.16)*reach)
    }
   }
   const before=p.clone(),shift=clearance(p,dir,segments)
   if(shift>.065)p.lerp(before,1-.065/shift)
  }
  // Compression turns downward slack outwards before the hem reaches the
  // floor, and a soft unilateral contact replaces the old flat clipped rims.
  const y=p.y-floor,margin=.044
  if(y<margin){
   const settled=y>=0 ? (y*y/margin+margin)*.5 : margin*.5*Math.exp(-((y/margin)**2))
   p.y=floor+settled
   p.addScaledVector(dir,(settled-y)*.52)
  }
  return p
 }
}

function kneePath(p,q,r,t){
 const span=.11,lo=.5-span,hi=.5+span
 if(t<=lo)return p.clone().lerp(q,t*2)
 if(t>=hi)return q.clone().lerp(r,t*2-1)
 const u=(t-lo)/(hi-lo),x=p.clone().lerp(q,lo*2),z=q.clone().lerp(r,hi*2-1)
 return x.multiplyScalar((1-u)**2).addScaledVector(q,2*u*(1-u)).addScaledVector(z,u*u)
}
// A straight trouser leg has a tensioned front panel and a compressed inner
// hinge, not a chain of circular bulges. Each fabric lane follows its own
// rounded offset at the knee. An inside lane turns earlier to avoid flipping
// over at high flexion; the outside stays against the patella a little longer.
function trouserPanel(V,s,[hip,knee,ankle],i,footYaw){
 const sign=i?1:-1,upper=knee.clone().sub(hip),lower=ankle.clone().sub(knee)
 const L=upper.length(),l=lower.length();upper.divideScalar(L);lower.divideScalar(l)
 const angle=Math.acos(clamp(upper.dot(lower),-1,1)),tanHalf=Math.tan(angle*.5)
 const hinge=upper.clone().cross(lower),[xr,zr]=axis(V,hip,knee)
 // The hinge is used only to bend an offset, never as the cloth seam frame.
 // A neutral knee can rotate around any axis; project the *same* cloth lane
 // into its plane and smoothly fade very small bends into a straight section.
 if(hinge.lengthSq()>1e-12)hinge.normalize();else hinge.copy(xr)
 const z0=upper.clone().cross(hinge).normalize(),z1=lower.clone().cross(hinge).normalize()
 const across=xr.dot(hinge),forward=zr.dot(hinge),za=xr.dot(z0),zf=zr.dot(z0)
 const arcMix=smooth((angle-.10)/.34)
 const calfX=xr.clone().applyAxisAngle(hinge,angle),calfZ=zr.clone().applyAxisAngle(hinge,angle)
 const bend=smooth((angle-.20)/2.15),lift=smooth((angle-.35)/1.65)
 const stiff=(s.stiff??50)/100,crease=(s.crease??46)/100
 const gain=(.60+.74*crease)*(1.16-.42*stiff),seed=s.seed??0
 const phase=.006*sin(seed*.91+sign*.76),drift=.09*sin(seed*.69+sign*.67)
 const relief=(t,c,w)=>expAt(t,c+w*.48,w)-.69*expAt(t,c-w*.92,w*.90)
 // Orient a settled cuff to its shoe/foot, not the horizontal projection of
 // the shin: the latter reverses abruptly as a dragged ankle passes level.
 const hemZ=V(sin(footYaw),0,cos(footYaw)),hemX=V(hemZ.z,0,-hemZ.x)
 const heelDown=smooth((-lower.y-.16)/.50)
 return (u,a)=>{
  const t=u*(.980-.006*lift),j=t<.5?(t-.5)*2*L:(t-.5)*2*l
  const sa=sin(a),co=cos(a),side=sign*sa
  const latGate=smooth((.88*side+.48*co+.08)/1.02),backGate=smooth((-.89*co-.30*side+.05)/1.01)
  // The two short, offset obliques terminate at different seams; neither
  // trace continues around the whole leg. The calf between knee and hem rests.
  const diagonal=latGate*(.015+.010*bend)*relief(t,.55+.080*side-.026*co+phase,.029)
  const returnFold=backGate*(.006+.019*bend)*relief(t,.57-.067*side+phase,.027)
  const waistPull=lift*.005*latGate*relief(t,.36+.080*side+phase,.040)
  const cuffGate=smooth((.55+.69*co-.43*side)/1.38)
  const hemBreak=cuffGate*.012*relief(t,.911+.030*side+.012*co+phase,.027)
  const seam=.0027*expAt(side,1,.025)*sin(PI*u)
  const grain=.0035*(cos(3*a+sign*.34+1.17*t+drift)+.36*cos(2*a-sign*.33-1.25*t))
  const extra=gain*(diagonal+returnFold+waistPull+hemBreak+grain)+seam
  const kneeTaper=smooth((t-.25)/.26),toHem=smooth((t-.60)/.34)
  const lip=smooth((t-.862)/.11)
  const width=.192-.037*kneeTaper-.026*toHem-.006*lip+.005*expAt(t,.69,.109)+extra
  const depth=.187-.036*kneeTaper-.036*toHem-.009*lip+.004*expAt(t,.69,.094)+extra
  const sw=sa*width,dc=co*depth,ww=sw*across+dc*forward
  let c=sw*za+dc*zf
  // Near a straight knee there is no meaningful hinge; use the section at
  // the bone. At flexion, radius stays positive even on the inside offset.
  const g=.140+.025*bend+max(0,-c/depth)*min(.165,.059*tanHalf)
  if(tanHalf>.40&&c<0){
   const release=1-smooth((abs(j)-g)/.20),limit=max(.027,g/tanHalf-.037)
   c+=max(0,-c-limit)*release
  }
  let v,zz
  if(arcMix===0||j<=-g||j>=g){
   const near=j<0,dir=near?upper:lower
   zz=near?z0:z1;v=knee.clone().addScaledVector(dir,j).addScaledVector(zz,c)
  }else{
   const R=g/tanHalf+c,z=(j+g)/(2*g),speed=clamp(2*g/(R*angle),.26,1.55)
   const f=z+(speed-1)*z*(1-z)*(1-2*z)
   zz=z0.clone().applyAxisAngle(hinge,angle*f)
   v=knee.clone().addScaledVector(upper,-g).addScaledVector(z0,c)
    .addScaledVector(zz.clone().sub(z0),R)
  }
  v.addScaledVector(hinge,ww)
  if(arcMix<1){
   const h=smooth((t-.35)/.30),d=j<0?upper:lower
   const plain=knee.clone().addScaledVector(d,j)
    .addScaledVector(xr.clone().lerp(calfX,h),sw).addScaledVector(zr.clone().lerp(calfZ,h),dc)
   v=plain.lerp(v,arcMix)
  }
  // Bare-foot study: the opening settles toward the ankle, rather than
  // finishing perpendicular to a pitched shin and aiming its open rim back.
  const settle=heelDown*smooth((t-.81)/.164)
  if(settle){
   const c0=knee.clone().addScaledVector(lower,j),top=.011*co+.006*side+.003*sin(2*a+drift)
   const cuff=c0.addScaledVector(hemX,sw).addScaledVector(hemZ,dc);cuff.y+=top
   v.lerp(cuff,settle)
  }
  return v
 }
}
export function pantSurface(V,s,rig,i,breeze=()=>V()){
 const {legs,hipHeight:up}=rig,[p,q,r]=legs[i],sign=i?1:-1,short=s.bottom==='Shorts'
 const seed=(s.seed??0)*.9,crease=(s.crease??55)/100,stiff=(s.stiff??48)/100
 const [x,z]=axis(V,p,q),[x2,z2]=axis(V,q,r)
 if(x.dot(x2)<0){x2.negate();z2.negate()}
 const crouch=short&&rig.pose==='Squat'?smooth((s.legs[i][0]-68)/36)*smooth((s.legs[i][1]-92)/44):0
 // Only standing and crouching share these checked supports. The floor and
 // seated styles keep their own existing leg surfaces; edited joint angles
 // on either checked base drive the continuous bend, not a pose morph.
 const panel=!short&&(rig.pose==='Stand'||rig.pose==='Squat')?trouserPanel(V,s,legs[i],i,rig.feet[i].yaw):null
 const length=short?mix(.447,.375,crouch):.953
 return (u,a)=>{
  const si=sin(a),co=cos(a),cuff=crouch*smooth((u-.43)/.57),t=u*length-cuff*.024*co
  const curl=smooth((t-.35)/.28)*(1-crouch),xx=x.clone().lerp(x2,curl).normalize(),zz=z.clone().lerp(z2,curl).normalize()
  const cen=kneePath(p,q,r,t).addScaledVector(x,-sign*.013*cuff).addScaledVector(z,.006*cuff)
  const width=(short?.203:.204)-.052*t+.014*expAt(t,.50,.095)-.028*cuff
  const depth=width*(.91+.06*sin(PI*t))-.017*cuff
  const knee=expAt(t,.51,.095),ankle=short?0:expAt(t,.87,.11)
  const bend=smooth((s.legs[i][1]-14)/95)
  const pinch=(.017*expAt(t,.215+.063*si*sign,.034)-.009*expAt(t,.26+.063*si*sign,.023))*bend*max(0,co)
  const fold=pinch+(.44+.56*crease)*(1.18-.53*stiff)*
   (.008*sin(3*a+seed+2*t)+.019*knee*sin(49*t+2.7*co+seed)*(.65-.35*co)+.014*ankle*sin(56*t+3*co+seed))
  const leg=cen.addScaledVector(xx,si*(width+fold)).addScaledVector(zz,co*(depth+fold))
  // Both legs are cut from one waist pattern. Until the crotch the inner
  // contour stays at centre, avoiding two intersecting pipes at the hips.
  const top=V(sign*.412*max(0,sign*si),up+.137,.242*co)
  const attach=smooth(t/.275)
  const seam=waistPoint(V,up,a,min(1,t/.048));seam.x=sign*max(0,sign*seam.x)
  const v=seam.lerp(top,smooth((t-.046)/.079)).lerp(leg,smooth((t-.045)/.23))
  if(panel&&u>.19)v.lerp(panel(u,a),smooth((u-.19)/.15))
  v.add(breeze(t,a).multiplyScalar(.20*attach))
  const floor=floorY+.019
  if(v.y<floor)v.y=floor
  return v
 }
}
const expAt=(x,at,width)=>Math.exp(-(((x-at)/width)**2))

export function buildBottomClothing(c,rig,breeze){
 const {s,V,tube,stroke}=c,{hipHeight:up,pose,legs}=rig,short=s.bottom==='Shorts'
 const skirt=s.bottom!=='Trousers'&&!short,pleat=s.bottom==='Pleated skirt'
 const path=skirt?skirtSurface(V,s,rig,breeze):null
 const ring=(fn,u,n)=>Array.from({length:n+1},(_,i)=>fn(u,turn*i/n))
 const waistband=(t,a)=>{
  const v=waistPoint(V,up,a,t),pad=.005+.004*sin(PI*t)
  return v.add(V(pad*sin(a),.003,pad*cos(a)))
 }
 tube(6,112,waistband,0,false)
 tube(3,112,(t,a)=>waistband(0,a).add(V(-.033*t*sin(a),-.009*t,-.032*t*cos(a))),0,false)
 stroke(ring(waistband,1,112),.0025,2)
 if(skirt){
  tube(51,112,path,0,false)
  stroke(ring(path,1,112),.003,0)
  // One or two broken tension lines, restricted to the lap, clarify rather
  // than overdraw the modeled folds in line art.
  if(!pleat&&s.shade===2&&(s.line??0)>12&&pose!=='Stand'){
   for(const [a,t0,t1] of [[.52,.47,.76],[-.72,.45,.72],[1.18,.34,.62],[-1.25,.38,.67]]){
    stroke(Array.from({length:20},(_,j)=>{
     const u=j/19,aa=a+.19*u*u*Math.sign(a)
     return path(mix(t0,t1,u),aa).add(V(.005*sin(aa),.0025,.005*cos(aa)))
    }),.0012*(s.line??30)/40,4)
   }
  }
 }else{
  // Loops follow the curved waist facing even during a leg edit.
  for(const a of [-2.56,-1.42,-.54,.54,1.42,2.56]){
   tube(5,12,(t,b)=>{
    const angle=a+.052*sin(b),pad=.009+.005*cos(b)+.005*sin(PI*t)
    return waistband(t,angle).add(V(pad*sin(angle),0,pad*cos(angle)))
   },0,true)
  }
  const button=waistband(.5,0)
  tube(4,20,(t,a)=>button.clone().add(V(.017*sin(a),.017*cos(a),.011*t)),2,true)
  for(let i=0;i<2;i++){
   const surface=pantSurface(V,s,rig,i,breeze),sign=i?1:-1
   tube(!short&&(pose==='Stand'||pose==='Squat')?64:44,52,surface,0,false)
   stroke(ring(surface,1,60),short?.004:.0023,0)
   if(i===1)stroke(Array.from({length:20},(_,j)=>{
    const t=j/19
    return surface((.046+.137*t)/(short?.447:.953),.105*(1-t**4)).add(V(0,.002,.004))
   }),.0018,2)
   // Bound turn-up.
   tube(4,52,(t,a)=>{
    const h=1-(short?.059:.03)*(1-t),v=surface(h,a)
    return v.addScaledVector(v.clone().sub(surface(h,a+PI)).normalize(),.003+.003*sin(PI*t))
   },0,false)
   const a=1.12*sign
   stroke(Array.from({length:17},(_,j)=>{
    const u=j/16,aa=a+sign*.54*u
    return surface(.060+u*.18,aa).add(V(sign*.004,.002,.004))
   }),short?.0024:.002,2)
  }
 }
 if(pose==='Knees together'){
  const seatY=up-.18
  tube(4,36,(t,a)=>V(.27*sin(a),seatY-.041*t,.25*cos(a)-.055),6)
  tube(5,32,(t,a)=>V(.115*sin(a),mix(seatY-.031,floorY,t),.129*cos(a)-.055),6)
 }
 // Size the floor platform from the pose, never from an animated wind frame.
 const pooled=skirt&&!pleat&&['W-sit','Seiza','Side sit'].includes(pose)
 const stageX=pooled?(legs[0][1].x+legs[1][1].x)*.43:0, room=pooled?1.23:1
 const radius=Math.max(.78,...legs.flat().map(p=>abs(p.x-stageX)+.25))
 const rear=Math.max(.58,...legs.flat().map(p=>-p.z+.24)),front=Math.max(.72,...legs.flat().map(p=>p.z+.33))
 const rx=pooled?max(room*radius,pose==='W-sit'?1.39:1.25):radius
 const rz=pooled?max(1.21,room*(front+rear)*.5):(front+rear)*.5
 const object=tube(2,72,(t,a)=>V(stageX+rx*sin(a),floorY-.024*t,rz*cos(a)+(pooled?.24:(front-rear)*.5)),6)
 if(object?.userData)object.userData.outline=false
}
