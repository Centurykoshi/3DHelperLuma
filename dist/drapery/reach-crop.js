// Fixed clothing crop for calibrated Female Stand and Reach.
import {Vector3} from './three.module.min.js';
const V=(...a)=>new Vector3(...a),Y=V(0,1,0),Z=V(0,0,1),N=169362;
const O=[0,.786,-.006],Q=[0,.608,.002],S=.441/.103;
const at=(A,i)=>V().fromArray(A,i*3),k0=(i,j)=>Math.min(i,j)*N+Math.max(i,j);
const C0=(x,k)=>(x-O[k])*S+Q[k], C1=(x,k)=>(x-Q[k])/S+O[k],vec=v=>V(...v.map(C0));
function even(x){const a=Math.floor(x);return x-a===.5?(a%2===0?a:a+1):Math.round(x)}
function center(p,r){return r.reduce((v,i)=>v.add(at(p,i)),V()).multiplyScalar(1/r.length)}
function loops(p,b,res,round=Math.round){
 const w=new Map(),g=new Map();
 function id(i){const k=[0,1,2].map(a=>round(p[3*i+a]*res)).join(':');if(!w.has(k))w.set(k,i);return w.get(k)}
 for(let i=0;i<b.length;i+=2){const a=id(b[i]),j=id(b[i+1]);if(a===j)continue;if(!g.has(a))g.set(a,new Set());if(!g.has(j))g.set(j,new Set());g.get(a).add(j);g.get(j).add(a)}
 const s=new Set(),out=[];
 for(const a of g.keys()){
  if(s.has(a))continue;
  const todo=[a],r=[];s.add(a);
  while(todo.length){const i=todo.pop();r.push(i);for(const j of g.get(i))if(!s.has(j)){s.add(j);todo.push(j)}}
  if(r.length>=3)out.push(r)
 }
 return out.sort((a,b)=>b.length-a.length);
}
function bridge(o,a,b){for(let i=0;i<a.length;i++){const j=(i+1)%a.length;o.push(a[i],a[j],b[i],a[j],b[j],b[i])}}
function fan(o,r,t){for(let i=0;i<r.length;i++)o.push(r[i],r[(i+1)%r.length],t)}
export function prepareFemaleDisplay({rest,indices},neutral){
 if(rest.length!==5*N||neutral.p.length!==3*N)throw Error('Wrong calibrated stock');
 const p=neutral.p,pts=[],src=[],tri0=[],edge0=[];
 const f0=new Float32Array(N),old=new Int32Array(N).fill(-1),weld=new Map();
 for(let i=0;i<N;i++)f0[i]=Math.max(rest[5*i+1]-.502,(rest[5*i+3]-.38)*.25);
 function add(v){const i=pts.length/3;pts.push(v.x,v.y,v.z);return i}
 function cut0(a,b,w){
  const i=pts.length/3;src.push([a,b,w]);
  for(let k=0;k<3;k++)pts.push(p[3*a+k]+w*(p[3*b+k]-p[3*a+k]));
  return i;
 }
 for(let j=0;j<indices.length;j+=3){
  const g=[],e=[];
  for(let k=0;k<3;k++){
   const a=indices[j+k],b=indices[j+(k+1)%3],A=f0[a]>=0,B=f0[b]>=0;
   if(A){if(old[a]<0)old[a]=cut0(a,a,0);g.push(old[a])}
   if(A!==B){const key=k0(a,b);let i=weld.get(key);if(i===undefined){i=cut0(a,b,f0[a]/(f0[a]-f0[b]));weld.set(key,i)}g.push(i);e.push(i)}
  }
  if(e.length===2&&e[0]!==e[1])edge0.push(...e);
  for(let k=1;k+1<g.length;k++)if(g[0]!==g[k]&&g[0]!==g[k+1]&&g[k]!==g[k+1])tri0.push(g[0],g[k],g[k+1]);
 }
 const rawCount=pts.length/3,basePelvis=loops(pts,edge0,1e6)[0],pc=center(pts,basePelvis);
 const pr=basePelvis.slice().sort((i,j)=>Math.atan2(pts[3*i+2]-pc.z,pts[3*i]-pc.x)-Math.atan2(pts[3*j+2]-pc.z,pts[3*j]-pc.x));
 const pt=add(pc.clone().addScaledVector(Y,-.0016)),pv=pr.map(i=>add(at(pts,i).lerp(pc,.036).addScaledVector(Y,-.0016)));
 const pelvis=[];for(let i=0;i<pr.length;i++){const j=(i+1)%pr.length;pelvis.push(pr[i],pr[j],pv[i],pr[j],pv[j],pv[i],pv[i],pv[j],pt)}
 for(let i=0;i<pts.length;i++)pts[i]=C0(pts[i],i%3);
 const formCount=pts.length/3,runs=[];
 const shapes=[{name:'neck',axis:Y,depth:.019,mask:(_x,y)=>.873-y}];
 for(const s of [-1,1]){
  const wrist=vec([s*.211,.51,.02]),elbow=vec([s*.153,.635,-.015]),axis=wrist.clone().sub(elbow).normalize();
  shapes.push({name:s<0?'R wrist':'L wrist',axis,depth:.011,mask:(x,y,z)=>Math.max(-((x-wrist.x)*axis.x+(y-wrist.y)*axis.y+(z-wrist.z)*axis.z)-.0035,.59-x*s)});
 }
 let tris=tri0;
 for(const {name,axis,depth,mask} of shapes){
  const f=new Float64Array(pts.length/3).fill(.25,formCount),out=[],extra=[],edge=[],cache=new Map(),cuts=[],cap=[],ct=[];
  for(let i=0;i<formCount;i++)f[i]=mask(pts[i*3],pts[i*3+1],pts[i*3+2]);
  for(let j=0;j<tris.length;j+=3){
   const n=Number(f[tris[j]]>=0)+Number(f[tris[j+1]]>=0)+Number(f[tris[j+2]]>=0);
   if(!n)continue;
   if(n===3){out.push(tris[j],tris[j+1],tris[j+2]);continue}
   const g=[],e=[];
   for(let k=0;k<3;k++){
    const a=tris[j+k],b=tris[j+(k+1)%3],A=f[a]>=0,B=f[b]>=0;
    if(A)g.push(a);
    if(A!==B){
     const key=k0(a,b);let i=cache.get(key);
     if(i===undefined){const t=f[a]/(f[a]-f[b]),v=at(pts,a);i=add(v.clone().addScaledVector(at(pts,b).sub(v),t));cuts.push([i,a,b,t]);cache.set(key,i)}
     g.push(i);e.push(i);
    }
   }
   if(e.length===2)edge.push(...e);
   for(let k=1;k+1<g.length;k++)extra.push(g[0],g[k],g[k+1]);
  }
  const r=loops(pts,edge,1e5,even)[0],c=center(pts,r),u=axis.clone().cross(Z).normalize(),v=axis.clone().cross(u);
  if(!r||r.length<=10)throw Error('Missing calibration boundary');
  const theta=i=>{const q=at(pts,i).sub(c);return Math.atan2(q.dot(v),q.dot(u))};
  r.sort((a,b)=>theta(a)-theta(b));let prev=r;
  for(const [size,h] of [[.82,.72],[.52,1]]){
   const n=r.map(i=>add(at(pts,i).sub(c).multiplyScalar(size).add(c).addScaledVector(axis,depth*h)));
   bridge(ct,prev,n);prev=n;cap.push([size,h,n])
  }
  const tip=add(c.clone().addScaledVector(axis,depth*1.07));fan(ct,prev,tip);
  runs.push({name,axis,depth,r,cap,tip,cuts,ct});tris=out.concat(extra,ct);
 }
 tris=tris.concat(pelvis);const keep=new Uint8Array(pts.length/3),map=new Uint32Array(keep.length),use=[];
 for(const i of tris)keep[i]=1;
 for(let i=0;i<keep.length;i++)if(keep[i]){map[i]=use.length;use.push(i)}
 const outIndices=Uint32Array.from(tris,i=>map[i]);
 if(use.length!==39902||outIndices.length!==79798*3)throw Error('Different neutral stencil size');
 const work=new Float64Array(pts.length),scratch=V(),A=Uint32Array.from(src,x=>3*x[0]),B=Uint32Array.from(src,x=>3*x[1]),W=Float64Array.from(src,x=>x[2]);
 const boundaryInfo=Object.fromEntries(runs.map(x=>[x.name,{baseRing:x.r.map(v=>map[v]),rings:x.cap.map(([, ,s])=>s.map(j=>map[j])),tip:map[x.tip],capTriCount:x.ct.length/3}]));
 boundaryInfo.pelvis={baseRing:pr.map(v=>map[v]),rings:[pv.map(v=>map[v])],tip:map[pt],capTriCount:pelvis.length/3};
 function render(pose,t){
  if(!(t>=0&&t<=1)||pose.p.length!==p.length)throw Error('Invalid display window');
  const x=pose.p,a=work;
  function store(i,x,y,z){const k=i*3;a[k]=x;a[k+1]=y;a[k+2]=z}
  for(let i=0;i<rawCount;i++){
   const l=A[i],r=B[i],h=W[i];
   store(i,x[l]+h*(x[r]-x[l]),x[l+1]+h*(x[r+1]-x[l+1]),x[l+2]+h*(x[r+2]-x[l+2]));
  }
  const pc=center(a,basePelvis);store(pt,pc.x,pc.y-.0016,pc.z);
  for(let j=0;j<pr.length;j++){
   const k=3*pr[j];store(pv[j],a[k]+.036*(pc.x-a[k]),a[k+1]+.036*(pc.y-a[k+1])-.0016,a[k+2]+.036*(pc.z-a[k+2]))
  }
  for(let i=0;i<formCount*3;i++)a[i]=C0(a[i],i%3);
  for(const set of runs){
   for(const [v,i,j,h] of set.cuts){
    const l=i*3,r=j*3;store(v,a[l]+h*(a[r]-a[l]),a[l+1]+h*(a[r+1]-a[l+1]),a[l+2]+h*(a[r+2]-a[l+2]));
   }
   const arm=set.name==='R wrist'?pose.R:set.name==='L wrist'?pose.L:null;
   const d=t!==0&&arm?scratch.copy(arm.joints[2]).sub(arm.joints[1]).normalize():set.axis;
   const C=center(a,set.r);
   for(const [k,h,m] of set.cap){
    const dx=d.x*(set.depth*h),dy=d.y*(set.depth*h),dz=d.z*(set.depth*h);
    for(let i=0;i<m.length;i++){
     const r=3*set.r[i];store(m[i],(a[r]-C.x)*k+C.x+dx,(a[r+1]-C.y)*k+C.y+dy,(a[r+2]-C.z)*k+C.z+dz)
    }
   }
   const h=set.depth*1.07;
   store(set.tip,C.x+d.x*h,C.y+d.y*h,C.z+d.z*h)
  }
  const P=new Float32Array(use.length*3);
  for(let i=0,j=0;i<use.length;i++)for(let k=0;k<3;k++)P[j++]=C0(even(C1(a[3*use[i]+k],k)*1e7)/1e7,k);
  return {positions:P,indices:outIndices,boundaries:boundaryInfo}
 }
 return {render,vertices:use.length,triangles:outIndices.length/3,boundaryInfo}
}
