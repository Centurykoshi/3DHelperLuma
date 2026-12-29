// Generated from app.js by make-body-worker.mjs
import * as T from './three.js'
import {anatomyPose,sculptSurface} from './anatomy-detail.js?v=1'
import {sampleMedialGlide,medialGlideAxis} from './medial-contact.js?v=1'
const rad=Math.PI/180,human=()=>true,part=()=>false,lite=null,stockIds=null
let subject,angles,base
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
function requestBuffer(file,signal){
 return fetch('./'+file,{signal}).then(response=>{
  if(!response.ok)throw Error('Missing figure data: '+file)
  return response.arrayBuffer()
 })
}
function geometryForRows(n,indices){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3))
 g.setIndex(new T.BufferAttribute(indices,1))
 return g
}

function canonicalStudyGeometry(buffer){
 const n=new Uint32Array(buffer,0,1)[0],rows=new Float32Array(buffer,4,n*5)
 const faces=new Uint32Array(buffer,4+n*20),idx=new Uint32Array(faces.length);let a=0,b=idx.length
 for(let i=0;i<faces.length;i+=3){const f=faces[i],h=faces[i+1],j=faces[i+2],cl=rows[5*f+4]+rows[5*h+4]+rows[5*j+4]>1,k=cl?(b-=3):a;if(!cl)a+=3;idx[k]=f;idx[k+1]=h;idx[k+2]=j}
 const g=geometryForRows(n,idx);g.addGroup(0,a,0);g.addGroup(a,idx.length-a,1)
 return {rows,g,n}
}

const V=T.Vector3,point=(...a)=>new V(...a),val=k=>angles[k]||0,turn=(v,p,axis,t)=>v.sub(p).applyAxisAngle(axis,t*rad).add(p),X=point(1,0,0),Y=point(0,1,0),Z=point(0,0,1)
const chest=point(0,.58,0),neck=point(0,.85,0)
let corrections={}
function decodeArm(bytes,start,length,count){
 const n=new Uint32Array(bytes,start,1)[0]
 if(4+88*n!==length)throw Error('Invalid shoulder corrections')
 const index=new Uint32Array(bytes,start+4,n),delta=new Float32Array(bytes,start+4+4*n,21*n)
 const offsets=new Uint32Array(count)
 for(let i=0;i<n;i++){if(index[i]>=count)throw Error('Invalid shoulder point');offsets[index[i]]=i+1}
 return {offsets,delta,n:n*3}
}
function correct(v,idx,side,x,y,d=corrections[subject]){
 const k=d.offsets[idx]-1,l=val(side+' lift')
 if(k<0||l<=0)return
 let i=l>=145?6:Math.floor(l/25),t=clamp((l-(i==6?145:i*25))/(i==6?19:i==5?20:25)),a=k*3+i*d.n,b=a-d.n
 let f=1-.65*clamp(Math.abs(val(side+' reach'))/90)
 v.x+=f*(t*d.delta[a]+(i?(1-t)*d.delta[b]:0))
 let dy=f*(t*d.delta[a+1]+(i?(1-t)*d.delta[b+1]:0))
 // Keep the baked deltoid volume and beneath-arm support. Limit only the
 // extra positive lift at the small acromion cap in low/middle arm raises.
 if(dy>0&&!angles.matched){
  const strength=smooth((l-11)/21)*(1-smooth((l-77)/27))
  if(strength&&y>.782&&y<.853){
   const cap=smooth((y-.782)/.024)*(1-smooth((y-.833)/.020)),
    flank=1-smooth((Math.abs(Math.abs(x)-(subject==='Male'?.124:.113))-.024)/.028);
   dy*=1-.94*strength*cap*flank
  }
 }
 v.y+=dy
 v.z+=f*(t*d.delta[a+2]+(i?(1-t)*d.delta[b+2]:0))
}

