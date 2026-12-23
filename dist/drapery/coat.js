// Separate tailored pieces share the posed coat shell's pattern-space surface.
export function buildCoatTrims({T,V,s,mesh,tube,stroke},body,patch){
 const {PI,sin,cos,abs,floor,exp}=Math, tau=2*PI, sg=s.cut===0?-1:1
 const curve=(count,fn)=>Array.from({length:count+1},(_,i)=>fn(i/count))
 const snap=(t,a,off=0)=>body(t,a).add(V(sin(a)*off,0,cos(a)*off))
 function panel(nt,na,fn,material,edge=false,flip=false){
  const pos=[],idx=[];for(let i=0;i<=nt;i++)for(let j=0;j<=na;j++){const p=fn(i/nt,j/na);pos.push(p.x,p.y,p.z);if(i<nt&&j<na){let a=i*(na+1)+j,b=a+na+1;idx.push(...(flip?[a,a+1,b,a+1,b+1,b]:[a,b,a+1,a+1,b,b+1]))}}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);mesh(g,material,edge)
 }
 // The broad point collar is folded out from a continuous neck stand, then topstitched.
 tube(5,56,(v,a)=>V((.135+.018*v)*sin(a),.946-.070*v-.059*Math.max(0,cos(a))**3,(.128+.043*v)*cos(a)),3,false)
 const edge=[[.022,.875,.174],[.105,.800,.214],[.169,.737,.267],[.316,.811,.141],[.240,.886,-.058],[.157,.879,-.155],[.006,.875,-.190]]
 for(let sign of [-1,1]){
  function roll(u,v){let a=.108+u*(PI-.108),inward=V(.145*sin(a),.939-.057*Math.max(0,cos(a))**2,.130*cos(a)),j=Math.min(5,floor(u*6)),out=V(...edge[j]).lerp(V(...edge[j+1]),u*6-j);let q=inward.lerp(out,v);q.y+=.020*sin(v*PI);q.z+=.010*sin(v*PI)*Math.max(.0,cos(a));q.x*=sign;
   // Find the matching upper-shell depth; the forward-reach bust can protrude by
   // several centimetres. Roll the collar on top of it rather than intersect it.
   if(q.z>0&&v>.015){let t=Math.min(.34,Math.max(0,(.89-q.y)/1.576)),side=0;
    for(let it=0;it<3;it++){side=Math.asin(Math.min(.999,abs(q.x)/Math.max(.001,abs(body(t,sign*PI/2).x))));t=Math.max(0,Math.min(.34,t+(body(t,sign*side).y-q.y)/1.576))}
    const top=body(t,sign*side).z;let w=Math.min(1,v*6);q.z+=Math.max(0,top+.012-q.z)*w
   }return q}
  panel(40,9,roll,3,true,sign>0)
  panel(40,3,(u,v)=>roll(u,v).add(V(0,-.003,-.004*cos(u*PI))),5,false,sign<0)
  stroke(curve(60,u=>roll(u,1)),.0032,2)
  if(s.shade===0)stroke(curve(56,u=>roll(u,.94).add(V(0,.0014,0))),.00105,7)
 }
 // A single overlapping fly, deliberately wider than the shirt placket.
 const fly=(t,u)=>snap(t,sg*(-.135+(.36+.026*cos(t*PI))*u),.005+.005*sin(PI*u))
 patch(66,8,fly,0,sg<0,false,true)
 stroke(curve(60,t=>fly(t,1)),.0024,2)
 for(let t of [.065,.216,.390,.508,.735,.886]){
  let p=fly(t,.49);p.z+=.006
  mesh(new T.SphereGeometry(.0165,14,9).scale(1,1,.36).translate(...p.toArray()),2,false)
  for(let d of [-.0035,.0035])mesh(new T.SphereGeometry(.0019,6,4).scale(1,1,.45).translate(p.x+d,p.y,p.z+.0054),4,false)
 }
 for(const sign of [-1,1]){
  const pocket=(u,v)=>snap(.704+v*.143,sign*(.908-.281*v+.089*u),.009+.004*sin(PI*u))
  panel(6,20,pocket,0,false,sign>0)
  stroke(curve(26,v=>pocket(0,v)),.004,5)
  stroke(curve(26,v=>pocket(1,v)),.0018,2)
 }
 if(s.belt===false)return
 // Belt sits just above the shell all the way round, so its side profile survives orbit.
 const center=.61,half=.018;
 function belt(v,a,offset=0){const t=center+(v*2-1)*half;let q=snap(t,a,.023+offset+.0024*sin(v*PI));
  // Lift slightly at the side seams, dropping into the buckle at the front.
  q.y+=.015*sin(a)**2-.010*cos(a);return q}
 tube(5,104,(v,a)=>belt(v,a),5,false)
 for(let v of [0,1])stroke(curve(90,u=>belt(v,u*tau)),.0031,2)
 for(let a of [.47,-1.40,1.36,2.63,-2.58]){
  const keep=(u,v)=>belt(-.082+1.164*v,a+(u-.5)*.073,.009+.003*sin(v*PI))
  panel(5,5,keep,2,false);stroke(curve(8,v=>keep(0,v)),.0022,5);stroke(curve(8,v=>keep(1,v)),.0022,5)
 }
 // Cast-metal rounded rectangular frame, open centre and working-looking buckle tongue.
 const pin=belt(.5,0,.029);pin.z+=.005
 const xHalf=.080,yHalf=.060,r=.015,round=[];
 const rect=(x,y,z)=>pin.clone().add(V(x,y,z-.022*abs(x/xHalf)**2))
 for(let [cx,cy,start] of [[xHalf-r,yHalf-r,0],[-xHalf+r,yHalf-r,90],[-xHalf+r,-yHalf+r,180],[xHalf-r,-yHalf+r,270]]){
  for(let i=0;i<=6;i++){let a=(start+i*15)*PI/180;round.push(rect(cx+r*cos(a),cy+r*sin(a),.013))}
 }
 round.push(round[0].clone());stroke(round,.009,4);stroke(round.map(p=>p.clone().add(V(0,.001,.010))),.0031,8)
 stroke(curve(10,u=>rect(sg*(.070-.083*u),.002-.006*u,.010+.007*sin(PI*u))),.0072,4)
 for(let a of [-.39,-.56,-.74]){let p=belt(.51,a*sg,.004);mesh(new T.SphereGeometry(.0051,8,5).scale(1,.74,.32).translate(...p.toArray()),4,false)}
 // Crease marks fan away from the belt, with tapered ends on the shell.
 if(s.shade===2&&s.line>0&&s.lineThreshold<65){
  for(const sign of [-1,1])for(const [from,to,base,drift] of [
    [.585,.40,.42,.26],[.571,.473,.54,.21],[.586,.51,.32,.075],
    [.632,.796,.45,.24],[.648,.754,.54,.20],[.641,.709,.35,.10],
    [.335,.216,.91,.15],[.385,.273,.86,.15]]){
    panel(24,2,(u,v)=>{
      const a=base+drift*u+.018*sin(PI*u)+(v-.5)*.012*sin(PI*u)*s.line/42
      return snap(from+(to-from)*u,sign*a,.004)
    },4,false,sign<0)
  }
 }
 // Fine skirt seam lines: the folds live in the underlying shell, not black stripes.
 for(let sign of [-1,1]){
  let stitch=(t,a)=>snap(t,sign*a,.0020)
  stroke(curve(46,u=>stitch(.660+.335*u,.65+.075*sin(PI*u))),.00155,2)
  stroke(curve(32,u=>stitch(.43+.179*u,.80-.23*u)),.0012,7)
 }
}
