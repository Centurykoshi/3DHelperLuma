import {attachPhotoLongGores} from './photoLongGores';
import { attachGatheredTiers } from './tieredDress';
import { draftSundress, addJacket } from './sundress';
import { shirtPattern } from './shirtPattern';
import { photoKameezPaper } from './photoKameezPaper';
import { bisect } from '../math/bisect';
import { Vector3 } from 'three';
import { smoothUnion } from '../math/sdf';
import type { BodyShape } from '../torso/bodyShape';
import { limbName, torsoJoint, type TorsoFrames } from '../torso/skeleton';
import { BICEP_AT, SleeveChart, TORSO_TOP, TORSO_TOP_RADIUS, TorsoChart, type Chart, type Field } from './charts';
import { beltSeat, seatGirth } from './belt';
import { COLLAR_OPENING, type TopSpec } from './garments';

/**
 * 上衣的打版：按衣服的规格在人台上画出各片版片的轮廓。
 *
 * 先定衣服的外形（衣身：躯干外加放松量、从胸到下摆的直筒；袖子：从袖窿到袖口收细的筒），再像立裁一样在外形上画线：
 * 侧缝、肩缝、育克缝、袖窿、领口、门襟、下摆、袖底缝、袖口、领座上沿……线都画在坐标图（charts.ts）上，
 * 线与线相交处是节点。每片版片的轮廓是首尾相接的几条线；相邻两片共用同一条线，缝合处的点完全重合。
 * 衬衫的衣身、袖子、门襟由 shirtPattern.ts 平裁，这些线只决定初始摆放与缝合关系。
 *
 * 衬衫的版片（男衬衫原型）：左右前片、门襟、后片、育克、左右袖片（一片袖，袖山由袖窿的形状决定）、左右袖头、领座。
 * 大衣没有育克（肩缝在肩顶）、没有袖头，左右前片在前中交叠（FrontLap.ts）；羽绒服有育克、拉链门襟，没有袖头。
 */

/** 版片的一条边（缝线或布边）：所在坐标图上的一串参数点（足够密），首尾是节点 */
export interface DraftCurve {
  chart: Chart;
  path: [number, number][];
  /** 首尾节点：同名节点是同一个点 */
  from: string;
  to: string;
  /** 明线压在哪一片上（版片名）；不压明线为 null */
  stitch: string | null;
  /** 内收的省道只参与缝合，布面不外露缝线。 */
  dart?: boolean;
  /** 不是缝线，是一片盖在另一片上的边 */
  lapped: boolean;
  /** 不是缝线，是熨出的一道折痕：不受力时两侧的夹角离展平有多远（弧度，见 Fold），由参数 b 给出；不是折痕为 null */
  fold: ((b: number) => number) | null;
}

export interface DraftPanel {
  name: string;
  cell?: number;
  /** Optional metric paper grid spacing by row; only a flat-cut adaptive panel uses it. */
  paperCellAtV?: (v: number) => number;
  /** Exact inverse placement for analytically cut skirt gores. */
  placePaper?: (u: number,v: number) => [number, number];
  chart: Chart;
  /** 轮廓：依次的边（曲线名、是否反向），首尾相接 */
  outline: { curve: string; reverse: boolean }[];
  /** 固定在人台上（领座：衬了衬布，扣在脖子上） */
  pinned: boolean;
  /** 扣在手腕上的袖头：能顺着小臂往上滑，滑不过手 */
  cuff: boolean;
  /** 抗弯刚度相对面料的倍数（门襟、前片交叠处、领座、袖头衬了衬布），由坐标图参数和打版时的空间位置给出；与面料一样为 null */
  stiffness: ((a: number, b: number, point: Vector3) => number) | null;
  /** 裁片上各点比外形多移开的量（米，沿坐标图的参数 a、b 两个方向），由参数 (a, b) 与打版时的空间位置给出；与外形一致为 null */
  shift: ((a: number, b: number, point: Vector3) => [number, number]) | null;
  /** 被皮带勒住的地方横向收拢成裁片宽度的多少倍，由高度（参数 b）给出；不收拢为 null */
  gather: ((b: number) => number) | null;
  /** 布面上缝着的线（袋口、省道、门襟），path 为坐标图上的参数 */
  marks: { path: [number, number][]; groove: boolean; stitched: boolean }[];
  /** 绗缝（羽绒服的衣身与袖子；门襟、领座、袖头不绗） */
  quilted: boolean;
}

/** 缝合时按方向及沿线长度比例取平面坐标。同一块裁片的两条边也可以缝在一起。 */
export type PaperLine = (t: number, reverse: boolean) => [number, number];
export type Paper = Record<string, PaperLine>;
export type Measure = (curve: string) => number;

/** 上衣的各片版片与缝在上面的部件 */
export interface Draft {
  paper?: (measure: Measure) => Map<string, Paper>;
  /** 衣身的外形（翻领贴着它） */
  shell: Field;
  /** 领座上沿在绕脖子的角度 a（0 为正前方）处的点（翻领从这里翻下来）；没有领座为 null */
  collarFold: ((a: number, out: Vector3) => Vector3) | null;
  /** 皮带所在的衣身表面（见 BeltMesh）；不系皮带为 null */
  beltSeat: Float32Array | null;
  nodes: Map<string, Vector3>;
  curves: Map<string, DraftCurve>;
  panels: DraftPanel[];
  /** 左右前片交叠时压在上面、下面的版片（名）；缝门襟的为 null */
  lap: { upper: string; under: string } | null;
}

