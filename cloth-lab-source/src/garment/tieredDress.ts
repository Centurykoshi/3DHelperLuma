import { Vector3 } from 'three';
import { TorsoChart } from './charts';
import type { Draft, DraftPanel, Paper, PaperLine } from './draft';
import type { TopSpec } from './garments';

type Point = [number,number];
const line = (fn:(t:number)=>Point) => Array.from({length:73},(_,i)=>fn(i/72));
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
function paperLength(line:PaperLine):number {
  let prev=line(0,false),length=0;
  for(let i=1;i<=128;i++){
    const p=line(i/128,false);length+=Math.hypot(p[0]-prev[0],p[1]-prev[1]);prev=p;
  }
  return length;
}
type Gore={name:string;rim:string;bottom:string;left:string;right:string;
  a:number;b:number;topY:number;bottomY:number;factor:number;panel:DraftPanel};

/** One or more actual cut-and-sewn skirt tiers. Each ring is shared by adjacent
 * tiers and each new tier has extra paper circumference at its upper edge.
 * Native rest lengths gather that edge rather than painting on folds. */
export function attachGatheredTiers(draft:Draft,spec:TopSpec):Draft {
  const shape=spec.tailoredMaxi!, levels=[spec.drape.waist!.height,...shape.tiers!.joins,spec.hem];
  const full=shape.tiers!.fullness,chart=new TorsoChart(draft.shell),oldPaper=draft.paper!;
  if (full.length!==levels.length-1 || levels.some((y,i)=>i>0&&y>=levels[i-1])) throw new Error('Invalid tiered dress levels');
  const gores:Gore[]=[];
  let rims=['hem-front-L','hem-back','hem-front-R','hem-placket'];
  for(let tier=0;tier<full.length;tier++){
    const topY=levels[tier],bottomY=levels[tier+1],next:string[]=[];
    for(let sector=0;sector<rims.length;sector++){
      const rim=rims[sector],upper=draft.curves.get(rim)!;
      const a=upper.path[0][0],b=upper.path.at(-1)![0];
      const name='tier-'+tier+'-'+sector,bottom=name+'-rim';
      const left='tier-edge-'+tier+'-'+upper.from,right='tier-edge-'+tier+'-'+upper.to;
      const lower=(n:string)=>'tier-node-'+tier+'-'+n;
      for(const [k,n,x] of [[left,upper.from,a],[right,upper.to,b]] as const){
        if(draft.curves.has(k))continue;
        draft.nodes.set(lower(n),chart.point(x,bottomY,new Vector3()));
        draft.curves.set(k,{chart,from:n,to:lower(n),path:line(t=>[x,topY+(bottomY-topY)*t]),stitch:null,fold:null,lapped:false});
      }
      // The next tier will share exactly these rim vertices. A topstitched
      // join is visually legible, but its spare fabric acts through rest lengths.
      draft.curves.set(bottom,{chart,from:lower(upper.from),to:lower(upper.to),
        path:line(t=>[a+(b-a)*t,bottomY]),stitch:tier<full.length-1?name:null,fold:null,lapped:false});
      const factor=sector===3?1.03:full[tier];
      const panel:DraftPanel={name,chart,cell:shape.skirtCell,pinned:false,cuff:false,quilted:false,stiffness:null,marks:[],shift:null,
        gather:y=>{const t=clamp((topY-y-0.003)/0.043);return 1-(1-1/factor)*(1-t*t*(3-2*t));},
        outline:[{curve:rim,reverse:false},{curve:right,reverse:false},{curve:bottom,reverse:true},{curve:left,reverse:true}]};
      const fine=shape.waistCell??shape.skirtCell,coarse=shape.skirtCell;
      panel.paperCellAtV=v=>{
        const t=clamp((-v-0.065)/0.10);
        return fine+(coarse-fine)*t*t*(3-2*t);
      };
      draft.panels.push(panel);gores.push({name,rim,bottom,left,right,a,b,topY,bottomY,factor,panel});next.push(bottom);
    }
    rims=next;
  }
  // Match both spatial rim parameters to paper arc fraction. Native seam
  // points are sampled by spatial arc length, not uniformly by polar angle.
  // Interpolate the four exact boundary parameterizations in the interior.
  const arcCache = new Map<string,(fraction:number)=>Point>();
  const arcAt=(name:string,fraction:number):Point=>{
    if(!arcCache.has(name)){
      const curve=draft.curves.get(name)!, path=curve.path;
      const p=path.map(([a,b])=>curve.chart.point(a,b,new Vector3()));
      p[0].copy(draft.nodes.get(curve.from)!);p[p.length-1].copy(draft.nodes.get(curve.to)!);
      const length=[0];for(let i=1;i<p.length;i++)length.push(length[i-1]+p[i].distanceTo(p[i-1]));
      arcCache.set(name,t=>{
        const q=clamp(t)*length[length.length-1];let lo=0,hi=length.length-1;
        while(hi-lo>1){const m=(hi+lo)>>1;if(length[m]<q)lo=m;else hi=m;}
        const w=(q-length[lo])/Math.max(1e-12,length[hi]-length[lo]);
        return [path[lo][0]+w*(path[hi][0]-path[lo][0]),path[lo][1]+w*(path[hi][1]-path[lo][1])];
      });
    }
    return arcCache.get(name)!(fraction);
  };
  draft.paper=measure=>{
    const paper=oldPaper(measure);
    for(const g of gores){
      // The previous flat panel, not just the 3D starting girth, establishes
      // the sewing length. This prevents drawing in the bodice and upper tiers.
      const upper=[...paper.values()].find(piece=>piece[g.rim]);
      const seam=upper ? paperLength(upper[g.rim]) : measure(g.rim);
      const w=seam*g.factor,wb=Math.max(w+0.002,measure(g.bottom)*1.025);
      const length=(measure(g.left)+measure(g.right))/2;
      const angle=(wb-w)/length,r0=w/angle,sign=Math.sign(g.b-g.a);
      const at=(f:number,s:number):Point=>{
        const p=sign*(f-0.5)*angle,r=r0+s*length;
        return [r*Math.sin(p),r0-r*Math.cos(p)];
      };
      const cut:Paper={[g.rim]:t=>at(t,0),[g.bottom]:t=>at(t,1),[g.left]:t=>at(0,t),[g.right]:t=>at(1,t)};
      paper.set(g.name,cut);
      g.panel.placePaper=(u,v)=>{
        const s=clamp((Math.hypot(u,r0-v)-r0)/length),f=clamp(0.5+sign*Math.atan2(u,r0-v)/angle);
        const top=arcAt(g.rim,f),bottom=arcAt(g.bottom,f);
        const left=arcAt(g.left,s),right=arcAt(g.right,s);
        return [top[0]+(bottom[0]-top[0])*s,left[1]+(right[1]-left[1])*f];
      };
    }
    return paper;
  };
  return draft;
}
