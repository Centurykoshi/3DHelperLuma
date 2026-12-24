// Restricted Stock Female evaluator for the calibrated Long Shirt path.
// native Female body (original neutral through this one calibrated Reach).
// The input is the existing same-site original Stock source.
import {Vector3,Quaternion} from './three.module.min.js';
const V=(...a)=>new Vector3(...a),X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1),rad=Math.PI/180,N=169362;
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const turn=(v,p,a,t)=>v.sub(p).applyAxisAngle(a,t*rad).add(p);
export function decodeFemale(buf){
 const bytes=buf instanceof ArrayBuffer?buf:buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
 if(bytes.byteLength!==7451884||new DataView(bytes).getUint32(0,true)!==N)throw Error('Unexpected original Stock Female');
 const rest=new Float32Array(bytes,4,5*N),raw=new Uint32Array(bytes,4+20*N),indices=new Uint32Array(raw.length);
 let front=0,back=raw.length;
 for(let j=0;j<raw.length;j+=3){
  const a=raw[j],b=raw[j+1],c=raw[j+2],i=rest[5*a+4]+rest[5*b+4]+rest[5*c+4]>1?(back-=3):(front+=3)-3;
  indices[i]=a;indices[i+1]=b;indices[i+2]=c;
 }
 return {rest,indices};
}
function armFor(sign,t){
 const open=t,carry=t;
 const lift=-17.25*open,reach=83*t,cross=9*open,roll=-63*carry,shrug=-8*carry;
 const shoulder=V(sign*.103,.786,-.006),clavicle=V(sign*.018,.783,.006),elbow=V(sign*.153,.635,-.015),wrist=V(sign*.211,.51,.02);
 const upper=shoulder.clone().sub(elbow).normalize(),axis=elbow.clone().sub(wrist).normalize();
 const protract=Math.sin(rad*reach),glide=.012*protract,retract=.005*Math.abs(protract),spiral=smooth(Math.abs(roll)/75);
 const fold=smooth((Math.hypot(lift,.82*reach)-27)/105),power=smooth((Math.max(lift,Math.abs(reach),Math.abs(roll))-22)/65);
 let contact=null,anchor,partial;
 function arm(v,w=1,el=1){
  if(el&&cross)turn(v,elbow,Z,-sign*el*cross);
  if(roll){
   const along=(shoulder.x-v.x)*upper.x+(shoulder.y-v.y)*upper.y+(shoulder.z-v.z)*upper.z;
   turn(v,shoulder,upper,sign*w*roll*Math.max(el,smooth((along+.012)/.16)));
  }
  if(reach)turn(v,shoulder,X,-w*reach);
  if(lift)turn(v,shoulder,Z,sign*w*lift);
  return v;
 }
 function clav(v,w){
  if(shrug&&w)turn(v,clavicle,Z,sign*w*shrug);
  v.x-=sign*w*retract;v.z+=glide*w;
  if(contact&&w)v.sub(anchor).applyQuaternion(w>=1?contact:partial.identity().slerp(contact,w)).add(anchor);
  return v;
 }
 const posed=(p,el=1)=>clav(arm(p.clone(),1,el),1);
 if(t){
  // Original stock limb/cage shape before clavicle relaxation. The requested
  // axes never enable the positive-lift regional .arm data or leg posing.
  const root=posed(shoulder,0),el=posed(elbow,0),end=posed(wrist);
  const bodies=[[V(0,.714,.012),.108,.101,.094],[V(0,.61,.008),.088,.091,.076],
   [V(0,.511,.003),.114,.086,.085],[V(0,.923,.025),.075,.089,.081]];
  const q=new Quaternion(),v=V(),force=V(),normal=V(),direction=V(),step=new Quaternion();let total=0;
  for(let pass=0;pass<5;pass++){
   force.set(0,0,0);
   for(let i=2;i<=10;i++){
    i<=5?v.lerpVectors(root,el,i/5):v.lerpVectors(el,end,(i-5)/5);
    for(const [c,rx,ry,rz] of bodies){
     const x=(v.x-c.x)/rx,y=(v.y-c.y)/ry,z=(v.z-c.z)/rz,d=x*x+y*y+z*z;
     if(d>=1)continue;
     normal.set(x/rx,y/ry,z/rz);if(normal.lengthSq()<1e-8)normal.set(sign,0,0);
     direction.subVectors(v,root).cross(normal.normalize());
     force.addScaledVector(direction,(1-Math.sqrt(d))/Math.max(.005,v.distanceToSquared(root)));
    }
   }
   const amount=Math.min(.09,.36-total,force.length()*.075);if(amount<1e-6)break;
   step.setFromAxisAngle(force.normalize(),amount);
   for(const p of [el,end])p.sub(root).applyQuaternion(step).add(root);
   q.premultiply(step);total+=amount;
  }
  if(total>0){contact=q;anchor=root;partial=new Quaternion()}
 }
 const joints=[posed(shoulder,0),posed(elbow,0),posed(wrist)];
 return {shoulder,elbow,axis,upper,arm,clav,sign,spiral,fold,power,protract,joints};
}
export function prepareFemaleReach({rest,indices}){
 const p0=new Float32Array(N*3),v=V(),affected=[],rows=new Map();
 for(let i=0;i<N;i++){
  const k=5*i,x=rest[k],y=rest[k+1],z=rest[k+2],w=rest[k+3];p0.set([x,y,z],3*i);
  if(w>0||y>.655&&y<.84)affected.push([i,x,y,z,w]);
  const t=smooth((y-.669)/.082)*smooth((.83-y)/.04)*smooth((Math.abs(x)-.058)/.046)*smooth((w+.035)/.26);
  const n=smooth((y-.782)/.042)*smooth((.889-y)/.033)*(1-smooth((Math.abs(x)-.029)/.036))*(1-w);
  if(t>0&&n<=t)rows.set(i,{offset:3*i,t,neighbors:[]});
 }
 for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++)rows.get(indices[i+j])?.neighbors.push(indices[i+(j+1)%3]*3,indices[i+(j+2)%3]*3);
 const tmp=new Float32Array(rows.size*3),data=[...rows.values()];
 function pose(t){
  if(!(t>=0&&t<=1))throw Error('Reach probe must move within its measured range');
  const p=p0.slice(),R=armFor(-1,t),L=armFor(1,t);
  if(!t)return {p,R,L};
  for(const [i,x,y,z,w] of affected){
   v.set(x,y,z);const b=x>0?L:R;
   if(w>0){
    const {elbow:e,axis:a,upper:u}=b,axial=(x-e.x)*a.x+(y-e.y)*a.y+(z-e.z)*a.z;
    const d=(v.x-e.x)*u.x+(v.y-e.y)*u.y+(v.z-e.z)*u.z;
    const gain=w*(smooth(1-Math.abs(d-.067)/.067)*(.024*b.spiral));
    if(gain){v.x+=(v.x-e.x-u.x*d)*gain;v.y+=(v.y-e.y-u.y*d)*gain;v.z+=(v.z-e.z-u.z*d)*gain;}
    b.arm(v,w,w*smooth((.035-axial)/.07));
   }
   if(y>.675&&y<=.84&&w<1){
    const blade=smooth((-z+.009)/.04)*(1-w)*smooth(1-Math.abs(Math.abs(x)-.06)/.054)*smooth(1-Math.abs(y-.752)/.078);
    v.x+=blade*b.sign*(.011*b.protract);v.y+=blade*(.005*b.protract);v.z-=blade*(.002*b.protract);
   }
   if(w<.45&&y>.58&&y<.81){
    const side=smooth((Math.abs(x)-.073)/.035);
    const keep=(1-smooth(w/.45))*(1-side)*(1-smooth((y-.735)/.068))*smooth((y-.58)/.056);
    if(keep>0){v.x+=(x-v.x)*keep;v.y+=(y-v.y)*keep;v.z+=(z-v.z)*keep}
   }
   if(b.fold&&y>.655&&y<.812&&z>-.003&&w<.68){
    const ax=Math.abs(x),outer=smooth((ax-.024)/.059)*(1-smooth((ax-.099)/.033));
    const front=smooth((z+.003)/.032)*(1-smooth((w-.24)/.44));
    const strength=b.fold*front*outer*smooth((y-.655)/.059)*(1-smooth((y-.756)/.056));
    const ridge=smooth(1-Math.abs(y-(.704+.69*(ax-.026)))/.037);
    v.y+=strength*.017;v.x+=b.sign*strength*.006;v.z+=strength*(.010*ridge-.002);
   }
   if(w>0)b.clav(v,w);
   v.toArray(p,3*i);
  }
  if(R.power||L.power)for(let pass=0;pass<10;pass++){
   let i=0;
   for(const {offset,t,neighbors} of data){
    const b=p0[offset]>0?L:R,gain=.58*t*b.power;
    for(let k=0;k<3;k++){
     let sum=0;for(const j of neighbors)sum+=p[j+k];
     tmp[i++]=neighbors.length?p[offset+k]+gain*(sum/neighbors.length-p[offset+k]):p[offset+k];
    }
   }
   i=0;for(const {offset} of data){p[offset]=tmp[i++];p[offset+1]=tmp[i++];p[offset+2]=tmp[i++];}
  }
  return {p,R,L};
 }
 return {pose,affected:affected.length,shoulderRows:data.length};
}
