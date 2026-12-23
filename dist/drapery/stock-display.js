// Builds the two calibrated Luma Stock Standing clothing displays on demand.
// Source: existing same-origin Stock .body asset, never a bundled mesh.
// This is not a general character rig or a pose-to-pose interpolation.
import {Vector3, Quaternion} from './three.module.min.js';

const ORIGIN = [0,.786,-.006], N = 169362, BODY_BYTES = 7451884;
const SPEC = Object.freeze({
  Female: {url:'/female.body', sha:'9faf62a59ab240b846fb175fa8aeaa3a85e1293bdd924cc836055eb0e0c344f3',
    origin:[0,.608,.002], scale:.441/.103, vertices:39902, triangles:79798},
  Male: {url:'/male.body', sha:'4afb14d1d60a78674ff2f2d687e9d9ab8cadd7e3599bd32f2d626ff652de9f71',
    origin:[0,.613,.004], scale:.470/.115, vertices:45841, triangles:90718}
});
const V=(x,y,z)=>new Vector3(x,y,z), rad=Math.PI/180;
const X=V(1,0,0), Y=V(0,1,0), Z=V(0,0,1);
const clamp=x=>Math.max(0,Math.min(1,x)), smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const at=(array,index)=>V().fromArray(array,3*index);
const rotate=(v,p,axis,angle)=>v.sub(p).applyAxisAngle(axis,angle*rad).add(p);

function decode(buffer){
  const n=new DataView(buffer).getUint32(0,true);
  if(n!==N || buffer.byteLength!==BODY_BYTES)throw Error('Unexpected Luma Stock body layout');
  const rest=new Float32Array(buffer,4,5*n), raw=new Uint32Array(buffer,4+20*n);
  const indices=new Uint32Array(raw.length);let front=0, back=raw.length;
  // Native Luma draw order: regular body group, then its secondary region.
  for(let i=0;i<raw.length;i+=3){
    const a=raw[i],b=raw[i+1],c=raw[i+2];
    const order=rest[5*a+4]+rest[5*b+4]+rest[5*c+4]>1 ? (back-=3) : (front+=3)-3;
    indices[order]=a;indices[order+1]=b;indices[order+2]=c;
  }
  return {rest,indices};
}

