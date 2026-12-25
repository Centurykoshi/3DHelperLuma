import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { garmentSpec, DRESS_KINDS } from '../src/garment/garments';
import { buildGarment } from '../src/garment/pattern';
import { clothTopology } from '../src/garment/clothTopology';
import { ClothSurface } from '../src/garment/ClothSurface';
import { recordKey } from '../src/garment/clothArchive';
import { createInitialState, selectClothingTab, clothingTab, resetClothPose } from '../src/state';
import { FULL_PRESETS, torsoAnglesById } from '../src/torso/presets';
import { torsoFrames } from '../src/torso/reach';
import { limbClearance, roomSamples } from '../src/torso/limbRoom';

assert(DRESS_KINDS.includes('tiered')&&DRESS_KINDS.includes('puff'));
assert.equal(new Set(DRESS_KINDS).size,DRESS_KINDS.length);
assert.equal(recordKey('tiered')[0],'tiered');assert.equal(recordKey('puff')[0],'puff');
assert.equal(recordKey('maxi')[0],'maxi');assert.equal(recordKey('maxi-tailored')[0],'maxi-tailored');assert.equal(recordKey('ruched')[0],'ruched');
const state=createInitialState('en');selectClothingTab(state,'full');
for(const kind of ['tiered','puff'] as const){
 state.garment.upper.kind=kind;assert.equal(clothingTab(state),'full');
 assert.equal(state.garment.tuning[kind].stiffness,1);
 resetClothPose(state);assert.deepEqual(state.garment.upper.angles,torsoAnglesById('stand'));
}
type EdgeSide={panel:number;raw:number;scaled:number};
type Edge={a:number;b:number;sides:EdgeSide[]};
for(const figure of ['female','male'] as const){
 for(const kind of ['tiered','puff'] as const){
  const spec=garmentSpec(kind,'regular',figure);
  const start=performance.now(), m=buildGarment(spec), built=performance.now();
  const n=m.positions.length/3, tris=m.index.length/3;
  assert(m.positions.every(Number.isFinite)&&m.cut.uv.every(Number.isFinite)&&m.weights.every(Number.isFinite));
  assert(m.index.every(v=>v<n)&&new Set(m.index).size===n);
  const minSigned=m.clearance.reduce((lo,x)=>Math.min(lo,x),Infinity);
  const edge=new Map<number,Edge>(), gathered=new Map<number,Set<number>>();
  let cutArea=0, skirtFlips=0,skirtTriangles=0, skirtHem=Infinity;
  const p=m.positions, uv=m.cut.uv;
  for(let i=0;i<m.index.length;i+=3){
   const ids=[m.index[i],m.index[i+1],m.index[i+2]];
   const cutIds=[m.cut.index[i],m.cut.index[i+1],m.cut.index[i+2]];
   const panel=m.panel[i/3], [a,b,c]=ids.map(id=>p.subarray(id*3,id*3+3));
   const [A,B,C]=cutIds.map(id=>uv.subarray(id*2,id*2+2));
   const area=Math.abs((B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]))/2;
   assert(Number.isFinite(area)&&area>0);cutArea+=area;
   const center=a.map((v,k)=>(v+b[k]+c[k])/3);
   if(center[1]<1.143&&panel>1){
    const u=b.map((v,j)=>v-a[j]),v=c.map((v,j)=>v-a[j]);
    const x=u[1]*v[2]-u[2]*v[1],z=u[0]*v[1]-u[1]*v[0];
    skirtTriangles++;if(x*center[0]+z*(center[2]+.01)<0)skirtFlips++;
    skirtHem=Math.min(skirtHem,a[1],b[1],c[1]);
   }
   if(!gathered.has(panel))gathered.set(panel,new Set());
   for(let k=0;k<3;k++){
    const u=ids[k],v=ids[(k+1)%3],c0=cutIds[k],c1=cutIds[(k+1)%3];
    if(m.gather[c0]<.98)gathered.get(panel)!.add(c0);
    const du=uv[c0*2]-uv[c1*2],dv=uv[c0*2+1]-uv[c1*2+1];
    const key=Math.min(u,v)*n+Math.max(u,v);
    if(!edge.has(key))edge.set(key,{a:u,b:v,sides:[]});
    edge.get(key)!.sides.push({panel,raw:Math.hypot(du,dv),scaled:Math.hypot(du*(m.gather[c0]+m.gather[c1])/2,dv)});
   }
  }
  assert([...edge.values()].every(e=>e.sides.length<=2),kind+' non-manifold');
  assert(skirtFlips/skirtTriangles<.002,kind+' flipped skirt normals');
  assert(Math.abs(skirtHem-spec.hem)<.01,kind+' hem height');
  const topology=clothTopology(m,m.positions,n,spec.fabric), constrained=performance.now();
  const noGather=clothTopology({...m,gather:new Float32Array(m.gather.length).fill(1)},m.positions,n,spec.fabric);
  assert(topology.edges.length.every(x=>x>0&&Number.isFinite(x))&&topology.hinges.weight.every(Number.isFinite));
  const closure=topology.edges.length.filter((value,i)=>value<noGather.edges.length[i]*.98).length;
  const surface=new ClothSurface(m,spec.fabric.thickness);
  assert(surface.cut.vertex.every(v=>v<surface.positions.length/3)&&surface.cut.uv.every(Number.isFinite));
  const gathers=[...gathered.values()].map(x=>x.size);
  const joins=(kind==='tiered'?[1.145,.90,.605]:[1.145]).map(height=>{
   const list=[...edge.values()].filter(e=>e.sides.length===2&&e.sides[0].panel!==e.sides[1].panel&&
    [e.a,e.b].every(v=>Math.abs(p[v*3+1]-height)<0.0001));
   let long=0,short=0,longRest=0;
   for(const e of list){
    const [a,b]=e.sides.sort((a,b)=>b.raw-a.raw);
    long+=a.raw;short+=b.raw;longRest+=a.scaled;
   }
   return{height,edges:list.length,paperRatio:long/short,matchedRatio:longRest/short};
  });
  console.log('pre-assert', {figure,kind,n,minSigned,skirtFlips,joins,gathers,closure});
  if(kind==='tiered'){
   assert(new Set(m.panel).size>=18,'three constructed tiers');
   assert(joins.every(j=>j.edges>30&&j.paperRatio>1.08&&j.matchedRatio>.93&&j.matchedRatio<1.08), 'tier joins have actual spare sewn fabric with restrained seam lengths');
   assert(gathers.filter(n=>n>10).length>=9);
  }else{
   assert(gathers[0]>20&&gathers[1]>20, 'both sleeve hems physically gathered');
   assert(joins[0].edges>30&&joins[0].paperRatio>1.08&&joins[0].matchedRatio>.93&&joins[0].matchedRatio<1.08);
  }
  assert(minSigned>0.0048,'contact clearance');
  assert(n<10000,'mesh cost budget');assert(closure>80,'actual shortened rest edges');
  for(const {id} of FULL_PRESETS){
   const frames=torsoFrames(m.figure,torsoAnglesById(id));
   const clear=limbClearance(frames,new Float64Array(roomSamples(m.figure)).fill(NaN));
   assert(clear.every(Number.isFinite),id);
  }
  console.log(JSON.stringify({figure,kind,particles:n,triangles:tris,panels:new Set(m.panel).size,cutArea,minSigned,skirtFlips,joins,gathers,closure,
   edgeConstraints:topology.edges.length.length,bendConstraints:topology.hinges.vertices.length/4,
   constructionMs:Math.round(built-start),constraintMs:Math.round(constrained-built)}));
  if(process.env.SCOUT_CAPTURE_DIR&&figure==='female'){
   const prefix=process.env.SCOUT_CAPTURE_DIR+'/'+kind;
   writeFileSync(prefix+'-verts.bin',Buffer.from(m.positions.buffer));
   writeFileSync(prefix+'-faces.bin',Buffer.from(m.index.buffer));
   writeFileSync(prefix+'-panels.bin',Buffer.from(m.panel.buffer));
  }
 }
}
