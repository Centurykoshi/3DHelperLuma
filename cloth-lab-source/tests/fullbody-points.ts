/** CPU synthetic event harness for the real PoseHandles class, using actual native
 * state, figures, camera projection, reach, and arcs. Not an actual browser or
 * GPU test. No fake cloth motion. */
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3,MathUtils} from 'three';
import {PoseHandles} from '../src/ui/PoseHandles';
import {FULL_BODY_POINTS,activeFullBodyPoint,fullBodyAction,fullBodyBoneParent,fullBodyPointPosition,nearestFullBodyPoint} from '../src/torso/fullBodyPoints';
import {FULL_PELVIS_HANDLE,HANDLES,torsoFrames} from '../src/torso/reach';
import {TORSO_JOINTS,TORSO_JOINT_COUNT,TORSO_PARENT,copyFrames,createFrames,torsoJoint} from '../src/torso/skeleton';
import {jointDofs,TORSO_DOFS,TORSO_ANGLE_COUNT,TORSO_LOWER,TORSO_UPPER} from '../src/torso/joints';
import {clothingTab,createInitialState,selectClothingTab,setFineTuning,setTorsoAngles,setUpperFigure,resetClothPose,applyTorsoPreset,poseFigure,Store} from '../src/state';
import {nearestClearance} from '../src/torso/limbRoom';
import {FULL_PRESETS,torsoAnglesById} from '../src/torso/presets';
import {FIGURES,UPPER_FIGURES} from '../src/torso/figures';

type Callback=(e:any)=>void;
class FakeElement {
  attrs=new Map<string,string>();dataset:any={};children:FakeElement[]=[];listeners=new Map<string,Callback[]>();
  cx={baseVal:{value:0}};cy={baseVal:{value:0}};clientWidth=1160;clientHeight=880;textContent='';
  classes=new Set<string>();parent?:FakeElement;capture=new Set<number>();
  classList={toggle:(k:string,v:boolean)=>{if(v)this.classes.add(k);else this.classes.delete(k)}};
  constructor(public tag:string){}
  setAttribute(k:string,v:string){this.attrs.set(k,String(v));if(k==='cx')this.cx.baseVal.value=Number(v);if(k==='cy')this.cy.baseVal.value=Number(v)}
  removeAttribute(k:string){this.attrs.delete(k)}
  getAttribute(k:string){return this.attrs.get(k)??null}
  toggleAttribute(k:string,v:boolean){if(v)this.attrs.set(k,'');else this.attrs.delete(k)}
  hasAttribute(k:string){return this.attrs.has(k)}
  append(...children:FakeElement[]){for(const c of children){c.parent=this;this.children.push(c)}}
  querySelector(tag:string){return this.children.find(c=>c.tag===tag)??null}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}
  addEventListener(t:string,f:Callback){const l=this.listeners.get(t)||[];l.push(f);this.listeners.set(t,l)}
  fire(t:string,props:any={}){const e={type:t,target:this,currentTarget:this,isPrimary:true,button:0,buttons:1,pointerType:'mouse',pointerId:1,clientX:0,clientY:0,preventDefault(){},...props};for(const f of this.listeners.get(t)||[])f(e)}
  setPointerCapture(i:number){this.capture.add(i)}
  hasPointerCapture(i:number){return this.capture.has(i)}
  releasePointerCapture(i:number){this.capture.delete(i)}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight,right:this.clientWidth,bottom:this.clientHeight}}
}
(globalThis as any).document={createElementNS:(_ns:string,tag:string)=>new FakeElement(tag)};
(globalThis as any).window=new FakeElement('window');