/** 衣身外形：直筒的上端（腋下）高度；直筒的下端在下摆以下这么多 */
const DRAPE_TOP = 1.3;
/** 直筒上端收成扁圆的顶，高这么多（米）：布从肩上斜着搭到胸前、肩胛，接到直筒上没有棱 */
const DRAPE_CAP = 0.16;
/** 在这一段高度里，放松量从胸前的逐渐收到只比布料的厚度多 REST_GAP：布压在肩上、围在颈根，不像胸前那样离开身体 */
const REST_FROM = 1.36;
const REST_TO = 1.46;
const REST_GAP = 0.0015;
const DRAPE_BELOW_HEM = 0.05;
/** 领口：坐标图上找领口时参数的上限（仰角约 85°） */
const NECK_LIMIT = TORSO_TOP + 1.48 * TORSO_TOP_RADIUS;
/** 曲线的参数点数（每条线；版片网格另按边长重新取样） */
const PATH_SAMPLES = 48;
/** 衬布的抗弯、抗压刚度倍率；领座、袖头是两层布夹一层硬衬，自己就立成一圈 */
const PLACKET_STIFFNESS = 3;
export const BAND_STIFFNESS = 20;
/** 衬衫领座由双层面料夹衬，能够随敞开的前襟弯折。 */
export const COLLAR_STIFFNESS = 6;
/** 大衣前中交叠处：两层呢料，里面还有挂面与黏合衬 */
const LAP_STIFFNESS = 10;
/** 版型离人台至少这么远（袖子切进肘部时退到这里） */
const SLEEVE_GAP = 0.006;
/** 加进的布从离中线这么远处起（米，沿布面：前中交叠的两层布以外），均匀摊到侧缝 */
const SPREAD_FROM = 0.035;
/** 加进的布从肩下这一高度起逐渐加宽，到胸围处加足 */
const SPREAD_TOP = 1.4;
const SPREAD_CHEST = 1.26;
/** 被皮带收拢的布在皮带上下各这么宽的一段里放开（米） */
const GATHER_BAND = 0.045;
/** 袖山加高的量到离肩关节这么远处（米）收完 */
const CAP_END = 0.14;