// Same artist-model Stand angles that supplied the accepted Male cut.
// Negative lift, no leg bends and one fixed neutral head/trunk: none of
// Luma's .arm positive-lift deltas or .legs pose corrections is activated.
function maleArm(sign,lift,reach,cross,roll){
  const shoulder=V(sign*.115,.786,-.006),elbow=V(sign*.177,.635,.004),wrist=V(sign*.227,.510,.040);
  const upper=shoulder.clone().sub(elbow).normalize(),axis=elbow.clone().sub(wrist).normalize();
  const protract=Math.sin(rad*reach),glide=.012*protract,retract=.005*Math.abs(protract);
  const spiral=smooth(Math.abs(roll)/75),power=smooth((Math.max(lift,Math.abs(reach),Math.abs(roll))-22)/65);
  let contact=null,anchor,partial;
  function arm(v,w=1,el=1){
    if(el)rotate(v,elbow,Z,-sign*el*cross);
    const along=(shoulder.x-v.x)*upper.x+(shoulder.y-v.y)*upper.y+(shoulder.z-v.z)*upper.z;
    rotate(v,shoulder,upper,sign*w*roll*Math.max(el,smooth((along+.012)/.16)));
    rotate(v,shoulder,X,-w*reach);rotate(v,shoulder,Z,sign*w*lift);
    return v;
  }
  function clavicle(v,w){
    v.x-=sign*w*retract;v.z+=glide*w;
    if(contact&&w)v.sub(anchor).applyQuaternion(w>=1?contact:partial.identity().slerp(contact,w)).add(anchor);
    return v;
  }
  // Original stock shoulder/contact constraint, restricted to the frozen Stand pose.
  const root=clavicle(arm(shoulder.clone(),1,0),1),el=clavicle(arm(elbow.clone(),1,0),1),end=clavicle(arm(wrist.clone()),1);
  const bodies=[[V(0,.714,.012),.116,.101,.094],[V(0,.61,.008),.102,.091,.076],
    [V(0,.511,.003),.114,.086,.085],[V(0,.923,.025),.075,.089,.081]];
  const q=new Quaternion(),v=V(),force=V(),normal=V(),tempAxis=V(),step=new Quaternion();let total=0;
  for(let pass=0;pass<5;pass++){
    force.set(0,0,0);
    for(let i=2;i<=10;i++){
      i<=5?v.lerpVectors(root,el,i/5):v.lerpVectors(el,end,(i-5)/5);
      for(const [c,rx,ry,rz] of bodies){
        const x=(v.x-c.x)/rx,y=(v.y-c.y)/ry,z=(v.z-c.z)/rz,d=x*x+y*y+z*z;
        if(d>=1)continue;
        normal.set(x/rx,y/ry,z/rz);if(normal.lengthSq()<1e-8)normal.set(sign,0,0);
        tempAxis.subVectors(v,root).cross(normal.normalize());
        force.addScaledVector(tempAxis,(1-Math.sqrt(d))/Math.max(.005,v.distanceToSquared(root)));
      }
    }
    const amount=Math.min(.09,.36-total,force.length()*.075);if(amount<1e-6)break;
    step.setFromAxisAngle(force.normalize(),amount);
    for(const p of [el,end])p.sub(root).applyQuaternion(step).add(root);
    q.premultiply(step);total+=amount;
  }
  if(total>0){contact=q;anchor=root;partial=new Quaternion()}
  const wristAxis=clavicle(arm(wrist.clone()),1).sub(clavicle(arm(elbow.clone(),1,0),1)).normalize();
  return {shoulder,elbow,axis,upper,spiral,power,wristAxis,arm,clavicle,sign,protract};
}
function maleStand(rest,indices){
  const right=maleArm(-1,-5,-.75,10.25,-25),left=maleArm(1,-6,-2,8,-31.25);
  const p=new Float32Array(N*3),v=V(),rows=new Map();
  for(let i=0;i<N;i++){
    const k=5*i;v.fromArray(rest,k);const {x,y,z}=v,w=rest[k+3],b=x>0?left:right;
    if(w>0){
      const {elbow:e,axis:a,upper:u}=b;
      const axial=(x-e.x)*a.x+(y-e.y)*a.y+(z-e.z)*a.z;
      const d=(v.x-e.x)*u.x+(v.y-e.y)*u.y+(v.z-e.z)*u.z;
      const gain=w*(smooth(1-Math.abs(d-.067)/.067)*(.024*b.spiral));
      if(gain){v.x+=(v.x-e.x-u.x*d)*gain;v.y+=(v.y-e.y-u.y*d)*gain;v.z+=(v.z-e.z-u.z*d)*gain}
      b.arm(v,w,w*smooth((.035-axial)/.07));
    }
    if(y>.675&&y<=.84&&w<1){
      const blade=smooth((-z+.009)/.04)*(1-w)*smooth(1-Math.abs(Math.abs(x)-.06)/.054)*smooth(1-Math.abs(y-.752)/.078);
      v.x+=blade*b.sign*(.011*b.protract);v.y+=blade*(.005*b.protract);v.z-=blade*(.002*b.protract);
    }
    if(w<.45&&y>.58&&y<.81){
      const side=smooth((Math.abs(x)-.08)/.035);
      const trunk=(1-smooth(w/.45))*(1-side)*(1-smooth((y-.735)/.068))*smooth((y-.58)/.056);
      if(trunk>0){v.x+=(x-v.x)*trunk;v.y+=(y-v.y)*trunk;v.z+=(z-v.z)*trunk}
    }
    if(w>0)b.clavicle(v,w);
    v.toArray(p,3*i);
    const t=smooth((y-.669)/.082)*smooth((.83-y)/.04)*smooth((Math.abs(x)-.058)/.046)*smooth((w+.035)/.26);
    const n=smooth((y-.782)/.042)*smooth((.889-y)/.033)*(1-smooth((Math.abs(x)-.029)/.036))*(1-w);
    if(t>0&&n<=t)rows.set(i,{offset:3*i,gain:.58*t*b.power,neighbors:[]});
  }
  // Exactly the full-resolution native shoulder patch; no neck motion.
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++)
    rows.get(indices[i+j])?.neighbors.push(indices[i+(j+1)%3]*3,indices[i+(j+2)%3]*3);
  const tmp=new Float32Array(rows.size*3);
  for(let pass=0;pass<10;pass++){
    let i=0;
    for(const {offset,gain,neighbors} of rows.values())for(let k=0;k<3;k++){
      let sum=0;for(const index of neighbors)sum+=p[index+k];
      tmp[i++]=neighbors.length?p[offset+k]+gain*(sum/neighbors.length-p[offset+k]):p[offset+k];
    }
    i=0;for(const {offset} of rows.values()){p[offset]=tmp[i++];p[offset+1]=tmp[i++];p[offset+2]=tmp[i++]}
  }
  return {p,right,left};
}

