/* Modified in Skirt Lab: optional skirt presentation controls. Apache-2.0, see NOTICE. */
import { Plane, Vector3, type Camera } from 'three';
import { pointerRay } from './pointerRay';
import {cameraModifier,pinchDelta,type PinchDelta,type TouchPoint} from './PullGesture';
import type { ClothGrab } from '../garment/clothProtocol';
import { GRIP_SPEED, stepDuration } from '../garment/clothTime';
import type { DressedForm } from '../garment/DressedForm';

/** 只保留指针的最新目标。按实际派发的模拟时间消费行程，避免快拖松手时丢掉未算的部分。 */
export class GripMotion {
  private readonly reached = new Vector3();
  private readonly goal = new Vector3();
  private released = false;

  constructor(private readonly grab: ClothGrab) {}

  move(delta: Vector3): void {
    this.goal.copy(delta);
  }

  finish(radius: number): void {
    this.released = true;
    // 指针可能移到画布外。仅补走衣物自身尺度内的行程，遇到阻挡也不等待布面追上。
    this.goal.sub(this.reached).clampLength(0, radius).add(this.reached);
  }

  sample(dt: number): ClothGrab | null {
    const gap = this.goal.distanceTo(this.reached);
    if (this.released && !gap) return null;
    const travel = GRIP_SPEED * stepDuration(dt);
    if (gap <= travel) this.reached.copy(this.goal);
    else this.reached.lerp(this.goal, travel / gap);
    this.reached.toArray(this.grab.offset);
    return this.grab;
  }
  diagnostics(){return {id:this.grab.id,vertices:[...this.grab.vertices],weights:[...this.grab.weights],target:this.goal.toArray(),sampled:this.reached.toArray(),released:this.released};}
}

/** 只在按下时拾取。拖动过程中始终抓着同一块布，指针越过身体轮廓也不换层。 */
export class ClothDrag {
  private readonly plane = new Plane();
  private readonly start = new Vector3();
  private pointer: number | null = null;
  private serial = 0;
  private motion: GripMotion | null = null;
  private pointerType='';
  private touchPoint:TouchPoint|null=null;
  private on=false;
  private pinch=new Map<number,TouchPoint>();
  private previousPhase='idle';
  private sampleCount=0;
  get phase(){return this.pinch.size?'pinching':this.pointer!==null?'holding':this.motion?'settling':this.on&&!this.cameraReady()?'viewing':'idle';}
  cameraChanged(){this.status();}
  private status(){
    const phase=this.phase;if(phase===this.previousPhase)return;
    this.previousPhase=phase;
    this.canvas.dispatchEvent(new CustomEvent('cloth-pull-state',{detail:phase,bubbles:true}));
  }
  diagnostics(){
    const grip=this.motion?.diagnostics()??null;
    let displayed:number[]|null=null;
    if(grip&&this.model.dressed){
      const point=new Vector3(),result=new Vector3();
      grip.vertices.forEach((v,i)=>{this.model.cloth.getVertexPosition(v,point);this.model.cloth.localToWorld(point);this.model.root.worldToLocal(point);result.addScaledVector(point,grip.weights[i]);});
      displayed=result.sub(this.start).toArray();
    }
    return {phase:this.phase,enabled:this.on,activePointer:this.pointer,pinchPointers:this.pinch.size,grabCount:this.serial,sampleCount:this.sampleCount,grip,displayed};
  }
  private consume(e:PointerEvent){e.stopImmediatePropagation();e.preventDefault();}
  private pair():[TouchPoint,TouchPoint]|null{const pts=[...this.pinch.values()];return pts.length>=2?[pts[0],pts[1]]:null;}

