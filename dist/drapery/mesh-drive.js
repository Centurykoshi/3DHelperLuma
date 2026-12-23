import {foldField} from './folds.js';
// CPU pose drive on a fixed artist mesh. No cloth solve.
// Coordinates are garment/model-local and follow the existing sleeve generation.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const a=clamp(x);return a*a*(3-2*a)};
const LENGTH=1.284,UPPER=.68,ROUND=.19;
const roles=new Set(['sleeve','join','cuff','trace','hem']);

// Seam roots are intentionally held by the original bodice. Interior rows inherit
// the arm with the same shoulder spread and rounded elbow as the static builder.
function basis(T,f,t,rigid,temp){
 const {q,c,ex,ey,ez}=temp;
 if(rigid){
  q.copy(f.rot);c.copy(f.C);
 }else{
  const l=t*LENGTH,d=l-UPPER;
  q.identity().slerp(f.rot,smooth((l-.48)/.39));
  c.copy(f.A).addScaledVector(f.u,Math.min(l,UPPER)).addScaledVector(f.v,Math.max(0,d));
  if(Math.abs(d)<ROUND){const s=(ROUND-Math.abs(d))**2/(4*ROUND);c.addScaledVector(f.u,-s).addScaledVector(f.v,s)}
 }
 const roll=(f.roll||0)*(rigid?1:smooth((t*LENGTH-.66)/.45));
 ex.copy(f.x).applyQuaternion(q);ey.copy(f.u).applyQuaternion(q);ez.copy(f.z).applyQuaternion(q);
 if(roll){ex.applyAxisAngle(f.v,roll);ey.applyAxisAngle(f.v,roll);ez.applyAxisAngle(f.v,roll)}
 return temp;
}
function readTag(o){return o.userData?.poseDrive??o.geometry?.userData?.poseDrive}
function mark(attr){attr.needsUpdate=true}