assert.equal(FULL_BODY_POINTS.length,TORSO_JOINT_COUNT+1);
assert.equal(new Set(FULL_BODY_POINTS.map(p=>p.id)).size,FULL_BODY_POINTS.length);
const native=FULL_BODY_POINTS.filter(p=>!p.segment);
assert.deepEqual(native.map(p=>p.anchor).sort((a,b)=>a-b),TORSO_JOINTS.map((_,i)=>i));
const allEditable=[...new Set(TORSO_DOFS.map(d=>d.joint))];
assert.deepEqual(FULL_BODY_POINTS.filter(p=>p.primary).map(p=>p.select.joint).sort((a,b)=>a-b),[...allEditable].sort((a,b)=>a-b));
assert.ok(FULL_BODY_POINTS.every(p=>jointDofs(p.select.joint).length&&p.drag.dofs.length&&p.drag.end!==p.drag.joint));
assert.equal(fullBodyAction(torsoJoint('neck')),undefined);
assert.equal(activeFullBodyPoint(torsoJoint('pelvis'),'waist'),'pelvis');
assert.equal(activeFullBodyPoint(torsoJoint('chest'),'chest'),'chest');
assert.equal(nearestFullBodyPoint([{value:'back',id:'back',x:4,y:5,depth:.6},{value:'front',id:'front',x:4,y:5,depth:.1}],4,5),'front');
const tapChecks:any[]=[],dragChecks:any[]=[],poseChecks:any[]=[],displayChecks:any[]=[],scopeChecks:any[]=[];
const camera=new PerspectiveCamera(35,1160/880,.1,20);camera.position.set(0,.95,3.4);camera.lookAt(0,.91,0);camera.updateMatrixWorld(true);camera.updateProjectionMatrix();
const snap=(s:any)=>{const f=poseFigure(s,'upper');return copyFrames(torsoFrames(f,s.garment.upper.angles,s.garment.upper.seat),createFrames(f))};
const coords=(e:FakeElement)=>({clientX:e.cx.baseVal.value,clientY:e.cy.baseVal.value});
const position=(p:Vector3)=>{const q=p.clone().project(camera);return [580*(q.x+1),440*(1-q.y)]};
for(const sex of UPPER_FIGURES){
 const st=createInitialState('en');selectClothingTab(st,'full');st.garment.upperFigure=sex;setFineTuning(st,true);
 const store=new Store(st),canvas=new FakeElement('canvas');let shown:ReturnType<typeof snap>|null=snap(st);
 const handles=new PoseHandles(store,()=>camera,{toScene:(_f,p,out)=>out.copy(p),toBody:(_f,p,out)=>out.copy(p)},canvas as any,()=>shown);
 const svg=handles.element as unknown as FakeElement;
 const grab=(id:string)=>svg.children.find(c=>c.dataset.posePoint===id)!;
 const dot=(id:string)=>svg.children.find(c=>c.dataset.posePointVisual===id)!;
 const active=()=>svg.children.filter(c=>c.dataset.posePointVisual&&!c.hasAttribute('hidden')&&c.classes.has('active')).map(c=>c.dataset.posePointVisual);
 const updateShown=()=>{shown=snap(store.get());handles.update()};
 updateShown();
 assert.equal(svg.children.filter(c=>c.dataset.posePoint&&!c.hasAttribute('hidden')).length,18);
 assert.equal(svg.children.filter(c=>c.tag==='circle'&&c.getAttribute('class')==='pose-grab'&&!c.hasAttribute('hidden')).length,18);
 // All actual marker positions from the physically drawn native frame; no reconstructed target path.
 for(const p of FULL_BODY_POINTS){const xy=position(fullBodyPointPosition(p,shown!,new Vector3())),c=coords(grab(p.id));assert.ok(Math.hypot(xy[0]-c.clientX,xy[1]-c.clientY)<1e-6,p.id+' position mismatch');assert.ok(grab(p.id).getAttribute('aria-label')?.includes(p.label))}
 for(const p of native)assert.equal(fullBodyBoneParent(p),TORSO_PARENT[p.anchor]);
 // Synthetic actual pointer tap and small sub-click-slop movement at each marker.
 for(const p of FULL_BODY_POINTS){
  const before=[...store.get().garment.upper.angles],target=grab(p.id),at=coords(target);
  target.fire('pointerdown',at);assert.ok(svg.hasPointerCapture(1));svg.fire('pointermove',{clientX:at.clientX+1,clientY:at.clientY+1});svg.fire('pointerup',{...at,buttons:0});
  assert.ok(!svg.hasPointerCapture(1));assert.equal(store.get().garment.upper.editing,p.select.joint,sex+' '+p.id);assert.deepEqual(store.get().garment.upper.angles,before);assert.deepEqual(active(),[p.id]);
  tapChecks.push({sex,id:p.id,selector:p.select.joint,driver:p.drag.joint,noPoseChange:true});
 }
 // Every marker keyboard-selectable while Full Body Joints is on, same selection semantics.
 for(const p of FULL_BODY_POINTS){grab(p.id).fire('keydown',{key:'Enter'});assert.equal(store.get().garment.upper.editing,p.select.joint);assert.deepEqual(active(),[p.id]);}
 // Test actual direct native reach routing from representative physical and proxy points.
 for(const id of ['pelvis','waist','chest','shoulder-right','elbow-right','wrist-right','hip-left','knee-left','ankle-left','toe-left']){
  store.update(s=>applyTorsoPreset(s,'upper','stand'));updateShown();
  const p=FULL_BODY_POINTS.find(p=>p.id===id)!,target=grab(id),at=coords(target),before=[...store.get().garment.upper.angles];
  target.fire('pointerdown',at);
  assert.equal(store.get().garment.upper.editing,p.select.joint);
  // Pull away from the centerline so native contact does not demand a collision.
  const dir=id.endsWith('-right')?-1:1;
  svg.fire('pointermove',{clientX:at.clientX+dir*16,clientY:at.clientY-9});const changed=[...store.get().garment.upper.angles];
  assert.equal(store.get().garment.upper.editing,p.drag.joint);assert.ok(svg.hasPointerCapture(1));
  assert.deepEqual(active(),[p.id]);
  assert.ok(changed.every((a,i)=>Number.isFinite(a)&&a>=TORSO_LOWER[i]-1e-9&&a<=TORSO_UPPER[i]+1e-9));
  const moved=changed.map((a,i)=>Math.abs(a-before[i])>1e-6?i:-1).filter(i=>i>=0);
  assert.ok(moved.length>0,sex+' '+id+' had no native response');
  assert.ok(moved.every(i=>p.drag.dofs.includes(i)),sex+' '+id+' edited unrelated axis');
  const f=snap(store.get());assert.ok(Math.min(...nearestClearance(f))>=0);
  svg.fire('pointerup',{buttons:0});assert.ok(!svg.hasPointerCapture(1));
  assert.deepEqual(active(),[activeFullBodyPoint(p.drag.joint,p.select.joint===p.drag.joint?p.id:null)]);
  dragChecks.push({sex,id,selected:p.select.joint,driving:p.drag.joint,changedDofs:moved,minimumClearanceMm:Math.min(...nearestClearance(f))*1000});
 }
 // Actual UI marker follows the provided displayed native pose, even while
 // requested target changes. If model not drawn, full markers stay hidden.
 store.update(s=>applyTorsoPreset(s,'upper','stand'));updateShown();const old=coords(grab('chest'));
 store.update(s=>{const a=s.garment.upper.angles.slice();a[jointDofs(torsoJoint('chest')).find(x=>x.key==='flexion')!.index]=MathUtils.degToRad(25);setTorsoAngles(s,'upper',a)});
 handles.update();assert.deepEqual(coords(grab('chest')),old);assert.equal(svg.dataset.poseWaiting,'true');
 const lagBefore=[...store.get().garment.upper.angles],lag=coords(grab('chest'));grab('chest').fire('pointerdown',lag);
 assert.equal(store.get().garment.upper.editing,torsoJoint('chest'));svg.fire('pointermove',{clientX:lag.clientX+40,clientY:lag.clientY-30});
 assert.deepEqual(store.get().garment.upper.angles,lagBefore,'new gesture on lagged actual display cannot mutate future target');
 // Even if body aligns while captured, that old selection-only gesture cannot begin moving.
 updateShown();assert.equal(svg.dataset.poseWaiting,'false');svg.fire('pointermove',{clientX:lag.clientX+60,clientY:lag.clientY-40});assert.deepEqual(store.get().garment.upper.angles,lagBefore);svg.fire('pointerup',{buttons:0});
 const current=shown;shown=null;handles.update();assert.ok(svg.hasAttribute('hidden'));shown=current;updateShown();assert.ok(!svg.hasAttribute('hidden'));const moved=coords(grab('chest'));assert.ok(Math.hypot(moved.clientX-old.clientX,moved.clientY-old.clientY)>1);
 // Same Full Body channel but a different native Figure invalidates capture.
 store.update(s=>applyTorsoPreset(s,'upper','stand'));updateShown();const pelvisAt=coords(grab('pelvis'));grab('pelvis').fire('pointerdown',pelvisAt);assert.ok(svg.hasPointerCapture(1));
 store.update(s=>setUpperFigure(s,sex==='male'?'female':'male'));assert.ok(!svg.hasPointerCapture(1));
 const otherBefore=[...store.get().garment.upper.angles];svg.fire('pointermove',{clientX:pelvisAt.clientX+40,clientY:pelvisAt.clientY-30});assert.deepEqual(store.get().garment.upper.angles,otherBefore);
 store.update(s=>setUpperFigure(s,sex));updateShown();const restartAt=coords(grab('pelvis'));grab('pelvis').fire('pointerdown',restartAt);assert.ok(svg.hasPointerCapture(1));store.update(s=>applyTorsoPreset(s,'upper','stride'));assert.ok(!svg.hasPointerCapture(1));
 displayChecks.push({sex,old,afterTargetOnly:old,afterActualShown:moved,hiddenWhileNoBody:true,laggedNewGestureSelectionOnly:true,figureSwapReleases:true,externalPoseChangeReleases:true});
 // Existing corrected native seated poses: full set physical positions from actual
 // displayed frames, finite, 18 unique actual 3D marker positions and no fake axes.
 for(const preset of FULL_PRESETS){
  store.update(s=>applyTorsoPreset(s,'upper',preset.id));updateShown();
  const pts=FULL_BODY_POINTS.map(p=>fullBodyPointPosition(p,shown!,new Vector3()));
  assert.ok(pts.every(v=>v.toArray().every(Number.isFinite)));
  let min=Infinity;for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++)min=Math.min(min,pts[i].distanceTo(pts[j]));
  assert.ok(min>.001,'duplicate 3D full-body anchors');
  poseChecks.push({sex,preset:preset.id,points:pts.length,minimumDistanceMm:min*1000});
 }
 // Pointer cancellation and tab switching release capture without changing
 // angles or leaving an invisible Full Body point able to drive a cropped model.
 store.update(s=>applyTorsoPreset(s,'upper','stand'));updateShown();
 const held=coords(grab('pelvis')),beforeCancel=[...store.get().garment.upper.angles];
 grab('pelvis').fire('pointerdown',held);svg.fire('pointercancel',{buttons:0});
 assert.ok(!svg.hasPointerCapture(1));assert.deepEqual(store.get().garment.upper.angles,beforeCancel);
 grab('pelvis').fire('pointerdown',held);assert.ok(svg.hasPointerCapture(1));
 store.update(s=>selectClothingTab(s,'lower'));assert.ok(!svg.hasPointerCapture(1));
 const lowerBefore=[...store.get().garment.lower.angles];
 svg.fire('pointermove',{clientX:held.clientX+50,clientY:held.clientY-50});
 assert.deepEqual(store.get().garment.lower.angles,lowerBefore);
 store.update(s=>selectClothingTab(s,'full'));assert.deepEqual(store.get().garment.upper.angles,beforeCancel);
 // Mode switch hides all new points and restores exact original cropped counts
 // and editing default. Reset stays canonical native Stand.
 store.update(s=>{selectClothingTab(s,'upper');setFineTuning(s,true)});handles.update();
 assert.equal(svg.children.filter(c=>c.dataset.posePoint&&!c.hasAttribute('hidden')).length,0);
 assert.equal(svg.children.filter(c=>c.tag==='circle'&&c.getAttribute('class')==='pose-grab'&&!c.hasAttribute('hidden')).length,HANDLES.upper.length);
 store.update(s=>{selectClothingTab(s,'lower');setFineTuning(s,true)});handles.update();
 assert.equal(svg.children.filter(c=>c.tag==='circle'&&c.getAttribute('class')==='pose-grab'&&!c.hasAttribute('hidden')).length,HANDLES.lower.length);
 store.update(s=>{selectClothingTab(s,'full');resetClothPose(s)});assert.deepEqual(store.get().garment.upper.angles,torsoAnglesById('stand'));
 assert.equal(store.get().garment.fineTuning,false);
 scopeChecks.push({sex,tops:HANDLES.upper.length,bottoms:HANDLES.lower.length,full:FULL_BODY_POINTS.length,reset:true,tabSwitchReleasesCapture:true,pointerCancelSafe:true});
}
console.log(JSON.stringify({scope:'Synthetic event target/capture + actual native pose state/geometry/camera/IK CPU; not actual browser or GPU/WebGPU cloth runtime',actualNativeAnchors:TORSO_JOINT_COUNT,explicitSegmentAlias:1,editableNativeJointCount:allEditable.length,nativeAxisCount:TORSO_ANGLE_COUNT,tapChecks,dragChecks,poseChecks,displayChecks,scopeChecks},null,2));