function pelvisField(rest,male){
  const field=new Float32Array(N);
  for(let i=0;i<N;i++){
    const k=5*i,y=rest[k+1],w=rest[k+3];let f=Math.max(y-.502,(w-.38)*.25);
    if(male){
      const x=rest[k],z=rest[k+2],sign=x<0?-1:1,dx=sign*(.227-.177),dy=.510-.635,dz=.040-.004;
      f=Math.min(f,.8575-y);
      if(w>.44&&Math.abs(x)>.14)f=Math.min(f,-((x-sign*.227)*dx+(y-.510)*dy+(z-.040)*dz)/Math.hypot(dx,dy,dz));
    }
    field[i]=f;
  }
  return field;
}
const edgeKey=(a,b)=>a<b?a*N+b:b*N+a;
function clipStock(p,indices,field,rest){
  const pts=[],bind=[],faces=[],border=[],map=new Int32Array(N).fill(-1),cuts=new Map();
  function old(a){
    if(map[a]>=0)return map[a];const id=pts.length/3;map[a]=id;
    for(let c=0;c<3;c++){
      // Mirrors the interpolation operation for the original retained vertices.
      pts.push(p[3*a+c]+0);if(rest)bind.push(rest[5*a+c]+0);
    }
    return id;
  }
  function cut(a,b){
    const key=edgeKey(a,b),found=cuts.get(key);if(found!==undefined)return found;
    const id=pts.length/3,t=field[a]/(field[a]-field[b]);cuts.set(key,id);
    for(let c=0;c<3;c++){
      pts.push(p[3*a+c]+t*(p[3*b+c]-p[3*a+c]));
      if(rest)bind.push(rest[5*a+c]+t*(rest[5*b+c]-rest[5*a+c]));
    }
    return id;
  }
  for(let j=0;j<indices.length;j+=3){
    const poly=[],edge=[];
    for(let i=0;i<3;i++){
      const a=indices[j+i],b=indices[j+(i+1)%3],A=field[a]>=0,B=field[b]>=0;
      if(A)poly.push(old(a));if(A!==B){const v=cut(a,b);poly.push(v);edge.push(v)}
    }
    if(edge.length===2&&edge[0]!==edge[1])border.push(...edge);
    for(let i=1;i+1<poly.length;i++)if(poly[0]!==poly[i]&&poly[i]!==poly[i+1]&&poly[0]!==poly[i+1])faces.push(poly[0],poly[i],poly[i+1]);
  }
  return {pts,bind,faces,border};
}
function loops(pts,border,precision,round=Math.round){
  const weld=new Map(),links=new Map();
  function canon(i){
    const key=[pts[3*i],pts[3*i+1],pts[3*i+2]].map(x=>round(x*precision)).join(':');
    if(!weld.has(key))weld.set(key,i);return weld.get(key);
  }
  for(let i=0;i<border.length;i+=2){
    const a=canon(border[i]),b=canon(border[i+1]);if(a===b)continue;
    if(!links.has(a))links.set(a,new Set());if(!links.has(b))links.set(b,new Set());
    links.get(a).add(b);links.get(b).add(a);
  }
  const seen=new Set(),groups=[];
  for(const a of links.keys()){
    if(seen.has(a))continue;const stack=[a],g=[];seen.add(a);
    while(stack.length){
      const i=stack.pop();g.push(i);for(const q of links.get(i))if(!seen.has(q)){seen.add(q);stack.push(q)}
    }
    if(g.length>=3)groups.push(g);
  }
  return groups.sort((a,b)=>b.length-a.length);
}
function center(p,ring){return ring.reduce((v,i)=>v.add(at(p,i)),V()).multiplyScalar(1/ring.length)}
function push(p,v){const id=p.length/3;p.push(v.x,v.y,v.z);return id}
function ringOrder(p,ring,C,t,u){
  const angle=i=>{const v=at(p,i).sub(C);return Math.atan2(v.dot(u),v.dot(t))};
  return ring.sort((a,b)=>angle(a)-angle(b));
}
function bridge(out,a,b){
  for(let i=0;i<a.length;i++){const j=(i+1)%a.length;out.push(a[i],a[j],b[i],a[j],b[j],b[i])}
}
function close(out,a,tip){for(let i=0;i<a.length;i++)out.push(a[i],a[(i+1)%a.length],tip)}
function bevelPelvis(p,ring){
  if(ring.length<=12)throw Error('Missing stock pelvis boundary');
  const C=center(p,ring),a=ring.slice().sort((i,j)=>Math.atan2(p[3*i+2]-C.z,p[3*i]-C.x)-Math.atan2(p[3*j+2]-C.z,p[3*j]-C.x));
  const cap=[],tip=push(p,C.clone().addScaledVector(Y,-.0016)),b=a.map(i=>push(p,at(p,i).lerp(C,.036).addScaledVector(Y,-.0016)));
  for(let i=0;i<a.length;i++){const j=(i+1)%a.length;cap.push(a[i],a[j],b[i],a[j],b[j],b[i],b[i],b[j],tip)}
  return cap;
}
function maleCaps({pts,bind,faces,border},arms){
  const groups=loops(pts,border,1e6),cap=[],seen=new Set();
  // The frozen capture first constructs an unused preview bevel. It remains
  // in vertex storage but isn't indexed. Preserve exact native vertex order.
  bevelPelvis(pts,groups[0]);
  for(const group of groups){
    if(group.length<10)continue;const rest=center(bind,group);
    const type=rest.y>.8?'neck':Math.abs(rest.x)>.165?(rest.x<0?'R wrist':'L wrist'):'pelvis';
    if(seen.has(type))continue;seen.add(type);
    const dir=type==='neck'?Y:type==='pelvis'?V(0,-1,0):type==='R wrist'?arms.right.wristAxis:arms.left.wristAxis;
    const basis=Z.clone().cross(dir).normalize(),other=dir.clone().cross(basis).normalize(),C=center(pts,group);
    const ring=ringOrder(pts,group.slice(),C,basis,other),depth=type==='pelvis'?.0016:type==='neck'?.011:.004;
    const angles=type==='pelvis'?[.04]:[.085,.22,.42,.65,.92,1.18,1.40];let prev=ring;
    for(const a of angles){
      const next=ring.map(i=>push(pts,at(pts,i).sub(C).multiplyScalar(Math.cos(a)).add(C).addScaledVector(dir,Math.sin(a)*depth)));
      bridge(cap,prev,next);prev=next;
    }
    close(cap,prev,push(pts,C.clone().addScaledVector(dir,depth)));
  }
  if(seen.size!==4)throw Error('Missing rounded stock clothing boundaries');
  return {pts,faces:faces.concat(cap),caps:cap.length/3};
}
function evenRound(x){const low=Math.floor(x);return x-low===.5?(low%2===0?low:low+1):Math.round(x)}
function normalized(x,k,spec){return (x-ORIGIN[k])*spec.scale+spec.origin[k]}
function femaleCaps({pts,faces,border},spec){
  const pelvis=bevelPelvis(pts,loops(pts,border,1e6)[0]);let tris=faces;
  for(let i=0;i<pts.length;i++)pts[i]=normalized(pts[i],i%3,spec);
  const count=pts.length/3,cuts=[{eval:(_x,y)=>.873-y,dir:Y,depth:.019}];
  for(const sign of [-1,1]){
    const map=v=>V(...v.map((x,k)=>normalized(x,k,spec)));
    const wrist=map([sign*.211,.51,.02]),elbow=map([sign*.153,.635,-.015]),dir=wrist.clone().sub(elbow).normalize();
    cuts.push({dir,depth:.011,eval:(x,y,z)=>Math.max(-((x-wrist.x)*dir.x+(y-wrist.y)*dir.y+(z-wrist.z)*dir.z)-.0035,.59-x*sign)});
  }
  let total=pelvis.length/3;
  for(const {eval:mask,dir,depth} of cuts){
    const f=new Float64Array(pts.length/3).fill(.25,count);
    for(let i=0;i<count;i++)f[i]=mask(pts[3*i],pts[3*i+1],pts[3*i+2]);
    const full=[],add=[],edge=[],seen=new Map();
    for(let j=0;j<tris.length;j+=3){
      const bits=Number(f[tris[j]]>=0)+Number(f[tris[j+1]]>=0)+Number(f[tris[j+2]]>=0);
      if(bits===0)continue;
      if(bits===3){full.push(tris[j],tris[j+1],tris[j+2]);continue}
      const poly=[],cuts=[];
      for(let k=0;k<3;k++){
        const a=tris[j+k],b=tris[j+(k+1)%3],A=f[a]>=0,B=f[b]>=0;
        if(A)poly.push(a);
        if(A!==B){
          const key=edgeKey(a,b);let id=seen.get(key);
          if(id===undefined){const u=f[a]/(f[a]-f[b]);id=push(pts,at(pts,a).addScaledVector(at(pts,b).sub(at(pts,a)),u));seen.set(key,id)}
          poly.push(id);cuts.push(id);
        }
      }
      if(cuts.length===2)edge.push(...cuts);
      for(let k=1;k+1<poly.length;k++)add.push(poly[0],poly[k],poly[k+1]);
    }
    const ring=loops(pts,edge,1e5,evenRound)[0];
    if(!ring||ring.length<=10)throw Error('Missing rounded stock clothing boundary');
    const C=center(pts,ring),u=dir.clone().cross(Z).normalize(),v=dir.clone().cross(u);
    ringOrder(pts,ring,C,u,v);let prev=ring;const cap=[];
    for(const [size,depthRatio] of [[.82,.72],[.52,1]]){
      const next=ring.map(i=>push(pts,at(pts,i).sub(C).multiplyScalar(size).add(C).addScaledVector(dir,depth*depthRatio)));
      bridge(cap,prev,next);prev=next;
    }
    close(cap,prev,push(pts,C.clone().addScaledVector(dir,depth*1.07)));
    total+=cap.length/3;tris=full.concat(add,cap);
  }
  // Legacy Female reference saved stock-space coordinates to seven decimals.
  // Reapply that exact contract rather than using a different sampled surface.
  tris=tris.concat(pelvis);const keep=new Uint8Array(pts.length/3),index=new Uint32Array(keep.length),out=[];
  for(const i of tris)keep[i]=1;
  for(let i=0;i<keep.length;i++)if(keep[i]){
    index[i]=out.length/3;
    for(let k=0;k<3;k++){const source=evenRound(((pts[3*i+k]-spec.origin[k])/spec.scale+ORIGIN[k])*1e7)/1e7;out.push(normalized(source,k,spec))}
  }
  return {pts:out,faces:tris.map(i=>index[i]),caps:total,normalized:true};
}