export function draftGarment(spec: TopSpec, body: BodyShape, frames: TorsoFrames, surface?: Field): Draft {
  const shell = surface ?? shellField(spec, body, frames);
  if(spec.photoLongGores && spec.photoNeck?.shape==='square' && spec.photoTailoring && spec.photoHip){
    // Shell remains the original current ivory garment above the hip.
    // The existing sewn bodice is truncated at its actual hip seam.
    const cutY=spec.photoHip.height,delta=cutY-spec.hem,bodice:TopSpec={...spec,
      photoLongGores:undefined,hem:cutY,hemRise:0,
      photoTailoring:{...spec.photoTailoring,hem:spec.photoTailoring.hip},
      photoBorders:spec.photoBorders?{...spec.photoBorders,hem:0}:undefined};
    const draft=draftGarment(bodice,body,frames,shell);
    for(const panel of draft.panels)if(panel.name==='front-photo'||panel.name==='back'){
      const cell=panel.paperCellAtV;
      if(cell)panel.paperCellAtV=(v:number)=>cell(v+delta);
      panel.marks=[]; // no invented horizontal decorative hip border
    }
    return attachPhotoLongGores(draft,spec);
  }

  if (spec.tailoredMaxi) {
    const { block } = spec.tailoredMaxi;
    const bodice: TopSpec = { ...spec, tailoredMaxi: undefined, block, yoke: 1.39, hem: spec.drape.waist!.height, hemRise: 0 };
    const draft = draftGarment(bodice, body, frames, shell);
    return attachGatheredTiers(draft,spec);
  }
  if (spec.sundress) {
    const dress = draftSundress(spec, spec.sundress, shell);
    if (spec.sundress.jacket) addJacket(dress, draftGarment(spec.sundress.jacket, body, frames));
    return dress;
  }
  const torso = new TorsoChart(shell);
  const square = spec.photoNeck?.shape === 'square' ? spec.photoNeck : null;
  const nodes = new Map<string, Vector3>();
  const curves = new Map<string, DraftCurve>();
  const panels: DraftPanel[] = [];
  const p = new Vector3();

  const node = (name: string, chart: Chart, [a, b]: [number, number]): [number, number] => {
    nodes.set(name, chart.point(a, b, new Vector3()));
    return [a, b];
  };
  const curve = (name: string, chart: Chart, path: [number, number][], from: string, to: string, stitch: string | null, dart = false) => {
    curves.set(name, { chart, path, from, to, stitch: spec.topstitch ? stitch : null, dart, lapped: false, fold: null });
  };
  /** 参数从 a0 到 a1 的一段（PATH_SAMPLES 个点），b 由 at(a) 给出 */
  const along = (a0: number, a1: number, at: (a: number) => number): [number, number][] =>
    Array.from({ length: PATH_SAMPLES + 1 }, (_, k) => {
      const a = a0 + ((a1 - a0) * k) / PATH_SAMPLES;
      return [a, at(a)];
    });
  const z = (a: number, b: number) => torso.point(a, b, p).z;
  const x = (a: number, b: number) => torso.point(a, b, p).x;

  // 领口：躯干坐标图上仰角一定的一圈（从胸口上方看颈根）：前中落在锁骨窝、两侧在颈根、后中在第七颈椎，前低后高。
  // 领座上沿：从领口沿脖子竖直向上 stand
  const neckS = TORSO_TOP + ((spec.collar.neckline * Math.PI) / 180) * TORSO_TOP_RADIUS;
  const standTop =
    spec.collar.stand > 0
      ? (a: number) => {
          const height = torso.point(a, neckS, p).y + spec.collar.stand;
          return bisect((b) => torso.point(a, b, p).y - height, neckS, NECK_LIMIT);
        }
      : null;
  // 下摆：前后中最低，两侧升高 hemRise（衬衫的弧形下摆），侧缝处水平
  const hemAt = (a: number) => spec.hem + spec.hemRise * Math.sin(a) ** 2;
  const { closing } = spec;
  const split = closing.style === 'placket';
  const center = (s: string) => split && s === 'R' ? 'C-R' : 'C';
  /** 前中交叠时，上层前片的边在人的哪一侧（男装左压右，边在右侧；女装相反）；缝门襟时两侧都有边 */
  const lapSide = closing.style === 'lap' ? (spec.figure === 'male' ? 'R' : 'L') : null;

  const sides = [
    { s: 'R', sign: -1, side: 'right' as const },
    { s: 'L', sign: 1, side: 'left' as const },
  ];
  /** 各侧的节点参数 */
  const at: Record<string, { neck: number; edgeHem: number; edgeNeck: number; yoke: number; shoulder: number; neckB?: number }> = {};
  for (const { s, sign, side } of sides) {
    // 袖窿：坐标图上的一圈，底在侧缝上（腋下），顶在肩点；前后各宽 armhole.width，上半部收窄
    const shoulder = frames.p[torsoJoint(limbName('shoulder', side))];
    // 肩点在肩关节的正上方一带
    const tip = traceDown(shell, sign * spec.armhole.shoulder, shoulder.z);
    const [tipA, tipB] = torso.coords(tip);
    const sideA = (sign * Math.PI) / 2;
    const depth = spec.armhole.depth;
    const middle = (depth + tipB) / 2, half = (tipB - depth) / 2;
    const width = spec.armhole.width / torso.radius(middle);
    const loop = (alpha: number): [number, number] => [
      sideA + ((tipA - sideA) * (1 - Math.cos(alpha))) / 2 - sign * width * Math.sin(alpha) * (1 - 0.3 * Math.max(0, -Math.cos(alpha))),
      middle - half * Math.cos(alpha),
    ];
    const loopPath = (a0: number, a1: number) => along(a0, a1, (alpha) => alpha).map(([alpha]) => loop(alpha));
    // 前片上沿（肩缝）与袖窿、领口的交点：前后位置在 spec.shoulder 处
    const shoulderAlpha = bisect((alpha) => z(...loop(alpha)) - spec.shoulder, Math.PI / 2, Math.PI);
    const neckPoint = square ? torso.coords(traceDown(shell,sign*(square.halfWidth ?? 0.104),spec.shoulder)) : null;
    const neckA = neckPoint?.[0] ?? bisect((a) => z(a, neckS) - spec.shoulder, 0, sign * Math.PI);
    const neckB = neckPoint?.[1] ?? neckS;
    // 育克缝与袖窿后侧的交点
    const yokeAlpha = spec.yoke === null ? shoulderAlpha : 2 * Math.PI - Math.acos((middle - spec.yoke) / half);
    node(`A${s}`, torso, loop(0));
    node(`S${s}`, torso, loop(shoulderAlpha));
    // 没有育克时后片直接到肩缝，袖窿后段的终点就是肩点
    const yokeNode = spec.yoke === null ? `S${s}` : `B${s}`;
    if (spec.yoke !== null) node(yokeNode, torso, loop(yokeAlpha));
    node(`N${s}`, torso, [neckA, neckB]);
    node(`H${s}`, torso, [sideA, hemAt(sideA)]);
    const front = `front-${s}`;
    const back = 'back';
    const upper = spec.yoke === null ? back : 'yoke';
    curve(`side-${s}`, torso, along(hemAt(sideA), depth, (b) => b).map(([b]) => [sideA, b]), `H${s}`, `A${s}`, back);
    if (spec.block?.dart || (square && spec.photoTailoring?.dart)) {
      const tip = node(`D${s}`, torso, [sign * 0.73, depth - 0.03]);
      const path = along(0, 1, (t) => t).map(([t]): [number, number] => [sideA + (tip[0] - sideA) * t, depth + (tip[1] - depth) * t]);
      curve(`dart-${s}`, torso, path, `A${s}`, `D${s}`, null, true);
    }
    curve(`armhole-front-${s}`, torso, loopPath(0, shoulderAlpha), `A${s}`, `S${s}`, front);
    curve(`armhole-back-${s}`, torso, loopPath(2 * Math.PI, yokeAlpha), `A${s}`, yokeNode, back);
    if (spec.yoke !== null) curve(`armhole-yoke-${s}`, torso, loopPath(yokeAlpha, shoulderAlpha), `B${s}`, `S${s}`, 'yoke');
    const shoulderPoint = loop(shoulderAlpha);
    curve(`shoulder-${s}`, torso, along(0, 1, (t) => t).map(([t]) => [neckA + (shoulderPoint[0] - neckA) * t, neckB + (shoulderPoint[1] - neckB) * t]), `N${s}`, `S${s}`, upper);
    at[s] = { neck: neckA, edgeHem: 0, edgeNeck: 0, yoke: loop(yokeAlpha)[0], shoulder: shoulderAlpha, neckB };

    // 前中的边（门襟的两边，或上层前片的一边）：竖直平面 x = ±width / 2 与衣身的交线
    if (square) { /* Single uninterrupted front panel, created after the sleeves. */ }
    else if (!lapSide || lapSide === s) {
      const edgeX = (sign * closing.width) / 2;
      const edgeAt = (b: number) => spec.openJacket ? edgeX * (0.82 + 0.5 * ramp(b, 1.22, neckS)) : edgeX;
      const onEdge = (b: number) => bisect((a) => x(a, b) - edgeAt(b), 0, sideA);
      const hemA = bisect((a) => x(a, hemAt(a)) - edgeAt(hemAt(a)), 0, sideA);
      const neckEdgeA = bisect((a) => x(a, neckS) - edgeAt(neckS), 0, neckA);
      const edgeB = neckS;
      node(`EH${s}`, torso, [hemA, hemAt(hemA)]);
      node(`EN${s}`, torso, [neckEdgeA, edgeB]);
      const path = along(hemAt(hemA), edgeB, (b) => b).map(([b]): [number, number] => [onEdge(b), b]);
      path[0] = [hemA, hemAt(hemA)];
      path[path.length - 1] = [neckEdgeA, edgeB];
      curve(`front-edge-${s}`, torso, path, `EH${s}`, `EN${s}`, split ? `placket-${s}` : 'placket');
      curve(`hem-front-${s}`, torso, along(sideA, hemA, hemAt), `H${s}`, `EH${s}`, front);
      curve(`neck-front-${s}`, torso, along(neckA, neckEdgeA, () => neckS), `N${s}`, `EN${s}`, standTop ? 'stand' : front);
      curve(`neck-center-${s}`, torso, along(neckEdgeA, 0, () => neckS), `EN${s}`, center(s), standTop ? 'stand' : 'placket');
      at[s].edgeHem = hemA;
      at[s].edgeNeck = neckEdgeA;
    } else {
      curve(`neck-front-${s}`, torso, along(neckA, 0, () => neckS), `N${s}`, 'C', standTop ? 'stand' : front);
    }

    // 袖子：袖窿一圈（从袖窿底起，与上面几段同一条线），袖底缝在袖窿底，袖口一圈
    const armhole = along(0, 2 * Math.PI, (alpha) => alpha)
      .slice(0, -1)
      .map(([alpha]) => torso.point(...loop(alpha), new Vector3()));
    const { sleeve: sleeveSpec } = spec;
    const { cap, reach } = sleeveSpec;
    const axisEnd = frames.p[torsoJoint(limbName('upperArm' in reach ? 'elbow' : 'wrist', side))];
    const span = shoulder.distanceTo(axisEnd);
    const length = ('upperArm' in reach ? span * reach.upperArm : span + reach.wrist) - sleeveSpec.band;
    const sleeve = new SleeveChart(body, shoulder, axisEnd, { armhole, bicep: sleeveSpec.bicep, end: sleeveSpec.end, length, arm: body.parts.arm[side], gap: SLEEVE_GAP });
    const cuff = sleeveSpec.band > 0 ? `cuff-${s}` : null;
    node(`E${s}`, sleeve, [0, length]);
    curve(`underarm-${s}`, sleeve, along(sleeve.armholeAt(0)[0], length, (t) => t).map(([t]) => [0, t]), `A${s}`, `E${s}`, null);
    curve(`sleeve-end-${s}`, sleeve, along(0, 2 * Math.PI, () => length), `E${s}`, `E${s}`, cuff ?? `sleeve-${s}`);
    // 袖窿沿 α 增大时 ψ 的走向：袖片的轮廓沿袖窿一圈后，袖口一圈要反过来走
    const forward = sleeve.coords(nodes.get(`S${s}`)!)[0] < Math.PI;
    const armholeOutline =
      spec.yoke === null
        ? [
            { curve: `armhole-front-${s}`, reverse: false },
            { curve: `armhole-back-${s}`, reverse: true },
          ]
        : [
            { curve: `armhole-front-${s}`, reverse: false },
            { curve: `armhole-yoke-${s}`, reverse: true },
            { curve: `armhole-back-${s}`, reverse: true },
          ];
    panels.push({
      name: `sleeve-${s}`,
      chart: sleeve,
      outline: [
        ...armholeOutline,
        { curve: `underarm-${s}`, reverse: false },
        { curve: `sleeve-end-${s}`, reverse: forward },
        { curve: `underarm-${s}`, reverse: true },
      ],
      pinned: false,
      cuff: false,
      stiffness: spec.photoBorders ? (_,t) => 1+0.7*ramp(t,length-spec.photoBorders!.cuff,length-spec.photoBorders!.cuff+0.025) : null,
      shift: cap === null ? null : (psi, t) => [
        0,
        sleeveSpec.slack * ramp(t, BICEP_AT, length) - cap * ((1 - Math.cos(psi)) / 2) * (1 - ramp(t, sleeve.armholeAt(psi)[0], CAP_END)),
      ],
      // Gather the actual flat sleeve opening into an elastic hem. The
      // cut retains the extra length; only the narrow sewn channel shrinks.
      gather: spec.sleeveGather ? (t) => 1 - (sleeveSpec.cuffEase /
        (2*Math.PI*sleeveSpec.end+sleeveSpec.cuffEase)) * ramp(t,length-0.035,length) : null,
      marks: spec.photoBorders ? [length-spec.photoBorders.cuff,length-0.014].map(t=>({
        path:along(0,2*Math.PI,()=>t), groove:false, stitched:true
      })) : [],
      quilted: spec.quilting !== null,
    });
    if (cuff) {
      const end = length + sleeveSpec.band;
      node(`F${s}`, sleeve, [0, end]);
      curve(`cuff-seam-${s}`, sleeve, along(length, end, (t) => t).map(([t]) => [0, t]), `E${s}`, `F${s}`, null);
      curve(`cuff-end-${s}`, sleeve, along(0, 2 * Math.PI, () => end), `F${s}`, `F${s}`, cuff);
      panels.push({
        name: cuff,
        chart: sleeve,
        outline: [
          { curve: `sleeve-end-${s}`, reverse: false },
          { curve: `cuff-seam-${s}`, reverse: false },
          { curve: `cuff-end-${s}`, reverse: true },
          { curve: `cuff-seam-${s}`, reverse: true },
        ],
        pinned: false,
        cuff: true,
        stiffness: () => BAND_STIFFNESS,
        shift: null,
        gather: null,
      marks: [],
        quilted: false,
      });
    }
  }

  // 前中、下摆、后领口、育克缝、领座
  if (!square) {
    node('C', torso, [0, neckS]);
    if (split) node(center('R'), torso, [0, neckS]);
  }
  const { R, L } = at;
  let rearNeck=along(L.neck,R.neck+2*Math.PI,()=>neckS);
  if(square){
    // The former constant chart-elevation semicircle wrapped an excessively
    // long path around the shoulder shell. The unseen back receives a
    // shallow *projected* scoop, with its endpoints still the same sewn
    // shoulder nodes. Keep angle unwrapped across the rear meridian.
    const left=nodes.get('NL')!,right=nodes.get('NR')!;
    const rearCoords=(p:Vector3):[number,number]=>{
      const [a,b]=torso.coords(p);return [a<0?a+2*Math.PI:a,b];
    };
    rearNeck=along(0,1,()=>0).map(([t])=>{
      if(t===0)return rearCoords(left);
      if(t===1)return rearCoords(right);
      const x=left.x+(right.x-left.x)*t;
      const y=left.y+(right.y-left.y)*t-0.052*Math.sin(Math.PI*t);
      const z=bisect(z=>shell(x,y,z),-0.42,spec.shoulder);
      return rearCoords(new Vector3(x,y,z));
    });
  }
  curve('neck-back',torso,rearNeck,'NL','NR',standTop?'stand':spec.yoke===null?'back':'yoke');
  curve('hem-back', torso, along(Math.PI / 2, (3 * Math.PI) / 2, hemAt), 'HL', 'HR', 'back');
  if (spec.yoke !== null) {
    const yoke = spec.yoke;
    curve('yoke-seam', torso, along(L.yoke, R.yoke + 2 * Math.PI, () => yoke), 'BL', 'BR', 'yoke');
  }
  const o = (curve: string, reverse = false) => ({ curve, reverse });
  const panel = (name: string, outline: DraftPanel['outline'], options: Partial<DraftPanel>) =>
    panels.push({ name, chart: torso, outline, pinned: false, cuff: false, stiffness: null, shift: null, gather: null, marks: [], quilted: false, ...options });
  const quilted = spec.quilting !== null;
  const seat = spec.belt && beltSeat(spec.belt, torso);
  const gather = seat && beltGather(spec, seat);
  /** 衣身的前后片：切展加布、皮带收拢。middle 为衣身这一面的中线所在的角度 */
  const bodice = (name: string, middle: number, outline: DraftPanel['outline'], stiffness: DraftPanel['stiffness'] = null) =>
    panel(name, outline, { shift: spreadShift(spec, torso, middle),
      stiffness: spec.photoBorders ? (a,b,p) => {
        let edge=1;
        if(square && spec.photoTailoring && name==='front-photo'){
          // A narrow facing follows the actually cut neckline. The opening
          // remains free to respond to the body rather than blanket pinned.
          const corner=nodes.get('SQL')!, width=Math.abs(corner.x), top=nodes.get('NL')!.y;
          const bottomDistance=Math.abs(p.y-corner.y), verticalDistance=Math.abs(Math.abs(p.x)-width);
          const nearBottom=Math.abs(p.x)<width+0.008 ? 1-ramp(bottomDistance,0.005,0.022):0;
          const nearSide=p.y>=corner.y-0.007&&p.y<=top+0.004 ? 1-ramp(verticalDistance,0.005,0.022):0;
          edge+=1.6*Math.max(nearBottom,nearSide);
        }else if(square && spec.photoTailoring && name==='back'){
          // Same narrow facing at the free edge, without a movable new collar.
          const aa=a<0?a+2*Math.PI:a;
          for(let i=1;i<rearNeck.length;i++){
            const [u,v]=rearNeck[i-1],[w,h]=rearNeck[i];
            if(aa>=u&&aa<=w){
              const expected=v+(h-v)*(aa-u)/Math.max(1e-9,w-u);
              edge+=0.9*(1-ramp(Math.abs(b-expected),0.005,0.020));
              break;
            }
          }
        }
        return Math.max(stiffness?.(a,b,p)??1,edge,1+0.9*ramp(b,spec.hem+spec.photoBorders!.hem,spec.hem+spec.photoBorders!.hem-0.028));
      } : stiffness,
      marks: square && spec.photoBorders ? [spec.hem+0.018,spec.hem+spec.photoBorders.hem].map(b=>({
        path:along(middle-Math.PI/2,middle+Math.PI/2,()=>b),groove:false,stitched:true
      })) : [],
      gather, quilted });
  /** 前片从侧缝起到领口的一段：侧缝、袖窿、肩缝、领口 */
  const frontSide = (s: string) => [
    o(`side-${s}`),
    ...(spec.block?.dart ? [o(`dart-${s}`), o(`dart-${s}`, true)] : []),
    o(`armhole-front-${s}`), o(`shoulder-${s}`, true), o(`neck-front-${s}`),
  ];
  /** 前片到这一侧的边为止 */
  const frontToEdge = (s: string) => bodice(`front-${s}`, 0, [...frontSide(s), o(`front-edge-${s}`, true), o(`hem-front-${s}`, true)]);
  let lap: Draft['lap'] = null;
  if (square) {
    // For a true projected square, keep the vertical sides at constant x
    // on the native body shell, and the lower boundary at constant world y.
    // Its three cut edges are real open edges rather than a painted shape.
    const shoulderR=nodes.get('NR')!, shoulderL=nodes.get('NL')!;
    const level=Math.min(shoulderR.y,shoulderL.y)-square.drop;
    const frontPoint=(x:number,y:number):[number,number] => {
      const z=bisect(z=>shell(x,y,z),spec.shoulder,0.42);
      return torso.coords(new Vector3(x,y,z));
    };
    const neckEnds:Record<string,[number,number]>={};
    for(const {s} of sides){
      const n=nodes.get(`N${s}`)!;
      const pts=along(0,1,()=>0).map(([t])=>t===0?torso.coords(n):frontPoint(n.x,n.y+(level-n.y)*t));
      const bottom=pts.at(-1)!;
      neckEnds[s]=bottom;
      node(`SQ${s}`,torso,bottom);
      curve(`square-front-${s}`,torso,pts,`N${s}`,`SQ${s}`,null);
    }
    const bottom=along(0,1,()=>0).map(([t])=>frontPoint(shoulderR.x+(shoulderL.x-shoulderR.x)*t,level));
    bottom[0]=neckEnds.R;bottom[bottom.length-1]=neckEnds.L;
    curve('square-front-bottom',torso,bottom,'SQR','SQL',null);
    curve('hem-photo-front',torso,along(Math.PI/2,-Math.PI/2,hemAt),'HL','HR','front-photo');
    bodice('front-photo',0,[
      o('side-R'),...(spec.photoTailoring?.dart?[o('dart-R'),o('dart-R',true)]:[]),o('armhole-front-R'),o('shoulder-R',true),
      o('square-front-R'),o('square-front-bottom'),o('square-front-L',true),
      o('shoulder-L'),o('armhole-front-L',true),...(spec.photoTailoring?.dart?[o('dart-L'),o('dart-L',true)]:[]),o('side-L',true),o('hem-photo-front')
    ]);
  } else if (lapSide) {
    // 上层前片越过前中线，盖到另一侧的边上
    const upper = lapSide === 'R' ? 'L' : 'R';
    curve('hem-lap', torso, along(upper === 'R' ? -Math.PI / 2 : Math.PI / 2, at[lapSide].edgeHem, hemAt), `H${upper}`, `EH${lapSide}`, `front-${upper}`);
    frontToEdge(lapSide);
    const double = (a: number, b: number) => (Math.abs(x(a, b)) < closing.width / 2 ? LAP_STIFFNESS : 1);
    bodice(`front-${upper}`, 0, [...frontSide(upper), o(`neck-center-${lapSide}`, true), o(`front-edge-${lapSide}`, true), o('hem-lap', true)], double);
    lap = { upper: `front-${upper}`, under: `front-${lapSide}` };
    // 门襟的止口与领边一样压一道明线
    Object.assign(curves.get(`front-edge-${lapSide}`)!, { stitch: lap.upper, lapped: true });
  } else if (split) {
    // 两片从同一张纸样裁出。靠衣身的一边共用前片缝线，对面的止口是独立布边。
    for (const { s } of sides) {
      frontToEdge(s);
      const other = s === 'L' ? 'R' : 'L';
      const name = `placket-${s}`;
      node(`tip-${s}`, torso, [at[other].edgeNeck, neckS]);
      node(`bottom-${s}`, torso, [at[other].edgeHem, hemAt(at[other].edgeHem)]);
      curve(`tab-${s}`, torso, along(0, at[other].edgeNeck, () => neckS), center(s), `tip-${s}`, 'stand');
      const edge = curves.get(`front-edge-${other}`)!;
      curve(`free-${s}`, torso, edge.path, `bottom-${s}`, `tip-${s}`, name);
      curve(`hem-${name}`, torso, along(at[other].edgeHem, at[s].edgeHem, hemAt), `bottom-${s}`, `EH${s}`, name);
      panel(name, [o(`hem-${name}`), o(`front-edge-${s}`), o(`neck-center-${s}`), o(`tab-${s}`), o(`free-${s}`, true)], {
        stiffness: () => PLACKET_STIFFNESS,
      });
    }
  } else {
    curve('hem-placket', torso, along(R.edgeHem, L.edgeHem, hemAt), 'EHR', 'EHL', 'placket');
    for (const s of ['R', 'L']) frontToEdge(s);
    panel('placket', [o('hem-placket'), o('front-edge-L'), o('neck-center-L'), o('neck-center-R', true), o('front-edge-R', true)], { stiffness: () => PLACKET_STIFFNESS, gather });
  }
  if (spec.yoke !== null) {
    bodice('back', Math.PI, [o('hem-back'), o('side-R'), o('armhole-back-R'), o('yoke-seam', true), o('armhole-back-L', true), o('side-L', true)]);
    panel('yoke', [o('yoke-seam'), o('armhole-yoke-R'), o('shoulder-R', true), o('neck-back', true), o('shoulder-L'), o('armhole-yoke-L', true)], { quilted });
  } else {
    bodice('back', Math.PI, [
      o('hem-back'),
      o('side-R'),
      o('armhole-back-R'),
      o('shoulder-R', true),
      o('neck-back', true),
      o('shoulder-L'),
      o('armhole-back-L', true),
      o('side-L', true),
    ]);
  }
  if (standTop) {
    // 衬衫的领座延伸到两条独立止口，前端也要分开，避免在第一颗扣子上方焊住两层。
    const neckSide = (s: string) => [
      o(`neck-front-${s}`),
      ...(!lapSide || lapSide === s ? [o(`neck-center-${s}`)] : []),
      ...(split ? [o(`tab-${s}`)] : []),
    ];
    const neckRing = [...neckSide('L').map(({ curve }) => o(curve, true)).reverse(), o('neck-back'), ...neckSide('R')];
    const end = (s: string, base: number, a: number) => {
      const top = `CT-${s}`, name = `stand-end-${s}`;
      const height = standTop(a);
      node(top, torso, [a, height]);
      // 下端保留整段门襟搭量，上端沿圆角收至翻领起点，给对侧翻下来的领片留出空间。
      const path = split
        ? along(0, Math.PI / 2, (t) => neckS + (height - neckS) * Math.sin(t))
          .map(([t, b]): [number, number] => [a + (base - a) * Math.cos(t), b])
        : along(neckS, height, (b) => b).map(([b]): [number, number] => [a, b]);
      curve(name, torso, path, split ? `tip-${s}` : 'C', top, null);
      return { top, name, a };
    };
    const left = split ? end('L', R.edgeNeck, COLLAR_OPENING) : end('L', 0, 0);
    const right = split ? end('R', L.edgeNeck, -COLLAR_OPENING) : left;
    curve('stand-top', torso, along(left.a, 2 * Math.PI + right.a, standTop), left.top, right.top, 'stand');
    panel('stand', [...neckRing, o(right.name), o('stand-top', true), o(left.name, true)], { pinned: true, stiffness: () => split ? COLLAR_STIFFNESS : BAND_STIFFNESS });
  }
  const collarFold = standTop ? (a: number, out: Vector3) => torso.point(a, standTop(a), out) : null;
  const { block } = spec;
  // Fine detail only where the flat sewn garment has bust darts, sleeve
  // compression and wrist gathering. Lower panels remain at the v6 budget.
  if(square && spec.photoTailoring) for(const panel of panels){
    if(panel.name==='front-photo'||panel.name==='back'){
      panel.cell=0.0195;panel.shift=null;
      panel.paperCellAtV=(v:number) => 0.0195-0.0055*ramp(v,0.72,0.91);
    }else if(panel.name.startsWith('sleeve-')){
      panel.cell=0.0175;
      panel.paperCellAtV=(v:number)=>0.0175-0.0045*ramp(v,0.10,0.21)*(1-ramp(v,0.37,0.49));
    }
  }
  const paper = square && spec.photoTailoring ? (measure:Measure)=>photoKameezPaper(spec,measure)
    : block ? (measure: Measure) => shirtPattern(spec, block, measure) : undefined;
  return { paper, shell, collarFold, beltSeat: seat, nodes, curves, panels, lap };
}

