import type { Draft } from './draft';
import type { TopSpec } from './garments';
import { bindPoint, type Sewn } from './panelMesh';

// Each trim point rides a triangle in its own pattern piece. The offset from
// that triangle describes the roll of the fabric without adding solver mass.
export interface DressTrim {
  source: Uint32Array;
  weights: Float32Array;
  lift: Float32Array;
  index: Uint32Array;
}

export function buildDressTrim(spec: TopSpec, draft: Draft, sewn: Sewn): DressTrim {
  const style = spec.sundress!;
  const source: number[] = [], weights: number[] = [], lift: number[] = [], index: number[] = [];
  function onPanel(name: string) {
    const p = draft.panels.findIndex(panel => panel.name === name);
    const { vertices, triangles } = sewn.panels[p];
    const plane = vertices.flatMap(id => draft.panels[p].chart.coords(sewn.points[id]));
    return (cols: number, rows: number, point: (u:number,t:number)=>[number,number,number]) => {
      for (let j=0;j<=rows;j++) for (let i=0;i<=cols;i++) {
        const [x,y,h] = point(i/cols,j/rows);
        const {a,b,c,wa,wb,wc} = bindPoint(triangles,plane,x,y);
        const w = [wa,wb,wc].map(n => Math.max(0,n));
        const sum = w[0]+w[1]+w[2];
        source.push(vertices[a],vertices[b],vertices[c]);
        weights.push(...w.map(n=>n/sum));
        const k = lift.length;
        lift.push(h);
        if(i && j) index.push(k-cols-2,k-cols-1,k, k-cols-2,k,k-1);
      }
    };
  }
  const wave = (t:number) => Math.sin(Math.PI*t);
  if (style.jacket) {
    for (const side of ['L','R']) {
      const strip = onPanel('outer-front-'+side);
      const edge = draft.curves.get('outer-front-edge-'+side)!.path;
      const sign = Math.sign(edge[0][0]);
      // Two folded pieces meet at a V-shaped notch below the shoulder.
      for (const collar of [false,true]) strip(9,18,(u,t)=>{
        const v = collar ? 0.76 + 0.22*t : 0.19 + 0.57*t;
        const f = v*(edge.length-1), i = Math.floor(f);
        const [a,b] = edge[i].map((n,k)=>n+(edge[i+1][k]-n)*(f-i));
        const width = collar ? 0.43-0.16*t : 0.016+0.414*t;
        return [a+sign*u*width,b+u*(collar ? 0.034-0.044*t : 0.014*t),
          0.003+0.009*u+0.007*wave(u)];
      });
    }
  } else {
    const strip = onPanel('face');
    if (style.gathers) {
      for (const s of [-1,1]) {
        strip(5,16,(u,t)=>[s*(0.03+0.09*t+0.04*wave(2*t)+0.05*u),
          1.27-(s===1?0.168:0.13)*t+0.006*u,0.007+0.01*wave(t)]);
        strip(6,18,(u,t)=>[s*(0.29+0.065*u)*wave(t),
          1.267+0.022*wave(2*t)+0.01*u,0.014+0.013*wave(t)]);
      }
    } else if (spec.hem < 0.3) {
      // Bias-cut waterfall folds narrowing into the front waist seam.
      for(const s of [-1,1]) strip(12,34,(u,t)=>[
        s*(0.16+0.43*t+u*(0.22+0.45*t)),
        style.release-0.009-t*(0.77-0.24*u**2+0.032*s+0.035*wave(u)),
        0.003+t*(0.019*(1-u)+0.014*wave(3*u)+0.016*wave(u))]);
    } else {
      strip(48,6,(u,t)=>[(u-0.5)*Math.PI,style.release-0.016+0.044*t-0.016*wave(u),
        0.003+0.004*wave(t)]);
      for(const s of [-1,1]) {
        strip(6,14,(u,t)=>[0.68+s*(0.33+u*0.12)*wave(t),
          1.044+0.035*wave(2*t)+0.022*u,0.011+0.018*wave(t)]);
        strip(6,16,(u,t)=>[0.68+s*(0.22*t+0.16*u),1.05-(0.15+s*0.027)*t+0.013*u,
          0.008+0.01*wave(t)]);
      }
    }
  }
  return {source:Uint32Array.from(source),weights:Float32Array.from(weights),
    lift:Float32Array.from(lift),index:Uint32Array.from(index)};
}