// Effective joint angles are derived from the request, never accumulated
// into the saved pose. Couple adjacent axes only near their common limit.
function jointFrame(b,s){
 const k=s+' ',get=name=>val(k+name)
 const bend=clamp(get('bend'),0,135),cross=clamp(get('cross'),0,122)
 const elbow=Math.max(1,Math.hypot(bend,cross)/140)
 b.bend=bend/elbow;b.cross=cross/elbow
 const wrist=clamp(get('wrist'),-65,65),side=clamp(get('side'),-48,48)
 const limit=Math.max(1,Math.hypot(wrist/70,side/52))
 b.flex=wrist/limit;b.side=side/limit
 b.roll=clamp(get('roll'),-75,75)
 const palm=clamp(get('palm'),-135,135)
 b.palm=Math.abs(palm)<=85?palm:Math.sign(palm)*(85+25*Math.tanh((Math.abs(palm)-85)/25))
 b.hipFlex=clamp(get('hip'),-40,120)
 b.kneeFlex=clamp(get('knee'),0,135)
 const outward=clamp(get('open'),-28,82),yaw=clamp(get('turnout'),-47,85)
 const socket=Math.max(1,Math.hypot(Math.max(0,b.hipFlex)/155,outward/98,yaw/105))
 b.abduct=outward/socket;b.turnout=yaw/socket
 // Separate inward-moving thighs only where their paths overlap in depth.
 // Open the hip rather than directly displacing the knee or ankle.
 if(b.abduct<0){
  const other=s==='L'?'R ':'L ',otherHip=clamp(val(other+'hip'),-40,120)
  const overlap=1-smooth((Math.abs(b.hipFlex-otherHip)-4)/19)
  const upright=smooth((Math.cos(rad*b.hipFlex)-.22)/.62)
  const opposite=clamp(val(other+'open'),-28,82)
  const span=2*Math.abs(b.knee.x)
  const closing=b.abduct+opposite
  const clearance=(span-.071)/(.233*rad)
  const share=-b.abduct/Math.max(.001,-b.abduct-Math.min(0,opposite))
  b.abduct+=overlap*upright*share*Math.max(0,-closing-clearance)
 }
 b.raise=smooth((get('lift')-32)/108)
 b.protract=Math.sin(rad*clamp(get('reach'),-55,90))
 b.glide=.012*b.protract-.004*b.raise
 b.retract=.005*Math.abs(b.protract)
 b.upper=b.shoulder.clone().sub(b.elbow).normalize()
 b.axis=b.elbow.clone().sub(b.wrist).normalize()
 b.foreLength=b.elbow.distanceTo(b.wrist)
 b.femur=b.hip.clone().sub(b.knee).normalize()
 b.squeeze=smooth((Math.hypot(b.bend,b.cross)-15)/105)
 b.foldKnee=smooth((b.kneeFlex-30)/100)
 b.spiral=smooth(Math.abs(b.roll)/75)
 b.pronation=smooth(Math.abs(b.palm)/110)
 return b
}

// Sample both arm segments against the chest, waist and pelvis in the
// shoulder's frame. Swing the whole limb, preserving both bone lengths.
function armContact(b,s){
 b.checked=true
 if(val(s+' lift')>=0&&!b.cross&&!b.bend&&!val(s+' shrug')&&!val('Twist')&&!val('Bow')&&!val('Lean'))return
 const posed=(p,lower)=>clavicle(arm(p.clone(),b,s,1,lower),b,s,1)
 const root=posed(b.shoulder,0),el=posed(b.elbow,0),end=posed(b.wrist,1)
 const male=subject==='Male'
 const local=(y,z)=>{
  const p=torso(point(0,y,z),smooth((y-.51)/.225))
  for(const [joint,axis,name,scale] of [[lumbar,X,'Bow',1],[lumbar,Z,'Lean',1],[lumbar,Y,'Twist',.4],[rib,X,'Arch',1],[rib,Z,'Curve',1],[rib,Y,'Twist',.6]]){
   if(val(name))turn(p,joint,axis,-scale*val(name))
  }
  return p
 }
 const bodies=[[local(.714,.012),male?.116:.108,.101,.094],
  [local(.61,.008),male?.102:.088,.091,.076],[local(.511,.003),.114,.086,.085]]
 // Include the head for folded, raised arms. The skull shares the upper
 // torso transform, so its centre is already in this local frame.
 if(b.bend||b.cross)bodies.push([head(point(0,.923,.025)),.075,.089,.081])
 const q=new T.Quaternion(),v=point(),force=point(),normal=point(),axis=point(),step=new T.Quaternion()
 let total=0
 for(let pass=0;pass<5;pass++){
  force.set(0,0,0)
  for(let i=2;i<=10;i++){
   if(i<=5)v.lerpVectors(root,el,i/5)
   else v.lerpVectors(el,end,(i-5)/5)
   for(const [c,rx,ry,rz] of bodies){
    const x=(v.x-c.x)/rx,y=(v.y-c.y)/ry,z=(v.z-c.z)/rz
    const d=x*x+y*y+z*z
    if(d>=1)continue
    normal.set(x/rx,y/ry,z/rz)
    if(normal.lengthSq()<1e-8)normal.set(b.a,0,0)
    normal.normalize()
    axis.subVectors(v,root).cross(normal)
    force.addScaledVector(axis,(1-Math.sqrt(d))/Math.max(.005,v.distanceToSquared(root)))
   }
  }
  const amount=Math.min(.09,.36-total,force.length()*.075)
  if(amount<1e-6)break
  step.setFromAxisAngle(force.normalize(),amount)
  for(const p of [el,end])p.sub(root).applyQuaternion(step).add(root)
  q.premultiply(step);total+=amount
 }
 if(total>0){b.contact=q;b.anchor=root;b.partial=new T.Quaternion()}
}

