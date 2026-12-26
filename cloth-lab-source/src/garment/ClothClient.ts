import type { TorsoFrames } from '../torso/skeleton';
import { poseArrays, type ClothFailure, type ClothShape, type DressOptions, type ClothGrab, type ClothRequest, type ClothRestart, type ClothResponse, type DressedFrame, type DressedGarment, type PoseArrays } from './clothProtocol';
import type { WindState } from './Wind';
import {samePoseArrays} from '../ui/renderCadence';

/** Worker 的结果：衣服穿好后的站姿网格，之后每帧的形状 */
export interface ClothListener {
  grab(dt: number): ClothGrab | null;
  dressed(garment: DressedGarment, frame: DressedFrame, restored?: DressedFrame): void;
  stepped(frame: DressedFrame | null, immediate: boolean): void;
  unavailable(failure: ClothFailure): void;
  /** 显卡设备丢失，衣服要重新穿上 */
  lost(): void;
}

/**
 * 主线程这一侧的布料模拟：把姿态发给 Worker（cloth.worker.ts），收到结果后交给 listener。
 * 同一时刻只有一帧在 Worker 中计算：上一帧没回来时不再发，期间经过的时间累计到下一帧，消息不会越积越多，
 * Worker 算得慢时模拟按它的速度推进（每帧的子步数有上限，即慢放），主线程照常渲染
 */
export class ClothClient {
  private worker: Worker | null = null;
  /** 当前这件衣服的编号：每次 dress 加一，丢弃之前那件的结果 */
  private id = 0;
  private standing: DressedFrame | null = null;
  private restarting: ClothRestart | null = null;
  /** 以发送时的抓取和重置状态决定回帧是否立即显示。收到结果时，手可能已经松开。 */
  private inFlight: 'immediate' | 'step' | null = null;
  /** 定格时不派发已积累的动作，也不显示刚返回的结果。 */
  held = false;
  private pending: Omit<Extract<ClothRequest, { type: 'step' }>, 'grab' | 'restart'> | null = null;
  private paused = false;
  private deferred: ClothResponse[] = [];

  // At most one step can be in flight. Deliver its result only when this
  // garment owns the UI again, including failures and device loss.
  set suspended(value: boolean) {
    if (value === this.paused) return;
    this.paused = value;
    if (!value) for (const reply of this.deferred.splice(0)) this.receive(reply);
  }

  private sentAt=0;
  private stepRequests=0;
  private stepReplies=0;
  private lastStepMs=0;
  private duplicatePoses=0;
  diagnostics(){return {dressRequests:this.id,stepRequests:this.stepRequests,stepReplies:this.stepReplies,lastStepMs:this.lastStepMs,pendingPoses:this.pending?.route.length??0,duplicatePoses:this.duplicatePoses,inFlight:!!this.inFlight};}

  constructor(private readonly listener: ClothListener,private readonly workerFactory?:()=>Worker) {}

