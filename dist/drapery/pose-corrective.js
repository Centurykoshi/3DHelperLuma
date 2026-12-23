import {createMeshDrive} from './mesh-drive.js';
export function topology(g,tag,role){
 const idx=g.index?.array;let hash=2166136261;if(idx)for(let i=0;i<idx.length;i++)hash=Math.imul(hash^idx[i],16777619);
 return JSON.stringify([g.type,tag??null,role,g.attributes.position.count,idx?.length??0,hash>>>0]);
}
export function createPoseCorrective({T,model,parts,targetFrames}){
 if(model.children.length!==parts.length||model.children.some((o,i)=>topology(o.geometry,o.userData.poseDrive,o.userData.role)!==parts[i].key))return null;
 const target={children:[]},entries=[];
 for(let i=0;i<parts.length;i++){
  const k=parts[i],g=model.children[i].geometry,a=g.attributes.position,n=g.attributes.normal;
  if(g.userData.sharedFitForm)continue; // read-only shared dress form
  const base=k.tag?null:a.array.slice(),normBase=!k.tag||k.tag.role==='hem'?n.array.slice():null;
  if(base&&base.every((v,j)=>v===k.position[j])&&normBase.every((v,j)=>v===k.normal[j]))continue;
  const geo=new T.BufferGeometry(),p=new T.BufferAttribute(k.position,3),no=new T.BufferAttribute(k.normal,3);
  geo.setAttribute('position',p);geo.setAttribute('normal',no);
  target.children.push({geometry:geo,userData:{poseDrive:k.tag}});
  const box=g.boundingBox??(g.boundingBox=new T.Box3()),sphere=g.boundingSphere??(g.boundingSphere=new T.Sphere());
  entries.push({a,n,p,no,base,normBase,box,sphere});
 }
 const targetDrive=createMeshDrive({T,model:target,frames:targetFrames});
 return {apply(frames,weight,lag){
  targetDrive.deform(frames,lag);
  for(const {a,n,p,no,base,normBase,box,sphere} of entries){
   const ap=a.array,an=n.array,sp=base??ap,sn=normBase??an,bp=p.array,bn=no.array;
   let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
   for(let i=0;i<ap.length;i+=3){
    const x=ap[i]=sp[i]+(bp[i]-sp[i])*weight,y=ap[i+1]=sp[i+1]+(bp[i+1]-sp[i+1])*weight,z=ap[i+2]=sp[i+2]+(bp[i+2]-sp[i+2])*weight;
    an[i]=sn[i]+(bn[i]-sn[i])*weight;an[i+1]=sn[i+1]+(bn[i+1]-sn[i+1])*weight;an[i+2]=sn[i+2]+(bn[i+2]-sn[i+2])*weight;
    if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(z<z0)z0=z;if(z>z1)z1=z;
   }
   box.min.set(x0,y0,z0);box.max.set(x1,y1,z1);box.getCenter(sphere.center);sphere.radius=.5*Math.hypot(x1-x0,y1-y0,z1-z0)+1e-7;
   a.needsUpdate=true;n.needsUpdate=true;
  }
 }};
}