// Local pose-space shapes. The middle keys model the muscle belly, the
// flanking keys taper to zero at the tendons. Work before joint rotation.
function barrel(v,origin,axis,d,gain){
 if(!gain)return
 v.x+=(v.x-origin.x-axis.x*d)*gain
 v.y+=(v.y-origin.y-axis.y*d)*gain
 v.z+=(v.z-origin.z-axis.z*d)*gain
}
function armShape(v,b,w,axial){
 const d=(v.x-b.elbow.x)*b.upper.x+(v.y-b.elbow.y)*b.upper.y+(v.z-b.elbow.z)*b.upper.z
 const belly=smooth(1-Math.abs(d-.067)/.067)
 const tip=smooth(1-Math.abs(d)/.031)
 const fore=smooth(1-Math.abs(axial+.05)/.056)
 const flex=b.squeeze
 barrel(v,b.elbow,b.upper,d,w*(belly*(.064*flex+.024*b.spiral+.027*flex*b.spiral)+tip*.036*flex))
 barrel(v,b.elbow,b.axis,axial,w*fore*(.034*b.pronation+.028*flex))
 v.z+=w*belly*flex*.0027
}
function legShape(v,b,h){
 const d=(v.x-b.knee.x)*b.femur.x+(v.y-b.knee.y)*b.femur.y+(v.z-b.knee.z)*b.femur.z
 const belly=smooth(1-Math.abs(d-.088)/.081)
 const fold=b.foldKnee,flex=smooth((b.hipFlex-35)/85)
 barrel(v,b.knee,b.femur,d,h*(belly*(.025*fold+.032*flex*fold)+.03*fold*smooth(1-Math.abs(d)/.04)))
 v.z+=h*belly*fold*.002
}
function trunkShape(v,b,x,y,z,w){
 if(y<.523||y>.84||w>=1)return
 const side=b.a,back=smooth((-z+.009)/.04)
 if(y>.675&&(b.raise||b.protract)){
  const blade=back*(1-w)*smooth(1-Math.abs(Math.abs(x)-.06)/.054)*smooth(1-Math.abs(y-.752)/.078)
  v.x+=blade*side*(.011*b.protract-.005*b.raise)
  v.y+=blade*(.013*b.raise+.005*b.protract)
  v.z-=blade*(.004*b.raise+.002*b.protract)
 }
 if(y>.725)return
 const waist=smooth(1-Math.abs(y-.619)/.096)*(1-w)
 const twist=Math.abs(val('Twist'))/55
 const compression=clamp((-x*val('Lean')+z*val('Bow'))*.14,-.46,.46)
 // Approximate volume conservation by cancelling longitudinal shortening
 // with transverse expansion, bounded so the compressed side cannot balloon.
 const factor=waist*(clamp(1/Math.sqrt(1-compression)-1,-.052,.075)+.018*twist*twist)
 v.x+=x*factor;v.z+=z*factor
}

