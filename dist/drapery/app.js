import {installPull} from './threadfit/pull.js';
import {makePanels} from './threadfit/panels.js';
import {studies,loadStudy} from './studies.js';
import {refitInk} from './folds.js';
import {makeSleeves} from './sleeve-cloth.js';
let cloth=null,clothFrames=0,clothPeak=0,clothUntil=0;
import * as T from './three.module.min.js';
import {buildGarment,shirtFrames} from './garment.js';
import {createMeshDrive} from './mesh-drive.js';
import {createPoseCorrective} from './pose-corrective.js';
import {lowerRig,studyDefaults,setStudyPose,buildStudy,installInteractions} from './interaction.js';
import {createUI,syncControls,suspendCameraPreview} from './interface.js';
window.addEventListener('luma-drapery:deactivate',()=>{if(suspendCameraPreview())ui()});
import {changeWorkspace,changeGarment,defaultView,restoreLocalState} from './session.js';
import {saveImage} from './export.js';
import {installLightHandles} from './light-handles.js';
import {readPose,holdPose,makePoseMotion,samplePoseMotion,dragSettleMs,jointImpulse,sampleJointSettle} from './pose-motion.js';
import {createStudioMaterials,createRenderer} from './renderer.js';
import {makeReviewedShirts,reviewedShirtKey} from './reviewed-shirts.js';
import {makeReachFit} from './reach-fit.js';
const V=(...a)=>new T.Vector3(...a),D=Math.PI/180,PI=Math.PI,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const presets={'Stand':[[17,3,15,-68],[16,2,13,-69]],'Hands on hips':[[47,3,102,-80],[48,3,103,-81]],Holding:[[13,13,92,-20],[13,13,92,-20]],Reach:[[36,69,17,-10],[36,69,17,-10]],'Arm up':[[13,4,18,0],[146,4,28,2]],Twist:[[38,9,62,-45],[12,10,14,0]]};
const makeDefaults=()=>({folds:[],threadMode:true,threadGravity:100,threadDamping:50,threadWind:0,threadFrom:'Front',threadMaterial:'cotton',threadFreeze:false,domain:'Tops',garment:'Shirt',cut:1,belt:true,loft:60,bodyShape:'Fuller',showForm:false,pose:'Stand',topPoseFrame:'Stand',topReachFrame:-1,topArmFrame:-1,arms:structuredClone(presets.Stand),pronation:[0,0],side:1,twist:0,lean:0,fit:1,sleeve:0,open:2,stiff:76,crease:55,joints:false,handJoints:false,clothingJoints:false,windPhase:0,seed:0,fabricColor:'',views:{},materials:{},tailoring:{},...defaultView('Tops'),...structuredClone(studyDefaults)});
const s=makeDefaults();
const stage=document.getElementById('stage'),status=document.getElementById('status'),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.025,45),model=new T.Group(),rig=new T.Group(),handles=[],mats=createStudioMaterials(T),ink=new T.MeshBasicMaterial({side:T.BackSide,color:0x4c453d});
scene.add(model,rig);rig.visible=false;
const renderer=createRenderer({T,s,model,mats,ink}),canvas=renderer.domElement;stage.prepend(canvas);
let dirty=true,queued=0,interaction,lightHandles,bounds=new T.Box3(),windTimer=0,lastMesh='';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const flags=new URLSearchParams(location.search);
const panels=makePanels(()=>{ui();update()})
let labActive=false
window.addEventListener('fabric-study',e=>{labActive=e.detail;update()})
let reviewedFrame=null,reachTrack=null,reachAllowed=false,reachRestoring=false;
const reviewedShirts=makeReviewedShirts({T,mats,onUpdate:key=>{if(reviewedShirtKey(s)===key){lastMesh='';ui();update();}}});
const reachFits=makeReachFit({T,mats,available:()=>!!renderer.post&&!renderer.soft,getState:()=>s,onReady:()=>{
 if((reachRestoring||reachAllowed)&&!motion&&reachFits.matches(s,'Reach')&&reachFits.ready(s)){reachAllowed=true;reachRestoring=false;lastMesh='';update();}
 ui();
}});
const topMode=()=>s.domain==='Tops';
const driveMode=()=>flags.get('drive')!=='0'&&topMode()&&s.garment!=='T-shirt'&&(s.garment!=='Shirt'||(!s.sleeve&&!s.showForm))&&!reduced.matches;
let drive=null,bindFrames=null,bindKey='',lastDriven='',geometryBuilds=0,driveFrames=0,lastRenderMs=0,lastFrameMs=0,working='static';
let targetWorker=null,targetJob=null,corrector=null,correctorTicket=0,correctiveFrames=0,correctiveWeight=0,targetStatus='off',targetBuildMs=0;
function requestTarget(){
 targetJob=null;corrector=null;correctiveWeight=0;targetStatus='off';
 if(motion?.reachPath){targetStatus='fitted-route';return;}
 if(flags.get('corrective')==='0'||!motion||!driveMode()||typeof Worker!=='function')return;
 try{
  if(!targetWorker){
   targetWorker=new Worker(new URL('./pose-target.worker.js',import.meta.url),{type:'module'});
   targetWorker.onmessage=({data})=>{
    if(!targetJob||targetJob.ticket!==data.ticket||!motion)return;
    if(data.error){targetStatus='unavailable';return;}
    targetJob.parts=data.parts;targetBuildMs=data.ms;targetStatus='ready';renderOnly();
   };
   const owner=targetWorker;targetWorker.onerror=()=>{if(targetWorker!==owner)return;targetStatus='unavailable';targetJob=null;targetWorker?.terminate();targetWorker=null;};
  }
  const ticket=++correctorTicket;targetJob={ticket,key:basisKey(),pose:motion.to};
  targetStatus='waiting';targetWorker.postMessage({ticket,state:s});
 }catch{targetJob=null;targetStatus='unavailable';}
}
function basisKey(){
 return JSON.stringify([s.domain,s.garment,s.belt,s.loft,s.bodyShape,s.showForm,s.cut,s.fit,s.sleeve,s.open,s.seed,s.stiff,s.crease,s.shade,s.line,s.lineThreshold,s.joints]);
}
let motion=null,dragSettle=null,lastDrag=null,painted=readPose(s),renderState=s,followThrough=0,quality='still',lastAnimating=false;
let motionProgress=1,motionDuration=0,motionFrame=0,paintedAt=0,paintedLag=0,fast=false;
const trackedPointers=new Set(),posePointers=new Set();
function fastRender(next){if(fast!==next){fast=next;renderer.setFast?.(next)}}
function finishMotion(){motion=null;targetJob=null;correctiveWeight=0;cancelJointSettle();motionProgress=1;followThrough=0}
function cancelJointSettle(){dragSettle=null;lastDrag=null}
function beginPosePointer(id){cancelJointSettle();if(corrector&&drive){bindFrames=shirtFrames({T,V,D,s});drive=null;corrector=null;cloth=null;lastDriven=""};if(topMode())posePointers.add(id);dirty=true}
function interruptPose(){
 if(!motion||!topMode())return;
 holdPose(s,painted);finishMotion();dirty=true;
}
function mirrorTopArm(){
 const from=s.side;
 if(!topMode()||!s.joints||(from!==0&&from!==1)||posePointers.size)return;
 interruptPose();
 finishMotion();
 const to=1-from;
 s.arms[to].splice(0,s.arms[to].length,...s.arms[from]);
 s.pronation[to]=s.pronation[from];
 s.pose='';
 syncControls(s);
 update();
}
function setTopPose(name){
 if(!Object.hasOwn(presets,name))return;
 cancelJointSettle();
 const from=topMode()?painted:readPose(s);
 const wasFitted=reachAllowed,repeat=name==='Reach'&&s.pose==='Reach'&&wasFitted&&reachFits.matches(s,'Reach');
 const planned=flags.get('drive')==='0'?null:reachFits.choose(s,from,name,wasFitted);
 if(corrector&&drive&&bindKey===basisKey()){
  // A new gesture starts from what is actually on screen.
  bindFrames=shirtFrames({T,V,D,s:{...s,arms:painted.arms,pronation:painted.pronation}});drive=null;lastDriven='';
 }
 s.pose=name;s.topPoseFrame=name;s.topReachFrame=-1;s.topArmFrame=-1;
 s.arms=structuredClone(presets[name]);s.pronation=[0,0];s.twist=name==='Twist'?38:0;s.lean=0;
 motion=topMode()&&!reduced.matches?makePoseMotion(from,readPose(s),performance.now()):null;
 reachAllowed=name==='Reach'&&(!!planned||repeat);reachRestoring=false;
 if(motion){motion.start=null;if(planned)motion.reachPath=planned;}
 motionProgress=motion?0:1;motionDuration=motion?.duration??0;requestTarget();
}
if(flags.get('debug')==='1'){
 Object.defineProperty(window,'__draperyMotion',{get:()=>({
  phase:quality,source:motion?(motion.release?'joint-settle':'preset'):dragSettle?'joint-settle':posePointers.size?'direct':'none',progress:motionProgress,followThrough:paintedLag,frame:motionFrame,paintedAt,painted:structuredClone(painted),target:readPose(s),
  renderer:renderer.soft?'canvas2d':'webgl',duration:motionDuration,raster:[canvas.width,canvas.height],
  threadFit:{...panels.stats},clothFrames,clothPeak,strategy:working,geometryBuilds,driveFrames,lastRenderMs,lastFrameMs,correctiveFrames,correctiveWeight,targetStatus,targetBuildMs
 })});
}