  private get camera(): Camera { return typeof this.sourceCamera === 'function' ? this.sourceCamera() : this.sourceCamera; }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly sourceCamera: Camera | (() => Camera),
    private readonly model: DressedForm,
    private readonly onPinch:(delta:PinchDelta)=>void=()=>{},
    private readonly cameraReady:()=>boolean=()=>true,
  ) {
    // 在 OrbitControls 之前截获命中布面的主键，空白处和其他按键仍交给镜头。
    canvas.addEventListener('pointermove',e=>this.move(e),true);
    canvas.addEventListener('pointerup',e=>{
      if(this.pinch.has(e.pointerId)){
        this.consume(e);this.pinch.delete(e.pointerId);
        if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
        this.status();return;
      }
      if(e.pointerId!==this.pointer)return;
      this.move(e);this.motion?.finish(this.model.cloth.boundingSphere?.radius??0);
      this.detach();this.status();
    },true);
    for(const name of ['pointercancel','lostpointercapture'] as const)canvas.addEventListener(name,e=>{
      if(this.pointer===e.pointerId||this.pinch.has(e.pointerId))this.release();
    },true);
    canvas.addEventListener('wheel',()=>{if(this.pointer!==null||this.motion)this.release();},true);
    window.addEventListener('blur',()=>this.release());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.release();});
  }

  set enabled(on: boolean) {
    if(this.on===on)return;this.on=on;
    this.canvas.classList.toggle('pullable', on);
    if (on){this.canvas.addEventListener('pointerdown', this.begin, true);this.status();}
    else {
      this.canvas.removeEventListener('pointerdown', this.begin, true);
      this.release();
    }
  }

  sample(dt: number): ClothGrab | null {
    if (!this.motion) return null;
    const grab = this.motion.sample(dt);
    if(grab)this.sampleCount++;else{this.motion=null;this.status();}
    return grab;
  }

  /** 取消、切换姿势或换衣时，旧网格上的拖动全部失效。 */
  release(): void {
    this.motion=null;const ids=[...this.pinch.keys()];this.pinch.clear();
    this.detach();for(const id of ids)if(this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id);this.status();
  }

  private detach(releaseCapture=true): void {
    const id = this.pointer;
    if (id === null) return;
    this.pointer = null;this.pointerType='';this.touchPoint=null;
    this.canvas.classList.remove('pulling');
    if (releaseCapture&&this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
  }

  private readonly begin = (e: PointerEvent): void => {
    if(!this.on||!this.model.root.visible||!this.model.dressed)return;
    if(this.pinch.size){
      if(e.pointerType==='touch'){this.consume(e);this.pinch.set(e.pointerId,{x:e.clientX,y:e.clientY});this.canvas.setPointerCapture(e.pointerId);}
      return;
    }
    if(this.pointer!==null){
      if(e.pointerType==='touch'&&this.pointerType==='touch'&&e.pointerId!==this.pointer&&this.touchPoint){
        this.consume(e);this.pinch.set(this.pointer,this.touchPoint);this.pinch.set(e.pointerId,{x:e.clientX,y:e.clientY});
        this.motion=null;this.detach(false);this.canvas.setPointerCapture(e.pointerId);this.status();
      }else this.consume(e);
      return;
    }
    if(!e.isPrimary||cameraModifier(e))return;
    if(!this.cameraReady()){this.status();return;}
    this.motion=null;this.status();
    const hit = this.model.pickCloth(pointerRay(this.canvas, this.camera, e));
    if (!hit?.face || !hit.barycoord) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    this.pointer = e.pointerId;this.pointerType=e.pointerType;
    if(e.pointerType==='touch')this.touchPoint={x:e.clientX,y:e.clientY};
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.classList.add('pulling');
    this.plane.setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new Vector3()), hit.point);
    this.model.root.worldToLocal(this.start.copy(hit.point));
    const { a, b, c } = hit.face;
    this.motion = new GripMotion({ id: ++this.serial, vertices: [a, b, c], weights: hit.barycoord.toArray(), offset: [0, 0, 0] });this.status();
  };

  private move(e: PointerEvent): void {
    if(this.pinch.has(e.pointerId)){
      this.consume(e);const before=this.pair();this.pinch.set(e.pointerId,{x:e.clientX,y:e.clientY});const after=this.pair();
      if(before&&after)this.onPinch(pinchDelta(before,after));return;
    }
    if (!this.motion || e.pointerId !== this.pointer) return;
    this.consume(e);if(this.pointerType==='touch')this.touchPoint={x:e.clientX,y:e.clientY};
    const point = pointerRay(this.canvas, this.camera, e).ray.intersectPlane(this.plane, new Vector3());
    if (!point) return;
    this.motion.move(this.model.root.worldToLocal(point).sub(this.start));
  }
}
