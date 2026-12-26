/* Modified in Skirt Lab: optional skirt presentation controls. Apache-2.0, see NOTICE. */
import { MathUtils, Plane, Vector3, type Camera } from 'three';
import { tr } from '../i18n';
import { clothingTab, poseFigure, setTorsoAngles, shownHalf, type AppState, type DressedHalf, type Store } from '../state';
import { BodyShape } from '../torso/bodyShape';
import { HALVES, perFigure, type Figure, type Half } from '../torso/figures';
import { TORSO_DOFS, TORSO_LOWER, TORSO_UPPER, type TorsoAngles } from '../torso/joints';
import { ARC_STEP, apart, distanceTo, dofArc, handleAxes, draggedPoint, pointAlong, ringThrough, slideAlong, type Carried, type ScreenPoint } from '../torso/arcs';
import { follow } from '../torso/orbit';
import { FULL_PELVIS_HANDLE, HANDLES, reach, torsoFrames, type Handle } from '../torso/reach';
import { TORSO_PARENT, torsoJoint, type TorsoFrames } from '../torso/skeleton';
import { watch } from './controls';
import { FULL_BODY_POINTS, activeFullBodyPoint, fullBodyAction, fullBodyBoneParent, fullBodyPointPosition, nearestFullBodyPoint, type FullBodyPoint } from '../torso/fullBodyPoints';
import { pointerRay } from './pointerRay';

/** 人体空间与场景之间的换算 */
export interface BodySpace {
  toScene(figure: Figure, p: Vector3, out: Vector3): Vector3;
  toBody(figure: Figure, p: Vector3, out: Vector3): Vector3;
}

interface Drag {
  pointerId: number;
  handle: Handle;
  activeJoint: number;
  half: Half;
  full: boolean;
  figure: Figure;
  angleRef: TorsoAngles;
  allowMove: boolean;
  marker: FullBodyPoint | null;
  startPointer: ScreenPoint;
  started: boolean;
  /** 沿圆弧、圆环拖动时所转的自由度与拖着的点；直接拖圆点为 null */
  along: { dof: number; point: Carried } | null;
  /** 指针 → 关节角度。按下时姿势不变：按住边缘拖动，点不会跳到指针下 */
  pose(e: PointerEvent): TorsoAngles;
}

const SVG = 'http://www.w3.org/2000/svg';
/** 圆点的半径、可点按的半径（像素）：后者照顾手指 */
const DOT = 7;
const GRAB = 20;
/** 圆点两侧加粗显示的一截：从离圆点多远到多远（沿弧，像素），文字离箭头尖的距离 */
const GRIP_START = 12;
const GRIP_END = 64;
const LABEL_GAP = 18;
/** 圆环上加粗显示的一截：从正对镜头处往两边各这么多（弧度），不绕到骨头背面 */
const RING_GRIP = MathUtils.degToRad(60);
/**
 * 沿弧拖动时越得过的小弯（像素，见 slideAlong）。圆环小，侧对着镜头时前后两半相隔只有几个像素，
 * 不许绕远，否则会从前面跳到背面
 */
const ARC_DETOUR = 12;
const RING_DETOUR = 2;
/** 两头的箭头在画面上近于这么多（像素）时只画余地大的一头：弧侧对着镜头，来回两半重叠 */
const HEADS_APART = 24;
/** 按下与松开相距不到这么多（像素）算点击 */
const CLICK_SLOP = 5;
/** 判断圆点是否被躯干挡住时，向镜头走多远、每步至少走多远（米） */
const SIGHT = 0.6;
const SIGHT_STEP = 0.008;

/**
 * 微调姿势时叠在画面上的关节点与骨架线：拖动圆点，手臂、腿、躯干随之摆动（见 reach.ts），同时在面板上选中对应的关节；
 * 选中的关节带着圆弧，每条对应面板上的一根滑杆：弧是只转这一个自由度时圆点走的路线，两端是活动极限，沿着它拖（见 arcs.ts）。
 * 扭转时圆点不动，画成套在骨头上的圆环，沿着环拖。
 * 被躯干挡住的部分画成虚线，分得出前后。
 * 画在画布之上的 SVG 里，不进入场景：截图里没有它，圆点与圆弧以外的地方照常旋转画面。
 */