function bind(s){
 let m=subject==='Male',a=s=='L'?1:-1
 return jointFrame({a,clavicle:point(a*.018,.783,.006),shoulder:point(a*(m?.115:.103),.786,-.006),elbow:point(a*(m?.177:.153),.635,m?.004:-.015),wrist:point(a*(m?.227:.211),.51,m?.04:.02),hip:point(a*.057,.502,.002),knee:point(a*(m?.081:.067),.269,-.008),ankle:point(a*.087,.048,-.012)},s)
}
// Rest-space pivots, child to parent. Mesh and joint frames use the same transforms.
const pelvis=point(0,.502,.002),lumbar=point(0,.565,0),rib=point(0,.687,0),cervical=point(0,.825,0)
function pelvic(v){
 if(val('Pelvic tilt'))turn(v,pelvis,Z,val('Pelvic tilt'))
 if(val('Pelvic pitch'))turn(v,pelvis,X,val('Pelvic pitch'))
 return v
}
function torso(v,t=1){
 const u=smooth((t-.5)*2),l=smooth(t*1.55)
 if(t){
  if(val('Twist'))turn(v,rib,Y,.6*(.55*u+.45*t)*val('Twist'))
  if(val('Curve'))turn(v,rib,Z,u*val('Curve'))
  if(val('Arch'))turn(v,rib,X,u*val('Arch'))
 }
 if(val('Twist'))turn(v,lumbar,Y,.4*(.55*l+.45*t)*val('Twist'))
 if(val('Lean'))turn(v,lumbar,Z,l*val('Lean'))
 if(val('Bow'))turn(v,lumbar,X,l*val('Bow'))
 return v
}
function clavicle(v,B,s,w){
 const t=val(s+' shrug')
 if(t&&w)turn(v,B.clavicle,Z,B.a*w*t)
 v.x-=B.a*w*B.retract;v.z+=B.glide*w
 if(B.contact&&w)v.sub(B.anchor).applyQuaternion(w>=1?B.contact:B.partial.identity().slerp(B.contact,w)).add(B.anchor)
 return v
}
function arm(v,B,s,w=1,el=1,wr=0,tw=0){
 if(!B.checked)armContact(B,s)
 let k=s+' ',a=B.a
 if(wr&&B.flex)turn(v,B.wrist,X,-wr*B.flex)
 if(wr&&B.side)turn(v,B.wrist,Z,a*wr*B.side)
 if(tw&&B.palm){
  turn(v,B.wrist,B.axis,a*tw*B.palm)
 }
 if(el&&B.cross)turn(v,B.elbow,Z,-a*el*B.cross)
 if(el&&B.bend)turn(v,B.elbow,X,-el*B.bend)
 if(B.roll){
  const along=(B.shoulder.x-v.x)*B.upper.x+(B.shoulder.y-v.y)*B.upper.y+(B.shoulder.z-v.z)*B.upper.z
  turn(v,B.shoulder,B.upper,a*w*B.roll*Math.max(el,smooth((along+.012)/.16)))
 }
 if(val(k+'reach'))turn(v,B.shoulder,X,-w*val(k+'reach'))
 if(val(k+'lift'))turn(v,B.shoulder,Z,a*w*val(k+'lift'))
 v.y+=w*.027*clamp(val(k+'lift')/110)
 return v
}
const legData={}
function decodeLegs(bytes,start,length,n){
 const end=start+length,view=new DataView(bytes),weight=new Float32Array(bytes,start,n)
 let pos=start+n*4
 function region(samples){
  const count=view.getUint32(pos,true);pos+=4
  if(pos+(4+6*samples)*count>end)throw Error('Incomplete leg corrections')
  const offsets=new Int32Array(n).fill(-1)
  for(let i=0;i<count;i++){
   const id=view.getUint32(pos+4*i,true);if(id>=n)throw Error('Invalid leg point');offsets[id]=3*i
  }
  pos+=4*count
  const delta=new Int16Array(bytes,pos,count*3*samples);pos+=delta.byteLength
  return {offsets,delta,size:3*count}
 }
 const hip=region(4),knee=region(3)
 if(pos!==end)throw Error('Invalid leg corrections')
 return {weight,hip,knee}
}
function adjustLeg(v,region,i,deg,knee){
 let o=region.offsets[i];if(o<0||!deg)return
 let {size,delta}=region,start,stop,t
 if(deg<0){start=-1;stop=0;t=-deg/40}
 else{
 let level=deg<=45?0:deg<=90?1:2
 start=level?level-(knee?1:0):-1;stop=level+(knee?0:1)
 t=(deg-level*45)/(!knee&&level==2?20:45)
 }
 let a=start*size+o,b=stop*size+o,f=clamp(t)/500000,g=start<0?0:(1-clamp(t))/500000
 v.x+=delta[b]*f+(g?delta[a]*g:0);v.y+=delta[b+1]*f+(g?delta[a+1]*g:0);v.z+=delta[b+2]*f+(g?delta[a+2]*g:0)
}

function leg(v,B,s,w=1,k=1,f=0,index=-1,offsets=legData[subject]){
 if(f&&val(s+' toe turn'))turn(v,B.ankle,Y,B.a*f*val(s+' toe turn'))
 if(f&&val(s+' ankle'))turn(v,B.ankle,X,f*val(s+' ankle'))
 if(k&&B.kneeFlex)turn(v,B.knee,X,k*B.kneeFlex)
 if(index>=0&&B.kneeFlex)adjustLeg(v,offsets.knee,index,B.kneeFlex,true)
 if(B.turnout){
  turn(v,B.hip,B.femur,B.a*w*B.turnout)
 }
 if(B.hipFlex)turn(v,B.hip,X,-w*B.hipFlex)
 if(index>=0&&B.hipFlex)adjustLeg(v,offsets.hip,index,B.hipFlex,false)
 if(B.abduct)turn(v,B.hip,Z,B.a*w*B.abduct)
 return v
}
function head(v,t=1){
 if(val('Forward'))v.z+=t*val('Forward')*.001
 if(val('Neck'))turn(v,cervical,X,t*val('Neck'));turn(v,neck,Y,t*val('Turn'));turn(v,neck,X,t*val('Nod'));return turn(v,neck,Z,t*val('Tilt'))}
