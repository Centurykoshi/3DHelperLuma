// A single target is constructed off-thread; no scene, renderer or hardware dependency.
import * as T from './three.module.min.js';
import {buildGarment} from './garment.js';
import {topology} from './pose-corrective.js';
const V=(...a)=>new T.Vector3(...a),D=Math.PI/180,PI=Math.PI,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
export function buildPoseTarget(input){
 const s={...input,joints:false},parts=[],model=new T.Group(),rig=new T.Group();
 function mesh(g,m=0){
  if(!g.attributes.normal)g.computeVertexNormals();
  const o={geometry:g,userData:{role:m}};parts.push(o);return o;
 }
function tube(N,M,fn,m=0,cap=true){
 const pts=[],idx=[];
 for(let i=0;i<=N;i++)for(let j=0;j<M;j++){const v=fn(i/N,j*2*PI/M);pts.push(v.x,v.y,v.z);let a=i*M+j,b=i*M+(j+1)%M;if(i<N)idx.push(a,a+M,b,b,a+M,b+M);}
 if(cap){let a=pts.length/3,b=a+M;pts.push(...pts.slice(0,M*3),...pts.slice(-M*3));for(let j=1;j<M-1;j++)idx.push(a,a+j,a+j+1,b,b+j+1,b+j);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx);return mesh(g,m);
}
function profile(rows,m){return tube(rows.length-1,56,(t,a)=>{const [y,w,d]=rows[Math.round(t*(rows.length-1))];return V(w*Math.sin(a),y,d*Math.cos(a))},m)}
function stroke(points,r,m){if(!points||points.length<2)return;const unique=points.filter((p,i)=>!i||p.distanceToSquared(points[i-1])>1e-12);if(unique.length<2)return;return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(unique),Math.max(unique.length-1,2),r,5),m,false)}
function bone(p,q,r){const u=q.clone().sub(p).normalize(),x=V(0,0,1).cross(u);if(x.length()<.01)x.set(1,0,0);x.normalize();const z=u.clone().cross(x);tube(1,32,(t,a)=>p.clone().lerp(q,t).addScaledVector(x,r*Math.sin(a)).addScaledVector(z,r*Math.cos(a)),1)}
 buildGarment({T,V,D,s,model,rig,handles:[],sag:.021*(1-s.stiff/125),quality:'still',followThrough:0,trackDrive:true,clamp,mix,mesh,tube,profile,stroke,bone});
 return parts.map(({geometry:g,userData:{role,poseDrive:tag}})=>({key:topology(g,tag,role),tag,
  // Copy cached form attributes rather than detaching buffers owned by the builder.
  position:g.attributes.position.array.slice(),normal:g.attributes.normal.array.slice()}));
}
