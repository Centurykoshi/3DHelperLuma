import {foldField} from './stock-pattern-folds.js';
import {downTrims} from './outerwear.js';
import {buildCoatTrims} from './coat.js';
import {getBodyForm,torsoPoint,torsoSection,torsoDepth,buildTorso} from './torso.js';
import {createFitSurface} from './stock-pattern-fit-shape.js';
import {casualProfile,addCasualTrims} from './casual.js';
import {shoulderRegion,buildShoulderForm,capEnd,rootTop,rootLow,cutDepth} from './stock-pattern-shoulder-form.js';
// Shared analytic arm frames for the resting garment, moving mesh and live gizmos.
function armFrame({T,V,D,s}, i, A){
 const [raise,front,bend,turn]=s.arms[i],sign=i?1:-1,r=raise*D,h=front*D,b=bend*D,j=turn*D;
 const {sin,cos}=Math,u=V(sign*sin(r)*cos(h),-cos(r)*cos(h),sin(h)),x=V(cos(r),sign*sin(r),0),z=u.clone().cross(x);
 const v=u.clone().multiplyScalar(cos(b)).addScaledVector(z,sin(b)*cos(j)).addScaledVector(x,sign*sin(b)*sin(j));
 const B=A.clone().addScaledVector(u,.68),C=B.clone().addScaledVector(v,.604);
 return {A,B,C,u,v,x,z,b,rot:new T.Quaternion().setFromUnitVectors(u,v),roll:(s.pronation?.[i]??0)*D*sign};
}
export function shirtFrames(ctx){
 if(ctx.s.garment!=='Shirt'){
  const shoulder=.465+(ctx.s.fit-1)*.039*.8+(casualProfile(ctx.s.garment)?.ease??(ctx.s.garment==='Coat'?.036:.055))*.6
  return [0,1].map(i=>armFrame(ctx,i,ctx.V((i?1:-1)*shoulder,.613,0)))
 }
 const form=getBodyForm(String(ctx.s.bodyShape).toLowerCase());
 return [0,1].map(i=>armFrame(ctx,i,ctx.V((i?1:-1)*form.shoulderX,form.shoulderY,form.shoulderZ)));
}
// Tailored panels in pattern coordinates. Pose inputs drive compressed and tensioned areas;
// this is kinematic draping, not a time-integrated cloth solver.
export function buildGarment(ctx){
 const {T,V,s,model,mesh,tube,profile,stroke,bone,rig,handles,mats,D,clamp,mix,sag}=ctx
 const {sin,cos,PI,exp,abs,sqrt}=Math, tau=2*PI, w=(s.fit-1)*.039, female=s.cut!==0,
 coat=s.garment==='Coat',puff=s.garment==='Down jacket',casual=casualProfile(s.garment),extra=casual?.ease??(coat?.036:puff?.055:0),
 k=(.2+.83*s.crease/100)*(1.24-.006*s.stiff), seed=s.seed||0, g=x=>exp(-x*x),
 ss=x=>{x=clamp(x,0,1);return x*x*(3-2*x)},points=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
 function patch(N,M,fn,mat,reverse=false,outline=false,clothNormals=false){
  let p=[],idx=[];for(let i=0;i<=N;i++)for(let j=0;j<=M;j++){p.push(...fn(i/N,j/M).toArray());let a=i*(M+1)+j,b=a+M+1;if(i<N&&j<M)idx.push(...(reverse?[a,a+1,b,a+1,b+1,b]:[a,b,a+1,a+1,b,b+1]))}
  let geo=new T.BufferGeometry;geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(idx)
  if(clothNormals){
   geo.computeVertexNormals();let normals=geo.attributes.normal
   // Low-frequency cloth normal map: the taut front panel in Reach carries a continuous
   // upward-facing sling between the shoulders, while the lower skirt hangs freely.
   for(let i=0;i<normals.count;i++){let x=p[i*3],y=p[i*3+1],z=p[i*3+2],t=(.89-y)/(coat?2.23:1.58),
    side=Math.min(1,abs(x)/.47),end=.510-.282*side**1.6+.022*(1-side**1.3),
    gain=mix(reach(0),reach(1),ss(.5+x/.72))*ss((z-.10)/.12)*ss((t-.075)/.10)*(1-.33*ss((t-end+.117)/.115))*(1-ss((t-end-.023)/.162))
    let n=V().fromBufferAttribute(normals,i);n.y+=gain*Math.max(0,.74-n.y);
    n.normalize();normals.setXYZ(i,n.x,n.y,n.z)}
  }
  return mesh(geo,mat,outline)
 }
 const fitTrial=s.garment==='Shirt'&&s.bodyShape!=null,showForm=fitTrial&&Boolean(s.showForm);
 const fitForm=fitTrial?getBodyForm(String(s.bodyShape).toLowerCase()):null;
 const anatomic=fitTrial&&(showForm||!s.sleeve);
 const shoulders=anatomic?shirtFrames(ctx).map((frame,side)=>shoulderRegion({T,V,form:fitForm,frame,side})):null;
 const track=!!ctx.trackDrive&&!showForm&&(!fitTrial||!s.sleeve);
 const tagged=(o,role,arm,extra={})=>{if(track&&o?.geometry)o.userData.poseDrive={role,arm,...extra};return o};
 if(fitTrial){
  if(anatomic)buildShoulderForm(ctx,fitForm,shoulders,showForm);else buildTorso(ctx,fitForm);
  // Cropped leg stubs belong to the selected form, not the shirt ease slider.
  if(!showForm){
   const seamY=-.59,bodyHalf=torsoPoint(fitForm,seamY,PI/2).x,frontZ=torsoPoint(fitForm,seamY,0).z,
    backZ=torsoPoint(fitForm,seamY,PI).z,centerZ=(frontZ+backZ)*.5,depth=(frontZ-backZ)*.49;
   for(let leg of [-1,1])tube(27,60,(t,a)=>{
    const sx=sin(a),cz=cos(a),inside=Math.max(0,-leg*sx), half=bodyHalf*.49,
     ox=half*.95,rad=half*(1-.035*t)+.009*sin(PI*t),
     x=leg*ox+rad*sx-leg*.032*inside**2*(1-t),
     scallop=(.098*inside**5+.025*sx**2-.013*cz)*t**4;
    return V(x,seamY-.453*t+scallop,centerZ+depth*(.83*cz+.17*Math.sign(cz)*ss(abs(cz)/.28)));
   },1);
  }
 }
 else {
 profile(casual?[[1.09,.124,.12],[.93,.124,.125],[.83,.139,.129],[.72,.219,.172],[.52,.273,.197],[.40,.245,.168]]:[[1.09,.124,.12],[.83,.127,.124],[.46,.26,.17]],1)
 // Hip block tucked under the hem; a rounded crotch separates the two leg stubs.
 if(!coat)for(let leg of [-1,1])tube(28,64,(t,a)=>{
  let sx=sin(a),cz=cos(a),inside=Math.max(0,-leg*sx),reachIn=ss((s.arms[+(leg>0)][1]-4)/68),
  half=.195+w*.31-.011*reachIn,ox=half-.011,rad=half+.028*(1-t)+.006*sin(t*PI)
  let x=leg*ox+rad*sx-leg*.050*inside**2*(1-t)
  let scallop=.093*inside**5+.020*sx**2-.015*cz
  let z=.182*(.82*cz+.18*Math.sign(cz)*ss(abs(cz)/.28))
  return V(x,-.53-.507*t+scallop*t**4,z)
 },1)
 }
 const spanShoulder=anatomic&&!showForm;
 let top=spanShoulder?(.89-rootTop)/1.551:.088,bot=spanShoulder?(.89-.373)/1.551:.288,open=fitTrial?clamp(s.open??2,0,7):0
 const uncutLow=(.89-rootLow)/1.551;
 // Preserve the superior armhole when dropping the axilla. Invert this
 // monotone map so the two sewn lattices meet at identical angles.
 const ringT=q=>spanShoulder?mix(top,uncutLow,q)+(bot-uncutLow)*Math.max(0,2*q-1)**2:mix(top,bot,q);
 const trim=t=>{let q=(t-top)/(bot-top);
  if(spanShoulder){const d=uncutLow-top,shift=4*(bot-uncutLow),half=top+.5*d;
   q=t<=half?(t-top)/d:.5+2*(t-half)/(d+sqrt(d*d+4*shift*(t-half)));
  }
  return q>0&&q<1?(spanShoulder?cutDepth:.54)*sqrt(4*q*(1-q)):0}
 // The sleeve head and bodice share this armhole instead of overlapping two capped primitives.
 const reach=i=>ss((s.arms[i][1]-4)/68), lift=i=>ss((s.arms[i][0]-20)/130)
 const moving=(fitTrial||casual)&&ctx.quality==='moving', followThrough=fitTrial?clamp(Number(ctx.followThrough)||0,-1,1):0;
 const tailored=fitTrial?createFitSurface({V,s,followThrough,moving,
  sampleForm:(y,a)=>torsoPoint(fitForm,y,a),depthAt:(y,x,isFront,section)=>torsoDepth(fitForm,y,x,isFront,section),reach,lift}):null;
 function body(t,a){
 let sx=sin(a),cz=cos(a),side=abs(sx),front=Math.max(0,cz),i=+(sx>0),pull=mix(reach(0),reach(1),ss(.5+sx/1.46)),up=lift(i)
 if(tailored){
  // Same panel coordinates feed armscye, placket, buttons, and hem binding.
  const p=tailored.sample(t,a),neckEase=ss((t-.026)/.18);
  const sideDrag=(.013+.010*pull)*g((t-.252-.056*front-.034*sin(a*2)+.024*up)/.057)*side**2;
  p.x+=neckEase*k*sideDrag*sx;
  p.z+=neckEase*k*(sideDrag+.007*cos(4*a+.62*sin(seed)+.9*t)*ss((t-.27)/.245)+.006*sin(seed*.73+a*3.8-t*3.9)*sin(PI*t))*cz;
  if(spanShoulder){
   // Put the *cloth* axillary bridge below the form's armpit, not
   // through the inside of the relaxed humerus. Limit the under-sleeve
   // body take-in to the side seam; the bust, buttonstand and waist stay put.
   const ax=ss((side-.70)/.26)*ss((t-.16)/.13)*(1-ss((t-.354)/.115));
   if(ax){const sideSkin=torsoPoint(fitForm,p.y,PI/2).halfWidth;
    const close=sideSkin+.015+.006*(s.fit-1);p.x=mix(p.x,close*sx,ax);}
  }
  return tailored.keepClear(p)
 }
 let flare=1-(1-clamp(t/.146,0,1))**1.65
 let waist=g((t-.65)/.26), hip=ss((t-.68)/.32)
 let armholeEase=.042*g((t-.19)/.079)*side**5;
 let width=.145+flare*(.344+w+extra+.014*(1-female)-.040*pull -(female?.069:.037)*waist*(casual?.taper??1)+.009*hip+armholeEase)
 let y=.89-1.576*t-(coat?.70*ss((t-.52)/.48):0)-(coat?.028:.012)*cz**2*t**6+.06*up*side**2*sin(PI*t)+.012*sin(3*a+.3)*t**8
 // Project the front over the bust before dropping almost vertically to the hem.
 let drapeLine=.313+.039*side+.009*sx+.047*g((side-(sx<0?.44:.49))/.28)-.027*g(side/.22),column=g((side-.46)/.33)
 drapeLine=mix(drapeLine,.27+.13*(1-side**1.6),pull);column=mix(column,.74,pull)
 let chest=(.100+.046*column)*ss((t-.037)/.185)*(1-ss((t-drapeLine)/(.115+.151*column)))*(female?1:.59)
 let hollow=-.034*g((t-.63)/.175)
 let depth=.135+flare*(.085+w*.52+extra+.024*t+(.73+.27*front)*hollow)
 let relief=chest*(1-.51*side**3)-(1-pull)*.018*g(sx/.18)*g((t-.34)/.12)+(1-pull)*.013*g(sx/.15)*g((t-.55)/.23)
 let dx=t-(.255+.051*(1-side)+.018*sin(a*2.1+seed*.3)-.07*up)
 let dart=(.036*g(dx/.032)-.018*g((dx-.038)/.033))*side**2
 let hang=(.015*cos(3.1*a+.34*sin(t*5+seed)+.17*i)+.013*cos(7*a+1.4*t+.4*sin(seed)))*ss((t-.28)/.25)
 // Raised arms carry the front into a low sling, with a broad U of upward-facing cloth.
 let canopy=.206*ss((t+.02)/(.52-.22*side**2))*(1-ss((t-.48)/.32))*pull
 let fan=(.040*g((t-.23-.17*(1-side))/.07)-.018*g((t-.29-.17*(1-side))/.047))*pull
 // Relax the outer layers over the bust. Chest and side baffles turn
 // upward into the armhole and shrink into the zipper and hem binding.
 let quilt=0
 const belt=s.belt!==false
 if(puff){
  const channel=5.8*(t-.102+.033*side**2*sin(PI*t)+.012*pull*front)
  quilt=(.024+.00028*s.loft)*(Math.sqrt(.045+sin(PI*channel)**2)-.21)*ss((t-.095)/.12)*(1-ss((t-.91)/.05))*(.34+.66*ss(side/.18))
  width+=.043*waist-.046*ss((t-.885)/.09)
  depth+=.04*waist-.033*ss((t-.9)/.076)
 }else if(coat){
  const skirt=ss((t-.58)/.42), gather=cos(11*a+.45*sin(5*t+seed))+.38*cos(16*a-.36*t)
  const pleat=(.013*skirt+.028*g((t-.543)/.047)+.024*g((t-.70)/.066))*gather*(.48+k)*ss(side/.28)*(1-g((t-.61)/.049))
  width+=.099*skirt-(belt?.084:.018)*g((t-.614)/.124)+pleat
  const pleatLine=side-.53-.63*(.59-t)
  // A belted coat is gathered above the belt and fans below it.
  const gatherLine=side-.52-(.605-t)*.9
  const tension=ss((t-.25)/.23)*(1-ss((t-.567)/.027))*ss(side/.21)
  if(belt)depth+=tension*(.034+.032*pull)*(.8*g(gatherLine/.078)-.32*g((gatherLine+.087)/.054)+.6*g((gatherLine+.23)/.07))
  depth+=k*.061*(g(pleatLine/.116)-.42*g((pleatLine-.123)/.072))*g((t-.515)/.105)*front
  if(belt){
   // The belt traps extra fabric. The crests spread as they leave its edges.
   const distance=abs(t-.61), anchor=side-(.44+.046*sx)-.94*distance
   const pleats=(.038*g(anchor/.078)-.023*g((anchor-.078)/.046)
     +.022*g((anchor+.21)/.052)-.014*g((anchor+.16)/.047))
   depth+=pleats*ss((distance-.018)/.042)*(1-ss((distance-.107)/.155))*ss(side/.18)*(.42+k)
  }
  depth+=.074*skirt-(belt?.05:.008)*g((t-.612)/.14)+pleat
 }
 if(casual){
  const shoulder=1-ss(t/.21), edge=1-ss(t/(s.garment==='Cardigan'?.326:.241));
  width+=casual.neckWidth*shoulder;
  depth+=casual.neckWidth*.58*shoulder;
  y+=casual.length*ss((t-.22)/.78)-casual.neckDrop*front**casual.neckPower*edge;
  if(casual.rib){const draw=g((t-.98)/.092);width-=.032*draw;depth-=.022*draw;}
  // Hang the knit body from the shoulders, with longer, lower-weight folds
  // spreading across the side of the torso rather than a crease pattern decal.
  const hangGain=casual.bodyFold;
  hang=hang*hangGain+(.013+.009*hangGain)*ss((t-.32)/.24)*(1-.45*front)*cos(5*a+.84*sin(2.3*t+side*.8)+.35*seed);
 }
 const calmShirt=s.garment==='Shirt'&&s.sleeve===0
 let z=(depth+quilt+flare*((.52*relief+.62*canopy)*front+k*(calmShirt?(.20*dart+.30*hang+.55*fan):(.68*dart+.65*hang+.66*fan))))*cz
 let tailoredX=sx*(1+.036*g((t-.195)/.105)*side**2)
 return V((width+quilt+k*dart*(calmShirt?.10:.32))*tailoredX,y,z)
 }
 // Split the front edges. Opened buttons allow a tapered glimpse of recessed dress form.
 const slit=clamp(.031+.095*open,0,.79)
 const throatSpread=(.035+.029*open+.022*reach(0))
 let opening=t=>puff?0:coat?(open===0?0: .030*ss((.220-t)/.185)):
  open===0?0:throatSpread*(.99-.16*ss(t/.13))*ss((slit-t)/(.078+.033*open))
 let hemDetail=2
 ctx.inspectFit?.({fitForm,body,tailored});
 if(!showForm){
 for(let sign of [-1,1]){
  // Put row edges exactly at armhole poles; front and back do not bridge the opening.
  for(let half of [0,1]){
   const nNeck=moving?5:8,nHead=moving?15:24,nTail=moving?29:50;
   const columns=moving?29:44,rows=nNeck+nHead+nTail;
   tagged(patch(rows,columns,(t,h)=>{
    let r=t*rows,q=r<nNeck?mix(0,top,r/nNeck):r<nNeck+nHead?mix(top,bot,(r-nNeck)/nHead):mix(bot,1,(r-nNeck-nHead)/nTail);
    if(spanShoulder){
     const n=moving?22:28,start=nNeck,end=start+n,run=end+(moving?9:7),rr=Math.round(r);
     if(rr>=start&&rr<run){
      const correct=rr<=end?ringT(.5-.5*cos(PI*(rr-start)/n)):mix(bot,mix(bot,1,(run-nNeck-nHead)/nTail),(rr-end)/(run-end));
      q=mix(q,correct,ss(half?1-h:h)**3);
     }
    }
    const e=PI/2-trim(q);return body(q,sign*(half?mix(PI-e,PI,h):mix(opening(q),e,h)));
   },0,sign<0,true,true),'hem')
  }
  tagged(stroke(points(moving?33:56,v=>body(1,sign*mix(opening(1),PI,v))),.0026,hemDetail),'hem')
  if(fitTrial&&!moving){
   // Turned and topstitched lower edge follows each cut through the flared tail.
   tagged(stroke(points(50,v=>{const a=sign*mix(opening(.992),PI,v);return body(.992,a).add(V(.0012*sin(a),0,.0012*cos(a)))}),.00145,hemDetail),'hem')
  }
 }
 if(open>0&&!puff&&!fitTrial){
  // A recessed mannequin throat with asymmetric folded fabric down the closure.
  // Restrict the dark lining to the cutout so the panel stays clean in Line art.
  const interior=(t,h)=>{
   let a=mix(-Math.max(.145,opening(t)+.025),Math.max(.145,opening(t)+.025),h),p=body(t,a)
   p.z-=.051+.022*sin(PI*h);return p
  }
  patch(31,18,(t,h)=>interior(t*slit,h),coat?0:1)
  if(!coat){
   const insideEnd=Math.min(slit,.105+.042*open+.034*reach(0)),split=t=>ss((t-.065)/Math.max(.035,insideEnd-.065))
   patch(40,18,(q,h)=>{let t=mix(.043,slit+.006,q);return interior(t,mix(1,split(t)*.13,h)).add(V(.001,0,.014))},5)
   patch(37,15,(q,h)=>{let t=mix(insideEnd*.70,slit+.015,q);return interior(t,mix(0,.13+.87*ss((t-insideEnd*.70)/.14),h)).add(V(0,0,.022))},0)
  }
 }
 // Actual narrow plackets follow the chest, rather than dark ink bars floating in front.
 function tape(sign,t,h){let pull=reach(+(sign>0)),free=open?ss((.073+open*.096-t)/.185):0
   let handed=sign===(female?1:-1)?1:-1
   let flap=(.013+.014*pull+.007*handed)*free,angle=opening(t)+h*(.096+.023*pull*free)
   let p=body(t,sign*angle);p.z+=.0075+.004*sin(h*PI)+flap*(1-h*h)
   p.x+=sign*.35*flap*(1-h)-.029*sin(t*12)*free*(1-pull)*(1-h);return p}
 if(fitTrial)for(let sign of [-1,1]){
  let rail=(t,h)=>tape(sign,t,h);tagged(patch(78,7,rail,0,sign<0,false,true),'hem')
  tagged(stroke(points(54,t=>rail(t,1)),.0029,hemDetail),'hem')
  tagged(stroke(points(48,t=>rail(t,0)),.0018,s.shade===2?4:2),'hem')
 }
 if(fitTrial)for(let i=0;i<7;i++){
  let t=.102+i*.13,sgn=female?1:-1,p=tape(sgn,t,.43);p.z+=.0035
  tagged(mesh(new T.SphereGeometry(coat?.017:.014,12,8).scale(1,1,.28).translate(...p.toArray()),s.shade===2?2:1,false),'hem')
  if(i<open){stroke(points(6,u=>tape(-sgn,t+(u-.5)*.019,.54).add(V(0,0,.004))),.0024,4)}
 }
 // Collar band slopes lower at the throat; two folded leaves roll around to the nape.
 if(fitTrial)for(let side of [-1,1])patch(6,35,(t,h)=>{
  let a=mix(open===0?.012:.09+.72*opening(t*.065),PI,h),f=Math.max(0,cos(a));
  return V(side*(.139+.020*t)*sin(a),.942-.068*t-.065*f**3,(.13+.035*t)*cos(a))
 },3,side<0)
 if(fitTrial)for(let sign of [-1,1]){
  const spread=opening(.055),turn=(sign===1?.010:-.005)*(open>0),up=reach(+(sign>0))
  // A collar is a folded layer on the shirt, not two solids hanging off the neck.
  // Trace the free edge on shirt pattern coordinates: front point, side roll, nape.
  const guide=[
   [.024,.10+spread], [.140+.006*up,.275+.075*spread], [.075,.86],
   [.055,1.45], [.059,2.02], [.057,2.60], [.057,PI]
  ];
  const anchors=guide.map(([t,a],i)=>{
   const q=body(t,sign*a),lift=i===1?.006:.008;
   return q.add(V(sign*.003*sin(a),lift+.16*turn,.010*cos(a)))
  });
  const leaf=(u,v)=>{
   const start=.12+.89*spread,aa=mix(start,PI,u),inner=V(sign*.147*sin(aa),.943-.045*Math.max(0,cos(aa))**3,.134*cos(aa));
   const j=Math.min(5,Math.floor(u*6)),target=anchors[j].clone().lerp(anchors[j+1],u*6-j);
   // Preserve the front point at knot 1, ease the outer shoulder contour.
   if(j>0){
    const h=u*6-j,h2=h*h,h3=h2*h,c=anchors[j],d=anchors[j+1];
    const m0=j===1?d.clone().sub(c):d.clone().sub(anchors[j-1]).multiplyScalar(.50);
    const m1=anchors[Math.min(j+2,6)].clone().sub(c).multiplyScalar(.50);
    target.copy(c).multiplyScalar(2*h3-3*h2+1).addScaledVector(m0,h3-2*h2+h)
      .addScaledVector(d,-2*h3+3*h2).addScaledVector(m1,h3-h2);
   }
   const p=inner.lerp(target,v),roll=sin(PI*v);
   p.y+=(.015+.030*g((u-.13)/.22))*roll;
   p.z+=(.010+.013*g((u-.15)/.23))*roll*cos(aa);
   return p
  }
  patch(48,8,leaf,3,sign>0)
  // Approx. turned-fabric thickness: no broad dark vertical fascia under the tips.
  patch(48,5,(u,v)=>leaf(u,v).add(V(0,-.0035*v,0)),5,sign<0)
  patch(48,2,(u,v)=>leaf(u,1).add(V(0,-.0035*v,0)),3,sign<0)
  stroke(points(48,u=>leaf(u,1)),.0018,s.shade===2?4:hemDetail)
  if(s.shade===0)stroke(points(48,u=>leaf(u,.90).add(V(0,.0009,.0006))),.0009,hemDetail)
  stroke(points(10,v=>leaf(0,v)),.002,hemDetail)
 }
 }
 if(puff){
  downTrims(ctx,body)
  // Taper each seam into the zip tape and follow the armhole cutout.
  for(const sign of [-1,1])for(const half of [0,1])for(let band=1;band<=4;band++){
   const at=a=>.102+band/5.8-.033*sin(a)**2*sin(PI*(.102+band/5.8))-.012*reach(+(sign>0))*Math.max(0,cos(a))
   stroke(points(52,t=>{
    const a=sign*(half?mix(PI,PI/2+(band===1?.45:0),t):mix(.043,PI/2-(band===1?.45:0),t))
    return body(at(a),a).add(V(.002*sin(a),0,.002*cos(a)))
   }),.0022,2)
  }
 }
 if(coat)buildCoatTrims(ctx,body,patch);
 if(casual)addCasualTrims(ctx,body,patch,casual);
 s.arms.forEach((_,i)=>{
 let sign=i?1:-1,A=fitTrial?V(sign*fitForm.shoulderX,fitForm.shoulderY,fitForm.shoulderZ):V(sign*(.465+w*.8+extra*.6),.613,0);
 const {B,C,u,v,x,z,b,rot,roll}=armFrame(ctx,i,A),short=Boolean(casual?.sleeve)||s.garment==='Shirt'&&!!s.sleeve;
 const field=foldField({u,v,x,z,b},i,casual?{...s,sleeve:+short}:s),patterns=new Map()
 const knit=casual?.knit, wristRadius=(casual?.wrist??(coat?.19:puff?.122:.092))+w*.36
 const twistAxis=(base,t)=>base.applyAxisAngle(v,roll*t)
 if(showForm&&anatomic){
  // The upper form, shoulder and complete arm are already one shared skin.
 }else if(showForm){
  let axis=twistAxis(x.clone().applyQuaternion(rot),1),perp=v.clone().cross(axis);
  mesh(new T.SphereGeometry(.100,24,16).translate(...A.toArray()),1,false);
  tube(14,36,(t,a)=>{let radius=mix(.102,.083,t);return A.clone().lerp(B,t).addScaledVector(x,radius*sin(a)).addScaledVector(z,.91*radius*cos(a))},1,false);
  mesh(new T.SphereGeometry(.083,22,16).translate(...B.toArray()),1,false);
  tube(24,36,(t,a)=>{let radius=mix(.085,.068,t)*(1-.90*ss((t-.94)/.06));return B.clone().lerp(C,t).addScaledVector(axis,radius*sin(a)).addScaledVector(perp,.86*radius*cos(a))},1);
 }else if(short){
  bone(A,B,.082);mesh(new T.SphereGeometry(.082,24,16).translate(...B.toArray()),1,false)
  const ax=x.clone().applyQuaternion(rot),az=v.clone().cross(ax);
  tube(18,32,(t,a)=>{let r=(.091-.021*t+.007*sin(t*PI))*(1-.20*ss((t-.89)/.11)),y=t*t*(3-2*t);
    return B.clone().lerp(C,t).addScaledVector(twistAxis(ax.clone(),y),r*sin(a)).addScaledVector(twistAxis(az.clone(),y),.79*r*cos(a))},1);
 }

 if(!showForm){
 let reachAmt=reach(i),sidePhase=(i?.55:-.49)+.35*sin(seed)
 const sockets=moving||spanShoulder?new Map():null;
 function socket(a){
  const found=sockets?.get(a);if(found)return found.clone();
  const hi=sign*sin(a),t=ringT((1-hi)*.5),back=cos(a)<0,aa=PI/2+(back?1:-1)*trim(t),p=body(t,sign*aa);
  sockets?.set(a,p.clone());return p;
 }
 function freeSleeve(t,a){
  let l=t*1.284,q=new T.Quaternion().slerp(rot,ss((l-.48)/.39)), radial=x.clone().multiplyScalar(sin(a)).addScaledVector(z,cos(a)).applyQuaternion(q);twistAxis(radial,ss((l-.66)/.45))
  let p=A.clone().addScaledVector(u,Math.min(l,.68)).addScaledVector(v,Math.max(0,l-.68))
  // Round the elbow centerline: a kink creates a sharp backwards spike on inner folds.
  let round=.19,delta=l-.68
  if(abs(delta)<round)p.addScaledVector(v.clone().sub(u),(round-abs(delta))**2/(4*round))
  p.y-=sag*.35*sin(PI*t)*(.3+abs(u.x))
  if(followThrough){const free=sin(PI*clamp((t-.14)/.715,0,1))**2;
    p.y+=followThrough*.014*free*(.8+.2*sign);p.z+=followThrough*.011*free*cos(a*.5+sidePhase);}
  let tangent=v.clone().addScaledVector(u,-v.dot(u));let compression=tangent.lengthSq()>.0001?clamp(.5+.5*radial.dot(tangent.normalize()),0,1):.5
  let theta=a*sign+.25*sidePhase, ridge=(center,skew,width,ang=0)=>g((t-center-skew*sin(theta+ang)-.019*cos(2*theta+sidePhase))/width)
  let profile=patterns.get(a)
  if(!profile){profile=field.column(a);patterns.set(a,profile)}
  const folds=profile(t)
  let cuffEase=(.019+.013*compression)*(ridge(.822,.091,.079,.88)-.60*ridge(.878,.072,.035,.98))
  let diagonal=(.014+.028*compression)*(ridge(.357,.119,.055,-.72)-.72*ridge(.406,.107,.035,-.76))*(.28+.7*Math.min(1,b))
  let pinch=(.012+.018*Math.min(1,b))*cos(theta*3+.7*sin(6*t)+sidePhase)*g((t-.61)/.30)
  let lowerPanel=(.028*Math.min(1,b)+.022*reachAmt)*(ridge(.667,.119,.077,.38)-.70*ridge(.740,.111,.041,.47))
  let rad=.156+extra*.7+w*.42-(coat?.042:.046)*t+.007*sin(PI*t)+k*(s.garment==='Shirt'&&s.sleeve===0?.12:1)*(coat?.66:puff?.39:1)*(cuffEase+.26*diagonal+.48*pinch+.18*lowerPanel+.006*cos(3*theta+.8+4*t)*sin(PI*t))+(puff?(.018+.00025*s.loft)*(sqrt(.04+sin(PI*(t*5.65+.09*sin(theta)+.07))**2)-.2)*ss(t/.16)*(1-ss((t-.815)/.064)):0)
  // A shirt gathers into the cuff. An unbound coat sleeve flares and
  // sags on its lower edge when the forearm rotates away from vertical.
  const hang=Math.sqrt(Math.max(0,1-v.y*v.y))
  const flare=ss((t-.47)/.41)
  if(coat){
   rad+=flare*(.044+hang*(.02-.052*radial.y))
   p.y-=.037*hang*flare
  }else if(!puff&&!short){
   rad-=.008*ss(t/.32)+.014*ss((t-.58)/.25)
   rad+=.012*reachAmt*g((t-.33)/.31)
   // Underarm seam tension pulls along the sleeve head, then releases
   // at the outer shoulder. Bias the cuff gathers toward the inner wrist.
   const sidePull=ss((.75-sign*sin(a))/.92)
   rad+=k*sidePull*(.035*ridge(.230,.104,.052,.02)-.019*ridge(.289,.104,.036,.02))
   rad+=k*(s.garment==='Shirt'&&s.sleeve===0?.004:.022)*g((t-.795)/.134)*cos(3*theta+4.8*t+.88*sign)
   rad+=.011*g((t-.849)/.043)
  }
  if(knit){
   // Heavier knits carry fullness down to a fixed wrist band; a cardigan hangs closer to the arm.
   const lower=ss((t-.33)/.29), gather=ss((t-.700)/.179);
   const rhythm=ridge(.765,.033,.062,1.1)-.46*ridge(.806,.026,.03,1.0)
      +.44*(ridge(.831,-.021,.046,-.72)-.50*ridge(.854,-.022,.024,-.68));
   const radialFold=folds*(1-(1-knit.creaseGain)*ss((t-.15)/.38));
   const eased=rad*(1-(1-knit.sleeveEase)*lower*.25)+radialFold
      +knit.fill*g((t-.665)/.206)*lower+k*knit.gather*rhythm*(.5+.5*compression);
   const lowerRadius=mix(eased,wristRadius+.008,gather*.76);
   p.addScaledVector(radial,lowerRadius);
  }else p.addScaledVector(radial,rad+folds);
  return p;
 }
 const draped=spanShoulder?shoulders[i].clothSampler(socket,freeSleeve,.026+.009*(s.fit-1)):null;
 function sleeve(t,a){
  if(draped&&t===0)return socket(a);
  let p=draped?draped(t,a):freeSleeve(t,a);
  if(!draped&&t<.202){let st=socket(a).addScaledVector(u,t*1.284*.93);p.lerp(st,1-ss(t/.202))}
  if(tailored&&!draped){const cap=ss(t/.07)*(1-ss((t-.122)/.145));
    p.x+=sign*.012*cap*Math.max(0,sign*sin(a))**2;
  }
  if(tailored&&t<.28){
   // At an oblique view the outside of a set-in sleeve needs lateral
   // clearance too: pushing only along Z can leave a hole on the visible cap.
   const x0=abs(p.x),section=torsoSection(fitForm,p.y),extent=section.halfWidth;
   const face=(front,x)=>torsoDepth(fitForm,p.y,x,front,section);
   const inside=x=>{const f=face(true,x),b=face(false,x);return f!==null&&b!==null&&p.z<f+.015&&p.z>b-.015;};
   if(t>.003&&x0<extent+.006&&inside(x0)){
    let lo=x0,hi=extent+.012;
    for(let j=0;j<9;j++){const mid=(lo+hi)*.5;if(inside(mid))lo=mid;else hi=mid;}
    const slope=ss(t/.038);
    if(abs(p.z)<.16)p.x+=Math.sign(p.x||sign)*(hi-x0+.010)*slope;
   }
   tailored.keepClear(p,section);
  }
  return p
 }
 let end=short?(casual?.sleeve??.400):.879
 const rows=moving?48:76,columns=moving?(spanShoulder?44:42):56;tagged(tube(rows,columns,(t,a)=>sleeve(t*end,a),0,false),'sleeve',i,{rows:rows+1,columns,end,material:{garment:s.garment,stiff:s.stiff,crease:s.crease,fit:s.fit,seed,...(casual?{sleeve:+short}:{})}})
 if(draped){
  // The sewn armhole crosses a sculpted volume. It does not *make* the
  // shoulder by outlining the mathematical joint between the two meshes.
  stroke(points(moving?48:80,v=>{const a=v*tau,h=sign*sin(a);
   return sleeve(capEnd*(.13+.24*(.5+.5*h)+.025*cos(a)),a)}),.0022,hemDetail);
 }else stroke(points(moving?48:80,t=>socket(t*tau)),.0022,hemDetail)
 // Tapering traces sit on the compressed flanks of the actual folds.
 // In Line art they describe the direction of shorter folds without an all-over outline grid.
 if(s.shade===2 && s.line>0 && !puff){
  // Permanent strips. Each inactive strip collapses onto its own centerline.
  // Never pair a reach mark with an elbow mark.
  const drawCrease=(slot,center,skew,phase,lo,hi,width,kind=0)=>{
   const strength=kind?field.bend:field.load,weight=width*(coat?.89:1)
   tagged(patch(26,2,(u0,h0)=>{
    const th=mix(lo,hi,u0),a=(th+(kind?field.yaw:0))*sign
    const offset=kind?(center<.5?.026:-.031)*field.bend:0
    const t=clamp(center+offset+skew*sin(th+phase)+(h0-.5)*weight*strength*sin(PI*u0)*(.75+s.line*.018),.021,end-.002)
    return sleeve(t,a).addScaledVector(sleeve(t,a).sub(sleeve(t,a+PI)).normalize(),.0025)
   },4,sign<0),'trace',i,{slot,t:center,path:[center,skew,phase,lo,hi,weight,kind]})
  }
  const threshold=s.lineThreshold??0
  drawCrease('cap',.199,.094,.79,-1.68,.58,.005)
  if(threshold<55)drawCrease('cap-fine',.244,.078,.78,-1.35,.12,.0032)
  drawCrease('upper',.319,-.077,-.42,-1.2,.68,.0046)
  if(!short){
   drawCrease('upper-inner',.353,.074,-.61,-1.64,.18,.0040)
   if(threshold<73)drawCrease('forearm',.59,-.082,.2,-1.34,.61,.0042)
   drawCrease('bend-upper',.49,.083,.05,-1.39,.81,.0048,1)
   drawCrease('bend-lower',.575,-.073,.05,-.81,1.17,.0046,1)
  }
 }
 let rad=short?(casual?.wrist??.139)+w*.42+extra*(casual ? .24 : .6):wristRadius
 function cuff(t,a){
 let d=short?u:v,axis=short?x:twistAxis(x.clone().applyQuaternion(rot),1)
 if(coat){
  const hang=sqrt(Math.max(0,1-d.y*d.y))
  const edge=axis.clone().multiplyScalar(sin(a)).addScaledVector(d.clone().cross(axis),cos(a))
  const q=C.clone().addScaledVector(d,(t-1)*.155).addScaledVector(edge,rad+.004*t+hang*(.018-.058*edge.y))
  q.y-=.055*hang;return q
 }
 const offset=short?(casual?1.284*casual.sleeve+casual.cuff*(.18+t):.515+t*.045):(t-1)*(casual?.cuff??.121);
 const rib=knit ? knit.rib*(.5+.5*cos(18*a))**2-.003*ss(t) : 0, sink=casual&&short ? .006*t : 0;
 const radius=rad+rib-sink;
 return (short?A:C).clone().addScaledVector(d,offset).addScaledVector(axis,radius*sin(a)).addScaledVector(d.clone().cross(axis),radius*(short?1:.89)*cos(a))
 }
 // Ease gathered sleeve fabric into the narrower cuff opening.
 tagged(tube(moving?4:6,columns,(t,a)=>sleeve(end,a).lerp(cuff(0,a),t),0,false),'join',i)
 tagged(tube(4,48,cuff,puff?5:coat?0:3,!coat&&s.stockPattern!=='female-native'),'cuff',i)
 if(coat)tube(5,48,(t,a)=>cuff(1-t,a).lerp(C,.023).addScaledVector(v,-.01*t),5,false)
 for(let t of coat?[.97]:[.04,.96])tagged(stroke(points(48,u=>cuff(t,u*tau)),.0022,hemDetail),'cuff',i)
 if(!short&&!puff&&!coat&&!casual){
  let seamAngle=sign*1.1;
  tagged(stroke(points(10,t=>cuff(t,seamAngle)),.002,hemDetail),'cuff',i);
  let p=cuff(.48,seamAngle-.15*sign);tagged(mesh(new T.SphereGeometry(.008,10,6).translate(...p.toArray()),2,false),'cuff',i)
 }
 if(!short&&!coat){
  // Slightly rounded cut end of the dress form catches an upper and a lower plane in Reach.
  let ax=twistAxis(x.clone().applyQuaternion(rot),1),az=v.clone().cross(ax)
  tagged(tube(10,40,(t,a)=>{let depth=Math.max(0,(t-.18)/.82),radius=.085*sqrt(Math.max(.0009,1-depth*depth))
   return C.clone().addScaledVector(v,-.037+.036*t).addScaledVector(ax,radius*sin(a)).addScaledVector(az,.88*radius*cos(a))},1),'cuff',i)
 }
 }
 if(s.joints){
 ;[A,B,C].forEach((p,n)=>{let o=new T.Mesh(new T.SphereGeometry(.022),new T.MeshBasicMaterial({color:n===0&&i===s.side?0xf69841:0x3189ca,depthTest:false}));o.position.copy(p);o.renderOrder=5;rig.add(o);handles.push({o,i,n})})
 let line=(pts,color)=>{let o=new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color,depthTest:false,transparent:true,opacity:.76}));o.renderOrder=4;rig.add(o)}
 line([A,B,C],0x3189ca)
 if(i===s.side)for(let [axis,col] of [[x,0x328add],[z,0xe45554]])line(Array.from({length:41},(_,n)=>A.clone().addScaledVector(u,.68*cos((n-20)*.028)).addScaledVector(axis,.68*sin((n-20)*.028))),col)
 }
 })
}