// Share rotation down the central neck instead of packing the whole turn into
// a short waist-like crease. Keep the same head transform and a rigid skull.
// Move a manually posed skull through the upper-neck anchor, not around the
// lower skin pivot. Keep the exact solved skull orientation of the controls.
function manualHeadOffset(t=1){
 if(angles.matched||!['Forward','Neck','Turn','Nod','Tilt'].some(val))return null
 const c=point(0,.902,.024),m=turn(c.clone(),cervical,X,t*val('Neck'))
 m.z+=t*val('Forward')*.001
 return m.sub(head(c,t))
}
function neckTravel(headOffset){
 if(!headOffset)return null
 const amount=smooth((val('Nod')+.55*val('Neck')-28)/25)
  *smooth((Math.abs(val('Turn'))-33)/34)*smooth((Math.abs(val('Tilt'))-17)/22)
 if(!amount)return null
 // Under an unusually strong compound turn, follow the upper hinge along
 // the intervening cervical positions instead of dragging the collar with
 // a straight interpolation towards the final displaced head.
 const samples=[]
 for(let i=0;i<=32;i++){
  const t=i/32
  samples.push(manualHeadOffset(t).lerp(headOffset.clone().multiplyScalar(t),1-amount))
 }
 return samples
}
function neckSurfaceWeight(x,y,armWeight){
 if(y>=.881)return 1
 const u=clamp((y-.792)/.089),old=smooth((y-.821)/.06)
 // A near-linear interior with eased ends limits the strain between rings.
 const weight=(u<.11?u*u/.22:u>.89?.89-(1-u)*(1-u)/.22:u-.055)/.89
 const collar=(1-smooth((Math.abs(x)-.048)/.057))*(1-armWeight)
 return old+(weight-old)*collar
}

function shiftTrunk(v,y,armWeight=0,settings=angles){
 if(armWeight>=1||y>.849)return v
 let front=1-armWeight,waist=smooth((y-.46)/.14)*(1-smooth((y-.60)/.116))*front,
 lower=(1-smooth((y-.487)/.18))*front,
 upper=smooth((y-.6)/.108)*(1-smooth((y-.71)/.135))*front
 v.x+=.001*((settings['Waist side']||0)*waist+(settings['Hip side']||0)*lower+(settings['Rib side']||0)*upper)
 v.z+=.001*((settings['Waist depth']||0)*waist+(settings['Hip lead']||0)*lower+(settings['Rib depth']||0)*upper)
 v.z+=.001*(settings["Rib lift"]||0)*upper*clamp((y-.70)/.026,-1,1)*smooth((v.z+.06)/.1)
 // A direct waist shift asks the pelvis to follow softly, not the feet.
 // Rest-space height keeps the falloff above the knee in every pose.
 if((settings['Waist side']||settings['Waist depth'])&&y>.315&&y<.596){
  const dx=.2*(settings['Waist side']||0),dz=.2*(settings['Waist depth']||0)
  const follow=smooth((y-.315)/.18)*(1-smooth((y-.518)/.078))*front
  const limit=Math.min(1,10/Math.hypot(dx,dz))*.001*follow
  v.x+=dx*limit;v.z+=dz*limit
 }
 const middle=upper*Math.exp(-(((y-.677)/.035)**2))
 v.x+=.001*(settings['Rib shift']||0)*middle
 v.y+=.001*(settings['Rib lift']||0)*upper*smooth((v.z+.045)/.11)
 return v
}

