import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera} from 'three';
import {GripMotion,ClothDrag} from '../src/ui/ClothDrag';
import {samePoseArrays,sameDraw} from '../src/ui/renderCadence';
import {pinchDelta,cameraModifier,freezeShortcut,directPullEnabled} from '../src/ui/PullGesture';
import {GRIP_SPEED,stepDuration} from '../src/garment/clothTime';
const grab={id:4,vertices:[1,2,3] as [number,number,number],weights:[.3,.3,.4] as [number,number,number],offset:[0,0,0] as [number,number,number]};
const motion=new GripMotion(grab);motion.move(new Vector3(.2,.1,0));
const start=motion.sample(.2)!;assert.equal(start.id,4);assert(Math.hypot(...start.offset)<=GRIP_SPEED*stepDuration(.2)+1e-6);
const x=start.offset[0];motion.finish(.15);const next=motion.sample(.2)!;assert(next.offset[0]>=x);assert.equal(next.id,4);
for(let i=0;i<100;i++)motion.sample(.02);assert.equal(motion.sample(.02),null);
assert.deepEqual(pinchDelta([{x:0,y:0},{x:100,y:0}],[{x:0,y:20},{x:200,y:20}]),{dx:50,dy:20,scale:.5});
assert.equal(pinchDelta([{x:1,y:2},{x:1,y:2}],[{x:2,y:3},{x:3,y:4}]).scale,1);
const mouse={button:0,shiftKey:false,altKey:false,ctrlKey:false,metaKey:false};assert(!cameraModifier(mouse));
for(const key of ['shiftKey','altKey','ctrlKey','metaKey'] as const)assert(cameraModifier({...mouse,[key]:true}));
assert(cameraModifier({...mouse,button:2}));
const keyboard={key:'E',repeat:false,isComposing:false,shiftKey:false,altKey:false,ctrlKey:false,metaKey:false,defaultPrevented:false};assert(freezeShortcut(keyboard));
for(const key of ['repeat','isComposing','shiftKey','altKey','ctrlKey','metaKey','defaultPrevented'] as const)assert(!freezeShortcut({...keyboard,[key]:true}));
assert(!freezeShortcut({...keyboard,key:'a'}));
console.log('PASS original bounded grip, continuous release, pinch geometry, camera modifiers, and safe freeze keyboard conditions');

// No physical path change: only identical, consecutive serialized poses are removed.
const pose={q:Float32Array.of(0,0,0,1),p:Float32Array.of(0,0,0),stool:0,board:false,fixedSeat:false};
const duplicate={...pose,q:pose.q.slice(),p:pose.p.slice()};
assert(samePoseArrays(pose,duplicate));assert(!samePoseArrays(pose,{...duplicate,p:Float32Array.of(.001,0,0)}));
assert(!samePoseArrays(pose,{...duplicate,board:true}));
const geometry={},fingerprint={geometry,positions:3,normals:3,camera:[1,2,3],pose,revision:1};
assert(sameDraw(fingerprint,{...fingerprint,pose:duplicate}));
for(const diff of [{geometry:{}},{positions:4},{normals:4},{camera:[1,2,4]},{pose:{...pose,stool:.1}},{revision:2}])assert(!sameDraw(fingerprint,{...fingerprint,...diff}));
assert(!sameDraw(null,fingerprint));
// Actual input class rejects an unstable camera before it raycasts.
Object.assign(globalThis,{window:new EventTarget(),document:Object.assign(new EventTarget(),{hidden:false})});
let picks=0,ready=false;
const canvas=Object.assign(new EventTarget(),{classList:{toggle(){},remove(){},add(){}},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})});
const model={root:{visible:true},dressed:true,pickCloth(){picks++;return null;}};
const drag=new ClothDrag(canvas as unknown as HTMLCanvasElement,new PerspectiveCamera(),model as never,()=>{},()=>ready);
drag.enabled=true;
const evt=()=>Object.assign(new Event('pointerdown',{cancelable:true}),{isPrimary:true,button:0,pointerType:'mouse',pointerId:1,clientX:50,clientY:50,shiftKey:false,altKey:false,ctrlKey:false,metaKey:false});
canvas.dispatchEvent(evt());assert.equal(picks,0);assert.equal(drag.phase,'viewing');
ready=true;drag.cameraChanged();assert.equal(drag.phase,'idle');
canvas.dispatchEvent(evt());assert.equal(picks,1);assert.equal(drag.phase,'idle');
assert.equal(drag.diagnostics().activePointer,null);drag.release();
console.log('PASS exact pose duplicate rule, validated draw invalidation, real grip class camera gate, stable-camera empty-space miss');

// Pull starts disabled; explicit selection is independent of legacy activation state.
const idle={failure:null,fineTuning:false,held:false,pulling:false};
assert(!directPullEnabled(idle));assert(!directPullEnabled(idle,false));assert(directPullEnabled(idle,true));assert(!directPullEnabled({...idle,held:true},true));
assert(!directPullEnabled({...idle,fineTuning:true},true));assert(!directPullEnabled({...idle,failure:{reason:'worker'}},true));
const captured=new Set<number>();
const directCanvas=Object.assign(new EventTarget(),{
 classList:{toggle(){},remove(){},add(){}},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
 setPointerCapture(id:number){captured.add(id)},hasPointerCapture(id:number){return captured.has(id)},releasePointerCapture(id:number){captured.delete(id)}
});
let directPicks=0;
const directModel={root:{visible:true,worldToLocal:(p:Vector3)=>p},dressed:true,
 pickCloth(){directPicks++;return {point:new Vector3(0,0,-1),face:{a:0,b:1,c:2},barycoord:new Vector3(.25,.25,.5)}}};
const direct=new ClothDrag(directCanvas as unknown as HTMLCanvasElement,new PerspectiveCamera(),directModel as never);
direct.enabled=directPullEnabled(idle);
const initial=evt();directCanvas.dispatchEvent(initial);assert.equal(directPicks,0);assert(!initial.defaultPrevented);
direct.enabled=directPullEnabled(idle,true);
directCanvas.dispatchEvent(Object.assign(evt(),{shiftKey:true}));assert.equal(directPicks,0);
directCanvas.dispatchEvent(evt());assert.equal(directPicks,1);assert.equal(direct.phase,'holding');
assert(captured.has(1));assert.equal(direct.sample(.02)?.id,1);
// Disabling while held clears capture, removes the intercept and stops real grab packets.
direct.enabled=directPullEnabled(idle,false);
assert.equal(direct.phase,'idle');assert.equal(captured.size,0);assert.equal(direct.sample(.02),null);
const disabled=evt();directCanvas.dispatchEvent(disabled);
assert.equal(directPicks,1);assert(!disabled.defaultPrevented);assert.equal(direct.phase,'idle');
// Re-enabling restores direct picking; toggles don't activate a new garment or pose.
direct.enabled=directPullEnabled(idle,true);
directCanvas.dispatchEvent(evt());assert.equal(directPicks,2);assert.equal(direct.phase,'holding');
direct.release();assert.equal(direct.phase,'idle');assert.equal(captured.size,0);
console.log('PASS default camera-only, ON enables direct cloth drag, OFF releases grip/capture and bypasses picking, ON resumes, modifier camera bypass');
