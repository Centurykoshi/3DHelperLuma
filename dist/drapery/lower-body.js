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
export function skirtSurface(V,s,rig,breeze=()=>V()){
 const {pose,legs,hipHeight:up}=rig,pleat=s.bottom==='Pleated skirt'
 const floorPose=['W-sit','Seiza','Side sit'].includes(pose)
 const ground=floorPose&&!pleat, floor=floorY+(ground?.0025:.018), stiff=(s.stiff??48)/100,crease=(s.crease??55)/100,seed=(s.seed??0)*.67
 // Gravity holds the fabric above the upper surface of each splayed shin
 // and instep. The smooth parabolic shoulder extends a little beyond skin
 // so the side panel returns to the floor instead of pinching at the calf.
 const rails=ground?legs.flatMap(([,k,a],i)=>{
  const toe=a.clone().add(rig.feet[i].toe);
  return [[k,a,.172,.126,.184,.148],[a,toe,.124,.099,.138,.111]];
 }):[]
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
  const hipZ=0,shift=(legs[0][1].x+legs[1][1].x)*.5
  const kneeWidth=max(.454,abs(legs[0][1].x-shift)+.166,abs(legs[1][1].x-shift)+.166)
  const waist=V(.412*si,up+.312,.246*co+hipZ)
  const yLap=knee.y+.16
  const lap=V(shift*(.45+.55*fore)+kneeWidth*si,
   mix(yLap-.07,yLap+.012,fore)-aft*reach*.22,
   .32*co+fore*reach*(knee.z-.113))
  const soleHem=Math.min(...rig.feet.map(f=>f.sole))
  const pool=floorPose&&!pleat?smooth((.57-(up-floor))/.33):0
  const flare=pleat?.105:mix(.12,.23,1-stiff)
  const zHem=co*(.36+flare*.37)+fore*reach*(max(knee.z,ankle.z)-.14)+pool*.17*co
  const ext=pool*(.185+.062*sin(3*a+seed))
  let hemX=shift*(floorPose?.86:.55)+(kneeWidth+flare+ext)*si
  if(rails.length&&pose==='W-sit'){
   const i=si<0?0:1,f=rig.feet[i],ank=legs[i][2]
   const outer=abs(ank.x+f.toe.x)+.15
   hemX+=si*smooth(abs(si))*max(0,outer-kneeWidth-flare-ext)
  }
  const hemY=pleat ? max(floor+.07,knee.y+(reach?.040:-.035)-reach*fore*.09) :
   floorPose ? floor+.012*fore+.015*((1+cos(4*a+seed))*.5)**2 :
   max(floor+.020,min(up-.66,soleHem+.165+aft*(reach?.012:.065)))
  const hem=V(hemX,hemY,zHem)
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
  const fold=release*loose*keepLap*(pleat?(free?mix(.037*pleats,.043*blade,free):.037*pleats):(.05+.035*pool*fanning)*waves)
  p.add(V(si*fold,.013*crease*sin(5*a+seed)*sin(PI*t),co*fold))
  p.add(breeze(t,a).multiplyScalar(pleat?.54:.84))
  const dir=outward(V(),V,si,co)
  if(t>.10)clearance(p,dir,segments)
  for(const [a,b,h0,h1,w0,w1] of rails){
   const dx=b.x-a.x,dz=b.z-a.z,rx=p.x-a.x,rz=p.z-a.z
   const u=clamp((dx*rx+dz*rz)/max(.0001,dx*dx+dz*dz))
   const ex=rx-u*dx,ez=rz-u*dz,h=mix(h0,h1,u),w=mix(w0,w1,u)
   const y=mix(a.y,b.y,u)+h-.5*h*(ex*ex+ez*ez)/(w*w)
   const seam=max(0,.032-abs(y-p.y))
   p.y=max(y,p.y)+seam*seam/.128
  }
  // Compression turns downward slack outwards before the hem reaches the
  // floor, and a soft unilateral contact replaces the old flat clipped rims.
  const y=p.y-floor,margin=.044+.035*pool
  if(ground&&y<0){p.y=floor;p.addScaledVector(dir,-y*.72)}
  else if(!ground&&y<margin){
   const settled=y>=0 ? (y*y/margin+margin)*.5 : margin*.5*Math.exp(-((y/margin)**2))
   p.y=floor+settled
   p.addScaledVector(dir,(settled-y)*(.52+.45*pool))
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
  const fold=(.44+.56*crease)*(1.18-.53*stiff)*
   (.008*sin(3*a+seed+2*t)+.023*knee*sin(69*t+2.7*co+seed)+.017*ankle*sin(81*t+3*co+seed))
  const leg=cen.addScaledVector(xx,si*(width+fold)).addScaledVector(zz,co*(depth+fold))
  // Both legs are cut from one waist pattern. Until the crotch the inner
  // contour stays at centre, avoiding two intersecting pipes at the hips.
  const start=V(sign*.412*max(0,sign*si),up+.313,.247*co)
  const top=V(sign*.443*max(0,sign*si),up+.145,.271*co)
  const attach=smooth(t/.275)
  const v=start.lerp(top,smooth(t/.10)).lerp(leg,attach)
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
 const waistband=(t,a)=>V((.414+.006*sin(PI*t))*sin(a),up+.317-t*.048,(.248+.007*sin(PI*t))*cos(a))
 tube(5,72,waistband,skirt?0:5,false)
 if(skirt){
  tube(51,112,path,0,false)
  stroke(ring(path,1,112),.0018,0)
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
  for(let i=0;i<2;i++){
   const surface=pantSurface(V,s,rig,i,breeze),sign=i?1:-1
   tube(!short&&(pose==='Stand'||pose==='Squat')?64:44,52,surface,0,false)
   stroke(ring(surface,1,60),short?.004:.0023,0)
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
 const object=tube(2,72,(t,a)=>V(stageX+room*radius*sin(a),floorY-.024*t,room*(front+rear)*.5*cos(a)+(front-rear)*.5),6)
 if(object?.userData)object.userData.outline=false
}