/** Capture authored bind attributes once; entries keep their original buffer identities. */
export function createMeshDrive({T,model,frames}){
 const jobs=[],temp={q:new T.Quaternion(),c:new T.Vector3(),ex:new T.Vector3(),ey:new T.Vector3(),ez:new T.Vector3()};
 const scan=o=>{
  const tag=readTag(o),g=o.geometry,p=g?.attributes?.position,n=g?.attributes?.normal;
  if(!tag||!roles.has(tag.role)||!p||p.itemSize!==3||!p.array||!n?.array||p.count!==n.count)return;
  const {role,arm}=tag,frame=frames[arm],seamed=role==='sleeve',rigid=role==='cuff'||role==='join',hem=role==='hem';
  if(!hem&&!frame)return;
  // Each sleeve column's first point is the matching welded bodice socket.
  const rows=seamed?tag.rows:1,cols=seamed?tag.columns:p.count;
  if(!Number.isInteger(rows)||!Number.isInteger(cols)||!(rows>0&&cols>0)||rows*cols!==p.count)return;
  const end=Number.isFinite(tag.end)?tag.end:.879;
  const P=p.array.slice(),N=n.array.slice();
  const lp=new Float32Array(P.length),ln=new Float32Array(N.length),surface=new Float32Array(rows*4);
  if(!hem){
   for(let row=0;row<rows;row++){
    const t=seamed?row/Math.max(1,rows-1)*end:role==='trace'?clamp(tag.t??.44):1;
    const blend=seamed?smooth(t/.202):1, s=1-blend;
    const {c,ex,ey,ez}=basis(T,frame,t,rigid,temp);
    const l=t*LENGTH*.93, b=row*4;
    surface[b]=t;surface[b+1]=blend;surface[b+2]=s*l;
    const free=seamed||role==='trace'?Math.sin(Math.PI*clamp((t-.14)/.715))**2:0;
    surface[b+3]=free;
    const bx=blend*c.x+s*l*frame.u.x,by=blend*c.y+s*l*frame.u.y,bz=blend*c.z+s*l*frame.u.z;
    for(let col=0;col<cols;col++){
     const cap=col*3,k=(row*cols+col)*3, x=P[k]-bx-s*P[cap],y=P[k+1]-by-s*P[cap+1],z=P[k+2]-bz-s*P[cap+2];
     lp[k]=ex.x*x+ex.y*y+ex.z*z;lp[k+1]=ey.x*x+ey.y*y+ey.z*z;lp[k+2]=ez.x*x+ez.y*y+ez.z*z;
     const nx=N[k],ny=N[k+1],nz=N[k+2];
     ln[k]=ex.x*nx+ex.y*ny+ex.z*nz;ln[k+1]=ey.x*nx+ey.y*ny+ey.z*nz;ln[k+2]=ez.x*nx+ez.y*ny+ez.z*nz;
    }
   }
  }
  g.boundingBox??=new T.Box3();g.boundingSphere??=new T.Sphere();
  const angles=seamed&&tag.material?Array.from({length:cols},(_,c)=>c*Math.PI*2/cols):null
  const rest=angles?angles.map(foldField(frame,arm,tag.material).column):null
  jobs.push({angles,rest,tag,g,p,n,rows,cols,surface,P,N,lp,ln,rigid,hem,arm});
 };
 if(model.traverse)model.traverse(scan);else model.children.forEach(scan);
 function deform(nextFrames,followThrough=0){
  const lag=Number.isFinite(followThrough)?Math.max(-1,Math.min(1,followThrough)):0;
  for(const {angles,rest,tag,g,p,n,rows,cols,surface,P,N,lp,ln,rigid,hem,arm} of jobs){
   const pp=p.array,nn=n.array,f=nextFrames[arm];
   if(!hem&&!f)continue;
   const live=angles?angles.map(foldField(f,arm,tag.material).column):null
   let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
   for(let row=0;row<rows;row++){
    const b=row*4,t=surface[b],w=surface[b+1],s=1-w,d=surface[b+2],free=surface[b+3];
    const {c,ex,ey,ez}=hem?temp:basis(T,f,t,rigid,temp);
    const bx=hem?0:w*c.x+d*f.u.x,by=hem?0:w*c.y+d*f.u.y,bz=hem?0:w*c.z+d*f.u.z;
    const sagY=lag*.014*free*(arm?.99:.71),sagZ=lag*.011*free;
    for(let col=0;col<cols;col++){
     const k=(row*cols+col)*3,cap=col*3;let x,y,z;
     if(hem){
      nn[k]=N[k];nn[k+1]=N[k+1];nn[k+2]=N[k+2];
      const wake=smooth((-.305-P[k+1])/.35), flap=lag*wake;
      x=P[k];y=P[k+1]+flap*.008;z=P[k+2]+flap*.022*clamp((P[k+2]+.20)/.43);
     }else{
      const a=lp[k],b=lp[k+1],c=lp[k+2];
      x=bx+s*P[cap]+ex.x*a+ey.x*b+ez.x*c;
      y=by+s*P[cap+1]+ex.y*a+ey.y*b+ez.y*c+sagY;
      z=bz+s*P[cap+2]+ex.z*a+ey.z*b+ez.z*c+sagZ*(.60+.40*clamp((P[k+2]+.19)/.41));
      if(live){
       const dr=w*(live[col](t)-rest[col](t)),dx=dr*Math.sin(angles[col]),dz=dr*Math.cos(angles[col])
       x+=ex.x*dx+ez.x*dz;y+=ex.y*dx+ez.y*dz;z+=ex.z*dx+ez.z*dz
      }
      const u=ln[k],v=ln[k+1],h=ln[k+2],
       nx=s*N[k]+w*(ex.x*u+ey.x*v+ez.x*h),
       ny=s*N[k+1]+w*(ex.y*u+ey.y*v+ez.y*h),
       nz=s*N[k+2]+w*(ex.z*u+ey.z*v+ez.z*h);
      const inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
      nn[k]=nx*inv;nn[k+1]=ny*inv;nn[k+2]=nz*inv;
     }
     pp[k]=x;pp[k+1]=y;pp[k+2]=z;
     // Fit bounds while writing the buffer; don't ask Three to sweep these again.
     if(x<minX)minX=x;if(x>maxX)maxX=x;
     if(y<minY)minY=y;if(y>maxY)maxY=y;
     if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;
    }
   }
   const box=g.boundingBox,sphere=g.boundingSphere;
   box.min.set(minX,minY,minZ);box.max.set(maxX,maxY,maxZ);box.getCenter(sphere.center);
   sphere.radius=.5*Math.sqrt((maxX-minX)**2+(maxY-minY)**2+(maxZ-minZ)**2)+1e-7;
   if(live&&g.index)g.computeVertexNormals();
   mark(p);mark(n);
  }
 }
 return {deform};
}
