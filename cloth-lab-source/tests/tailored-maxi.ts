import assert from 'node:assert/strict';
import { garmentSpec } from '../src/garment/garments';
import { buildGarment } from '../src/garment/pattern';
import { clothTopology } from '../src/garment/clothTopology';
import type { TopSpec } from '../src/garment/garments';
function metrics(spec:TopSpec){
 const start=performance.now(),g=buildGarment(spec),built=performance.now();
 const N=g.positions.length/3, T=g.index.length/3;
 let area=0,chest=0,areaBust=0,area3Bust=0,flips=0,skirtT=0,waistT=0;
 const seam=new Map<number,{i:number,j:number,n:number,panels:Set<number>}>(); const tex=g.cut.uv;
 for(let i=0;i<g.index.length;i+=3){
   const [a,b,c]=[g.index[i],g.index[i+1],g.index[i+2]].map(u=>Array.from(g.positions.subarray(u*3,u*3+3)));
   const xyz=a.map((v,j)=>(v+b[j]+c[j])/3);
   const [A,B,C]=[g.cut.index[i],g.cut.index[i+1],g.cut.index[i+2]].map(u=>[tex[u*2],tex[u*2+1]]);
   const patch=Math.abs((B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]))/2;area+=patch;
   const ba=b.map((v,k)=>v-a[k]),ca=c.map((v,k)=>v-a[k]);const n=[ba[1]*ca[2]-ba[2]*ca[1],ba[2]*ca[0]-ba[0]*ca[2],ba[0]*ca[1]-ba[1]*ca[0]];
   if(xyz[1]>=1.18&&xyz[1]<=1.34&&xyz[2]>=.035&&Math.abs(xyz[0])<=.115){chest++;areaBust+=patch;area3Bust+=Math.hypot(...n)/2;}
   // Panels 0 and 1 are the sleeves; inward-facing sleeve facets are not skirt inversions.
   if(xyz[1]<1.143 && g.panel[i/3]>1){skirtT++;if(n[0]*xyz[0]+n[2]*(xyz[2]+.01)<0)flips++;}
   if(Math.abs(xyz[1]-1.145)<.04)waistT++;
   assert.ok(patch>0&&Number.isFinite(patch));
   for(let k=0;k<3;k++){const a=g.index[i+k],b=g.index[i+(k+1)%3],key=Math.min(a,b)*N+Math.max(a,b);let e=seam.get(key);if(!e){e={i:a,j:b,n:0,panels:new Set()};seam.set(key,e);}e.n++;e.panels.add(g.panel[i/3]);}
 }
 const waistEdges=[...seam.values()].filter(e=>[e.i,e.j].every(v=>Math.abs(g.positions[v*3+1]-1.145)<1e-5)&&e.panels.size>=2);
 assert.ok([...seam.values()].every(e=>e.n<=2));
 const minSigned=g.clearance.reduce((lo,v)=>Math.min(lo,v),Infinity);
 const top=clothTopology(g,g.positions,N,spec.fabric);
 assert.ok(top.edges.length.every(x=>x>0&&Number.isFinite(x))&&top.hinges.weight.every(Number.isFinite));
 return{minSigned,N,T,chest,area,areaBust,area3Bust,waistT,gatherPoints:g.gather.filter(x=>x<.999).length,waistEdges:waistEdges.length,skirtT,inwardSkirtNormals:flips,panels:new Set(g.panel).size,pointsPerArea:N/area,edges:top.edges.length.length,hinges:top.hinges.vertices.length/4,constructionMs:Math.round(built-start),topologyMs:Math.round(performance.now()-built)};
}
const tailored=garmentSpec('maxi-tailored','regular','female') as TopSpec;
const old=garmentSpec('maxi','regular','female');
const base=metrics(old),next=metrics(tailored);
const high={...tailored,cell:.0133,tailoredMaxi:{...tailored.tailoredMaxi!,skirtCell:.0155,waistCell:undefined}};
const higher=metrics(high);
console.log(JSON.stringify({base,next,higher},null,2));
// New smooth single-tier arc-matched seed uses fewer particles than the former waved seed.
assert(next.N>base.N&&next.N<10000);
assert(next.chest>=base.chest*1.5);assert(next.waistEdges>30&&next.gatherPoints>60);
assert(next.inwardSkirtNormals/next.skirtT<.001,'gore outward normal direction');

assert(next.N<higher.N*.70);assert(next.edges<higher.edges*.70);assert(Math.abs(next.area-higher.area)/higher.area<.01);assert(next.waistT>base.waistT*1.6);assert(next.minSigned>=.0049);
