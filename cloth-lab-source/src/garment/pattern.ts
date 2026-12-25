import {LongGoreChart} from './photoLongGores';
import {PELVIS} from '../torso/skeleton';
import { buildDressTrim } from './dressTrim';
import { Vector3 } from 'three';
import { BodyShape } from '../torso/bodyShape';
import { createTorsoPose, torsoPoseFromAngles } from '../torso/joints';
import { torsoAnglesFromSpec } from '../torso/presets';
import { FIGURES, perFigure, type Figure } from '../torso/figures';
import { createFrames, torsoForwardKinematics, type TorsoFrames } from '../torso/skeleton';
import { INFLUENCES, type SkinWeights } from '../torso/skinning';
import { beltSeat, buildBelt, seatGirth, type BeltMesh } from './belt';
import type { ClothPattern } from './clothTopology';
import { TorsoChart } from './charts';
import { assemblePlacket } from './placket';
import { layOut, type CutSheet } from './cut';
import { draftGarment } from './draft';
import { draftTrousers } from './draftTrousers';
import type { Lap } from './FrontLap';
import type { GarmentSpec, TopSpec } from './garments';
import { sew, type PanelMesh, type Sewn } from './panelMesh';
import type { SkirtDrape } from './skirtDrape';
import { OPENING, buildSkirt } from './skirts';
import { buildCollar, buttonHeights, nearestVertex, placeButtons, type SkinnedTrim } from './trims';
import { waistChart } from './waist';

/**
 * 版型姿态：双臂侧抬 40°，两腿各向外分开 9°（A 字形）。衣服在这个姿态下打版、缝合：袖子与衣身、两条裤腿都分开，腋下、裆下留出空间。
 * 人台网格也在这个姿态下绑定（蒙皮的绑定姿态），手臂垂下时腋下的余量自然堆出褶子
 */
export const PATTERN_ANGLES = torsoAnglesFromSpec({ both: { shoulder: { sideways: 40 }, hip: { sideways: 9 } } });
// Keep both feet inside the single skirt when binding a dress.
const DRESS_ANGLES = torsoAnglesFromSpec({ both: { shoulder: { sideways: 40 } } });
export const patternFrames = perFigure((figure) => torsoForwardKinematics(torsoPoseFromAngles(figure.half === 'upper' && figure.grounded ? DRESS_ANGLES : PATTERN_ANGLES, createTorsoPose()), createFrames(figure)));

/** 缝好的衣服（版型姿态下）与模拟所需的附加数据 */
export interface GarmentMesh extends ClothPattern {
  /** 裁片对应的人台 */
  figure: Figure;
  /** First outer-layer triangle, before subdivision. */
  dressTrim?: import('./dressTrim').DressTrim;
  jacketStart?: number;
  /** 裙身按腰头展开的坐标，仅裙装有。 */
  skirt?: SkirtDrape;
  /** 顶点位置（人体空间，版型姿态）：各片版片缝在一起，缝线上的点两片共用 */
  positions: Float32Array;
  /** 网格的边长（米） */
  cell: number;
  /** 裁片图的大小与各片的轮廓、明线、绗线（画缝线用，SeamTexture） */
  sheet: CutSheet;
  /** 每个三角形所属的版片 */
  panel: Uint8Array;
  /** 每个顶点 4 个蒙皮关节与权重（版型姿态绑定）：固定点的位置、各点允许偏离的锚点由它得到 */
  joints: Uint16Array;
  weights: Float32Array;
  /** 各点的锚点在版型姿态下的位置（按各点的蒙皮跟随人台），与各点离它的最大距离（米）：衣服再怎么甩也不会脱离人台 */
  anchors: Float32Array;
  leash: Float32Array;
  /** 各顶点离人台的距离（版型姿态，米）：布料向内最多能移动多远（见 ClothSolver 的后挡）；裙子不跟着腿，没有后挡，为无穷大 */
  clearance: Float32Array;
  /** 翻领（trims.ts）；没有翻领为 null */
  collar: SkinnedTrim | null;
  standTop: readonly number[];
  /** 钉纽扣的裁片顶点 */
  buttons: Uint32Array;
  /** 皮带；不系为 null */
  belt: BeltMesh | null;
  /** 左右前片的交叠；缝门襟的为 null */
  lap: Lap | null;
}

/** 贴身的衣服各点离锚点（蒙皮跟随人台的位置）的最大距离（米） */
export const TETHER = 0.12;

export function garmentFigure(spec: GarmentSpec): Figure {
  if (spec.half === 'lower') return FIGURES.lower;
  return (spec.drape.waist ? FIGURES.dress : FIGURES.upper)[spec.figure];
}

