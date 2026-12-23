// Original local tailoring form. The deltoid is a continuous part of a branched
// skin surface, not a sphere intersecting a torso. +Y up, +Z front.
import{torsoPoint}from './torso.js';
const {sin,cos,sqrt,abs,exp,PI}=Math,clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export const capEnd=.305,rootTop=.825,rootLow=.471,cutDepth=.81;
export function mouth(a,sg){
 const h=sg*sin(a),u=(1-h)*.5,b=cos(a)<0;
 return {h,u,a:sg*(PI/2+(b?1:-1)*cutDepth*sqrt(Math.max(0,1-h*h)))};
}
const knot=[0,.19,.36,.56,.78,1];
function shapeAt(V,pts,t){
 let j=0;while(j<knot.length-2&&t>knot[j+1])++j;
 const q=(t-knot[j])/(knot[j+1]-knot[j]),q2=q*q,q3=q2*q;
 const [p,d]=pts[j],[r,rd]=pts[j+1],scale=knot[j+1]-knot[j];
 return V().copy(p).multiplyScalar(2*q3-3*q2+1).addScaledVector(d,scale*(q3-2*q2+q))
   .addScaledVector(r,-2*q3+3*q2).addScaledVector(rd,scale*(q3-q2));
}
export function shoulderRegion({T,V,form,frame,side}){
 const sg=side?1:-1,{A,u,x,z}=frame,up=clamp((1+u.y)/1.7),forward=Math.max(0,u.z);
 const elevation=Math.acos(Math.max(-1,Math.min(1,-u.y))),lifted=smooth((elevation-.37)/1.82);
 const guide=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,u.clone().negate(),z));
 const q1=new T.Quaternion().slerp(guide,.29*smooth((elevation-.14)/.96)),
  q2=new T.Quaternion().slerp(guide,.52),q3=new T.Quaternion().slerp(guide,.86);
 const point=(a)=>{const m=mouth(a,sg),v=torsoPoint(form,rootTop+(rootLow-rootTop)*m.u,m.a);return V(v.x,v.y,v.z)};
 // Body-side derivative across the boundary, with the crest tied to the
 // clavicle/scapular plane. Allow a real axillary crease on its lower side.
 function rootDir(a,root=point){
  const m=mouth(a,sg),yy=rootTop+(rootLow-rootTop)*m.u;
  const at=(y,aa)=>{const v=torsoPoint(form,y,aa);return V(v.x,v.y,v.z)};
  const n=at(yy-.001,m.a).sub(at(yy+.001,m.a)).cross(at(yy,m.a+.003).sub(at(yy,m.a-.003))).normalize();
  return root(a+.006).sub(root(a-.006)).cross(n).normalize();
 }
 function armSkin(t,a){
  const l=1.284*t, {B,C,v,rot,roll}=frame;
  const f=smooth((l-.50)/.36),basis=new T.Quaternion().slerp(rot,f);
  const outward=x.clone().multiplyScalar(sin(a)).addScaledVector(z,cos(a)).applyQuaternion(basis);
  if(roll)outward.applyAxisAngle(v,roll*smooth((l-.69)/.44));
  const p=A.clone().addScaledVector(u,Math.min(l,.68)).addScaledVector(v,Math.max(0,l-.68));
  if(abs(l-.68)<.12)p.addScaledVector(v.clone().sub(u),(.12-abs(l-.68))**2/.48);
  const radius=l<.68?.081+.020*exp(-(((l-.42)/.205)**2)):.076+.012*exp(-(((l-.83)/.17)**2))-.016*smooth((l-.85)/.39);
  p.addScaledVector(outward,radius*(1-.08*cos(a)**2)*(1-.97*smooth((t-.975)/.025)));
  return p;
 }
 function controls(a,root=point,end=armSkin,ease=null){
  const m=mouth(a,sg),h=m.h,lo=Math.max(0,-h),hi=Math.max(0,h),f=cos(a),front=Math.max(0,f),back=Math.max(0,-f);
  function station(i,dx,dy,dz,q,carry){
   const v=V(sg*dx,dy,dz).applyQuaternion(q).add(A);
   // Body-side clavicle doesn't levitate. Outer acromion moves up and
   // forward with the scapula while the axillary root remains held.
   v.y+=carry*(.114*lifted+.021*forward);
   v.z+=carry*.080*forward;v.x+=sg*carry*.022*lifted*hi;
   return v;
  }
  const room=ease??0;
  // Upper sweep: lateral clavicle/acromion -> deltoid belly -> narrowing
  // insertion over humerus. Front and back are not concentric tube sections.
  const c1=station(1,-.038+.050*hi-.006*lo+.007*front-.004*back+room*(.42+.22*hi),
   -.013+.140*hi-.151*lo+room*(.45*hi-.43*lo),
   f*(.130+.011*front+.006*back+room*.95)-.004,q1,.80-.52*lo);
  const c2=station(2,.009+.095*hi-.068*lo+.003*front+room*(.60+.30*hi),
   -.064+.124*hi-.127*lo+room*(.39*hi-.46*lo),
   f*(.132+.010*front+.013*back+room*1.08)-.002,q2,1-.42*lo);
  const c3=station(3,.002+.123*hi-.071*lo+room*(.30+.87*h),
   -.162+.076*hi-.060*lo+room*(.22*hi-.28*lo),
   f*(.108+.012*front+.016*back+room*1.14),q3,.48-.20*lo);
  const first=root(a),finish=end(capEnd,a);
  // In adduction the fabric bridges the space *below* the rounded
  // anatomical axilla. There is no room for a second concentric skin.
  if(ease!=null){
   const bridge=smooth((lo-.14)/.65)*(1-.55*lifted);
   if(bridge){
    for(const [v,t] of [[c1,.22],[c2,.48],[c3,.75]]){
     const rail=first.clone().lerp(finish,t);v.lerp(rail,bridge);
    }
   }
  }
  const stretch=smooth((elevation-.56)/1.27)*smooth((lo-.05)/.69);
  // The axillary floor belongs to the chest. When the humerus elevates
  // this underside spans diagonally to the arm instead of carrying a
  // neutral circular cap sideways like a second, low shoulder.
  if(stretch){
   const rail=(v,t)=>v.lerp(first.clone().lerp(finish,t),.90*stretch);
   rail(c1,.265);rail(c2,.52);rail(c3,.77);
  }
  const upper=smooth((elevation-1.39)/.93)*smooth((hi-.04)/.75);
  if(upper){
   c2.lerp(c1.clone().lerp(finish,.31),.86*upper);
   c3.lerp(c1.clone().lerp(finish,.66),.93*upper);
  }
  // The medial clavicular run falls gently off the trapezius, holds a
  // shallow shelf and reaches the acromion before turning down the arm.
  const clavicle=first.clone().lerp(c1,.55);
  clavicle.y-=(ease==null?.029:.020)*hi*hi*(1-.36*up);
  clavicle.z+=(ease==null?.009:.004)*front*hi;
  const p=[first,clavicle,c1,c2,c3,finish];
  const d=p.map((v,i)=>i===0?rootDir(a,root).lerp(p[1].clone().sub(v).normalize(),.22+.75*lo).normalize()
    .multiplyScalar(v.distanceTo(p[1])/.19*.94)
   :i===p.length-1?end(capEnd+.001,a).sub(end(capEnd-.001,a)).multiplyScalar(capEnd/.002)
   :p[i+1].clone().sub(p[i-1]).multiplyScalar(1/(knot[i+1]-knot[i-1])));
  return p.map((v,i)=>[v,d[i]]);
 }
 const skinCols=new Map();
 const skin=(t,a)=>{if(t>=capEnd)return armSkin(t,a);let c=skinCols.get(a);if(!c){c=controls(a);skinCols.set(a,c)}return shapeAt(V,c,t/capEnd)};
 const normal=(t,a)=>{
  const along=skin(t+.0005,a).sub(skin(Math.max(0,t-.0005),a));
  return along.cross(skin(t,a+.003).sub(skin(t,a-.003))).normalize();
 };
 function clothSampler(root,free,room){
  const cols=new Map();
  return(t,a)=>{if(t===0)return root(a);if(t>=capEnd)return free(t,a);
   let c=cols.get(a);if(!c){c=controls(a,root,free,room);cols.set(a,c)}
   const cloth=shapeAt(V,c,t/capEnd),form=skin(t,a),n=normal(t,a);
   const margin=(.007+.37*room)*smooth(t/.039)*(1-smooth((t-(capEnd-.032))/.032));
   const gap=cloth.clone().sub(form).dot(n);
   if(gap<margin)cloth.addScaledVector(n,margin-gap);
   return cloth;
  };
 }
 return {point,skin,normal,clothSampler};
}
// One shared indexed surface across the torso, both shoulder branches and the
// upper arms. The garment need not draw the concealed elbows/forearms.
export function buildShoulderForm(ctx,form,regions,full){
 const {T,V,mesh}=ctx,P=[],ix=[],verts=new Map(),C=56,H=C/2,sideSegments=30;
 const vertex=v=>{const key=[v.x,v.y,v.z].map(n=>Math.round(n*1e6)).join('/');let i=verts.get(key);if(i!=null)return i;i=P.length/3;verts.set(key,i);P.push(v.x,v.y,v.z);return i};
 const face=(a,b,c,rev=false)=>{if(a!==b&&b!==c&&a!==c)ix.push(...(rev?[a,c,b]:[a,b,c]))};
 const stitch=(a,b,rev)=>{for(let i=0;i<a.length-1;i++){face(a[i],b[i],a[i+1],rev);face(a[i+1],b[i],b[i+1],rev)}};
 const heights=Array.from({length:14},(_,i)=>1.09+(rootTop-1.09)*i/14)
  .concat(Array.from({length:H+1},(_,i)=>rootTop+(rootLow-rootTop)*(.5-.5*cos(PI*i/H))))
  .concat(Array.from({length:46},(_,i)=>rootLow+(-.66-rootLow)*(i+1)/46));
 for(const sg of [-1,1])for(const half of [0,1]){
  let prev=null;
  for(const y of heights){
   const f=clamp((rootTop-y)/(rootTop-rootLow)),trim=cutDepth*sqrt(4*f*(1-f)),edge=PI/2-trim,row=[];
   for(let j=0;j<=sideSegments;j++){
    const a=sg*(half?PI-edge+edge*j/sideSegments:edge*j/sideSegments),p=torsoPoint(form,y,a);
    row.push(vertex(V(p.x,p.y,p.z)));
   }
   if(prev)stitch(prev,row,sg<0);prev=row;
  }
 }
 for(const [i,region] of regions.entries()){
  const N=full?68:39,end=full?1:.39;let old=null,last;
  for(let r=0;r<=N;r++){
   const t=r/N*end,row=[];for(let c=0;c<=C;c++)row.push(vertex(region.skin(t,c*2*PI/C)));
   if(old)stitch(old,row,false);old=row;last=row;
  }
  const mean=V();for(const j of last.slice(0,-1))mean.add(V(P[3*j],P[3*j+1],P[3*j+2]));mean.multiplyScalar(1/C);
  const endVertex=vertex(mean);for(let j=0;j<C;j++)face(last[j],endVertex,last[j+1]);
 }
 for(const [y,rev] of [[1.09,false],[-.66,true]]){
  const ring=[];for(let i=0;i<4*sideSegments;i++){const v=torsoPoint(form,y,i*2*PI/(4*sideSegments));ring.push(vertex(V(v.x,v.y,v.z)))}
  const mid=vertex(V(0,y,(torsoPoint(form,y,0).z+torsoPoint(form,y,PI).z)/2));for(let i=0;i<ring.length;i++)face(mid,ring[i],ring[(i+1)%ring.length],rev);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(ix);g.computeVertexNormals();
 const m=mesh(g,1,true);if(m){m.userData.fitForm=form.id;m.userData.articulatedShoulder=true;}return m;
}