/**
 * 衣身的外形：人台躯干（含肩，不含手臂）外加放松量，与从腋下到下摆的椭圆直筒平滑合并
 * （衣服从胸、臀直着垂下来，不贴着腰）。直筒的半宽、半厚从腋下到下摆线性过渡
 */
function shellField(spec: TopSpec, body: BodyShape, frames: TorsoFrames): Field {
  const { drape, hem, ease, fabric } = spec;
  const resting = spec.openJacket ? 0.023 : Math.min(fabric.thickness + REST_GAP, ease);
  const bottom = hem - DRAPE_BELOW_HEM;
  const girdle = GIRDLE.r.clone().setX(Math.abs(frames.p[torsoJoint(limbName('shoulder', 'right'))].x) + GIRDLE.r.x);
  return (x, y, z) => {
    const { waist } = drape;
    const lower = waist && y < waist.height;
    const from = lower ? waist.radii : drape.top;
    const to = lower ? drape.hem : waist?.radii ?? drape.hem;
    const style = spec.sundress;
    const start = lower ? style?.release ?? waist.height : DRAPE_TOP;
    const end = lower ? hem : waist?.height ?? hem;
    const progress = Math.min(Math.max((start - y) / (start - end), 0), 1);
    // The fitted mini reaches hip width early and falls nearly straight below.
    const t = style?.jacket && lower ? 1 - (1 - progress) ** 3 : progress;
    // Draft alternating gores into the initial shell so the skirt has real
    // extra circumference. Keep the waist smooth and the pleats free to move.
    let fold = 0;
    if (style && lower) {
      const angle = Math.atan2(x,z);
      const phase = angle*style.flutes + 0.54*Math.sin(3*angle+t) + 0.28*Math.sin(5*angle);
      fold = style.amplitude * t*(1.58-0.58*t) * (Math.cos(phase) + 0.14*Math.sin(phase*2));
    }
    const hip=lower?spec.photoHip:undefined;
    const fromRadii=hip && y<hip.height?hip.radii:from;
    const toRadii=hip && y>=hip.height?hip.radii:to;
    const fitT=hip ? y>=hip.height?ramp(y,waist!.height,hip.height):ramp(y,hip.height,hem):t;
    let a = fromRadii[0] + (toRadii[0] - fromRadii[0]) * fitT + fold;
    let b = fromRadii[1] + (toRadii[1] - fromRadii[1]) * fitT + fold;
    const silhouette=spec.photoSilhouette;
    if(silhouette && waist){
      // Ease under the bust only, retaining the sleeve-cap/shoulder profile.
      // Local high-hip taper ends above the knee/leg-clearance-critical zone.
      const ease=ramp(y,1.215,waist.height)*ramp(y,0.91,waist.height);
      const hip=ramp(y,1.10,0.90)*ramp(y,0.72,0.90);
      const smooth=(t:number)=>t*t*(3-2*t);
      a+=silhouette.waistEase[0]*smooth(ease)-silhouette.hipTaper[0]*smooth(hip);
      b+=silhouette.waistEase[1]*smooth(ease)-silhouette.hipTaper[1]*smooth(hip);
    }
    // 椭圆的距离近似（同人台的椭球）
    const capHeight = style ? 0.108 : DRAPE_CAP;
    const cap = Math.max(y - DRAPE_TOP, 0) / capHeight;
    const k0 = Math.hypot(x / a, z / b, cap);
    const k1 = Math.hypot(x / (a * a), z / (b * b), cap / capHeight);
    const tube = Math.max(k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b), bottom - y);
    const loose = ease + (resting - ease) * ramp(y, REST_FROM, REST_TO);
    const trunk = smoothUnion(body.distance(x, y, z, body.parts.trunk) - loose, tube, style ? 0.022 : 0.05);
    // 肩带：布从肩胛、胸大肌直接搭到三角肌上，不贴进腋窝前后的凹处
    const gx = x / girdle.x, gy = (y - GIRDLE.c.y) / girdle.y, gz = (z - GIRDLE.c.z) / girdle.z;
    const g0 = Math.sqrt(gx * gx + gy * gy + gz * gz);
    const g1 = Math.hypot(gx / girdle.x, gy / girdle.y, gz / girdle.z);
    const shell = style ? trunk : smoothUnion(trunk, (g0 * (g0 - 1)) / g1, GIRDLE_BLEND);
    if (spec.openJacket) return shell - 0.009;
    if (style?.gathers) {
      const front = ramp(z, 0, 0.085);
      const bust = ramp(y, 1.175, 1.225) * ramp(y, 1.36, 1.29);
      const waistBand = ramp(y, 0.93, 1) * ramp(y, 1.22, 1.16);
      return shell - front * (0.008 * bust * (1 + Math.cos(x * 128)) +
        0.006 * waistBand * (1 + Math.sin(y * 108 + x * x * 125 + x * 7)));
    }
    if(spec.measuredTorsoFit){
      // Measured native trunk around underbust/abdomen only. A positive
      // distance correction can only remove excess cloth from the original
      // shell, never push it out or shrink the body. Fade out before the
      // actual native armhole (1.282m) and before leg-root transition.
      const u=ramp(y,1.00,1.09),v=ramp(y,1.28,1.18);
      const smooth=(t:number)=>t*t*(3-2*t),w=spec.measuredTorsoFit.strength*smooth(u)*smooth(v);
      return shell+w*Math.max(0,body.distance(x,y,z,body.parts.trunk)-spec.measuredTorsoFit.gap-shell);
    }
    return shell;
  };
}

