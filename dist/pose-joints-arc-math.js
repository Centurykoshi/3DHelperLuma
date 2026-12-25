/* Modified from Cloth Lab arcs.ts and PoseHandles.ts, copyright 2026 moayuisuda (Apache-2.0).
 * Original notice and license: ./cloth-lab/credits/NOTICE and ./cloth-lab/credits/LICENSE.
 */
import {MathUtils} from './three.js';
export const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function projectShare(a,b,p){
 const dx=b.x-a.x,dy=b.y-a.y;
 return MathUtils.clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
}
export function pointAlong(line,t){
 const i=Math.min(Math.floor(t),line.length-2);
 return {x:MathUtils.lerp(line[i].x,line[i+1].x,t-i),y:MathUtils.lerp(line[i].y,line[i+1].y,t-i)};
}
export function distanceTo(line,p){
 let best=Infinity;
 for(let i=1;i<line.length;i++){
  const s=projectShare(line[i-1],line[i],p);
  best=Math.min(best,apart(pointAlong(line,i-1+s),p));
 }
 return best;
}
export function slideAlong(line,t,p,detour){
 const last=line.length-1,following=(at,way)=>way>0?Math.floor(at)+1:Math.ceil(at)-1;
 const distance=at=>apart(pointAlong(line,at),p);
 const nearest=(at,way)=>{
  const to=following(at,way),a=pointAlong(line,at),b=pointAlong(line,to);
  return MathUtils.lerp(at,to,projectShare(a,b,p));
 };
 const roomy=t<last/2?1:-1;
 const slide=way=>{
  let best=t;
  for(let at=t;at!==(way>0?last:0)&&distance(at)<=distance(best)+detour;at=following(at,way)){
   const next=nearest(at,way);if(distance(next)<distance(best))best=next;
  }
  return best;
 };
 const preferred=slide(roomy),other=slide(-roomy);
 return preferred!==t&&distance(preferred)<=distance(other)+12?preferred:other;
}
export function gripSide(line,t,way,ring){
 const start=ring?0:12,farthest=ring?60/4:Infinity,side=[];
 let from=pointAlong(line,t),walked=0;
 for(let k=way>0?Math.floor(t)+1:Math.ceil(t)-1;line[k]&&walked<64&&Math.abs(k-t)<=farthest;k+=way){
  const to=line[k],length=apart(from,to),at=along=>pointAlong([from,to],(along-walked)/length);
  if(walked<=start&&walked+length>start)side.push(at(start));
  if(walked+length>start)side.push(walked+length>64?at(64):to);
  walked+=length;from=to;
 }
 return side;
}
/** Degenerate projected segments get no pointer arrow (not NaN in SVG). */
export function usableGrip(points){
 const out=[];
 for(const p of points)if(Number.isFinite(p.x)&&Number.isFinite(p.y)&&(!out.length||apart(out.at(-1),p)>1e-4))out.push(p);
 return out;
}
export function directionAt(line){
 const [a,b]=line.slice(-2),l=apart(a,b);return {x:(b.x-a.x)/l,y:(b.y-a.y)/l};
}
export const pathOf=line=>line.map(({x,y},i)=>(i?'L':'M')+x+' '+y).join('');
export function headOf(line){
 const {x,y}=line.at(-1),d=directionAt(line);
 return pathOf([{x:x+9*d.x,y:y+9*d.y},{x:x-3*d.x-6*d.y,y:y-3*d.y+6*d.x},{x:x-3*d.x+6*d.y,y:y-3*d.y-6*d.x}])+'Z';
}