export class PoseHandles {
  private get camera(): Camera { return typeof this.sourceCamera === 'function' ? this.sourceCamera() : this.sourceCamera; }
  readonly element = svg('svg', { class: 'pose-handles' });
  // The original cropped modes retain their exact original distal handles.
  // Full Body now renders one distinct marker for each actual physical anchor.
  private readonly dots = [
    ...HALVES.flatMap(half => HANDLES[half].map(handle => ({half:half as Half|'full',handle,marker:null as FullBodyPoint|null}))),
    ...FULL_BODY_POINTS.map(marker => ({half:'full' as const,handle:marker.drag,marker})),
  ].map(({half,handle,marker}) => {
    const bone=svg('line',{class:'pose-bone'});
    const grab=svg('circle',{class:'pose-grab',r:marker?18:GRAB});
    const dot=svg('circle',{class:'pose-dot',r:marker?6:DOT});
    if(marker){
      const title=svg('title',{});title.textContent=marker.label+' — '+marker.hint;
      grab.append(title);grab.setAttribute('aria-label',marker.label+'. '+marker.hint);
      grab.setAttribute('role','button');grab.dataset.posePoint=marker.id;
      grab.dataset.poseSelect=String(marker.select.joint);grab.dataset.poseDrag=String(marker.drag.joint);
      dot.dataset.posePointVisual=marker.id;
    }
    return {half,handle,marker,bone,grab,dot,depth:0};
  });
  private pickedPoint:string|null=null;
  private activeChannel:Half|'full'|null=null;
  private readonly arcs = Array.from({ length: Math.max(...this.dots.map((d) => handleAxes(d.handle).length)) }, () => {
    const group = svg('g', {});
    const ring = svg('path', { class: 'ring' });
    const range = { front: svg('path', { class: 'range' }), behind: svg('path', { class: 'range behind' }) };
    const grip = svg('path', { class: 'grip' });
    const heads = svg('path', { class: 'head' });
    const label = svg('text', {});
    const grab = svg('path', { class: 'pose-grab' });
    group.append(ring, range.behind, range.front, grip, heads, label, grab);
    /** 整条有效弧线此刻在画面上的位置；没有画出来时为空 */
    const reachable: ScreenPoint[] = [];
    return { group, ring, range, grip, heads, label, grab, reachable };
  });
  private readonly bodyOf = perFigure((figure) => new BodyShape(figure));
  private drag: Drag | null = null;