/**
 * 由规格做出一件缝好的衣服：
 *   1. 打版：在人台上画出各片版片的轮廓线（上衣 draft.ts，西裤 draftTrousers.ts）；裙子直接在平面上裁（skirts.ts）；
 *   2. 缝合（panelMesh.ts）：每条线按网格边长等距取点，相邻两片共用；平裁直接在纸样上剖分，立裁先展平，得到布料的静止形状（ClothSolver）；
 *   3. 蒙皮权重、锚点、离人台的距离，与翻领、纽扣、皮带。
 */
export function buildGarment(spec: GarmentSpec): GarmentMesh {
  const figure = garmentFigure(spec);
  const frames = patternFrames(figure);
  const body = new BodyShape(figure).setPose(frames);
  if (spec.half === 'upper') return buildTop(spec, figure, body, frames);
  const { cell, quilting } = spec;
  if (spec.style === 'trousers') {
    const sewn = sew(draftTrousers(spec, body, frames), cell);
    const band = { height: spec.waist.top - spec.waist.width / 2, ...spec.belt };
    const seat = beltSeat(band, waistChart(spec.waist, body));
    const belt = buildBelt({ ...band, girth: seatGirth(seat) }, seat, body);
    const sheet = layOut([...sewn.panels, belt], quilting);
    return { figure, cell, ...join(sewn), ...fitted(sewn.points, body), sheet, ...PLAIN, belt };
  }
  const { hang, skirt, ...sewn } = buildSkirt(spec, body);
  const sheet = layOut(sewn.panels, quilting);
  const mesh = join(sewn);
  // 裙腰开口处扣一粒扣子
  const { top, width } = spec.waist;
  const button = nearestVertex(mesh.positions, waistChart(spec.waist, body).point(OPENING + BUTTON_INSET, top - width / 2, new Vector3()));
  return { figure, cell, ...mesh, ...hang, skirt, sheet, ...PLAIN, buttons: Uint32Array.of(mesh.cut.vertex.indexOf(button)) };
}

/** 裙腰的扣子离开口多远（弧度，绕腰） */
const BUTTON_INSET = 0.1;

/** 没有翻领、纽扣、皮带、交叠的前片 */
const PLAIN = { fasteners: [], overlap: new Uint32Array(), standTop: [], collar: null, buttons: new Uint32Array(), belt: null, lap: null };

function buildTop(spec: TopSpec, figure: Figure, body: BodyShape, frames: TorsoFrames): GarmentMesh {
  const draft = draftGarment(spec, body, frames);
  const sewn = sew(draft, spec.cell);
  // 没有领座时，领口一圈固定
  if (spec.collar.stand === 0) for (const [name, ids] of sewn.curves) if (name.startsWith('neck-')) for (const v of ids) sewn.pinned.add(v);
  if (spec.sundress) {
    for (const [key, ids] of sewn.curves) {
      if (key.startsWith('strap') || key.startsWith('outer-neck-') || key.endsWith('top')) {
        for (const v of ids) sewn.pinned.add(v);
      }
    }
  }
  const collar = buildCollar(spec, draft.shell, body, draft.collarFold);
  const belt = spec.belt && buildBelt(spec.belt, draft.beltSeat!, body);
  const sheet = layOut([...sewn.panels, ...[collar, belt].filter((piece) => piece !== null)], spec.quilting);
  const mesh = join(sewn);
  const pieceOf = (name: string) => draft.panels.findIndex((p) => p.name === name);
  const { points, panels } = sewn;
  const { index } = mesh;
  const heights = spec.buttons ? buttonHeights(spec, draft.nodes.get('C')!.y) : [];
  const split = spec.closing.style === 'placket';
  const { fasteners, overlap } = split
    ? assemblePlacket(spec, heights, points, index, panels[pieceOf('placket-L')], panels[pieceOf('placket-R')])
    : { fasteners: [], overlap: new Uint32Array() };

  // 分层后再记录位置和蒙皮，衣身和袖窿共用点始终绑定躯干，避免举手牵起腰侧。
  points.forEach((p, i) => p.toArray(mesh.positions, i * 3));
  const binding = new Uint32Array(points.length).fill(body.parts.all);
  draft.panels.forEach(({ chart }, i) => {
    if (chart instanceof TorsoChart) for (const v of panels[i].vertices) binding[v] = body.parts.trunk;
  });
  const hang = fitted(points, body, binding);
  // Let the skirt swing further than the fitted bodice without loosening cuffs.
  const waist = spec.drape.waist;
  if (waist) points.forEach((p, i) => {
    if (binding[i] === body.parts.trunk && p.y < waist.height) {
      hang.leash[i] += (waist.height - p.y) * 0.65;
    }
  });
  // The annular lower cloth is sewn to the real hip seam but otherwise
  // hangs like native Long skirt. Preserve every shared rim vertex and
  // existing neckline/cuff anchor; no additional fixed point.
  if(spec.photoLongGores){
    const marked=new Set<number>(),anchor=new Vector3();
    draft.panels.forEach(({chart},i)=>{
      if(!(chart instanceof LongGoreChart))return;
      for(const v of panels[i].vertices){
        const p=points[v];
        if(marked.has(v)||p.y>=chart.topY-1e-5)continue;marked.add(v);
        chart.anchor(p,anchor).toArray(hang.anchors,v*3);
        hang.joints.fill(PELVIS,v*INFLUENCES,(v+1)*INFLUENCES);
        hang.weights.fill(0,v*INFLUENCES,(v+1)*INFLUENCES);hang.weights[v*INFLUENCES]=1;
        hang.leash[v]=p.distanceTo(anchor)*1.03+TETHER;
        hang.clearance[v]=Infinity;
      }
    });
  }
  let buttons = split ? Uint32Array.from(fasteners, (f) => f.center) : placeButtons(heights, mesh.positions);
  if (spec.sundress?.jacket) {
    const front = panels[pieceOf('outer-front-L')].vertices;
    buttons = Uint32Array.from([1.113,1.185], y => {
      const score = (id:number) => (points[id].x-0.06)**2+(points[id].y-y)**2;
      return front.reduce((a,b)=>score(a)<score(b)?a:b);
    });
  }
  return {
    fasteners,
    overlap,
    standTop: spec.collar.stand ? sewn.curves.get('stand-top')! : [],
    figure,
    cell: spec.cell,
    ...mesh,
    ...hang,
    dressTrim: spec.sundress ? buildDressTrim(spec,draft,sewn) : undefined,
    jacketStart: spec.sundress?.jacket ? mesh.panel.findIndex(i => draft.panels[i].name.startsWith('outer-')) : undefined,
    sheet,
    collar,
    buttons: buttons.map((v) => mesh.cut.vertex.indexOf(v)),
    belt,
    lap: draft.lap && { upper: pieceOf(draft.lap.upper), under: pieceOf(draft.lap.under), width: spec.closing.width },
  };
}