function mesh(g,m=0,edge=true){
 if(s.domain==='Hands'){if(m===0)m=9;else if(m===3||m===7)m=10}
 if(!g.attributes.normal)g.computeVertexNormals();
 let o=new T.Mesh(g,mats[m]??mats[0]);o.userData.role=m;o.userData.castKeyShadow=s.domain==='Tops'&&(m===3||m===5||m===8);o.userData.outline=edge||([0,1,3,5].includes(m)&&g.type==='BufferGeometry');model.add(o);
 if(!renderer.post&&!renderer.soft&&s.shade===2&&edge&&s.line){const geo=g.clone(),p=geo.attributes.position,n=geo.attributes.normal,delta=.0011+s.line*.000088;for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)+n.getX(i)*delta,p.getY(i)+n.getY(i)*delta,p.getZ(i)+n.getZ(i)*delta);geo.computeBoundingSphere();model.add(new T.Mesh(geo,ink))}
 return o;
}
function tube(N,M,fn,m=0,cap=true){
 const pts=[],idx=[];
 for(let i=0;i<=N;i++)for(let j=0;j<M;j++){const v=fn(i/N,j*2*PI/M);pts.push(v.x,v.y,v.z);let a=i*M+j,b=i*M+(j+1)%M;if(i<N)idx.push(a,a+M,b,b,a+M,b+M);}
 if(cap){let a=pts.length/3,b=a+M;pts.push(...pts.slice(0,M*3),...pts.slice(-M*3));for(let j=1;j<M-1;j++)idx.push(a,a+j,a+j+1,b,b+j+1,b+j);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx);return mesh(g,m);
}
function profile(rows,m){return tube(rows.length-1,56,(t,a)=>{const [y,w,d]=rows[Math.round(t*(rows.length-1))];return V(w*Math.sin(a),y,d*Math.cos(a))},m)}
function stroke(points,r,m){if(!points||points.length<2)return;const unique=points.filter((p,i)=>!i||p.distanceToSquared(points[i-1])>1e-12);if(unique.length<2)return;return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(unique),Math.max(unique.length-1,2),r,5),m,false)}
function bone(p,q,r){const u=q.clone().sub(p).normalize(),x=V(0,0,1).cross(u);if(x.length()<.01)x.set(1,0,0);x.normalize();const z=u.clone().cross(x);tube(1,32,(t,a)=>p.clone().lerp(q,t).addScaledVector(x,r*Math.sin(a)).addScaledVector(z,r*Math.cos(a)),1)}
function clear(group){for(const o of group.children){if(!o.geometry?.userData?.sharedFitForm)o.geometry?.dispose();if(group===rig)o.material?.dispose()}group.clear()}
function updateModelFrame(){
 model.userData.revision=(model.userData.revision||0)+1;
 model.rotation.set(0,(s.domain==='Hands'?0:renderState.twist)*D,(s.domain==='Hands'?0:renderState.lean)*D);rig.rotation.copy(model.rotation);
 model.updateMatrixWorld(true);rig.updateMatrixWorld(true);bounds.setFromObject(model);if(reviewedFrame)bounds.copy(reviewedFrame.framing).applyMatrix4(model.matrixWorld);else if(reachTrack)bounds.copy(reachTrack.framing).applyMatrix4(model.matrixWorld);model.userData.worldBounds=bounds;
}
function redrawGeometry(){
 geometryBuilds++;cloth=null;drive=null;corrector=null;lastDriven='';working='static';
 clear(model);clear(rig);handles.length=0;rig.visible=false;
 reachTrack=null;reviewedFrame=reviewedShirts.selection(renderState,quality);
 if(reviewedFrame){
  try{reviewedShirts.build(reviewedFrame,renderState,ctx,model);}
  catch{reviewedShirts.fail(renderState);reviewedFrame=null;clear(model);clear(rig);handles.length=0;rig.visible=false;queueMicrotask(ui);}
 }
 if(!reviewedFrame&&quality==='still'&&reachFits.drawKey(renderState,reachAllowed)){
  try{reachTrack=reachFits.mount(reachFits.ready(renderState),renderState,ctx,model);reachFits.paint(reachTrack,1);}
  catch{reachFits.fail(renderState);reachTrack=null;reachAllowed=false;clear(model);clear(rig);handles.length=0;queueMicrotask(ui);}
 }
 const trackDrive=!reviewedFrame&&!reachTrack&&driveMode(),base={...ctx,s:renderState,trackDrive};
 if(!reviewedFrame&&!reachTrack){if(s.domain==='Tops')buildGarment(base);else buildStudy(ctx);}
 bindFrames=trackDrive?shirtFrames(base):null;if(bindFrames)refitInk(model,bindFrames,renderState);bindKey=trackDrive?basisKey():'';
 updateModelFrame();
}
function driveReach(path){
 if(!reachTrack||reachTrack.data!==path){
  const adopt=reviewedFrame&&reachFits.takeStand(path,model);
  if(adopt)reachTrack=adopt;
  else{
   clear(model);clear(rig);handles.length=0;rig.visible=false;
   reachTrack=reachFits.mount(path,s,ctx,model);geometryBuilds++;
  }
  reviewedFrame=null;cloth=null;bindFrames=null;drive=null;corrector=null;
 }
 reachFits.paint(reachTrack,painted.reachFrame);working='fitted-route';driveFrames++;updateModelFrame();
}
function driveGeometry(){
 if(!bindFrames||bindKey!==basisKey())redrawGeometry(); // construction/settings edits, not another motion sample
 if(!bindFrames)return;
 if(!drive)drive=createMeshDrive({T,model,frames:bindFrames});
 working='fixed-topology';
 if(motion&&targetJob?.parts&&!corrector&&targetStatus==='ready'){
  if(targetJob.key!==bindKey)targetStatus='settings-changed';
  else if(motionProgress>.80)targetStatus='arrived-too-late';
  else{
   const pose=targetJob.pose;
   corrector=createPoseCorrective({T,model,parts:targetJob.parts,targetFrames:shirtFrames({T,V,D,s:{...s,arms:pose.arms,pronation:pose.pronation}})});
   if(corrector)targetJob.startAt=Math.max(.12,motionProgress);
   targetStatus=corrector?'matched':'topology-mismatch';
  }
  targetJob.parts=null;
 }
 const p=motion&&corrector?clamp((motionProgress-targetJob.startAt)/(1-targetJob.startAt),0,1):0;
 correctiveWeight=p*p*(3-2*p);
 const sig=JSON.stringify([renderState.arms,renderState.pronation,renderState.twist,renderState.lean,followThrough,correctiveWeight]);
 const simulate=flags.get('cloth')!=='0'&&(posePointers.size||motion?.release||dragSettle);
 if(sig===lastDriven&&!simulate)return;
 if(simulate&&!cloth)cloth=makeSleeves(model,s,bindFrames);
 if(sig!==lastDriven&&posePointers.size&&simulate){clothUntil=performance.now()+360;renderOnly()}
 const frames=shirtFrames({T,V,D,s:renderState});
 drive.deform(frames,followThrough);driveFrames++;lastDriven=sig;
 if(correctiveWeight){corrector.apply(frames,correctiveWeight,followThrough);correctiveFrames++;}
 if(simulate){
  clothPeak=cloth(frames,motion?.release?1-correctiveWeight:1);clothFrames++
 }
 refitInk(model,frames,renderState);
 for(const {o,i,n} of handles){const f=frames[i];o.position.copy(n===0?f.A:n===1?f.B:f.C);}
 updateModelFrame();
}
function setCamera(){
 const w=stage.clientWidth,h=stage.clientHeight,ar=w/Math.max(1,h),mobile=innerWidth<=720;
 let subjectH,sY,sZ,span,frac=.795,targetY=.466,targetX=.5;
 if(s.domain==='Tops'){subjectH=2.205;sY=-.012;sZ=0;
 const reachFrame=topMode()?painted.reachFrame:+(s.topPoseFrame==='Reach'),armFrame=topMode()?painted.armFrame:+(s.topPoseFrame==='Arm up');
 sZ=(bounds.max.z+bounds.min.z)*.5*reachFrame;frac=mix(frac,.679,reachFrame);targetY=mix(targetY,.435,reachFrame);
 if(s.garment==='Coat'){sZ=(bounds.max.z+bounds.min.z)*.5;const boxH=bounds.max.y-bounds.min.y;subjectH=Math.max(subjectH,boxH);sY=(bounds.max.y+bounds.min.y)*.5}
 if(armFrame>0){subjectH=mix(subjectH,Math.max(subjectH,2.8),armFrame);sY=mix(sY,.26,armFrame);frac=mix(frac,.78,armFrame)}
 }else{subjectH=Math.max(.65,bounds.max.y-bounds.min.y);sY=(bounds.max.y+bounds.min.y)*.5;sZ=(bounds.max.z+bounds.min.z)*.5;frac=s.domain==='Hands'?.70:(s.legBasePose==='Stand'?.74:.675);targetY=s.domain==='Hands'?.5:.458}
 // Fit the projected bounds, including raised cuffs and the feet of seated poses.
 const midX=s.domain==='Tops'&&s.garment!=='Coat'?0:(bounds.min.x+bounds.max.x)*.5
 const maxX=Math.max(Math.abs(bounds.max.x-midX),Math.abs(bounds.min.x-midX))*Math.abs(Math.cos(s.yaw))+Math.max(Math.abs(bounds.max.z-sZ),Math.abs(bounds.min.z-sZ))*Math.abs(Math.sin(s.yaw))
 const usableLeft=mobile?.44:.46
 const depth=Math.max(Math.abs(bounds.max.z-sZ),Math.abs(bounds.min.z-sZ))*Math.abs(Math.cos(s.yaw))+Math.max(Math.abs(bounds.max.x-midX),Math.abs(bounds.min.x-midX))*Math.abs(Math.sin(s.yaw))
 const rise=depth*Math.abs(Math.sin(s.pitch))
 const vertical=Math.max(((bounds.max.y-sY)*Math.cos(s.pitch)+rise)/(2*(targetY-.035)),((sY-bounds.min.y)*Math.cos(s.pitch)+rise)/(2*(1-targetY-(mobile?.15:.09))))

 span=Math.max(vertical,subjectH/(2*frac),maxX/(ar*2*usableLeft),.37)/s.zoom;
 const xOff=(1-2*targetX)*span*ar+s.x,yOff=(2*targetY-1)*span+s.y;
 camera.top=span+yOff;camera.bottom=-span+yOff;camera.left=-span*ar+xOff;camera.right=span*ar+xOff;camera.updateProjectionMatrix();
 const center=V(midX,sY,sZ);camera.position.setFromSphericalCoords(7,PI/2-s.pitch,s.yaw).add(center);camera.lookAt(center);camera.updateMatrixWorld();
}
function renderFrame(time=performance.now(),{keepPainted=false,exporting=false}={}){
 if(exporting&&queued)cancelAnimationFrame(queued);queued=0;if(!stage.clientWidth||!stage.clientHeight)return;
 const frameStarted=performance.now();
 panels.restore();
 if(motion&&(!topMode()||reduced.matches))finishMotion();
 if(dragSettle&&(!topMode()||reduced.matches))cancelJointSettle();
 if(motion?.reachPath&&motion.reachPath!==reachFits.ready(s)){
  const ready=reachFits.ready(s);
  if(ready)motion.reachPath=ready;
  else{motion.reachPath=null;motion.clock=null;reachAllowed=false;}
 }
 if(motion&&motion.start===null&&!exporting)motion.start=time;
 // Reserve the deceleration interval for the endpoint. Limit jumps after
 // slow first paints; abandon a stalled job rather than blocking input.
 if(motion?.start!=null&&!keepPainted&&targetJob){
  const elapsed=time-motion.start;
  if(targetStatus==='waiting'&&elapsed>1800){
   targetStatus='timeout';targetJob=null;
   targetWorker?.terminate();targetWorker=null;
  }else{
   const dt=Math.max(0,time-(motion.lastTime??time));
   motion.lastTime=time;
   const step=Math.min(dt,motion.duration*.105);
   const prev=motion.clock??0, reserve=.57*motion.duration;
   // Ease into the reserve instead of stopping abruptly on slower devices.
   motion.clock=targetStatus==='waiting'
    ? prev+(reserve-prev)*(-Math.expm1(-step/reserve))
    : prev<.965*motion.duration ? Math.min(prev+step,.985*motion.duration) : prev+step;
  }
 }
 if(motion?.start!=null&&!keepPainted&&motion.reachPath){
  const dt=Math.max(0,time-(motion.pathTime??time));motion.pathTime=time;
  motion.clock=(motion.clock??0)+Math.min(dt,motion.duration*.103);
 }
 const tween=motion?.start!=null?samplePoseMotion(motion,motion.clock!=null&&(targetJob||motion.reachPath)?motion.start+motion.clock:Math.max(time,motion.start)):null,animating=!!tween?.moving;
 const oldPainted=painted;let paintedImpulse=0;
 if(dragSettle&&dragSettle.start===null&&!exporting)dragSettle.start=time;
 const releaseElapsed=dragSettle?.start!=null?Math.max(0,time-dragSettle.start):0;
 const releasing=!!dragSettle&&releaseElapsed<dragSettleMs;
 const releaseLag=releasing?sampleJointSettle(dragSettle.amplitude,releaseElapsed):0;
 if(dragSettle&&!releasing&&!exporting)cancelJointSettle();
 painted=keepPainted?oldPainted:(tween?.pose??readPose(s));
 if(!keepPainted){
  motionProgress=tween?.progress??1;
  if(posePointers.size&&!reduced.matches)paintedImpulse=jointImpulse(oldPainted,painted);
 }
 if(motion&&!animating&&!keepPainted)finishMotion();
 renderState=motion||keepPainted?{...s,arms:painted.arms,pronation:painted.pronation,twist:painted.twist,lean:painted.lean}:s;
 followThrough=keepPainted?paintedLag:(tween?.followThrough??releaseLag);
 // Camera drags lower raster cost without altering the stationary shirt mesh.
 quality=!exporting&&(animating||releasing||posePointers.size>0)?'moving':'still';

 const tracking=posePointers.size&&driveMode()&&performance.now()<clothUntil;
 if(tracking||dirty||animating||releasing||lastAnimating||exporting){
  const meshState=JSON.stringify([s.domain,s.garment,s.belt,s.loft,s.cut,s.bodyShape,s.showForm,renderState.arms,renderState.pronation,renderState.twist,renderState.lean,s.fit,s.sleeve,s.open,s.seed,s.stiff,s.crease,s.shade,s.joints,s.side,s.legPose,s.legBasePose,s.legs,s.legSide,s.legSwing,s.ankles,s.shade===2?[s.line,s.lineThreshold]:0,s.bottom,s.handCount,s.handSide,s.handPoses,s.fingers,s.spread,s.handStyle,s.boniness,s.wind,s.windFrom,s.windFreeze,topMode()?quality:'still',followThrough,reviewedShirtKey(renderState,quality),reachFits.drawKey(renderState,reachAllowed)]);
  if(quality==='moving'&&motion?.reachPath&&motion.reachPath===reachFits.ready(s)){
   try{driveReach(motion.reachPath);}
   catch{reachFits.fail(s);motion.reachPath=null;reachAllowed=false;reachTrack=null;redrawGeometry();driveGeometry();queueMicrotask(ui);}
  }else if(quality==='moving'&&driveMode()){
   if(reachTrack){reachTrack=null;redrawGeometry();}
   driveGeometry();
  }else if(quality==='still'&&reachTrack&&working==='fitted-route'&&reachFits.drawKey(s,reachAllowed)&&reachTrack.data===reachFits.ready(s)){
   reachFits.paint(reachTrack,1);working='fitted-rest';lastMesh=meshState;updateModelFrame();
  }
  else if(drive||reachTrack&&working==='fitted-route'||meshState!==lastMesh||(s.domain==='Bottoms'&&s.wind>0&&!s.windFreeze)){
   redrawGeometry();lastMesh=meshState;
  }
  dirty=false
 }
 lastAnimating=animating||releasing||exporting;
 const settling=s.domain==='Bottoms'&&s.wind>0&&!s.windFreeze&&!reduced.matches;
 setCamera();
 const live=panels.apply(model,renderState,time,!!(animating||releasing||posePointers.size),reduced.matches,labActive||exporting||document.hidden,()=>renderState.domain==='Tops'?shirtFrames({T,V,D,s:renderState}).map(f=>[f.A,f.B,f.C]):lowerRig(V,renderState).legs);
 fastRender(!exporting&&(animating||releasing||trackedPointers.size>0||renderer.soft&&live));
 if(ctx.pull.enabled)ctx.pull.refresh();
 const drawStarted=performance.now();renderer.render(scene,camera);lastRenderMs=performance.now()-drawStarted;interaction?.refresh();lightHandles?.refresh();paintedLag=followThrough;paintedAt=performance.now();lastFrameMs=paintedAt-frameStarted;if(paintedImpulse)lastDrag={at:paintedAt,impulse:paintedImpulse};motionFrame++;
 if((live||tracking||animating||releasing||exporting&&motion)&&document.visibilityState!=='hidden')renderOnly();
 if(!labActive&&settling&&!windTimer&&document.visibilityState!=='hidden')windTimer=setTimeout(()=>{windTimer=0;update()},renderer.soft?160:60);
}
function renderOnly(){if(!queued)queued=requestAnimationFrame(renderFrame)}
function update(){
 if(reachAllowed&&(s.pose!=='Reach'||s.domain!=='Tops'||s.garment!=='Shirt'))reachAllowed=false;
 if(reachRestoring&&!reachFits.matches(s,'Reach'))reachRestoring=false;
 dirty=true;renderOnly();
}
function ui(){createUI(ctx);reachFits.warm(s)}
function note(msg){status.textContent='';status.textContent=msg}
function fitView(){
 const d=defaultView(s.domain);
 Object.assign(s,{zoom:d.zoom,x:d.x,y:d.y,yaw:d.yaw,pitch:d.pitch});
 renderOnly();
}
function setView(name){const views={Front:0,Palm:0,'3/4':PI/4,Back:PI,Left:-PI/2,Right:PI/2,Thumb:-PI/2,Pinky:PI/2};s.yaw=views[name]??0;s.pitch=name==='3/4'?.081:0;s.x=0;s.y=0;s.zoom=1;renderOnly()}
function selectWorkspace(name){ctx.pull.toggle(false);if(changeWorkspace(s,name)){finishMotion();update()}}
function selectGarment(name){ctx.pull.toggle(false);if(changeGarment(s,name)){finishMotion();update()}}
const key='luma-drapery-reference-3';function savePose(){try{localStorage.setItem(key,JSON.stringify(s));note('Pose saved on this device.')}catch{note('Could not save the pose on this device.')}}
function restorePose(){
 try{
  const raw=localStorage.getItem(key)||localStorage.getItem('lumaPose');
  if(!raw)return note('No saved pose on this device.');
  ctx.pull.toggle(false);const next=restoreLocalState(makeDefaults,JSON.parse(raw));finishMotion();Object.assign(s,next);
  reachRestoring=s.pose==='Reach'&&reachFits.matches(s,'Reach');
  reachAllowed=reachRestoring&&!!reachFits.ready(s);if(reachAllowed)reachRestoring=false;
  ui();update();note('Saved pose restored.');
 }catch{note('Could not load this pose. Your current pose was kept.')}
}
function savePNG(){
 try{
  renderFrame(performance.now(),{keepPainted:!!(motion||dragSettle),exporting:true});
  const poseName=s.domain==='Hands'?s.handPoses[s.handSide]:s.domain==='Bottoms'?s.legPose:s.pose;
  const subject=s.domain==='Tops'?(s.garment==='Shirt'&&s.showForm?s.bodyShape+'-Form':s.garment):s.domain;
  const filename='Luma-'+subject+'-'+(poseName||'study')+'.png';
  const mobile=innerWidth<=720||matchMedia('(pointer: coarse)').matches;
  const {preview}=saveImage(canvas.toDataURL('image/png'),filename,{showPreview:mobile});
  if(!preview)note('PNG ready. Check your browser’s downloads.');
 }catch{note('Could not make a PNG. Try resetting the view and exporting again.')}
}
function reset(){ctx.pull.toggle(false);finishMotion();reachAllowed=false;reachRestoring=false;Object.assign(s,makeDefaults());fitView();ui();update();note('Workspace reset.')}
const ctx={panels:panels.stats,fitChoiceNames:reviewedShirts.labels,fitChoiceNotice:v=>reachFits.notice(v,reachAllowed)??reviewedShirts.notice(v),T,V,D,s,model,mesh,tube,profile,stroke,bone,rig,handles,mats,clamp,mix,camera,canvas,stage,ui,update,renderOnly,lightViewNormal:()=>camera.getWorldDirection(V()).negate().toArray(),fitView,setView,savePNG,savePose,restorePose,reset,syncControls:()=>syncControls(s),presets,getState:()=>s,getPaintState:()=>renderState,interruptPose,markPosePointer:beginPosePointer,cancelPosePointers:()=>{posePointers.clear();cancelJointSettle();dirty=true},get quality(){return quality},get followThrough(){return followThrough},get sag(){return .021*(1-s.stiff/125)},studies,applyStudy(index){finishMotion();loadStudy(s,studies[index],presets,ctx.actions,defaultView);dirty=true},actions:{setStudyPose,setTopPose,interruptPose,selectWorkspace,selectGarment,mirrorTopArm}};
canvas.tabIndex=-1;ctx.pull=installPull(ctx,panels);
interaction=installInteractions(ctx);
lightHandles=installLightHandles(ctx);
document.addEventListener('pointerdown',e=>{if(e.target===canvas||e.target.matches?.('input[type=range]')){
 trackedPointers.add(e.pointerId);if(dragSettle){cancelJointSettle();dirty=true}
 if(e.target.matches?.('[data-pose-direct]')){interruptPose();beginPosePointer(e.pointerId);ctx.syncControls()}
 renderOnly()
}},{capture:true});
function releasePointer(e){
 const changed=e.type==='blur'?trackedPointers.size:trackedPointers.delete(e.pointerId);
 if(e.type==='blur'){
  trackedPointers.clear();posePointers.clear();if(lastDrag||dragSettle){cancelJointSettle();dirty=true;renderOnly()}
 }else if(posePointers.delete(e.pointerId)&&e.type==='pointerup'&&!posePointers.size&&topMode()&&!reduced.matches){
  const latest=jointImpulse(painted,readPose(s)), impulse=latest||(lastDrag&&performance.now()-lastDrag.at<145?lastDrag.impulse:0);
  if(cloth&&driveMode()&&!posePointers.size&&clothPeak>0){
   // Freeze the user's joint angles; only the garment eases onto the exact
   // rest geometry computed once for this particular manually selected pose.
   const pose=readPose(s)
   motion={from:pose,to:pose,start:null,duration:390,dominant:0,release:true}
   motionProgress=0;motionDuration=390;requestTarget()
  }else if(impulse)dragSettle={amplitude:impulse,start:null};
  lastDrag=null;
 }else if(!posePointers.size&&e.type==='pointercancel')lastDrag=null;
 if(changed){dirty=true;renderOnly()}
}
for(const event of ['pointerup','pointercancel','lostpointercapture','blur'])window.addEventListener(event,releasePointer,{capture:true});
reduced.addEventListener?.('change',()=>{if(reduced.matches&&(motion||dragSettle)){finishMotion();update()}});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();note('Graphics paused. The scene will redraw when the graphics device is available.')});canvas.addEventListener('webglcontextrestored',()=>{update();note('Graphics restored.')});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')update()});
new ResizeObserver(()=>{const w=stage.clientWidth,h=stage.clientHeight;if(w&&h){renderer.setSize(w,h,false);renderOnly()}}).observe(stage);
ui();update();
