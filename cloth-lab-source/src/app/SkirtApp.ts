
import { LightHandles } from '../ui/LightHandles';
/* Skirt-only adaptation of HandRef App.ts, copyright 2026 moayuisuda.
 * Apache-2.0; see LICENSE and NOTICE. Hands/camera paths removed; original
 * garment controls, rendering, framing, GPU worker and pose logic retained. */
import { Color, GridHelper, MathUtils, OrthographicCamera, NeutralToneMapping, PCFShadowMap, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { bodyPoint, scenePoint } from '../garment/DressedForm';
import type { ArchiveAction } from '../garment/clothArchive';
import { chooseClothArchive } from '../ui/ClothArchiveDialog';
import { FINISHES } from '../garment/garments';
import { CameraRig, type Framing } from '../render/CameraRig';
import { Lighting } from '../render/Lighting';
import {sameDraw,sameValues,type DrawFingerprint} from '../ui/renderCadence';
import {directPullEnabled} from '../ui/PullGesture';
import {fabricColor,photoDefaultFabricColor} from '../render/fabricColors';
import {darkBackdrop, type HexColor} from '../render/studioColors';
import { GarmentPreview } from '../render/GarmentPreview';
import { Shading } from '../render/Shading';
import { activeFullBodyFit, clothingTab, poseFigure, type ClothingTab, SKIRT_DISPLAY_DEFAULTS, resetClothPose, type AppState, type Store } from '../state';
import { download } from '../ui/controls';
import { PoseHandles } from '../ui/PoseHandles';
import { GarmentController } from './GarmentController';
import { TORSO_VIEWS } from './views';
import { FIGURES, figureFor } from '../torso/figures';
import type { LegForm } from '../torso/dressForm';

const PAPER = '#f4f1ea';
const ORIGIN = new Vector3();
const UP = new Vector3(0,1,0);
export class SkirtApp {
 readonly lightHandles: LightHandles;
 readonly poseHandles: PoseHandles;
 readonly rig: CameraRig;
 private readonly renderer: WebGLRenderer;
 private readonly scene = new Scene();
 private readonly preview=new GarmentPreview(this.scene);
 private readonly orthographic = new OrthographicCamera(-1,1,1,-1,.01,20);
 private readonly grid = new GridHelper(2, 32, '#aaa49a', '#d5d0c7');
 private readonly lighting: Lighting;
 private readonly shading: Shading;
 private readonly outfits: Partial<Record<ClothingTab,GarmentController>> = {};
 private active: GarmentController;
 get garment(){ return this.active; }
 private toolbarFraction = 0;
 private lastTime = performance.now();
 private observer?: ResizeObserver;
 private captureButton:HTMLButtonElement|null=null;
 private paused = false;
 private renderedFrames = 0;
 private skippedGripFrames=0;
 private drawRevision=0;
 private resettingPose=false;
 private lastGripDraw:DrawFingerprint|null=null;
 private waitingView:number[]|null=null;

 constructor(private readonly container: HTMLElement,private readonly store: Store<AppState>, private readonly legs: LegForm) {
  this.renderer = new WebGLRenderer({antialias:true});
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  this.renderer.outputColorSpace=SRGBColorSpace;
  this.renderer.toneMapping=NeutralToneMapping;
  this.renderer.shadowMap.enabled=true;
  this.renderer.shadowMap.type=PCFShadowMap;
  container.append(this.renderer.domElement);
  this.rig=new CameraRig(this.renderer.domElement,()=> 'orbit');
  this.lighting=new Lighting(this.scene,this.renderer);
  this.lightHandles=new LightHandles(container,store,()=>this.displayCamera);
  this.shading=new Shading();
  this.grid.position.y=scenePoint(FIGURES.lower,ORIGIN,new Vector3()).y+.00025;
  this.scene.add(this.grid);
  this.poseHandles=new PoseHandles(store,()=>this.displayCamera,{toScene:scenePoint,toBody:bodyPoint},this.renderer.domElement,()=>this.garment.model.shownFull);
  this.active=this.outfit('lower');
  store.subscribe((s,prev)=>this.apply(s,prev));
  this.apply(store.get(),null);
  this.garment.update(1);
 }
 // Retain one prepared mesh and solver per tab. Only the active one steps.
 private outfit(half:ClothingTab) {
  const owner=this.store;
  const key=half;
  const cached=this.outfits[key];
  if(cached)return cached;
  const figure=half==='full'?FIGURES.dress[this.store.get().garment.upperFigure]:figureFor(half,this.store.get().garment.upperFigure);
  const controller=new GarmentController(figure,()=>this.legs,this.renderer.domElement,()=>this.displayCamera,owner,failure=>{
   if(failure||owner.get().garment.failure)owner.update(s=>{s.garment.failure=failure});
  },delta=>this.rig.handoffPinch(delta),()=>!this.rig.changingView);
  this.outfits[key]=controller;
  this.scene.add(controller.model.root);
  return controller;
 }
 start(toolbar: HTMLElement,framing:Framing|null):void{
  this.captureButton=toolbar.querySelector('button.capture');
  this.resize(toolbar);
  if(!framing){this.look(new Vector3(.21,.22,1),UP);this.rig.update(Infinity);}
  else if(!framing.manual)this.reframe(framing,true);
  else this.rig.restore(framing);
  this.observer=new ResizeObserver(()=>{
   if(!this.resize(toolbar))return;
   const view=this.rig.framing;if(!view.manual)this.reframe(view,true);
  });
  this.observer.observe(this.container);
  this.renderer.setAnimationLoop(this.paused?null:()=>this.frame());
 }
 set visible(value:boolean){
  if(this.paused===!value)return;
  if(!value){this.garment.drag.release();this.preview.clear();}
  this.waitingView=null;
  this.paused=!value;this.lastTime=performance.now();
  this.renderer.setAnimationLoop(value?()=>this.frame():null);
 }
 view(id:string,immediate=false):void{
  const view=TORSO_VIEWS.find(v=>v.id===id);
  if(!view)return;
  this.garment.drag.release();
  this.look(view.direction,view.up);if(immediate)this.rig.update(Infinity);
 }
 redress():void{
  if(this.store.get().garment.failure){
   this.store.update(({garment})=>{garment.failure=null;garment.held=false});
   this.garment.retry();
  }else this.garment.redress();
 }
 archiveCloth(action:ArchiveAction):void{
  this.garment.drag.release();
  void this.garment.archive(action,(kind,names,choices)=>chooseClothArchive(this.store.get().locale,action,kind,names,choices));
 }
 toggleHeld():boolean{return !this.paused&&this.garment.toggleHeld();}
 resetPose():void{
  if(this.paused||this.store.get().garment.failure)return;
  this.garment.drag.release();this.rig.preserveCurrentFraming();this.resettingPose=true;
  try{this.store.update(resetClothPose);}finally{this.resettingPose=false;}
 }
 capture():void{
  if(!this.garment.model.dressed||this.preview.visible)return;
  this.render();
  this.renderer.domElement.toBlob(blob=>blob&&download(blob,`cloth-reference-${Date.now()}.png`),'image/png');
 }
 diagnostics(){
  const s=this.store.get(),half=s.subject==='upper'?'upper':'lower',g=this.garment.model.cloth.geometry;
  const p=g.attributes.position;
  return {frame:this.renderedFrames,preview:this.preview.visible,skippedGripFrames:this.skippedGripFrames,worker:this.garment.workerDiagnostics(),changingView:this.rig.changingView,ready:this.garment.model.dressed,preparing:this.garment.preparing,
   indices:g.index?.count??0,vertices:p?.count??0,subject:clothingTab(s),figure:half==='upper'?s.garment.upperFigure:'lower',pose:s.garment[half].presetId,kind:s.garment[half].kind,
   counts:[p&&"version" in p?p.version:0,g.attributes.normal&&"version" in g.attributes.normal?g.attributes.normal.version:0],failure:s.garment.failure,webgpu:'gpu' in navigator,
   wind:s.garment.wind.speed,visible:!this.paused,held:s.garment.held,pullMode:s.pullFabricEnabled,directPull:directPullEnabled(s.garment,s.pullFabricEnabled),pull:this.garment.drag.diagnostics(),fabric:{selected:fabricColor(s.fabricColors,s.garment[half].kind),mode:s.shading.mode,...this.garment.model.fabricColorDiagnostics()},background:s.view.background,studioColors:{...s.studioColors},lightColors:this.lighting.colorDiagnostics(),display:{...(s.skirtDisplay??SKIRT_DISPLAY_DEFAULTS)},camera:this.displayCamera.position.toArray(),projection:[...this.displayCamera.projectionMatrix.elements]};
 }
 private apply(s:Readonly<AppState>,prev:Readonly<AppState>|null):void{
  this.drawRevision++;
  const {garment:g}=s,half=s.subject==='upper'?'upper':'lower';
  const tab=clothingTab(s);
  const switching=this.outfits[tab]!==this.active;
  if(switching){
   this.active.suspended=true;
   this.active=this.outfit(tab);
   this.lastGripDraw=null;
  }
  if(prev){
   const old=prev.garment[half],next=g[half],b=prev.garment;
   if(s.subject!==prev.subject||next.kind!==old.kind||next.presetId!==old.presetId||next.angles.some((v,i)=>v!==old.angles[i])||
      g.upperFigure!==b.upperFigure||g.fit!==b.fit||g.sleeve!==b.sleeve||g.pleatedLength!==b.pleatedLength||g.unbuttoned!==b.unbuttoned||
      (tab==='full'&&activeFullBodyFit(s)!==activeFullBodyFit(prev))||
      g.tuning[next.kind].stiffness!==b.tuning[next.kind].stiffness||g.tuning[next.kind].sharpness!==b.tuning[next.kind].sharpness||
      s.view.fov!==prev.view.fov||s.skirtDisplay?.orthographic!==prev.skirtDisplay?.orthographic) this.garment.drag.release();
  }
  this.garment.drag.enabled=directPullEnabled(g,s.pullFabricEnabled);
  this.shading.apply(s.shading,{fabric:FINISHES[g[half].kind],seams:this.garment.model.seams});
  this.garment.setMaterials(this.shading.garmentMaterials);this.garment.sync(s);
  this.garment.suspended=false;
  this.garment.model.setFabricColor(s.shading.mode==='skin'?s.fabricColors[g[half].kind]??photoDefaultFabricColor(g[half].kind):null);
  this.lighting.apply(s.light,s.view.background,s.studioColors);this.rig.setFov(s.view.fov);
  const display=s.skirtDisplay??SKIRT_DISPLAY_DEFAULTS;
  this.grid.visible=display.grid;this.grid.position.y=scenePoint(poseFigure(s,half),ORIGIN,new Vector3()).y+.00025;
  this.garment.model.platformShown=tab!=='upper'&&display.platform;
  const backdrop=this.shading.usesPaper?PAPER:s.view.background;
  this.scene.background=new Color(backdrop);
  this.container.parentElement?.classList.toggle('dark-backdrop',darkBackdrop(backdrop as HexColor));
  // The inspector sits beside (not over) the WebGL canvas. Continue the actual
  // scene color beneath its glass; no screenshot, cloned canvas or render pass.
  const shell=this.container.parentElement;
  if(shell && shell.style.getPropertyValue('--studio-backdrop')!==backdrop)
   shell.style.setProperty('--studio-backdrop',backdrop);
  if(switching){this.view('torso-front',true);return;}
  if(!prev||this.resettingPose)return;
  if(tab!==clothingTab(prev)){this.view('torso-front',true);return;}
  const before=prev.garment[half],next=g[half];
  const poseChanged=next.presetId!==null&&next.presetId!==before.presetId;
  const sizeChanged=next.kind!==before.kind||(half==='upper' && (g.upperFigure!==prev.garment.upperFigure || g.fit!==prev.garment.fit || g.sleeve!==prev.garment.sleeve))||(next.kind==='pleated'&&g.pleatedLength!==prev.garment.pleatedLength);
  if(poseChanged||(sizeChanged&&!this.rig.manual))this.reframe(this.rig.framing,half==='lower');
 }
 private look(direction:Vector3,up:Vector3):void{
  this.rig.look(direction,up,this.garment.framingPoints(),this.toolbarFraction);
 }
 private reframe({position,target,up}:Framing=this.rig.framing,immediate=false):void{
  this.look(new Vector3().fromArray(position).sub(new Vector3().fromArray(target)),new Vector3().fromArray(up));
  if(immediate)this.rig.update(Infinity);
 }
 private resize(toolbar:HTMLElement):boolean{
  const{clientWidth:w,clientHeight:h}=this.container;if(!w||!h)return false;
  const bottom=Math.min(1/3,(this.container.getBoundingClientRect().bottom-toolbar.getBoundingClientRect().top)/h),canvas=this.renderer.domElement;
  if(canvas.clientWidth===w&&canvas.clientHeight===h&&this.toolbarFraction===bottom)return false;
  this.garment.drag.release();this.drawRevision++;
  this.toolbarFraction=bottom;this.renderer.setSize(w,h);this.rig.resize(w,h);return true;
 }
 private frame():void{
  const now=performance.now(),dt=Math.min((now-this.lastTime)/1000,.1);this.lastTime=now;
  if(this.paused||document.hidden)return;
  this.garment.update(dt);
  const s=this.store.get();
  const loading=!this.garment.model.dressed;
  if(this.captureButton&&this.captureButton.disabled!==loading)this.captureButton.disabled=loading;
  if(this.garment.preparing)this.preview.update(s,this.shading.garmentMaterials,this.garment.model);
  else this.preview.clear();
  this.container.classList.toggle('previewing',this.preview.visible);
  this.container.classList.toggle('loading',this.garment.preparing);
  const phase=this.garment.drag.phase,gripping=phase==='holding'||phase==='settling';
  if(!gripping&&s.subject==='lower'&&s.garment.lower.presetId&&!this.rig.manual&&this.garment.framingMoved)this.rig.follow(this.garment.framingPoints(),this.toolbarFraction);
  this.rig.update(dt);this.garment.drag.cameraChanged();
  if(s.skirtDisplay?.autoOrbit&&!gripping&&phase!=='pinching'&&!s.garment.fineTuning&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const p=this.rig.camera,t=this.rig.target;
   p.position.sub(t).applyAxisAngle(UP,dt*.38).add(t);p.lookAt(t);
  }
  this.syncDisplayCamera();
  this.poseHandles.update();
  this.lightHandles.update();
  // Give the solver GPU time while a still preview is on screen. Keep
  // running the controls so camera, light or outfit edits redraw at once.
  if(this.garment.preparing){
   const camera=this.displayCamera;
   const view=[this.drawRevision,Number(this.preview.visible),...camera.position.toArray(),...camera.quaternion.toArray(),...camera.projectionMatrix.elements];
   if(this.waitingView&&sameValues(this.waitingView,view))return;
   this.waitingView=view;
  }else this.waitingView=null;
  if(gripping){
   const g=this.garment.model.cloth.geometry,p=g.attributes.position as import('three').BufferAttribute,n=g.attributes.normal as import('three').BufferAttribute;
   const c=this.displayCamera;
   const next:DrawFingerprint={geometry:g,positions:p?.version??0,normals:n?.version??0,camera:[...c.position.toArray(),...c.quaternion.toArray(),...c.projectionMatrix.elements],pose:this.garment.displayPose(),revision:this.drawRevision};
   if(sameDraw(this.lastGripDraw,next)){this.skippedGripFrames++;return;}
   this.lastGripDraw=next;
  }else this.lastGripDraw=null;
  this.render();this.renderedFrames++;
 }
 private get displayCamera(){return this.store.get().skirtDisplay?.orthographic?this.orthographic:this.rig.camera;}
 private syncDisplayCamera():void {
  const p=this.rig.camera;p.updateMatrixWorld(true);
  if(this.displayCamera!==this.orthographic)return;
  const o=this.orthographic,d=p.position.distanceTo(this.rig.target),h=Math.max(.001,d*Math.tan(MathUtils.degToRad(p.fov/2)));
  if(o.top!==h||o.right!==p.aspect*h){
   o.top=h;o.bottom=-h;o.right=p.aspect*h;o.left=-o.right;
   o.updateProjectionMatrix();
  }
  o.position.copy(p.position);o.quaternion.copy(p.quaternion);o.updateMatrixWorld(true);
 }
 private render():void{
  this.syncDisplayCamera();
  const camera=this.displayCamera,display=this.store.get().skirtDisplay??SKIRT_DISPLAY_DEFAULTS;
  this.lighting.update(camera,ORIGIN,display.followLight,display.shadows);
  this.shading.render(this.renderer,this.scene,camera);
 }
}

