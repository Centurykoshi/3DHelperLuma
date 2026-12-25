import { Vector3 } from 'three';
import { TorsoChart, type Field } from './charts';
import type { Draft, DraftCurve, DraftPanel } from './draft';
import type { TopSpec } from './garments';

type Point = [number, number];
type Style = NonNullable<TopSpec['sundress']>;
const quarterTurn = Math.PI / 2;
const path = (at: (t: number) => Point) => Array.from({ length: 81 }, (_, i) => at(i / 80));
const edge = (curve: string, reverse = false) => ({ curve, reverse });

// Front and back share the side seams and shoulder bridges. A separate neckline
// edge on each face leaves an open armhole and no centre-front closure.
export function draftSundress(spec: TopSpec, style: Style, shell: Field): Draft {
  const chart = new TorsoChart(shell);
  const nodes = new Map<string, Vector3>();
  const curves = new Map<string, DraftCurve>();
  const panels: DraftPanel[] = [];
  const curve = (name: string, from: string, to: string, points: Point[]) => {
    nodes.set(from, chart.point(...points[0], new Vector3()));
    nodes.set(to, chart.point(...points.at(-1)!, new Vector3()));
    curves.set(name, { chart, path: points, from, to, stitch: null, fold: null, lapped: false });
  };
  const hem = (a: number) => spec.hem + spec.hemRise * Math.sin(a) ** 2 +
    (spec.hem < 0.3 ? 0.04 * (1 + Math.cos(a)) + 0.008*Math.sin(2*a) :
      style.amplitude * 0.13 * (1 - Math.cos(a * style.flutes)));
  const arm = 1.235;
  const shoulder = (width: number) => {
    const x = width * (spec.figure === 'male' ? 1.12 : 1);
    let y = 1.7;
    for (let i = 0; i < 64; i++) y -= shell(x, y, -0.01);
    return chart.coords(new Vector3(x, y, -0.01))[1];
  };
  const [inner, outer] = style.strap.map(shoulder);
  for (const sign of [-1, 1]) {
    const a = sign * quarterTurn;
    curve('side'+sign, 'hem'+sign, 'pit'+sign, path(t => [a, hem(a) + t * (arm - hem(a))]));
    curve('strap'+sign, 'tip'+sign, 'inner'+sign, path(t => [a, outer + t * (inner - outer)]));
  }
  for (const front of [true, false]) {
    const name = front ? 'face' : 'rear';
    const centre = front ? 0 : Math.PI;
    const right = front ? 1 : -1, left = -right;
    const level = front ? style.neckline : 1.318;
    const opening = style.strap[0] * 6.45;
    for (const sign of [-1, 1]) {
      const side = sign * right;
      curve(name+'arm'+side, 'pit'+side, 'tip'+side, path(t => [
        centre + sign * (quarterTurn - 0.42 * Math.sin(Math.PI * t) ** 0.77),
        arm + (outer - arm) * t,
      ]));
      curve(name+'bridge'+side, 'inner'+side, name+'corner'+side, path(t => [
        centre + sign * (quarterTurn + (opening - quarterTurn) * Math.sin(t * quarterTurn)),
        inner + (level - inner) * t,
      ]));
    }
    curve(name+'top', name+'corner'+right, name+'corner'+left, path(t => {
      const f = 2 * t - 1;
      const dip = front ? style.dip * (style.gathers ? Math.exp(-f*f*14) : 1 - f*f) : 0.016 * (1 - f*f);
      return [centre - opening * f, level - dip + (style.gathers && front ? 0.004 * Math.sin(8*Math.PI*t) : 0)];
    }));
    curve(name+'hem', 'hem'+left, 'hem'+right, path(t => {
      const a = centre + (2*t - 1) * quarterTurn;
      return [a, hem(a)];
    }));
    const marks: DraftPanel['marks'] = [];
    if (style.gathers) {
      // Curved, dropped waist seam and two stitched gathering channels.
      for (const y of [0.934, 1.18]) {
        marks.push({ groove: true, stitched: false, path: path(t => [
          centre + (2*t-1) * quarterTurn, y - (front ? 0.026 : 0.009) * Math.sin(Math.PI*t),
        ]) });
      }
      if (front) for (const side of [-1, 1]) {
        marks.push({ groove: true, stitched: false, path: path(t => [side*0.048, 1.155 + 0.125*t]) });
      }
    } else if (!style.jacket) {
      marks.push({ groove: true, stitched: false, path: path(t => [
        centre + (2*t-1)*quarterTurn, style.release - 0.009 * Math.sin(Math.PI*t),
      ]) });
    }
    panels.push({
      name, chart, pinned: false, cuff: false, quilted: false, gather: null, shift: null,
      stiffness: (_, y) => y > 1.35 ? 2 : 1, marks,
      outline: [edge(name+'hem'), edge('side'+right), edge(name+'arm'+right), edge('strap'+right),
        edge(name+'bridge'+right), edge(name+'top'), edge(name+'bridge'+left, true),
        edge('strap'+left, true), edge(name+'arm'+left, true), edge('side'+left, true)],
    });
  }
  return { nodes, curves, panels, shell, collarFold: null, beltSeat: null, lap: null };
}

// Place an open-front jacket in the same simulation, keeping its vertices
// separate from the dress so that the two layers can slide and collide.
export function addJacket(base: Draft, jacket: Draft): void {
  const pieces = jacket.panels.filter(p => p.name !== 'placket');
  const prefix = (name: string) => 'outer-' + name;
  for (const panel of pieces) {
    const outline = panel.outline.map(({ curve, reverse }) => {
      const c = jacket.curves.get(curve)!;
      for (const key of [c.from, c.to]) base.nodes.set(prefix(key), jacket.nodes.get(key)!);
      base.curves.set(prefix(curve), { ...c, from: prefix(c.from), to: prefix(c.to),
        stitch: c.stitch ? prefix(c.stitch) : null });
      return edge(prefix(curve), reverse);
    });
    if (panel.name === 'front-L') {
      for (const y of [1.268, 1.283]) {
        panel.marks.push({ groove: true, stitched: false, path: path(t => [0.41 + t * 0.46, y + t * 0.011]) });
      }
    }
    base.panels.push({ ...panel, name: prefix(panel.name), outline, stiffness: () => 2.4 });
  }
}