  private open(): Worker {
    const worker = this.workerFactory?.()??new Worker(new URL('./cloth.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<ClothResponse>) => {
      if (this.worker === worker) this.receive(data);
    };
    worker.onerror = (event) => {
      if (this.worker === worker) this.failed(event.message || 'Worker script failed');
    };
    worker.onmessageerror = () => {
      if (this.worker === worker) this.failed('Cannot deserialize worker response');
    };
    return worker;
  }

  /** 脚本或通信失败时废弃整个线程。下次穿衣时创建新线程，旧消息不得结束新请求。 */
  private failed(detail: string): void {
    this.worker?.terminate();
    this.worker = null;
    this.receive({ type: 'unavailable', id: this.id, failure: { reason: 'worker', detail } });
  }

  /** 穿上一件衣服：网格生成好之前（dressed 回调之前）step 不发送 */
  async dress(options: DressOptions, saved: Promise<ClothShape | undefined>): Promise<void> {
    const id = ++this.id;
    this.standing = null;
    this.restarting = null;
    this.inFlight = null;
    this.pending = null;
    const restore = await saved;
    if (id === this.id) this.send({ type: 'dress', id, ...options, restore });
  }

  /** 新网格就绪前收到的重铺请求，留给第一步执行。 */
  get drapeQueued(): boolean {
    return this.restarting === 'drape';
  }

  /** 重置与第一步一起发，丢掉在途旧帧。重铺时人台保持目标姿势，不闪回站立。 */
  restart(mode: ClothRestart): DressedFrame | null {
    this.pending = null;
    this.restarting = mode;
    return mode === 'standing' ? this.standing : null;
  }

  /** 每帧调用：人台的姿态、吹着的风、经过的时间 */
  step(frames: TorsoFrames, wind: WindState, dt: number): void {
    if (!this.standing) return;
    this.queuePose(poseArrays(frames),wind,dt);
  }

  /** Optional real-provider frame input: existing queue/flush, no legacy fake Figure.
   * Ordinary step still allocates its original poseArrays exactly once. */
  stepPose(pose:PoseArrays,wind:WindState,dt:number):void{
    if(!this.standing)return;
    this.queuePose({...pose,q:pose.q.slice(),p:pose.p.slice()},wind,dt);
  }

  private queuePose(pose:PoseArrays,wind:WindState,dt:number):void{
    // 保留相邻姿态间的路径，尤其是绕过身体的手臂。风只取最新值。
    const route = this.pending?.route ?? [];
    const last=route.at(-1);
    if(!last||last.armPreset!==pose.armPreset||!samePoseArrays(last,pose))route.push(pose);
    else this.duplicatePoses++;
    this.pending = { type: 'step', id: this.id, route, wind, dt: (this.pending?.dt ?? 0) + dt };
    this.flush();
  }

  /** An in-flight step will finish, but the next queued Full Body step must
   * use the new setting even if the reply arrives before the next UI frame. */
  setPendingWind(wind: WindState): void {
    if (this.pending) this.pending.wind = wind;
  }

  /** 上一帧返回时立即续算，省去等待下一次屏幕刷新的空档。 */
  private flush(): void {
    if (this.paused || !this.pending || this.inFlight || this.held) return;
    // 等待期间可能已经移动或松手，只在实际发送时采样。
    const grab = this.listener.grab(this.pending.dt);
    this.inFlight = grab || (this.restarting && this.restarting !== 'standing') ? 'immediate' : 'step';
    this.sentAt=performance.now();this.stepRequests++;
    this.send({ ...this.pending, restart: this.restarting, grab });
    this.restarting = null;
    this.pending = null;
  }

  private receive(data: ClothResponse): void {
    if (this.paused) {
      this.deferred.push(data);
      return;
    }
    if (data.type === 'lost') {
      this.listener.lost();
      return;
    }
    if (data.id !== this.id) return;
    if (data.type === 'unavailable') {
      this.standing = null;
      this.pending = this.inFlight = null;
      this.listener.unavailable(data.failure);
    } else if (data.type === 'dressed') {
      this.standing = data.frame;
      this.listener.dressed(data.garment, data.frame, data.restored);
    } else {
      this.stepReplies++;this.lastStepMs=performance.now()-this.sentAt;
      const immediate = this.inFlight === 'immediate';
      this.inFlight = null;
      if (!this.held && !this.restarting) this.listener.stepped(data.frame, immediate);
      this.flush();
    }
  }

  /** Explicit optional provider lifecycle teardown. Old ordinary mode continues
   * to use native suspension and cached worker as before. */
  dispose():void{
    this.id++;this.worker?.terminate();this.worker=null;this.standing=null;
    this.restarting=null;this.inFlight=null;this.pending=null;this.deferred=[];
    this.held=false;this.paused=false;
  }

  private send(message: ClothRequest): void {
    try {
      this.worker ??= this.open();
      this.worker.postMessage(message);
    } catch (error) {
      this.failed(String(error));
    }
  }
}
