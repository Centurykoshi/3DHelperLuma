import { Vector3 } from 'three';
import type { Chart } from './charts';
import type { Draft, DraftPanel,Paper,Measure } from './draft';
import type { TopSpec } from './garments';
type XY=[number,number];
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const samples=192;
const path=(fn:(t:number)=>XY)=>Array.from({length:samples+1},(_,i)=>fn(i/samples));
function arcTable(p:Vector3[]){const a=[0];for(let i=1;i<p.length;i++)a.push(a[i-1]+p[i].distanceTo(p[i-1]));return a}
function arcIndex(arc:number[],s:number){const d=clamp(s)*arc.at(-1)!;let l=0,r=arc.length-1;while(r-l>1){const m=(l+r)>>1;if(arc[m]<=d)l=m;else r=m}return [l,(d-arc[l])/Math.max(1e-12,arc[l+1]-arc[l])] as const}
const atArc=(arc:number[],s:number)=>{const [i,f]=arcIndex(arc,s);return (i+f)/(arc.length-1)};
// Like original WaistRing: actual waist points sampled by arc share, but
// flare ruling directions distributed uniformly in that share.
export class LongGoreChart implements Chart{
 readonly arc:number[];readonly bottomArc:number[];
 constructor(readonly rim:Vector3[],readonly angle0:number,readonly direction:number,readonly topY:number,readonly drop:number,readonly out:number){
  this.arc=arcTable(rim);this.bottomArc=arcTable(path(s=>[s,1]).map(([s,t])=>this.point(s,t,new Vector3())));
 }
 radius(t:number){return this.arc.at(-1)!/Math.PI+clamp(t)*this.out}
 point(s:number,t:number,out:Vector3){
  const [i,f]=arcIndex(this.arc,s),angle=this.angle0+this.direction*Math.PI*s;
  return out.lerpVectors(this.rim[i],this.rim[i+1],f).add(new Vector3(Math.sin(angle)*t*this.out,-t*this.drop,Math.cos(angle)*t*this.out))
 }
 coords(p:Vector3):XY{
  const t=clamp((this.topY-p.y)/this.drop);let best=Infinity,s=0;
  const a=this.point(0,t,new Vector3()),b=new Vector3();
  for(let i=0;i<samples;i++){
   this.point((i+1)/samples,t,b);const dx=b.x-a.x,dz=b.z-a.z;
   const f=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/Math.max(1e-12,dx*dx+dz*dz)),d=(p.x-a.x-f*dx)**2+(p.z-a.z-f*dz)**2;
   if(d<best){best=d;s=(i+f)/samples}a.copy(b);
  }
  return [s,t]
 }
 // This is a body-carried reference anchor, not a pinned garment vertex.
 anchor(p:Vector3,out:Vector3){const [s]=this.coords(p);return this.point(s,0,out)}
}
/** Use the original long skirt's two annular flat sectors and uniform radial
 * rulings; attach directly to the existing square-neck bodice's native hip
 * seam instead of introducing a second waistband. The cut ring and sector
 * arc lengths come from the existing paper, not its smaller spatial seed.
 * No prescribed folds, new solver, lapped panels, pins or fake geometry. */
export function attachPhotoLongGores(draft:Draft,spec:TopSpec):Draft{
 const top=spec.photoHip!.height,drop=top-spec.hem,b=spec.photoTailoring!,hem=spec.photoLongGores!.hemGirth;
 const front=2*b.hip,back=2*b.hip+b.back-b.front,total=front+back;
 if(!(drop>0&&hem>total+.04))throw new Error('Invalid ivory lower annulus');
 const out=(hem-total)/(2*Math.PI),slant=Math.hypot(drop,out),sweep=(hem-total)/slant,inner=total/sweep;
 const oldPaper=draft.paper!,gorePaper=new Map<string,Paper>();
 const sides=['ivory-long-L','ivory-long-R'],bottoms=['ivory-hem-L','ivory-hem-R'];
 for(const [i,rimName] of ['hem-photo-front','hem-back'].entries()){
  const rim=draft.curves.get(rimName)!;
  const rimPts=rim.path.map(([a,b])=>rim.chart.point(a,b,new Vector3()));
  rimPts[0].copy(draft.nodes.get(rim.from)!);rimPts[rimPts.length-1].copy(draft.nodes.get(rim.to)!);
  const sign=i===0?-1:1,chart=new LongGoreChart(rimPts,Math.PI/2,sign,top,drop,out),name='ivory-long-gore-'+i;
  for(const [j,s] of [0,1].entries()){
   if(draft.curves.has(sides[j]))continue;
   draft.nodes.set(bottoms[j],chart.point(s,1,new Vector3()));
   draft.curves.set(sides[j],{chart,path:path(t=>[s,t]),from:j===0?rim.from:rim.to,to:bottoms[j],stitch:null,fold:null,lapped:false});
  }
  // A/B: retain the exact starting chart and the two sewn side ruling
  // lengths. Only the front flat annular sector receives more textile.
  // Same physical hip-seam arc, same side slant, independently larger hem
  // arc; the free paper is allowed to drape/buckle via native physics.
  // No folded initial geometry or prescribed crease.
  const oldTheta=(i===0?front:back)/inner;
  const extra=i===0?(spec.photoLongGores!.frontHemExtra??0):0;
  if(!Number.isFinite(extra)||extra<0||extra>0.15)throw Error('Invalid held ivory front paper allowance');
  const theta=(i===0&&extra>0)?(((inner+slant)*oldTheta)*(1+extra)-front)/slant:oldTheta;
  const paperInner=extra>0?front/theta:inner;
  const bottom=name+'-hem';
  draft.curves.set(bottom,{chart,path:path(s=>[s,1]),from:bottoms[0],to:bottoms[1],stitch:null,fold:null,lapped:false});
  const flat=(s:number,t:number):XY=>[Math.sin(sign*(s-.5)*theta)*(paperInner+t*slant),paperInner-Math.cos(sign*(s-.5)*theta)*(paperInner+t*slant)];
  // Orientation follows the same direction convention as native tiered dress.
  const panel:DraftPanel={name,chart,cell:.0205,outline:[{curve:rimName,reverse:true},{curve:sides[0],reverse:false},{curve:bottom,reverse:false},{curve:sides[1],reverse:true}],pinned:false,cuff:false,quilted:false,
   gather:null,shift:null,stiffness:null,marks:[],
   // No hem reinforcement guessing: the proven skirt material supplies bending;
   // decorative embroidery isn't a physical constraint in this study.
   placePaper:(u,v)=>[clamp(.5+sign*Math.atan2(u,paperInner-v)/theta),clamp((Math.hypot(u,paperInner-v)-paperInner)/slant)]};
  draft.panels.push(panel);
  gorePaper.set(name,{[rimName]:t=>flat(t,0),[bottom]:t=>flat(atArc(chart.bottomArc,t),1),[sides[0]]:t=>flat(0,t),[sides[1]]:t=>flat(1,t)});
 }
 return {...draft,paper:(measure:Measure)=>{
  const paper=oldPaper(measure);
  // Exact top cut seam width is the straight native front/back photo hem.
  for(const [i,k] of ['hem-photo-front','hem-back'].entries()){
   const piece=paper.get(i===0?'front-photo':'back')!,p=piece[k],a=p(0,false),z=p(1,false),actual=Math.hypot(z[0]-a[0],z[1]-a[1]),want=i===0?front:back;
   if(Math.abs(actual-want)>.0005)throw Error('Ivory hip paper seam changed: '+k);
  }
  gorePaper.forEach((v,k)=>paper.set(k,v));return paper;
 }};
}
