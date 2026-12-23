// Original, procedural tailoring details; dimensions are in Drapery scene units.
// The shared sleeve/pose model remains the source of every shoulder and cuff frame.
const profiles=Object.freeze({
 'T-shirt':Object.freeze({ease:.024,taper:.62,length:.09,neckWidth:.019,neckDrop:.075,neckPower:3,sleeve:.28,cuff:.031,wrist:.136,bodyFold:.8}),
 Sweater:Object.freeze({ease:.047,taper:.61,length:.065,neckWidth:.012,neckDrop:.061,neckPower:3,cuff:.096,wrist:.094,bodyFold:1.11,rib:true,knit:Object.freeze({fill:.012,creaseGain:.64,sleeveEase:.89,gather:.024,rib:.0033})}),
 Hoodie:Object.freeze({ease:.079,taper:.29,length:.045,neckWidth:.028,neckDrop:.097,neckPower:3,cuff:.111,wrist:.097,bodyFold:1.23,rib:true,knit:Object.freeze({fill:.034,creaseGain:.59,sleeveEase:.98,gather:.044,rib:.0042})}),
 Cardigan:Object.freeze({ease:.043,taper:.64,length:-.122,neckWidth:.039,neckDrop:.254,neckPower:11,cuff:.085,wrist:.098,bodyFold:.90,rib:true,knit:Object.freeze({fill:-.021,creaseGain:.32,sleeveEase:.73,gather:.006,rib:.0017})}),
});
export function casualProfile(name){return Object.hasOwn(profiles,name)?profiles[name]:null}