function build(subject,bytes,spec){
  const {rest,indices}=decode(bytes);let model;
  if(subject==='Female'){
    const p=new Float32Array(N*3);
    for(let i=0;i<N;i++){p[3*i]=rest[5*i];p[3*i+1]=rest[5*i+1];p[3*i+2]=rest[5*i+2]}
    model=femaleCaps(clipStock(p,indices,pelvisField(rest,false)),spec);
  }else{
    const arms=maleStand(rest,indices);
    model=maleCaps(clipStock(arms.p,indices,pelvisField(rest,true),rest),arms);
  }
  const positions=new Float32Array(model.pts.length);
  for(let i=0;i<positions.length;i++)positions[i]=model.normalized?model.pts[i]:normalized(model.pts[i],i%3,spec);
  if(positions.length!==spec.vertices*3||model.faces.length!==spec.triangles*3||!positions.every(Number.isFinite))throw Error('Stock clothing display did not match its calibrated topology');
  return Object.freeze({subject,kind:'stock-clothing-stand',positions,indices:Uint32Array.from(model.faces),
    provenance:Object.freeze({asset:spec.url,sourceSha256:spec.sha,coordinates:'Drapery',cut:'rounded-neck-wrists-pelvis',capTriangles:model.caps})});
}

const cache=new Map();
// The two returned typed arrays are shared with callers; treat as immutable.
export async function loadStockDisplay(subject){
  if(!Object.hasOwn(SPEC,subject))throw new TypeError('Expected Stock Female or Male');
  if(!cache.has(subject)){
    const spec=SPEC[subject];
    const request=(async()=>{
      const response=await fetch(spec.url,{mode:'same-origin',credentials:'same-origin'});
      if(!response.ok)throw Error('Original Luma Stock body unavailable ('+response.status+')');
      const bytes=await response.arrayBuffer();
      if(bytes.byteLength!==BODY_BYTES)throw Error('Unexpected Luma Stock body size');
      if(!globalThis.crypto?.subtle)throw Error('Stock display requires a secure context');
      const checksum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
      if(checksum!==spec.sha)throw Error('Original Luma Stock body does not match measured Stand');
      return build(subject,bytes,spec);
    })();
    cache.set(subject,request);
    request.catch(()=>{if(cache.get(subject)===request)cache.delete(subject)});
  }
  return cache.get(subject);
}