  constructor(
    private readonly store: Store<AppState>,
    private readonly sourceCamera: Camera | (() => Camera),
    private readonly space: BodySpace,
    canvas: HTMLElement,
    private readonly displayedFull?:()=>TorsoFrames|null,
  ) {
    const { dots, arcs } = this;
    // 圆点的命中层在弧线上方，弧经过脚尖或另一只脚时仍能选中圆点。
    this.element.append(...dots.map((d) => d.bone), ...arcs.map((a) => a.group), ...dots.map((d) => d.grab), ...dots.map((d) => d.dot));
    for (const { grab,marker } of dots) {
      grab.addEventListener('pointerdown', e=>{
        const point=this.nearestDot(e);
        this.begin(point.handle,null,e,point.marker);
      });
      if(marker)grab.addEventListener('keydown',e=>{
        if(!this.visible||clothingTab(this.store.get())!=='full'||this.drag||!['Enter',' '].includes(e.key))return;
        e.preventDefault();this.pickedPoint=marker.id;
        this.store.update(s=>s.garment.upper.editing=marker.select.joint);
      });
    }
    for (const [k, { grab, label }] of arcs.entries()) {
      grab.addEventListener('pointerdown', (e) => {
        if (this.selected) this.begin(this.selected, this.nearestArc(e), e);
      });
      label.addEventListener('pointerdown', (e) => {
        const selected = this.selected;
        const axis = selected && handleAxes(selected)[k];
        if (axis) this.begin(selected, axis.index, e);
      });
    }
    // 拖动中弧线会重绘或隐藏。由稳定的 SVG 根节点捕获，只有按下的那根指针能继续拖动。
    this.element.addEventListener('pointermove', (e) => this.move(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.element.addEventListener(type, (e) => {
        if (this.drag?.pointerId === e.pointerId) this.release();
      });
    }
    window.addEventListener('blur', () => this.release());
    this.deselectOnClick(canvas);
    watch(store, s=>{
      const half=shownHalf(s),full=half!==null&&clothingTab(s)==='full',channel=full?'full':half;
      if(channel!==this.activeChannel){this.activeChannel=channel;this.pickedPoint=null;}
      if(this.drag&&(!this.visible||half!==this.drag.half||full!==this.drag.full||
        s.garment[this.drag.half].editing!==this.drag.activeJoint||
        (this.drag.full&&(poseFigure(s,this.drag.half)!==this.drag.figure||
         s.garment[this.drag.half].angles!==this.drag.angleRef))))this.release();
      this.element.toggleAttribute('hidden',!this.visible);
      const editing=half===null?null:s.garment[half].editing;
      const currentPoint=full?(this.drag?.started&&this.drag.marker?this.drag.marker.id:activeFullBodyPoint(editing,this.pickedPoint)):null;
      for(const {half:of,handle,marker,bone,grab,dot} of dots){
        const shown=channel===of;
        grab.toggleAttribute('hidden',!shown);dot.toggleAttribute('hidden',!shown);
        bone.toggleAttribute('hidden',!shown||!!marker&&fullBodyBoneParent(marker)<0);
        dot.classList.toggle('active',shown&&(marker?marker.id===currentPoint:handle.joint===editing));
        if(marker){
          grab.setAttribute('tabindex',shown&&this.visible?'0':'-1');
          grab.setAttribute('aria-pressed',String(shown&&marker.id===currentPoint));
        }
      }
    });
  }

  private get visible(): boolean {
    const s = this.store.get();
    return shownHalf(s) !== null && s.garment.fineTuning;
  }

  /** 画面上的是哪半身：只在看得见关节点时用 */
  private get half(): Half {
    return shownHalf(this.store.get())!;
  }

  private get figure(): Figure {
    return poseFigure(this.store.get(), this.half);
  }

  private get dressed(): Readonly<DressedHalf> {
    return this.store.get().garment[this.half];
  }

  /** 选中的关节所对应的圆点；没有选中时为 undefined */
  private get selected(): Handle | undefined {
    const { editing } = this.dressed;
    return clothingTab(this.store.get()) === 'full' ? fullBodyAction(editing) : HANDLES[this.half].find(h=>h.joint===editing);
  }

  /** Only new Full Body gestures are gated during actual displayed-frame lag.
   * Existing captures keep behaving responsively as their own native updates
   * settle. Taps may still select a physical anchor while the model settles. */
  private alignedFull(target:TorsoFrames,displayed:TorsoFrames|null):boolean {
    return !!displayed&&displayed.figure===target.figure&&
      !displayed.p.some((p,i)=>p.distanceToSquared(target.p[i])>.015**2)&&
      !displayed.q.some((q,i)=>q.angleTo(target.q[i])>.075);
  }

  /** 每帧调用：圆点与圆弧跟随镜头与姿势 */
  update(): void {
    if (!this.visible) return;
    const full=clothingTab(this.store.get())==='full';
    const target=torsoFrames(this.figure,this.dressed.angles,this.dressed.seat);
    const displayed=full&&this.displayedFull ? this.displayedFull() : null;
    // Full Body dots follow the exact currently drawn solved mannequin, not a
    // future target that can lead the cloth while a pose is settling.
    if(full&&this.displayedFull&&(!displayed||displayed.figure!==this.figure)){
      if(this.drag?.full)this.release();
      this.element.toggleAttribute('hidden',true);return;
    }
    this.element.toggleAttribute('hidden',false);
    const frames=displayed??target,p=frames.p;
    this.bodyOf(this.figure).setPose(frames);
    const eye=this.space.toBody(this.figure,this.camera.position,new Vector3());
    for(const d of this.dots){
      const {half,handle,marker,bone,grab,dot}=d;
      if(half!==(full?'full':this.half))continue;
      const actual=marker?fullBodyPointPosition(marker,frames,new Vector3()):p[handle.end];
      const to=this.project(actual);
      const parent=marker?fullBodyBoneParent(marker):TORSO_PARENT[handle.end];
      if(parent>=0){const from=this.project(p[parent]);write(bone,{x1:from.x,y1:from.y,x2:to.x,y2:to.y});}
      for(const circle of [grab,dot])write(circle,{cx:to.x,cy:to.y});
      d.depth=this.space.toScene(this.figure,actual,new Vector3()).project(this.camera).z;
      const hidden=(marker?marker.anchor:handle.end)!==NECK&&this.occluded(actual,eye);
      for(const el of [bone,dot])el.classList.toggle('behind',hidden);
    }
    // Native angle arcs are generated from the requested pose. Do not overlay
    // detached target arcs on a visibly different solver frame. Keep active
    // arc drag itself intact, no body/cloth state or timing changed.
    const waiting=full&&!!this.displayedFull&&!this.alignedFull(target,displayed);
    this.element.dataset.poseWaiting=String(waiting);
    if(full)for(const {marker,grab} of this.dots)if(marker){
      const title=grab.querySelector<SVGTitleElement>('title');
      const label=marker.label+' — '+marker.hint+(waiting?' Pose settling: tap selects; start dragging once aligned.':'');
      if(title&&title.textContent!==label)title.textContent=label;
    }
    if(waiting&&!this.drag?.along){for(const a of this.arcs){a.group.toggleAttribute('hidden',true);a.reachable.length=0;}}
    else this.placeArcs(eye);
  }

  /** 选中的圆点上的圆弧；拖动时只留下正在拖的那一条，并标出角度 */
  private placeArcs(eye: Vector3): void {
    const { selected, drag, figure } = this;
    const state = this.store.get();
    const { angles, seat } = this.dressed;
    const dofs = selected ? handleAxes(selected) : [];
    this.arcs.forEach(({ group, ring, range, grip, heads, label, grab, reachable }, k) => {
      reachable.length = 0;
      const shown = !!dofs[k] && (!drag || drag.along?.dof === dofs[k].index);
      group.toggleAttribute('hidden', !shown);
      if (!shown) return;
      const { index: dof, key, axis } = dofs[k];
      const twist = dofs[k].twist && dofs[k].joint === selected!.joint;
      const value = angles[dof];
      const point = drag?.along?.point ?? draggedPoint(figure, selected!, angles, dof, eye, seat);
      const arc = dofArc(figure, point, angles, dof, seat);
      const line = arc.map((p) => this.project(p));
      const circle = twist ? ringThrough(figure, point, angles, seat) : null;
      /** 圆环绕到骨头另一侧的一半也算在后面：手臂不挡视线（occluded 只看躯干） */
      const beyond = (p: Vector3) => !!circle && sight.subVectors(eye, circle.center).dot(fromCenter.subVectors(p, circle.center)) < 0;
      const hidden = arc.map((p) => beyond(p) || this.occluded(p, eye));
      const pieces = (behind: boolean) => line.slice(1).map((p, i) => ((hidden[i] && hidden[i + 1]) === behind ? pathOf([line[i], p]) : '')).join('');
      const t = positionOn(line, dof, value);
      // 余地大的一头在前
      const sides = ([1, -1] as const).map((way) => gripSide(line, t, way, !!twist));
      if (t > (line.length - 1) / 2) sides.reverse();
      const [main, other] = sides;
      // 弧正对着镜头缩成一点时拖不了
      group.toggleAttribute('hidden', main.length < 2);
      if (main.length < 2) return;
      const tip = main[main.length - 1];
      const open = other.length > 1 && apart(tip, other[other.length - 1]) > HEADS_APART ? [main, other] : [main];
      reachable.push(...line);
      const along = directionAt(main);
      write(group, { class: `pose-arc axis-${'xyz'[axis]}` });
      write(ring, { d: circle ? pathOf(circle.line.map((p) => this.project(p))) : '' });
      write(range.front, { d: pieces(false) });
      write(range.behind, { d: pieces(true) });
      write(grip, { d: open.map(pathOf).join('') });
      write(grab, { d: pathOf(line) });
      write(heads, { d: open.map(headOf).join('') });
      write(label, { x: tip.x + along.x * LABEL_GAP, y: tip.y + along.y * LABEL_GAP, 'text-anchor': Math.abs(along.x) < 0.5 ? 'middle' : along.x > 0 ? 'start' : 'end' });
      const name = selected === FULL_PELVIS_HANDLE && key === 'flexion' ? 'Front / back tilt' :
        selected === FULL_PELVIS_HANDLE && key === 'lateral' ? 'Side tilt' :
        tr((m) => m.garment.dofs[dofs[k].joint === selected!.joint ? key : 'swing'])(state);
      label.textContent = drag ? `${name} ${Math.round(MathUtils.radToDeg(value))}°` : name;
    });
  }

  /** 人体空间中的点在画面上的位置（像素） */
  private project(p: Vector3): ScreenPoint {
    const { clientWidth: w, clientHeight: h } = this.element;
    this.space.toScene(this.figure, p, point).project(this.camera);
    return { x: ((point.x + 1) / 2) * w, y: ((1 - point.y) / 2) * h };
  }

  /** 从 p 朝镜头看去，是否被躯干挡住（人体空间，沿距离场步进） */
  private occluded(p: Vector3, eye: Vector3): boolean {
    const body = this.bodyOf(this.figure);
    sight.subVectors(eye, p).normalize();
    for (let t = 0; t < SIGHT; ) {
      point.copy(p).addScaledVector(sight, t);
      const d = body.distance(point.x, point.y, point.z, body.parts.trunk);
      if (d < 0) return true;
      t += Math.max(d, SIGHT_STEP);
    }
    return false;
  }

  /** 在圆点、圆弧以外的地方点一下，取消选择；按着拖动是在旋转画面，不算 */
  private deselectOnClick(canvas: HTMLElement): void {
    let pressed: ScreenPoint = { x: 0, y: 0 };
    canvas.addEventListener('pointerdown', (e) => (pressed = { x: e.clientX, y: e.clientY }));
    canvas.addEventListener('click', (e) => {
      if (this.visible && this.selected && apart(pressed, { x: e.clientX, y: e.clientY }) < CLICK_SLOP) this.store.update((s) => (s.garment[this.half].editing = null));
    });
  }

  cancelPointer():void {this.release()}

  private release(): void {
    if (!this.drag) return;
    const {pointerId,marker,started}=this.drag;
    this.drag=null;
    if(this.element.hasPointerCapture(pointerId))this.element.releasePointerCapture(pointerId);
    // On release, show the actually edited articulation, not a stale distinct
    // distal point. Taps that selected a waist/chest alias remain highlighted.
    if(marker&&started&&clothingTab(this.store.get())==='full'){
      const editing=this.dressed.editing;
      if(marker.select.joint!==editing)this.pickedPoint=null;
      const selected=activeFullBodyPoint(editing,this.pickedPoint);
      for(const d of this.dots)if(d.marker){
        const active=d.marker.id===selected;
        d.dot.classList.toggle('active',active);d.grab.setAttribute('aria-pressed',String(active));
      }
    }
  }

  private begin(handle: Handle, dof: number | null, e: PointerEvent, marker: FullBodyPoint | null = null): void {
    if (this.drag || !e.isPrimary || e.button !== 0) return;
    const half=this.half,full=clothingTab(this.store.get())==='full',figure=this.figure,angleRef=this.dressed.angles;
    const allowMove=!full||!this.displayedFull||this.alignedFull(torsoFrames(figure,angleRef,this.dressed.seat),this.displayedFull());
    // No invisible stale arc can initiate a rotation during solver lag.
    if(full&&!allowMove&&!marker)return;
    e.preventDefault();this.element.setPointerCapture(e.pointerId);
    const {pointerId}=e,start=[...angleRef],selectedJoint=marker?.select.joint??handle.joint;
    if(marker)this.pickedPoint=marker.id;
    const common={pointerId,handle,activeJoint:selectedJoint,half,full,figure,angleRef,allowMove,marker,startPointer:{x:e.clientX,y:e.clientY},started:!marker};
    if(dof===null)this.drag={...common,along:null,pose:allowMove?this.dragDot(handle,start,e):()=>start};
    else {
      const point=draggedPoint(this.figure,handle,start,dof,this.space.toBody(this.figure,this.camera.position,new Vector3()),this.dressed.seat);
      this.drag={...common,along:{dof,point},pose:this.dragAlong(point,start,dof,e)};
    }
    this.store.update(s=>s.garment[half].editing=selectedJoint);
  }

  /** One physical marker per anchor in Full Body; overlap resolved geometrically,
   * not by duplicated distal/anchor DOM nodes. Cropped modes keep original pick. */
  private nearestDot(e:PointerEvent){
    const {left,top}=this.element.getBoundingClientRect(),full=clothingTab(this.store.get())==='full';
    const active=this.dots.filter(d=>d.half===(full?'full':this.half));
    const x=e.clientX-left,y=e.clientY-top;
    if(full)return nearestFullBodyPoint(active.map(d=>({value:d,x:d.dot.cx.baseVal.value,y:d.dot.cy.baseVal.value,depth:d.depth,id:d.marker!.id})),x,y);
    const distance=(d:typeof active[number])=>Math.hypot(d.dot.cx.baseVal.value-x,d.dot.cy.baseVal.value-y);
    return active.reduce((a,b)=>distance(a)<=distance(b)?a:b);
  }

  /** 指针下的圆弧所转的自由度：两条弧在圆点附近挨得很近，可点按的范围重叠，取最近的 */
  private nearestArc(e: PointerEvent): number {
    const { left, top } = this.element.getBoundingClientRect();
    const pointer = { x: e.clientX - left, y: e.clientY - top };
    const dofs = handleAxes(this.selected!);
    const far = dofs.map((_, k) => distanceTo(this.arcs[k].reachable, pointer));
    return dofs[far.indexOf(Math.min(...far))].index;
  }

  /** 沿圆弧、圆环拖动：指针移动多少，拖着的点在画面上就跟着移动多少，落到弧上最近的地方 */
  private dragAlong(point: Carried, start: TorsoAngles, dof: number, from: PointerEvent): Drag['pose'] {
    const detour = point.joint === TORSO_DOFS[dof].joint && TORSO_DOFS[dof].twist ? RING_DETOUR : ARC_DETOUR;
    const line = dofArc(this.figure, point, start, dof, this.dressed.seat).map((p) => this.project(p));
    let t = positionOn(line, dof, start[dof]);
    const at = pointAlong(line, t);
    return (e) => {
      t = slideAlong(line, t, { x: at.x + e.clientX - from.clientX, y: at.y + e.clientY - from.clientY }, detour);
      const value = MathUtils.lerp(TORSO_LOWER[dof], TORSO_UPPER[dof], t / (line.length - 1));
      return this.dressed.angles.map((a, i) => (i === dof ? value : a));
    };
  }

  /** 直接拖圆点：指针在经过它、与画面平行的平面里走到哪里，点就转到那个方向上（见 follow） */
  private dragDot(handle: Handle, start: TorsoAngles, from: PointerEvent): Drag['pose'] {
    const { p } = torsoFrames(this.figure, start, this.dressed.seat);
    const at = p[handle.end].clone(), pivot = p[TORSO_PARENT[handle.end]].clone();
    const origin = this.space.toScene(this.figure, at, new Vector3());
    const plane = new Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new Vector3()), origin);
    const offset = origin.clone().sub(this.pointerOn(plane, from));
    const eye = this.space.toBody(this.figure, this.camera.position, new Vector3());
    return (e) => {
      const pointer = this.space.toBody(this.figure, this.pointerOn(plane, e).add(offset), new Vector3());
      const target = follow(at, pivot, eye, pointer, HANDLES.upper.includes(handle) || handle === FULL_PELVIS_HANDLE);
      return reach(this.figure, handle, start, this.dressed.angles, target, this.dressed.seat);
    };
  }

  private move(e: PointerEvent): void {
    if (!this.drag || this.drag.pointerId !== e.pointerId) return;
    if (!(e.buttons & 1)) return this.release();
    const drag=this.drag;
    // A gesture begun against a visually lagged pose is selection-only for its
    // entire capture. A fresh down gesture after alignment is required.
    if(!drag.allowMove)return;
    // A tap selects the physical anchor's actual native joint without moving
    // anything. Dragging beyond click slop switches to the joint that really
    // drives the original reachable child (e.g. elbow movement uses shoulder).
    if(!drag.started){
      if(apart(drag.startPointer,{x:e.clientX,y:e.clientY})<CLICK_SLOP)return;
      drag.started=true;drag.activeJoint=drag.handle.joint;
    }
    const angles=drag.pose(e);
    this.store.update(s=>{
      if(drag.marker)s.garment[drag.half].editing=drag.activeJoint;
      setTorsoAngles(s,drag.half,angles);
      drag.angleRef=s.garment[drag.half].angles;
    });
  }

  /** 指针所指的、平面上的点（场景空间）。平面正对镜头、在镜头前方，总有交点 */
  private pointerOn(plane: Plane, e: PointerEvent): Vector3 {
    return pointerRay(this.element, this.camera, e).ray.intersectPlane(plane, new Vector3())!;
  }
}