function thighWeight(x,y,z,w,b){
 if(!b.thighStrain||y<=.365||y>=.511)return w
 const near=Math.abs(x),axis=b.thighAxis
 const along=(x-b.hip.x)*axis.x+(y-b.hip.y)*axis.y+(z-b.hip.z)*axis.z
 const ring=smooth((along-.012)/.038)*(1-smooth((along-.092)/.039))
 const bond=smooth((near-.004)/.034)*smooth((w-.15)/.30)*(1-smooth((w-.88)/.12))
 const target=.43+.57*smooth((along+.005)/.087)
 return w+.72*b.thighStrain*ring*bond*clamp(target-w,-.08,.34)
}
// Guard the stretched inner contour in the thigh's own cross-section,
// not in world Y. Work only on the radius that has bulged beyond its rest
// envelope so the narrow side of the leg is not compressed to remove a lump.
function shapeThighSection(v,x,y,z,w,b){
 if(!b.thighStrain||y<=.358||y>=.518||w<.13)return
 const near=Math.abs(x)
 if(near>=.111)return
 const part=smooth((y-.358)/.067)*(1-smooth((y-.458)/.060))*smooth((near-.001)/.024)*(1-smooth((near-.047)/.064))*smooth((w-.13)/.30)
 if(!part)return
 const axis=b.thighAxis,posed=b.posedThighAxis
 let px=x-b.hip.x,py=y-b.hip.y,pz=z-b.hip.z
 const along=px*axis.x+py*axis.y+pz*axis.z
 const rest=Math.hypot(px-along*axis.x,py-along*axis.y,pz-along*axis.z)
 px=v.x-b.hip.x;py=v.y-b.hip.y;pz=v.z-b.hip.z
 const at=px*posed.x+py*posed.y+pz*posed.z
 const dx=px-at*posed.x,dy=py-at*posed.y,dz=pz-at*posed.z
 const radius=Math.hypot(dx,dy,dz),excess=radius-(rest*1.09+.006)
 if(excess<=0)return
 const delta=Math.min(.037,excess*.82)*part*b.thighStrain*smooth(excess/.009)/radius
 v.x-=dx*delta;v.y-=dy*delta;v.z-=dz*delta
}
// Relax the strained shoulder patch while locking the chest and distal arm.
const patches=new WeakMap()
function easeShoulders(g,p,rowsSource=base){
 const coarse=(!!stockIds&&rowsSource===base)||g===lite
 const power=['R','L'].map(s=>smooth((Math.max(val(s+' lift'),Math.abs(val(s+' reach')),Math.abs(val(s+' roll')))-22)/65))
 const bend=smooth((Math.hypot(val('Nod')+.7*val('Neck'),.65*val('Turn'),val('Tilt'),val('Forward')*.6)-12)/34)
 if(!power[0]&&!power[1]&&!bend)return
 power.push(bend)
 if(!patches.has(g)){
  const rows=new Map(),idx=g.index.array
  for(let i=0;i<p.length/3;i++){
   let k=(g===lite?subset[i]:i)*5,x=rowsSource[k],y=rowsSource[k+1],w=rowsSource[k+3]
   const t=smooth((y-.669)/.082)*smooth((.83-y)/.04)*smooth((Math.abs(x)-.058)/.046)*smooth((w+.035)/.26)
   const n=smooth((y-.782)/.042)*smooth((.889-y)/.033)*(1-smooth((Math.abs(x)-.029)/.036))*(1-w)
   if(n>t)rows.set(i,[3*i,2,n,[]])
   else if(t>0)rows.set(i,[3*i,x>0?1:0,t,[]])
  }
  for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++)rows.get(idx[i+j])?.[3].push(idx[i+(j+1)%3]*3,idx[i+(j+2)%3]*3)
  // Short edges in the simplified neck mesh should not be pulled
  // apart by a distant neighbour on the other side of a triangle.
  const restIndex=i=>(g===lite?subset[i/3]:i/3)*5
  for(const row of rows.values())if(row[1]===2){
   const a=restIndex(row[0])
   row[4]=row[3].map(i=>{
    const b=restIndex(i)
    return 1/Math.max(1e-8,(rowsSource[a]-rowsSource[b])**2+(rowsSource[a+1]-rowsSource[b+1])**2+(rowsSource[a+2]-rowsSource[b+2])**2)
   })
   const sum=row[4].reduce((x,y)=>x+y,0)
   row[4]=row[4].map(x=>x/sum)
  }
  patches.set(g,[[...rows.values()],new Float32Array(rows.size*3)])
 }
 let [rows,tmp]=patches.get(g)
 for(let pass=0;pass<(coarse?3:10);pass++){
  let j=0
  for(let [i,side,t,adj,weights] of rows)for(let c=0;c<3;c++){
   if(side===2){
    let delta=0
    for(let k=0;k<adj.length;k++)delta+=weights[k]*(p[adj[k]+c]-p[i+c])
    tmp[j++]=p[i+c]+(coarse?.2:.4)*t*bend*delta
    continue
   }
   if(!adj.length){tmp[j++]=p[i+c];continue}
   let sum=0;for(let n of adj)sum+=p[n+c]
   tmp[j++]=p[i+c]+.58*t*power[side]*(sum/(adj.length||1)-p[i+c])
  }
  j=0;for(let row of rows){let i=row[0];p[i]=tmp[j++];p[i+1]=tmp[j++];p[i+2]=tmp[j++]}
 }
}
// Sample the same rig for display, silhouette rendering and sparse derivatives.
function writePoseVertices(p,indices,detail=null,source=null){
 const rows=source?.rows??base,armOffsets=source?.arm??corrections[subject],legs=source?.legs??legData[subject]
 let v=point(),A=bind('L'),B=bind('R')
 if(part()){
 dn=names();pivs=digits.piv.map(a=>point(...a));tips=digits.tip.map(a=>point(...a));mids=pivs.map((p,i)=>p.clone().lerp(tips[i],.52))
 }
 if(human())for(const [b,s] of [[A,'L'],[B,'R']]){
  const elevation=val(s+' lift')
  b.fold=smooth((Math.hypot(elevation,.82*val(s+' reach'))-27)/105)
  b.elevation=smooth((elevation-52)/52)*(1-smooth((Math.abs(val(s+' reach'))-15)/65))
  if(b.elevation){
   const angle=elevation*rad+Math.atan2(Math.abs(b.elbow.x-b.shoulder.x),b.shoulder.y-b.elbow.y)
   b.cosLift=Math.cos(angle);b.sinLift=Math.sin(angle)
   b.capY=b.shoulder.y+.027*clamp(elevation/110)
   b.straight=1-smooth(Math.hypot(val(s+' bend'),val(s+' cross'))/65)
   b.armLength=b.shoulder.distanceTo(b.elbow)
  }
  const flex=val(s+' hip'),open=val(s+' open'),twist=val(s+' turnout')
  b.thighStrain=smooth((Math.hypot(.61*flex,Math.max(0,open),.51*twist)-27)/40)
  if(b.thighStrain){
   b.thighAxis=b.knee.clone().sub(b.hip).normalize()
   b.posedThighAxis=leg(b.knee.clone(),b,s,1,0).sub(b.hip).normalize()
  }
 }
 let isDetail=part(),headMoving=['Forward','Neck','Turn','Nod','Tilt'].some(val),headOffset=isDetail?null:manualHeadOffset();
 const extension=headOffset?smooth((-val('Nod')-.36*val('Neck')-8)/34)
  *(1-smooth((Math.hypot(.75*val('Turn'),val('Tilt'))-16)/31)):0,travel=neckTravel(headOffset)
for(let j=0;j<p.length;){let k=(indices?indices[j/3]:j/3)*(isDetail?8:5)
 v.fromArray(rows,k);let {x,y,z}=v
 if(isDetail){
 for(let i=0;i<5;i++){let w=rows[k+3+i]*smooth((y-pivs[i].y+.028)/.05);if(w>.0001)digit(v,i,w)}
 }else{
 let s=x>0?'L':'R',b=x>0?A:B,w=rows[k+3]
 if(detail)sculptSurface(v,x,y,z,w,x>0?detail.positive:detail.negative)
 if(w>0){
 // Use distances along each limb rather than world height for articulated joints.
 const axial=(x-b.elbow.x)*b.axis.x+(y-b.elbow.y)*b.axis.y+(z-b.elbow.z)*b.axis.z
 const wrist=(x-b.wrist.x)*b.axis.x+(y-b.wrist.y)*b.axis.y+(z-b.wrist.z)*b.axis.z
 if(b.squeeze||b.pronation||b.spiral)armShape(v,b,w,axial)
 const twistWeight=clamp(-axial/b.foreLength)
 arm(v,b,s,w,w*smooth((.035-axial)/.07),w*smooth((.022-wrist)/.044),w*(.65*twistWeight+.35*smooth(twistWeight)))
 }
 trunkShape(v,b,x,y,z,w)
 correct(v,k/5,s,x,y,armOffsets)
 // Keep the ribcage attached to the spine, blending into the deltoid near the armpit.
 if(w<.45&&y>.58&&y<.81){
 let side=smooth((Math.abs(x)-(subject=='Female'?.073:.08))/.035)
 let trunk=(1-smooth(w/.45))*(1-side)*(1-smooth((y-.735)/.068))*smooth((y-.58)/.056)
 if(trunk>0){v.x+=(x-v.x)*trunk;v.y+=(y-v.y)*trunk;v.z+=(z-v.z)*trunk}
 }
 // At high elevation the baked shoulder offsets overlap the rising deltoid.
 // Work in a frame parallel to the lifted upper arm, before shrug and torso.
 if(b.elevation&&y>.52&&y<.85&&w>0){
  const fade=b.elevation,ax=b.a*(v.x-b.shoulder.x),ay=v.y-b.capY
  const along=ax*b.sinLift-ay*b.cosLift
  const across=ax*b.cosLift+ay*b.sinLift
  const male=subject==='Male'
  // End the shoulder correction above the biceps belly. Its old tail
  // was still pushing the inner edge inward halfway down the arm.
  const patch=smooth((along+.028)/.065)*smooth(((male?.104:.089)-along)/(male?.05:.042))
  const inner=smooth((-across-(male?.014:.010))/(male?.034:.029))
  let offset=(male?.011:.0078)*patch*inner*smooth(w/.58)*fade
  // Smooth the two contours independently in elbow-relative coordinates.
  // Fade out for flexed arms so the elbow crease remains free to bend.
  if(w>.7&&b.straight){
   const d=along-b.armLength
   const bell=(center,span)=>smooth(1-Math.abs(d-center)/span)
   const outer=smooth((across-.001)/.015),inside=smooth((-across-.004)/.021)
   const upper=male?.0021*bell(-.033,.046):.0035*bell(-.038,.047)
   const lower=male?.0028*bell(-.017,.045):.0016*bell(-.066,.048)+.0015*bell(-.079,.036)*(1-smooth((val(s+" lift")-90)/32))
   const elbow=male?0:.0027*bell(.005,.045)
   offset+=fade*b.straight*smooth((w-.7)/.28)*(outer*upper+inside*(elbow-lower))
  }
  v.x+=b.a*b.cosLift*offset
  v.y+=b.sinLift*offset
  // Blend down the tiny crest between the clavicle and the arm.
  const crest=smooth((y-.776)/.036)*smooth((.849-y)/.022)*smooth(w/.34)*smooth((.66-w)/.26)
  v.y-=fade*crest*(male?.001:.0075)
 }
 // Anterior axillary fold. Lift the lateral chest into the pectoral
 // insertion, retaining the hollow below the fold and the sternum at rest.
 if(b.fold&&y>.655&&y<.812&&z>-.003&&w<.68){
  const female=subject==='Female',ax=Math.abs(x)*(female?1:.91)
  const outer=smooth((ax-.024)/.059)*(1-smooth((ax-.099)/.033))
  const front=smooth((z+.003)/.032)*(1-smooth((w-.24)/.44))
  const lift=b.fold*front*outer*smooth((y-.655)/.059)*(1-smooth((y-.756)/.056))
  const ridge=smooth(1-Math.abs(y-(.704+.69*(ax-.026)))/.037)
  v.y+=lift*(female?.017:.010)
  v.x+=b.a*lift*(female?.006:.004)
  v.z+=lift*((female?.010:.008)*ridge-.002)
 }
 if(w>0)clavicle(v,b,s,w)
 if(headMoving&&y>.792){
  const amount=neckSurfaceWeight(x,y,w)
  // Carry the neck centre along a smooth arc. Rotating the entire
  // column around the skull pivot compresses one side into a bulge.
  const blend=y<.881&&amount>0?(1-w)*(1-smooth((Math.abs(x)-.022)/.039))*smooth((y-.799)/.032)*smooth((.881-y)/.025):0
  const axis=blend?point(0,y,0):null
  head(v,amount)
  if(blend){
   const partial=head(axis.clone(),amount),end=head(axis.clone(),1)
   if(headOffset)end.add(headOffset)
   if(headOffset)partial.addScaledVector(headOffset,amount)
   v.addScaledVector(axis.lerp(end,amount).sub(partial),.55*blend)
  }
  if(travel&&amount<1){
   const t=32*amount,i=Math.floor(t),f=t-i
   v.addScaledVector(travel[i],1-f).addScaledVector(travel[i+1],f)
  }else if(headOffset)v.addScaledVector(headOffset,amount)
  if(extension&&y<.902){
   // Bending backward compresses the nape into a broad curve against the
   // upper back, rather than drawing it forward into an S-shaped notch.
   // Lock the shoulders, upper skull and unchanged matched poses.
   const lower=smooth((y-.793)/.045)*smooth((.902-y)/.045),
    central=(1-w)*(1-smooth((Math.abs(x)-.023)/.047)),
    back=1-smooth((z+.026)/.047),front=smooth((z-.021)/.034);
   v.z-=extension*central*lower*(.022*back+.008*front)
   v.y-=extension*central*lower*.004*front
  }
 }
 if(y<.599&&w<.99){
  const h=legs.weight[k/5],weight=thighWeight(x,y,z,h,b)
  if(b.foldKnee&&h>0&&y>.22)legShape(v,b,h)
  leg(v,b,s,weight,smooth((.317-y)/.1),smooth((.073-y)/.04),k/5,legs)
  shapeThighSection(v,x,y,z,h,b)
 }
 if(y>.51||w)torso(v,Math.max(w,smooth((y-.51)/.225)))
 shiftTrunk(v,y,w);pelvic(v)
 }
 v.toArray(p,j);j+=3
 }
 return p
}

export async function loadBody(key){
 subject=key
 const [b,a,l]=await Promise.all(['body','arm','legs'].map(ext=>requestBuffer(key.toLowerCase()+'.'+ext)))
 const {rows,g,n}=canonicalStudyGeometry(b)
 return {rows,g,arm:decodeArm(a,0,a.byteLength,n),legs:decodeLegs(l,0,l.byteLength,n)}
}
export function poseBody(source,next,shape){
 angles=next
 const g=source.g,p=g.attributes.position
 writePoseVertices(p.array,null,angles.matched?null:anatomyPose(subject,angles),source)
 easeShoulders(g,p.array,source.rows)
 if(shape){shape(p.array,source.rows);easeShoulders(g,p.array,source.rows)}
 if(!p.array.every(Number.isFinite))throw Error('Invalid posed body')
 g.computeVertexNormals()
 return {positions:p.array.slice(),normals:g.attributes.normal.array.slice()}
}