export function addCasualTrims({T,V,s,tube,stroke,mesh},body,patch,profile){
 const {PI,sin,cos,abs,max}=Math,tau=2*PI
 const range=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
 const offset=(t,a,d=0)=>body(t,a).add(V(d*sin(a),0,d*cos(a)))
 const seam=(n,fn,thickness=.00165,mat=7)=>stroke(range(n,fn),thickness,mat)

 // Bound neckline follows the actual shoulder and V-neck panels. A folded
 // facing bridges into the mannequin, so orbiting never exposes a raw tube.
 tube(9,96,(t,a)=>offset(.034*t,a,.004+.003*sin(PI*t)),3,false)
 tube(6,96,(t,a)=>{
  const rim=offset(0,a,.004), r=.115-.005*t;
  return rim.lerp(V(r*sin(a),rim.y+.01-.022*t,r*.94*cos(a)),t).add(V(0,.014*sin(PI*t),0))
 },5,false)
 seam(76,u=>offset(.031,u*tau,.006),.00165,2)

 // Hem finish is lightly raised rather than a drawn horizontal stripe.
 const depth=profile.rib ? .061 : .023;
 tube(8,96,(t,a)=>offset(1-depth+depth*t,a,.004+.003*sin(t*PI)+(profile.rib ? .0022*(.5+.5*cos(38*a))**2 : 0)),3,false);
 seam(76,u=>offset(1-depth,u*tau,.008),.0016,2);
 if(s.garment==='T-shirt'){
  for(let sign of [-1,1])seam(38,u=>offset(.34+.644*u,sign*(1.52+.018*sin(u*PI)),.0019),.001,7);
  return
 }
 if(s.garment==='Sweater'){
  // Fine V insert below the crew binding: a separate knit texture landmark.
  for(let sign of [-1,1])seam(18,u=>offset(.036+.073*u,sign*(.145-.142*u),.0033),.00165,2);
  return
 }
 if(s.garment==='Cardigan'){
  // The V rim continues into two bands, with the button band overlapping.
  patch(70,7,(u,v)=>offset(.035+.958*u,-.101+.180*v,.0065+.003*sin(PI*v)),3,false,false)
  for(let a of [-.095,.073])seam(51,u=>offset(.038+.951*u,a,.0093),.0019,2)
  for(let i=0;i<6;i++){
   const p=offset(.175+i*.146,.003,.015);
   mesh(new T.SphereGeometry(.0155,14,8).scale(1,1,.38).translate(...p.toArray()),2,false)
   for(let x of [-.003,.003])mesh(new T.SphereGeometry(.00155,6,4).translate(p.x+x,p.y,p.z+.0054),4,false)
  }
  for(let side of [-1,1]){
   const pocket=(u,v)=>offset(.706+.165*v+.012*u,side*(.423+.283*u),.005+.005*sin(PI*u));
   patch(22,24,(v,u)=>pocket(u,v),0,side<0,false)
   seam(18,u=>pocket(u,0),.002,2)
  }
  return
 }

 // Down hood behind the headless form. The long stretch down the back,
 // with a raised folded lip and a center seam, reads clearly in three-quarter
 // and back views. The two sides share one smooth shell.
 function hood(u,v,d=0){
  const a=(u-.5)*3.35,b=max(0,cos(a)),wave=sin(v*PI),way=sin(a),tip=abs(way);
  const start=offset(.025,PI-a,.013);
  const end=V(.279*way,.688-.295*b**1.35-.027*tip,-.104-.318*b);
  const p=start.lerp(end,v);
  p.x+=.049*wave*way;
  p.y+=wave*(.060+.033*tip)+.017*sin(3*a)*wave+d*.42;
  p.z-=.069*wave*b+d;
  return p
 }
 patch(31,22,hood,0,false,true)
 patch(31,21,(u,v)=>hood(u,v,-.015),5,true,false)
 patch(31,3,(u,v)=>hood(u,1,-.015*v),3,false,false)
 seam(53,u=>hood(u,1,.003),.003,2)
 seam(23,v=>hood(.5,v,.0035),.00145,7)

 // The two cheeks continue the hood, not the collar binding. Each starts
 // on the exact side edge of the rear shell and ends at the center front.
 function cheek(side,u,v,inside=0){
  const edge=side<0?0:1, h=1-u, turn=max(0,1-u/.32);
  const a=side*(h*(PI-1.675)+.99*v*v*turn*turn*(3-2*turn));
  const free=.027+.023*h*h+.035*u**5, sewn=.003+.006*h;
  const t=sewn+(free-sewn)*v, round=sin(PI*v), swell=sin(PI*u);
  const p=offset(t,a,.009+.014*round+.004*swell);
  p.y+=.008+(.014+.028*swell)*round+.019*h*(1-v);
  p.x+=side*.013*swell*round;p.z+=.005*u*round;
  p.y-=inside*.004;p.z-=inside*.003*cos(a);p.x-=inside*.003*sin(a);
  const w=Math.min(1,u/.18);
  return hood(edge,v,-.015*inside).lerp(p,w*w*(3-2*w))
 }
 for(let side of [-1,1]){
  const face=(u,v)=>cheek(side,u,v);
  patch(32,22,face,0,side<0,true)
  patch(32,21,(u,v)=>cheek(side,u,v,1),5,side>0,false)
  patch(32,3,(u,v)=>cheek(side,u,1,v),3,side>0,false)
  patch(32,3,(u,v)=>cheek(side,u,0,v),3,side<0,false)
  seam(48,u=>face(u,1),.0021,2)
 }

 // Rounded kangaroo pocket with true slanted openings and bound edge.
 const pocket=(u,v)=>{
  const t=.655+.228*v+.075*abs(u*2-1)*(1-v);
  const a=(u*2-1)*(.42+.14*v);
  return offset(t,a,.011+.023*sin(PI*u)*sin(PI*v))
 };
 patch(30,30,(v,u)=>pocket(u,v),0,false,true)
 for(let u of [0,1])seam(34,v=>pocket(u,v),.005,3)
 for(let v of [0,1])seam(34,u=>pocket(u,v),.0019,7)
 for(let side of [-1,1]){
  // Each eyelet sits in its own turned channel. Hang the tie at almost
  // constant world X: a fixed pattern angle would fan it out over the chest.
  const exit=.82, rim=.89;
  const base=cheek(side,exit,rim), lip=cheek(side,exit,1);
  const along=cheek(side,exit+.001,rim).sub(cheek(side,exit-.001,rim));
  const across=cheek(side,exit,rim+.001).sub(cheek(side,exit,rim-.001));
  const normal=along.cross(across).normalize().multiplyScalar(side);
  const ring=new T.TorusGeometry(.0069,.0019,7,16);
  ring.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,0,1),normal));
  mesh(ring.translate(...base.clone().addScaledVector(normal,.0015).toArray()),2,false)
  const drop=q=>{
   const t=.050+.278*q, x=abs(lip.x)-.013*q+.004*sin(PI*2*q), d=.014+.007*sin(PI*q);
   let lo=0,hi=.75;
   for(let j=0;j<11;j++){const a=.5*(lo+hi);if(abs(offset(t,side*a,d).x)<x)lo=a;else hi=a}
   return offset(t,side*.5*(lo+hi),d)
  };
  const join=lip.clone().sub(drop(0));
  const line=u=>{
   if(u<.07)return cheek(side,exit,rim+(1-rim)*u/.07).addScaledVector(normal,.002);
   const q=(u-.07)/.93;
   return drop(q).addScaledVector(join,(1-q)**6).addScaledVector(normal,.002*(1-q))
  };
  seam(36,line,.0048,3)
  const end=line(1);
  mesh(new T.CapsuleGeometry(.0057,.018,3,7).translate(end.x,end.y-.012,end.z),5,false)
 }
}