/** 前后左右每一片加进的布在高度 b 处多宽（米） */
function spreadWidth({ spread, hem, drape }: TopSpec, b: number): number {
  if (!spread) return 0;
  const chest = spread.chest * ramp(-b, -SPREAD_TOP, -SPREAD_CHEST);
  const t = ramp(-b, -(drape.waist?.height ?? SPREAD_CHEST), -hem);
  return chest + t * spread.hem;
}

/**
 * 切展：中线两侧的裁片各向外移开，移开的量从中线旁到侧缝均匀增加到加进的宽度。
 * 布要摊开：集中加在一条线上，皮带一勒就总在那里鼓出一道褶，左右对称；摊开了，褶落在哪里由布自己决定
 */
function spreadShift(spec: TopSpec, torso: TorsoChart, middle: number): DraftPanel['shift'] {
  if (!spec.spread || (spec.spread.chest === 0 && spec.spread.hem === 0)) return null;
  return (a, b) => {
    const turn = Math.atan2(Math.sin(a - middle), Math.cos(a - middle));
    return [Math.sign(turn) * spreadWidth(spec, b) * ramp(Math.abs(turn), SPREAD_FROM / torso.radius(b), Math.PI / 2), 0];
  };
}

/** 皮带勒住的布：衣身一圈（前后片、门襟）在皮带下收拢到它的围度，往上往下逐渐放开 */
function beltGather(spec: TopSpec, seat: Float32Array): DraftPanel['gather'] {
  const { height, girth, width } = spec.belt!;
  const around = seatGirth(seat) + 4 * spreadWidth(spec, height);
  return (b) => {
    const t = 1 - ramp(Math.abs(b - height), width / 2, width / 2 + GATHER_BAND);
    return 1 - (1 - girth / around) * t * t * (3 - 2 * t);
  };
}

/**
 * 衣身外形上的肩带：横跨两肩的扁椭球（版型姿态的人体空间），填平腋窝前后、肩胛与三角肌之间的凹处。
 * 半宽比肩关节再宽出 r.x。衣服在那里是绷着搭过去的；也让躯干的坐标图在袖窿外处处连续（射线不会从后背跳到三角肌的背面）
 */
const GIRDLE = { c: new Vector3(0, 1.37, -0.02), r: new Vector3(0.07, 0.1, 0.11) };
const GIRDLE_BLEND = 0.04;

/** t 从 from 到 to 时由 0 线性增到 1，两端之外不变 */
export const ramp = (t: number, from: number, to: number) => Math.min(Math.max((t - from) / (to - from), 0), 1);

/** 从上方竖直向下找到外形的表面（肩顶） */
function traceDown(field: Field, x: number, z: number): Vector3 {
  let y = 1.9;
  for (let k = 0; k < 200; k++) {
    const d = field(x, y, z);
    if (Math.abs(d) < 1e-6) break;
    y -= d;
  }
  return new Vector3(x, y, z);
}
