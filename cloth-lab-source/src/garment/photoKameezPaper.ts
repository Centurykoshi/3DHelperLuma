import type { Measure, Paper, PaperLine as Line } from './draft';
import type { TopSpec } from './garments';
import { sleevePaper } from './shirtPattern';
import { bisect } from '../math/bisect';
type XY=[number,number];
const straight=(a:XY,b:XY):Line=>t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function trace(fn:(t:number)=>XY){
 const n=160,distances=[0];let p=fn(0);
 for(let i=1;i<=n;i++){const q=fn(i/n);distances.push(distances.at(-1)!+Math.hypot(q[0]-p[0],q[1]-p[1]));p=q;}
 const length=distances[n];
 return {length,point:(t:number):XY=>{const d=length*t;let i=1;while(i<n&&distances[i]<d)i++;return fn((i-1+(d-distances[i-1])/(distances[i]-distances[i-1]))/n);}};
}
const bezier=(a:XY,b:XY,c:XY,d:XY)=>trace(t=>{const r=1-t;const at=(i:0|1)=>r**3*a[i]+3*r*r*t*b[i]+3*r*t*t*c[i]+t**3*d[i];return [at(0),at(1)];});
/**
 * A real front-and-rear flat pattern, based on the native shirt's shoulder,
 * bust dart and sleeve-paper method. No sinusoidal or baked 3D wrinkles.
 * Shared seam samples retain native IDs; front darts use two paper edges
 * sewn to one native spatial edge, just as the original shirt block does.
 */
export function photoKameezPaper(spec:TopSpec,measure:Measure):Map<string,Paper>{
 const b=spec.photoTailoring!, neck=spec.photoNeck!, pit=spec.armhole.depth-spec.hem;
 // Hip and waist correspond to body-normalized vertical landmarks, with
 // smooth interpolation rather than a sharp kink at either side seam.
 const neckY=pit+0.262,neckWidth=neck.halfWidth!,bottomY=neckY-measure('square-front-R');
 const shoulderLen=measure('shoulder-L'), slope=spec.figure==='female'?0.43:0.34;
 const np:XY=[neckWidth,neckY], tip:XY=[neckWidth+shoulderLen*Math.cos(slope),neckY-shoulderLen*Math.sin(slope)];
 const apex:XY=[spec.figure==='female'?0.119:0.137,pit-0.041];
 const lower:XY=[b.front,pit],dx=lower[0]-apex[0],dy=lower[1]-apex[1];
 const upper:XY=[apex[0]+dx*Math.cos(b.dart)-dy*Math.sin(b.dart),apex[1]+dx*Math.sin(b.dart)+dy*Math.cos(b.dart)];
 const frontArm=bezier(upper,[tip[0]-0.020,upper[1]],[tip[0]-0.012,tip[1]-0.066],tip);
 const rearTip:XY=[neckWidth+shoulderLen*Math.cos(slope),neckY-shoulderLen*Math.sin(slope)];
 const rearArm=bezier([b.back,pit],[rearTip[0]-0.009,pit],[rearTip[0]-0.007,rearTip[1]-0.065],rearTip);
 const front:Paper={},rear:Paper={};
 const ws=spec.drape.waist!.height-spec.hem, hs=spec.photoHip!.height-spec.hem;
 function side(width:number,sign:number):Line{
   const anchors:[[number,number],[number,number],[number,number],[number,number]]=[
     [b.hem+(width-b.front)*0.5,0],[b.hip+(width-b.front)*0.5,hs],[b.waist+(width-b.front)*0.5,ws],[width,pit]
   ];
   return trace(t=>{
     const y=pit*t;let i=hs===0?1:0;while(i<2&&y>anchors[i+1][1])i++;
     const w=Math.max(0,Math.min(1,(y-anchors[i][1])/(anchors[i+1][1]-anchors[i][1])));
     const r=w*w*(3-2*w),x=anchors[i][0]+(anchors[i+1][0]-anchors[i][0])*r;
     return [sign*x,y];
   }).point;
 }
 const frontHem=b.hem, backHem=b.hem+(b.back-b.front)*0.5;
 front['hem-photo-front']=straight([frontHem,0],[-frontHem,0]); rear['hem-back']=straight([-backHem,0],[backHem,0]);
 front['square-front-bottom']=straight([-neckWidth,bottomY],[neckWidth,bottomY]);
 // The back edge is pinned to the native neck mount. Match its actual
 // spatial arc length in the flat pattern: too short a pinned seam makes
 // the solver pull the surrounding fabric into a false collar flap.
 const rearNeck=(depth:number)=>trace(t=>[-neckWidth+2*neckWidth*t,neckY-depth*Math.sin(Math.PI*t)]);
 const neckLength=measure('neck-back');
 const backDepth=neckLength<=2*neckWidth?0:bisect(d=>rearNeck(d).length-neckLength,0,neckLength/2);
 rear['neck-back']=rearNeck(backDepth).point;
 const sleeve=sleevePaper(spec,measure,frontArm.length,rearArm.length,0);
 const pieces=new Map<string,Paper>([['front-photo',front],['back',rear]]);
 for(const key of ['R','L']){
  const sign=key==='R'?-1:1, mirror=(f:Line,sgn=sign):Line=>(t,r)=>{const [x,y]=f(t,r);return [x*sgn,y];};
  front['side-'+key]=side(b.front,sign); rear['side-'+key]=side(b.back,-sign);
  // For the opposite traversal of the left dart, the upper/lower paper
  // edges intentionally reverse roles. The seam itself is one spatial edge.
  front['dart-'+key]=mirror((t,reverse)=>((reverse===(key==='R'))?straight(upper,apex):straight(lower,apex))(t,reverse));
  front['armhole-front-'+key]=mirror(frontArm.point);
  rear['armhole-back-'+key]=mirror(rearArm.point,-sign);
  front['shoulder-'+key]=mirror(straight(np,tip));
  rear['shoulder-'+key]=mirror(straight(np,rearTip),-sign);
  front['square-front-'+key]=mirror(straight(np,[neckWidth,bottomY]));
  pieces.set('sleeve-'+key,sleeve(key,sign));
 }
 return pieces;
}