const NECK = torsoJoint('neck');

/** 自由度 dof 为 value 时，圆点在弧上的位置 */
const positionOn = (line: readonly ScreenPoint[], dof: number, value: number) => MathUtils.inverseLerp(TORSO_LOWER[dof], TORSO_UPPER[dof], value) * (line.length - 1);

/** 弧上从拖着的点（位置 t）往一边、可以拖的那一截；没有余地时为空。圆弧让开圆点，圆环上没有圆点，从 t 处画起 */
function gripSide(line: readonly ScreenPoint[], t: number, way: 1 | -1, ring: boolean): ScreenPoint[] {
  const start = ring ? 0 : GRIP_START;
  const farthest = ring ? RING_GRIP / ARC_STEP : Infinity;
  const side: ScreenPoint[] = [];
  let from = pointAlong(line, t), walked = 0;
  for (let k = way > 0 ? Math.floor(t) + 1 : Math.ceil(t) - 1; line[k] && walked < GRIP_END && Math.abs(k - t) <= farthest; k += way) {
    const to = line[k], length = apart(from, to);
    const at = (along: number) => pointAlong([from, to], (along - walked) / length);
    if (walked <= start && walked + length > start) side.push(at(start));
    if (walked + length > start) side.push(walked + length > GRIP_END ? at(GRIP_END) : to);
    walked += length;
    from = to;
  }
  return side;
}

/** 折线末端的方向（单位向量） */
function directionAt(line: readonly ScreenPoint[]): ScreenPoint {
  const [a, b] = line.slice(-2);
  const length = apart(a, b);
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
}

const pathOf = (line: readonly ScreenPoint[]) => line.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');

/** 折线末端的箭头 */
function headOf(line: readonly ScreenPoint[]): string {
  const { x, y } = line[line.length - 1], d = directionAt(line);
  return `${pathOf([{ x: x + 9 * d.x, y: y + 9 * d.y }, { x: x - 3 * d.x - 6 * d.y, y: y - 3 * d.y + 6 * d.x }, { x: x - 3 * d.x + 6 * d.y, y: y - 3 * d.y - 6 * d.x }])}Z`;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  write(el, attrs);
  return el;
}

function write(el: Element, attrs: Record<string, string | number>): void {
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
}

const point = new Vector3();
const sight = new Vector3();
const fromCenter = new Vector3();