/** 各片合成一张网格。排料（layOut）会移动各片的裁片坐标，要先排好 */
function join({ points, panels, folds, pinned, cuff }: Omit<Sewn, 'curves'>) {
  const cutVertex: number[] = [], cutIndex: number[] = [], uv: number[] = [], gather: number[] = [], stiffness: number[] = [], panel: number[] = [];
  panels.forEach((mesh: PanelMesh, i) => {
    const base = cutVertex.length;
    for (const v of mesh.vertices) cutVertex.push(v);
    for (const c of mesh.uv) uv.push(c);
    for (const g of mesh.gather) gather.push(g);
    for (const t of mesh.triangles) cutIndex.push(base + t);
    for (let t = 0; t < mesh.triangles.length; t += 3) {
      panel.push(i);
      stiffness.push(mesh.triangles.slice(t, t + 3).reduce((sum, v) => sum + mesh.stiffness[v] / 3, 0));
    }
  });
  const positions = new Float32Array(points.length * 3);
  points.forEach((p, i) => p.toArray(positions, i * 3));
  const flags = (marked: ReadonlySet<number>) => Uint8Array.from(points, (_, v) => (marked.has(v) ? 1 : 0));
  return {
    positions,
    index: Uint32Array.from(cutIndex, (c) => cutVertex[c]),
    cut: { vertex: Uint32Array.from(cutVertex), index: Uint32Array.from(cutIndex), uv: Float32Array.from(uv) },
    gather: Float32Array.from(gather),
    panel: Uint8Array.from(panel),
    stiffness: Float32Array.from(stiffness),
    folds,
    pinned: flags(pinned),
    cuff: flags(cuff),
  };
}

/** 各点怎么跟着人台 */
export interface Hang extends SkinWeights, Pick<GarmentMesh, 'anchors' | 'leash' | 'clearance'> {}

/** 贴身的衣服：各点跟着离它最近的骨骼，离自己在人台上原来的位置不远 */
function fitted(points: Vector3[], body: BodyShape, binding?: Uint32Array): Hang {
  const n = points.length;
  const joints = new Uint16Array(n * INFLUENCES), weights = new Float32Array(n * INFLUENCES);
  points.forEach((p, i) =>
    body.skin(p.x, p.y, p.z, binding?.[i]).forEach(([joint, w], k) => {
      joints[i * INFLUENCES + k] = joint;
      weights[i * INFLUENCES + k] = w;
    }),
  );
  return {
    joints,
    weights,
    anchors: Float32Array.from(points.flatMap((p) => [...p])),
    leash: new Float32Array(n).fill(TETHER),
    clearance: Float32Array.from(points, (p, i) => body.distance(p.x, p.y, p.z, binding?.[i])),
  };
}
