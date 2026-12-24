// Decodes authored cloth displacements, not Stock body frames.
// evaluated independently from the existing Luma asset.
import * as T from './three.module.min.js';
import {buildGarment} from './stock-pattern.js';
import {applyStockFit} from './stock-fit.js';
const V=(...v)=>new T.Vector3(...v),D=Math.PI/180,clamp=(v,l,h)=>Math.min(h,Math.max(l,v)),mix=(a,b,t)=>a+(b-a)*t;
const arms0=[[17,3,15,-68],[16,2,13,-69]],arms1=[[36,69,17,-10],[36,69,17,-10]];
function read(base,name,mode){return fetch(new URL(name,base),{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Missing authored shirt resource');return r[mode]()});}
function model(label,style,meta,buffer){
 const s={stockPattern:'female-native',domain:'Tops',garment:'Shirt',bodyShape:'Fuller',arms:label==='Stand'?arms0:arms1,
  pronation:[0,0],sleeve:0,fit:1,cut:1,open:2,stiff:76,crease:55,shade:style==='line'?2:0,lineThreshold:8,line:30,seed:0,joints:false,showForm:false};
 const parts=[],rig=new T.Group(),m=new T.Group();
 const ctx={T,V,D,s,quality:'still',followThrough:0,trackDrive:false,sag:.021*(1-s.stiff/125),clamp,mix,model:m,rig,handles:[]};
 function mesh(g,role=0){if(!g.attributes.normal)g.computeVertexNormals();const o={geometry:g,userData:{role}};parts.push(o);return o}
 function tube(N,M,fn,mat=0,cap=true){
  const p=[],ix=[];for(let i=0;i<=N;i++)for(let j=0;j<M;j++){p.push(...fn(i/N,j*2*Math.PI/M).toArray());const a=i*M+j,b=i*M+(j+1)%M;if(i<N)ix.push(a,a+M,b,b,a+M,b+M);}
  if(cap){const a=p.length/3,b=a+M;p.push(...p.slice(0,3*M),...p.slice(-3*M));for(let j=1;j<M-1;j++)ix.push(a,a+j,a+j+1,b,b+j+1,b+j);}
  const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);return mesh(g,mat)
 }
 function stroke(points,r,k){if(!points||points.length<2)return;const u=points.filter((v,i)=>!i||v.distanceToSquared(points[i-1])>1e-12);if(u.length<2)return;return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(u),Math.max(u.length-1,2),r,5),k)}
 buildGarment({...ctx,mesh,tube,stroke,bone:()=>null,profile:()=>null});
 applyStockFit(T,parts,meta,new Float32Array(buffer));
 return parts;
}
self.onmessage=async({data})=>{
 try{
  const style=data.style;if(!['line','shaded'].includes(style))throw Error('Unsupported prepared cloth style');
  const time=performance.now(),root=new URL('./reach-fits/',import.meta.url),samples=new URL('./stock-samples/',import.meta.url),reach=new URL('./reach-fits/',import.meta.url);
  const [m,blob,sm,sb,rm,rb]=await Promise.all([
   read(root,style+'-motion.json','json'),read(root,style+'-motion.fit','arrayBuffer'),read(samples,'female-'+style+'-medium.json','json'),
   read(samples,'female-'+style+'-medium.fit','arrayBuffer'),read(reach,style+'.json','json'),read(reach,style+'.fit','arrayBuffer')
  ]);
  if(m.schema!==1||m.style!==style||m.samples.length<2||m.samples[0]!==0||m.samples.at(-1)!==1||!m.samples.every((t,i)=>Number.isFinite(t)&&(i===0||t>m.samples[i-1]))||m.quantization!==.000025||blob.byteLength!==m.gzipBytes||rm.pose!=='Reach'||sm.pose!=='Stand')
   throw Error('Unexpected authored motion manifest');
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',blob)),x=>x.toString(16).padStart(2,'0')).join('');
  if(key!==m.checksum)throw Error('Authored motion checksum mismatch');
  const raw=await new Response(new Blob([blob]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(raw.byteLength!==(m.samples.length-2)*m.scalarCount*2)throw Error('Invalid authored buffer size');
  const A=model('Stand',style,sm,sb),B=model('Reach',style,rm,rb),view=new DataView(raw);
  const geometries=m.parts.map(({off,length,indices,meshOriginal,role,type})=>{
   const ao=A[meshOriginal],bo=B[meshOriginal],ag=ao.geometry,bg=bo.geometry;
   if(ag.type!==type||bg.type!==type||ao.userData.role!==role||bo.userData.role!==role||ag.attributes.position.array.length!==length||
    bg.attributes.position.array.length!==length||ag.index.array.length!==indices||bg.index.array.length!==indices||
    !ag.index.array.every((n,i)=>n===bg.index.array[i]))throw Error('Motion cloth topology mismatch for '+meshOriginal);
   let g=new T.BufferGeometry();g.setIndex(ag.index);return {g,off,length,a:ag.attributes.position.array,b:bg.attributes.position.array}
  });
  const frames=[];
  for(const [j,t] of m.samples.entries()){
   const v=new Float32Array(m.scalarCount),n=new Float32Array(m.scalarCount);
   for(const {g,off,length,a,b} of geometries){
    for(let k=0;k<length;k++){
     const index=off+k;
     v[index]=t===0?a[k]:t===1?b[k]:(1-t)*a[k]+t*b[k]+m.quantization*view.getInt16(2*((j-1)*m.scalarCount+index),true);
    }
    g.setAttribute('position',new T.BufferAttribute(v.subarray(off,off+length),3));g.computeVertexNormals();
    if(t===0||t===1){
     const endpoint=(t===0?A:B)[m.parts.find(x=>x.off===off).meshOriginal].geometry.attributes.normal.array;
     n.set(endpoint,off);
    }else n.set(g.attributes.normal.array,off);
   }
   frames.push({t,cloth:v,clothNormal:n});
  }
  self.postMessage({frames,bytes:blob.byteLength,ms:performance.now()-time},frames.flatMap(f=>[f.cloth.buffer,f.clothNormal.buffer]));
 }catch(e){self.postMessage({error:e?.message||String(e)})}
};
