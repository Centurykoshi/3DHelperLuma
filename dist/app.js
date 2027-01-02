import {preferPreview,packed,asset,bodyBuffers} from './progressive.js?v=2'
import {fields,presets,standard,bodyField,headRatio} from './body-types.js?v=116'
import {bodyPainter} from './body-paint.js?v=105-filters'
import {sidebar} from './cloth-lab/sidebar.js?v=14'
import {bodyDetail} from './body-detail.js?v=121'
import {rotationControl} from './pivot.js?v=63'
import {nativeJointsWidget} from './pose-joints-widget.js?v=7-linked'
import {anatomyPose,sculptSurface} from './anatomy-detail.js?v=1'
import {studioReflection,lightRoom} from './reflection.js?v=54-cloth-actual'
import {CLOTH_STUDIO as LEGACY_CLOTH_STUDIO,CLOTH_BACKDROP,studioRoomSettings,clothLightingFill,nativeLabToneMapping,direction as clothDirection,directionAngles,labInputAngles,wrapLabAzimuth} from './cloth-studio-light.js?v=2-actual'
import {characters} from './characters.js?v=117-head'
import {loadFace,faceState,presets as expressions} from './expression.js?v=122'
import {createLab} from './experimental.js?v=107-body'
import {raster,refineOutline} from './silhouette.js?v=115'
import {modes,fitBuild,projectJoints,quality} from './reference-fit.js?v=116'
import {construction,defaultGuides,modelOpacity,stages as guideStages} from './loomis.js?v=124'
import {importedHead} from './asaro.js?v=125-geometry'

import {breastLayer} from './tissue.js?v=3'
import {bindFemale} from './female-bind.js?v=108'
import {loadAtlas} from './female-atlas.js?v=3'
import * as T from './three.js'
import {OrbitControls} from './orbit.js'
import {studyTap} from './muscle-study.js?v=4'
import {variantInfo as thighInfo,readEcorche,buildEcorche,disposeEcorche} from './ecorche-preview.js?v=5'
import {extraInfo as shinInfo,readShin} from './shin-study.js?v=3'
import {leftShinInfo,readLeftShinAddon,leftShinHold} from './left-shin-study.js?v=1'
import {alignLateralQuadriceps} from './lateral-quadriceps-fit.js?v=1'
import {obliqueId,obliqueInfo,readOblique,obliquePose,flankPoseSupported,flankShapeSupported} from './oblique-study.js?v=3-compound-fit'
import {cheraSpecs,readCheRaPart} from './female-chera-study.js?v=1'
import {staticRestSpecs as staticFaceSpecs,canShowStaticRest as canShowStaticFace,readStaticRestPart} from './female-static-rest-regions.js?v=5-face-tendons'
import {cheraPoseFit,placeCheRaForPose} from './chera-pose-pilot.js?v=3'
import {leftElbowLiveFit,writeLiveLeftForearm,isLiveLeftForearm,currentCheRaFitKey} from './chera-live-elbow.js?v=2'
import {neutralCheRaBounds} from './chera-rest-bounds.js?v=1'
import {restGuardRegions,quickUnchangedMask} from './chera-rest-guard.js?v=1'
import {restCompatibleWithMoving,cheraMotionBox} from './chera-rest-compat.js?v=1'
const muscleInfo=[...thighInfo,...shinInfo]
for(const spec of cheraSpecs)muscleInfo[spec.id]=spec
const staticFaceIds=new Set(staticFaceSpecs.map(spec=>spec.id))
for(const spec of staticFaceSpecs)muscleInfo[spec.id]=spec
muscleInfo[obliqueId]=obliqueInfo
const leftShinId=leftShinInfo.id
muscleInfo[leftShinId]=leftShinInfo
let rightFlankReady=null
const addonCache=new Map()
import {samplePatellarGuide} from './motion-guide.js?v=1'
import {sampleMedialGlide,medialGlideAxis} from './medial-contact.js?v=1'
const progressive=preferPreview()
const detailButton=document.querySelector('#load-detail')
let saveData=progressive&&navigator.connection?.saveData
const behindCloth=()=>document.querySelector('#cloth-lab-workspace')?.open
const inspector=document.querySelector('#inspector')
const $=s=>/^#(study-|quick|tool-title|lighting-preset-picker|mirror-pose|book|upload|panel)/.test(s)?inspector.querySelector(s):document.querySelector(s),canvas=$('canvas'),msg=$('#status'),panel=$('#panel'),rad=Math.PI/180
let tab='Pose',subject='Female',mode='Clay',frame='Full',clay='#e6d5bc',skin='#b97d5b',suit='#28333e',bg='#191919',bounce=55,rough=65,metal=0,exposure=110,selected=0,lights,model,base,request=0,dirty=true,detector,photo='',note='',angles={}
const human=()=>['Female','Male'].includes(subject)
let customModel=null
const imported=()=>subject.startsWith('rig-'),figure=()=>human()
const library=characters({ui,btn,el,current:()=>subject,choose:switchTo,blocked:()=>poseLocked()&&!comparing,update:()=>shade()})
let study=null,studyPending=null,studyError='',detecting=0
const anatomyPaused=()=>!!(detecting||angles.matched)
const studyCache=new Map(),studyGesture=studyTap()
// Study lifecycle still owns subject/Photo Match and loading cancellation.
const poseLocked=()=>!!(study||studyPending)
// Only loading blocks native pose edits. Active studies use current-frame
// geometry from the live-study integration.
const poseEditBlocked=()=>!!studyPending
const scene=new T.Scene(),perspCam=new T.PerspectiveCamera(31,1,.005,80),orthoCam=new T.OrthographicCamera(-1,1,1,-1,.005,80)
const lenses={Standard:{fov:31,scale:1,help:'Natural perspective and framing'},Wide:{fov:52,scale:1.32,help:'Zooms out to show more of the scene'},Dramatic:{fov:74,scale:.83,help:'Moves closer for exaggerated depth'},Orthographic:{fov:null,scale:1,help:'Parallel lines with no perspective taper'}}
const lensScale=name=>lenses[name]?.scale??1
let cam=perspCam,lens='Standard',stageAspect=1,orthoHeight=1
const spanFor=(distance,fov)=>2*distance*Math.tan(fov*rad/2)
const distanceFor=(span,fov)=>span/(2*Math.tan(fov*rad/2))
function setOrthoHeight(h){
 orthoHeight=Math.max(.016,h);orthoCam.zoom=1;projectCamera()
}
function projectCamera(){
 perspCam.aspect=stageAspect
 orthoCam.left=-orthoHeight*stageAspect/2;orthoCam.right=-orthoCam.left
 orthoCam.top=orthoHeight/2;orthoCam.bottom=-orthoCam.top
 perspCam.updateProjectionMatrix();orthoCam.updateProjectionMatrix()
}
let r
try{r=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})}catch(e){document.body.classList.remove('panel-open');document.querySelector('#inspector').hidden=true;msg.textContent='Enable WebGL in your browser to use the studio.';throw e}
r.toneMapping=T.ACESFilmicToneMapping;r.shadowMap.enabled=true;r.shadowMap.autoUpdate=false;r.shadowMap.type=T.PCFSoftShadowMap
const ctrl=new OrbitControls(cam,canvas);ctrl.minDistance=.06;ctrl.maxDistance=8;ctrl.minZoom=.2;ctrl.maxZoom=12;ctrl.addEventListener('change',()=>dirty=true)
const hemi=new T.HemisphereLight(),mat=new T.MeshStandardMaterial(),fabric=new T.MeshStandardMaterial({roughness:.82}),floor=new T.Mesh(new T.PlaneGeometry(80,80),new T.ShadowMaterial({opacity:.42}))
floor.rotation.x=-Math.PI/2;floor.position.y=-.004;floor.receiveShadow=true;scene.add(floor,hemi)
const clothBounceLight=new T.HemisphereLight()
clothBounceLight.visible=false;scene.add(clothBounceLight)
// Study colors are labels. Keep a neutral form light on them even with all
// scene lamps off, and cap the scene's contribution so bright colored lamps
// and exposure cannot make different anatomical labels look alike.
const studyGhost=new T.MeshBasicMaterial({color:'#929092',transparent:true,opacity:.19,
 depthWrite:false,toneMapped:false});
const sphere=new T.Mesh(new T.SphereGeometry(35,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{col:{value:new T.Color()}},vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform vec3 col;varying vec3 v;void main(){vec3 d=normalize(v);gl_FragColor=vec4(col*(1.0+.68*d.y-.38*d.x),1.);
#include <colorspace_fragment>
}`}))
scene.add(sphere)
let surfaceLost=false,returnFrames=0
// Linked studies share a single scene and draw twice. Only an unlocked surface
// allocates its own workspace. The right-hand scene remains authoritative.
const shell=$('main'),stageNode=document.querySelector('#study-stage')
const embedded=window.frameElement?.id==='surface-workspace'&&!!window.frameElement?.studyStart
let comparing=false,resumeMuscles=false,independent=null
const panes={w:1,h:1,dx:0,dy:0}
const splitGuide=el(shell,'div','','study-guide')
splitGuide.hidden=true
const leftTitle=el(splitGuide,'span'),rightTitle=el(splitGuide,'span')
// Display choices are independent of the linked pose and camera.
let paneMuscles=[false,true],labelPane=1
function panePicker(parent,index){
 const label=el(parent,'b')
 const select=el(parent,'select')
 select.setAttribute('aria-label',(index?'Right':'Left')+' study view')
 for(const [v,name] of [['body','Normal Body'],['muscles','Muscles']])el(select,'option',name).value=v
 select.onpointerdown=()=>selectStudyPane(index===0)
 select.onchange=()=>{
  const requested=select.value==='muscles'
  paneMuscles[index]=requested
  if(index===0&&independent){independent.workspace?.display(requested);return}
  labelPane=requested?index:1-index
  syncDisplay()
 }
 return {select,label,parent}
}
const pickers=[panePicker(leftTitle,0),panePicker(rightTitle,1)]
function showChoice(i,isBody,loading,blocked,name){
 const {parent,select,label}=pickers[i]
 label.hidden=isBody&&!loading
 label.textContent=loading?'Loading…':name
 select.hidden=!label.hidden
 select.disabled=blocked
 select.value=paneMuscles[i]?'muscles':'body'
 parent.classList.toggle('picker',!select.hidden)
}
function needsAtlas(){return paneMuscles[1]||(!independent&&paneMuscles[0])}
function syncDisplay(){
 if(!human()||ready!==subject||detecting)return
 if(needsAtlas()&&!poseLocked())void beginMuscleStudy()
 else if(!needsAtlas()&&poseLocked())endMuscleStudy()
 else {dirty=true;r.shadowMap.needsUpdate=true;ui()}
}
const linkButton=el(splitGuide,'button','','glass')
linkButton.id='study-link'
const pendingSurface=el(shell,'span','Opening surface…','surface-wait')
pendingSurface.hidden=true
function paintLink(){
 const linked=!independent
 linkButton.setAttribute('aria-pressed',String(linked))
 linkButton.setAttribute('aria-label',linked?'Unlink views':'Link views using the right pose')
 linkButton.title=linked?'Unlink views':'Link views · use '+(paneMuscles[1]?'Muscles':'Normal Body')
 linkButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
 (linked?'<path d="M10 13a4.5 4.5 0 0 0 6.7.4l3-3a4.5 4.5 0 0 0-6.4-6.4L11.6 5.7M14 11a4.5 4.5 0 0 0-6.7-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7"/>':'<path d="M14 4a4.5 4.5 0 0 1 6 6l-3 3M10 20a4.5 4.5 0 0 1-6-6l3-3M3 3l18 18"/>')+'</svg>'
}
function layoutPanes(w,h){
 const paired=comparing&&!independent,stacked=shell.clientHeight>shell.clientWidth
 const dx=paired&&!stacked?w/2:0,dy=paired&&stacked?h/2:0
 Object.assign(panes,{w:w-dx,h:h-dy,dx,dy})
 splitGuide.hidden=!comparing
 shell.classList.toggle('comparing',comparing)
 shell.classList.toggle('stacked',stacked)
 if(comparing){
  const blocked=ready!==subject||!!detecting
  if(!independent)showChoice(0,human(),!!studyPending&&paneMuscles[0],blocked,subject)
  showChoice(1,human(),!!studyPending&&paneMuscles[1],blocked,subject===planeSubject?'Planes':subject+' · B')
  linkButton.disabled=!independent&&(!!studyPending||ready!==subject||!!detecting)
  paintLink()
 }
}
let surfaceSelected=false
function selectStudyPane(left){
 if(!independent||left&&(!independent.workspace||independent.style.visibility!=='visible'))return
 const changed=surfaceSelected!==left
 surfaceSelected=left
 leftTitle.classList.toggle('editing',left)
 rightTitle.classList.toggle('editing',!left)
 if(!changed)return
 const peer=independent.workspace
 const open=left?!inspector.hidden:peer.state().open
 cameraMenu(false)
 peer.closeCamera()
 const current=left?peer.inspector:inspector
 current.hidden=!open
 bindSidebar(current,left?peer.toggle:toggleSidebar)
 if(left)inspector.hidden=true
 else peer.inspector.hidden=true
 document.body.classList.toggle('panel-open',open)
 syncDock()
}
stageNode.addEventListener('pointerdown',()=>selectStudyPane(false),true)
leftTitle.onclick=()=>selectStudyPane(true)
rightTitle.onclick=()=>selectStudyPane(false)
function closeIndependent(){
 if(surfaceSelected)selectStudyPane(false)
 rightTitle.classList.remove('editing')
 independent?.workspace?.releasePaint()
 independent?.remove()
 independent=null
 pendingSurface.hidden=true
 shell.classList.remove('independent')
}
function compareToggle(){
 if(comparing){
  closeIndependent()
  comparing=false
  if(!resumeMuscles&&poseLocked())endMuscleStudy()
  if(resumeMuscles&&human()&&!poseLocked())void beginMuscleStudy()
  resumeMuscles=false;resize();ui();return
 }
 if(embedded||studyPending||!model||detecting||ready!==subject)return
 resumeMuscles=!!study
 paneMuscles=[false,true];labelPane=1
 comparing=true
 if(human()&&!study)beginMuscleStudy()
 resize();ui()
}
function studySnapshot(){
 return structuredClone({builds,character:imported()?library.get(subject):null,tab,subject,angles,frame,handles,joint,modeTool,headPose,planeMode,skullMode,showEdges,guides,faceState,
  studio:studioResetState(),lights:lightResetState(),clothStudio,recalledClothStudio,clothing,pants,
  camera:perspectiveResetState(),rotation:rotation.values(),lab:lab?.captureStudy()})
}
linkButton.onclick=()=>{
 if(independent){
  closeIndependent();resize();ui();syncDisplay();return
 }
 if(!comparing||ready!==subject||studyPending||detecting)return
 const seed=studySnapshot()
 const peer=document.createElement('iframe')
 peer.id='surface-workspace';peer.title='Independent study view'
 peer.paintBooks=paintBooks
 peer.studyStart=seed
 peer.studyLabel=(name,isBody,active,loading,blocked)=>{
  if(independent!==peer)return
  if(peer.style.visibility==='visible'&&isBody&&!blocked)paneMuscles[0]=active||loading
  showChoice(0,isBody,loading,blocked||peer.style.visibility!=='visible',name)
 }
 peer.studyReady=()=>{
  if(independent!==peer)return
  pendingSurface.hidden=true;peer.style.visibility='visible'
  peer.workspace?.display(paneMuscles[0])
 }
 peer.addEventListener('load',()=>{
  if(independent===peer&&peer.studyStart&&peer.contentDocument?.readyState==='complete'){
   pendingSurface.textContent='Unable to start view. Relink to retry.'
  }
 })
 pendingSurface.textContent='Opening surface…'
 peer.src='./index.html?study=surface'
 peer.style.visibility='hidden';independent=peer
 shell.classList.add('independent')
 peer.selectPane=()=>{if(independent===peer)selectStudyPane(true)}
 peer.refreshDock=()=>{
  if(independent!==peer||!surfaceSelected)return
  document.body.classList.toggle('panel-open',peer.workspace.state().open)
  syncDock()
 }
 peer.exitStudy=()=>{if(independent===peer)compareToggle()}
 selectStudyPane(false)
 pendingSurface.hidden=false
 shell.insertBefore(peer,splitGuide)
 pickers[0].select.disabled=true
 resize();ui();syncDisplay()
}
async function initSurface(){
 const host=window.frameElement,s=structuredClone(host.studyStart)
 delete host.studyStart
 document.body.classList.add('surface-child')
 ;({tab,subject,angles,frame,handles,joint,modeTool,planeMode,skullMode,showEdges,clothStudio,recalledClothStudio}=s)
 Object.assign(guides,s.guides)
 Object.assign(builds,s.builds);Object.assign(headPose,s.headPose);Object.assign(faceState,s.faceState)
 Object.assign(clothing,s.clothing);Object.assign(pants,s.pants)
 lightingPreset=s.studio.preset
 if(s.character)library.adopt(s.character)
 if(human())lastFigure=subject
 showInspector(false)
 // The outer window owns all navigation and mounts only the active inspector.
 $('#tabs').remove()
 inspector.remove()
 host.workspace={
  display:want=>{
   if(want&&human()&&!poseLocked())void beginMuscleStudy()
   else if(!want&&poseLocked())endMuscleStudy()
   else ui()
  },
  releasePaint:()=>painter.dispose(),
  capture:(maxSide,requireDetail)=>captureScene(maxSide,requireDetail),
  inspector,toggle:toggleSidebar,closeCamera:()=>cameraMenu(false),
  state:()=>({tab,open:!inspector.hidden}),
  tool:name=>toolButtons.find(b=>b.dataset.tool===name)?.click(),
  dismiss:()=>showInspector(false)
 }
 document.addEventListener('pointerdown',()=>host.selectPane(),true)
 await load()
 if(!host.isConnected)return
 if(ready!==subject)throw Error("Independent subject did not load")
 if(s.lab){ensureLab();lab.restoreStudy(s.lab)}
 restoreLightResetState(s.lights);restoreStudioResetState(s.studio)
 rotation.restore(s.rotation)
 cam=s.camera.lens==='Orthographic'?orthoCam:perspCam;ctrl.object=cam
 restorePerspectiveResetState(s.camera)
 resize();ui();host.studyReady()
}
let handKit,handPending,handStudy,tipPoints
const fittedHands=new WeakMap()
async function prepareHands(){
 if(handKit)return handKit
 if(!handPending)handPending=Promise.all([import('./handref/luma.js'),import('./handref/wrists.js')])
  .then(async ([lib,fit])=>({...await lib.loadHands(),gestures:lib.gestures,fit:fit.fitHands}))
  .catch(error=>{handPending=null;console.warn('HandRef unavailable, using stock hands',error);return null})
 handKit=await handPending
 return handKit
}
// Rotate the palm in the same local frame as the native wrist controls.
function wristRotation(s){
 const b=bind(s)
 const transform=v=>pelvic(torso(clavicle(arm(v,b,s,1,1,1,1),b,s,1)))
 const origin=transform(b.wrist.clone())
 const axis=d=>transform(b.wrist.clone().addScaledVector(d,.001)).sub(origin).normalize()
 const x=axis(X),z=x.clone().cross(axis(Y)).normalize(),y=z.clone().cross(x)
 return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
}
function withHands(action){
 if(!handKit||!human()||ready!==subject||!model||model.material!==mat)return action()
 const g=model.geometry
 let fit=fittedHands.get(g)
 if(fit===undefined){
  try{fit=handKit.fit(g,detailView.rows(g)??(g===lite&&studyStockReturn?studyStockReturn.rows:base),handKit.low,subject)}
  catch(error){console.warn('Using original wrist surface',error);fit=null}
  fittedHands.set(g,fit)
 }
 if(!fit)return action()
 try{
  model.geometry=fit(angles,wristRotation,1+builds[subject][0]*.0011)
  return action()
 }finally{model.geometry=g}
}
function drawPair(camera){
 if(ready===planeSubject&&subject===planeSubject)ensurePlaneEdges()
 const {w,h,dx,dy}=panes,root=study?.volume.root
 const visible=root?.visible,material=model?.material,edges=planeEdges?.visible
 const clothes=textile.visible,lower=lowerMaterial.visible
 r.setScissorTest(true)
 try{
  function display(i){
   if(!root)return
   const muscles=paneMuscles[i]
   root.visible=muscles&&visible
   model.material=muscles?material:mat
   textile.visible=muscles?clothes:true
   lowerMaterial.visible=muscles?lower:true
  }
  display(0)
  r.setViewport(0,dy,w,h);r.setScissor(0,dy,w,h)
  withHands(()=>r.render(scene,camera))
  display(1)
  if(planeEdges)planeEdges.visible=!guideLayer||modelOpacity(guides)>0
  r.setViewport(dx,0,w,h);r.setScissor(dx,0,w,h)
  withHands(()=>r.render(scene,camera))
 }finally{
  if(root){root.visible=visible;model.material=material;textile.visible=clothes;lowerMaterial.visible=lower}
  if(planeEdges)planeEdges.visible=edges
  r.setScissorTest(false);r.setViewport(0,0,w+dx,h+dy)
 }
}
let drawnCamera=null,drawnModel=false
function drawStudio(camera){
 painter.prepare()
 drawnCamera=camera;drawnModel=!!model?.visible
 if(guideLayer&&guideLayer.head===model){guideLayer.render(()=>drawScenePass(camera),camera);return}
 drawScenePass(camera)
}
function drawScenePass(camera){
 if(comparing&&!independent)drawPair(camera)
 else withHands(()=>r.render(scene,camera))
}
function resize(){
 const {clientWidth:w,clientHeight:h}=canvas.parentNode
 if(!w||!h||surfaceLost)return
 // Supersample only the plane study. Keep a pixel budget on big screens.
 const ratio=model?.geometry?.userData.planeNormals
  ? Math.max(Math.min(1.4,devicePixelRatio),Math.min(2,Math.sqrt(4200000/(w*h))))
  : Math.min(1.4,devicePixelRatio)
 if(r.getPixelRatio()!==ratio)r.setPixelRatio(ratio)
 // Even setting an unchanged canvas size can clear its drawing buffer.
 if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))r.setSize(w,h,false)
 layoutPanes(w,h)
 stageAspect=panes.w/panes.h;projectCamera();if(frame==='Match')matchCamera();dirty=true
}
function refreshBodySurface(){
 if(document.hidden||surfaceLost)return
 resize()
 r.shadowMap.needsUpdate=true
 returnFrames=3
 dirty=true
}
const stageObserver=new ResizeObserver(resize)
stageObserver.observe(stageNode);stageObserver.observe(shell);resize()
window.addEventListener('studio:reveal-body',refreshBodySurface)
window.addEventListener('pageshow',refreshBodySurface)
document.addEventListener('visibilitychange',refreshBodySurface)
function loop(){
 requestAnimationFrame(loop)
 if(surfaceLost||document.hidden||(!dirty&&!returnFrames))return
 if(!canvas.parentNode.clientWidth||!canvas.parentNode.clientHeight)return
 cam.updateMatrixWorld();syncClothStudioView();markers();lightHandle()
 renderStudio()
 positionLabel()
 if(returnFrames)returnFrames--
 dirty=false
}
requestAnimationFrame(loop)
function light(type,color,power,az,el){return {type,color,power,az,el,angle:25,on:true}}
const studioPreset='Studio'
const originalStudioBackdrop='#191919'
const originalStudioBank=()=>[
 light('Sun','#ffe4bf',340,-42,38),light('Direct','#b6d8ff',125,53,15),light('Direct','#ffe3bf',390,152,32)
]
let lightingPreset=studioPreset,clothStudio=studioRoomSettings(),studioExposure=100
let recalledClothStudio=false,worldStudioBounce=55,worldStudioExposure=110
let authoredStudioFallback=originalStudioBank()
const isStudioPreset=()=>lightingPreset===studioPreset
// Only an identifiable older saved rig can still opt into the Lab renderer.
const isClothStudio=()=>isStudioPreset()&&recalledClothStudio
// The built-in world Studio remains editable in both head studies; they
// use the same authored defaults as the ordinary Main stage. Protect the
// old reference frames and legacy archived Lab room on those heads.
const headStudioContext=()=>['Asaro','Expression'].includes(tab)||subject==='Asaro Head'||subject==='Expression'
const ordinaryStudio=()=>isStudioPreset()&&(comparing||embedded||(!study&&!studyPending&&tab!=='Perspective'))&&frame!=='Match'&&
 (!recalledClothStudio||!headStudioContext())
const protectedStudio=()=>isStudioPreset()&&!ordinaryStudio()
const useClothRoom=()=>isClothStudio()&&ordinaryStudio()
const studioShadowsOff=()=>ordinaryStudio()&&!clothStudio.shadows
const renderLights=()=>protectedStudio()?authoredStudioFallback:lights
const viewLight=d=>useClothRoom()&&clothStudio.follow&&d.viewSpace===true&&!d.focus
let previousRoomState=false,previousProtectedStudio=false,previousViewTab
const previousViewQ=new T.Quaternion(0,0,0,0)
function syncClothStudioView(){
 const room=useClothRoom(),changed=room!==previousRoomState||protectedStudio()!==previousProtectedStudio
 if(changed)relight()
 if(room&&(changed||!previousViewQ.equals(cam.quaternion)||previousViewTab!==tab)){
  for(let i=0;i<lights.length;i++)if(lights[i].viewSpace)sources[i]&&positionLight(sources[i],lights[i])
  previousViewTab=tab;previousViewQ.copy(cam.quaternion);r.shadowMap.needsUpdate=true
 }
}

const extraLighting={
 'Coral Horizon':{backdrop:'#9c465a',ambient:0.24,shadowRadius:3,build:()=>[light('Sun','#ff6544',492,164,5),light('Direct','#ff9697',105,-56,8),light('Direct','#8476fd',131,28,62)]},
 'Lavender Sky':{backdrop:'#9482bd',ambient:0.59,shadowRadius:3,build:()=>[light('Sun','#d2bcff',255,-32,40),light('Direct','#ff9bd6',183,130,18),light('Direct','#92ddff',85,61,8)]},
 'Golden Hour':{backdrop:'#c18454',ambient:0.38,shadowRadius:3,build:()=>[light('Sun','#ffb351',430,-60,12),light('Direct','#ffdfa2',63,10,8),light('Direct','#84baff',98,140,55)]},
 'Blue Hour':{backdrop:'#425789',ambient:0.32,shadowRadius:3,build:()=>[light('Sun','#879bff',240,119,20),light('Direct','#aecbff',91,-42,46),light('Direct','#ff8d70',93,-100,4)]},
 'Peach Dawn':{backdrop:'#e4ad91',ambient:0.63,shadowRadius:3,build:()=>[light('Sun','#ffca8e',278,65,14),light('Direct','#ffd7db',108,-28,28),light('Direct','#aedaff',77,-140,52)]},
 'Pink Sunset':{backdrop:'#c97c9a',ambient:0.48,shadowRadius:3,build:()=>[light('Sun','#ffad78',400,-115,10),light('Direct','#ffa5d0',96,28,24),light('Direct','#9fafff',68,92,41)]},
 'Rembrandt':{backdrop:'#433632',ambient:.15,shadowRadius:2,
  caption:'A high side light leaves a small triangle of light on the far cheek.',
  build:()=>[light('Direct','#ffdeb4',345,-49,39),light('Direct','#bcd5ff',23,53,5)]},
 'Butterfly':{backdrop:'#897878',ambient:.49,shadowRadius:5,
  caption:'A centered key above the face casts a short shadow below the nose.',
  build:()=>[light('Direct','#fff0da',285,0,46),light('Direct','#ffe0cc',47,0,-36),light('Direct','#fff6ef',95,172,36)]},
 'Split':{backdrop:'#323338',ambient:.10,shadowRadius:1,
  caption:'A single side light divides the face into light and shadow.',
  build:()=>[light('Direct','#fff9ef',380,90,4)]},
 'Top Light':{backdrop:'#28292c',ambient:.18,shadowRadius:3,
  caption:'Overhead light emphasizes the brow, collarbones and shoulders.',
  build:()=>[light('Direct','#f2f6ff',425,0,83),light('Direct','#ccdfff',24,0,6)]},
 'Moonlight':{backdrop:'#162038',ambient:.18,shadowRadius:3,
  caption:'A cool backlight traces the outline with soft blue fill in front.',
  build:()=>[light('Sun','#98bfff',475,-133,47),light('Direct','#809fff',77,24,14)]},
 'Firelight':{backdrop:'#301d1b',ambient:.13,shadowRadius:5,
  caption:'A low amber glow reverses facial shadows against a cool edge light.',
  build:()=>[Object.assign(light('Spot','#ff9348',183,-29,-38),{mount:1.12,angle:46,penumbra:.7}),light('Direct','#97bfff',67,135,23)]},
 Overcast:{backdrop:'#81909d',ambient:.90,shadowRadius:9,shadowSize:512,floorShadow:.21,
  caption:'Soft blue-gray sky from several directions. Low contrast with a soft ground shadow.',
  build:()=>[light('Direct','#d7e8ff',74,-25,66),light('Direct','#e6efff',58,-72,38),light('Direct','#dbeaff',61,64,37),light('Direct','#d9e5f6',44,164,39)]},
 'Hard Window':{backdrop:'#596b7b',ambient:.33,shadowRadius:.8,floorShadow:.44,
  caption:'Hard sunlight from the side and a little cool fill. Use it to study sharp cast shadows.',
  build:()=>[light('Sun','#fff1d3',405,-61,41),light('Direct','#adccf4',29,42,23)]},
 'Rim Light':{backdrop:'#414751',ambient:.20,shadowRadius:1.7,floorShadow:.28,
  caption:'Bright rear-side light with very little front fill. Look for the bright edge against a dark face.',
  build:()=>[light('Direct','#eef1ff',575,144,30),light('Direct','#adc6e8',16,-12,16)]},
 'Warm Lamp':{backdrop:'#493b35',ambient:.26,shadowRadius:2.4,floorShadow:.30,
  caption:'Close amber spotlight. Its light falls off quickly as you move away from the lamp.',
  build:()=>[Object.assign(light('Spot','#ffcb8d',103,47,33),{angle:42,mount:.82,penumbra:.60})]}
}
const maxLights=12
function addLight(){
 if(lights.length>=maxLights)return
 if(isClothStudio()){
  selected=lights.length
  const added=light('Sun','#ffffff',150,wrapLabAzimuth(55+137*(selected-2)),selected%2?-25:20)
  lights.push({...added,angle:30,clothSource:true,viewSpace:clothStudio.follow})
  relight();ui();return
 }
 // Fill the largest remaining angular gap so new lights stay distinct.
 const azimuths=lights.map(d=>d.az).sort((a,b)=>a-b)
 let gap=-1,az=0
 for(let i=0;i<azimuths.length;i++){
  const start=azimuths[i],span=(azimuths[i+1]??azimuths[0]+360)-start
  if(span>gap){gap=span;az=(start+span/2+540)%360-180}
 }
 selected=lights.length
 lights.push(light('Spot','#ffffff',180,az,[25,48,-15][selected%3]))
 relight();ui()
}
function preset(n){
 const setup=extraLighting[n]
 lightingPreset=n
 recalledClothStudio=false
 previousViewTab=null
 if(isStudioPreset()){
  clothStudio=studioRoomSettings();studioExposure=100
  authoredStudioFallback=originalStudioBank()
  lights=originalStudioBank()
  bg=originalStudioBackdrop
 }else{
  lights=setup?setup.build():n=='Neon'?[light('Direct','#ff448f',340,-70,12),light('Direct','#36dbff',390,72,25)]:n=='Dusk'?[light('Sun','#ff934a',430,-75,8),light('Direct','#859fff',185,60,35)]:originalStudioBank()
  bg=setup?.backdrop??{Neon:'#28243d',Dusk:'#694e52'}[n]
 }
 selected=0;relight();rememberLightResetRecipe(n)
}
// The preset recipes retain their authored directional lights. Explicit manual
// Direct is a nearby broad studio key; manual Sun remains an infinite key.
const directMount=1.36,directCone=55,directSoftness=.60
const manualDirect=d=>d.type==='Direct'&&d.manualKind==='Direct'
const manualSun=d=>d.type==='Sun'&&d.manualKind==='Sun'
function lightIntensity(l,d){
 // Historical world lamps retain their authored placement and energy units.
 if(useClothRoom()&&d.clothSource)return d.on?d.power/100:0
 const unit=manualDirect(d)?directMount*directMount:l.isDirectionalLight?1:2
 return d.on?d.power/100*unit:0
}
function aimLight(l,d){
 if(!l.isSpotLight)return
 const broad=useClothRoom()&&d.clothSource?d.type==='Direct':manualDirect(d)
 l.angle=(broad?directCone:d.angle)*rad
 l.penumbra=broad?directSoftness:(useClothRoom()&&d.clothSource)?.45:(d.penumbra??.45)
}
function setLightType(d,type){
 const resume=type==='Sun'&&d.focus&&d.clothSource&&isClothStudio()
 const before=resume?sourceWorldDirection(lights.indexOf(d)):null
 d.type=type
 if(type==='Sun')delete d.focus
 if(before){
  d.viewSpace=clothStudio.follow
  setLightDirection(d,before)
 }
 if(type==='Sun'||type==='Direct')d.manualKind=type
 else delete d.manualKind
 relight()
}
function lightCenter(d){
 return (d.focus&&lab?.target(d.focus))||new T.Vector3(0,figure()?.67:.32,0)
}
function sourceWorldDirection(i){
 const d=lights[i]
 if(renderLights()===lights)return sources[i].position.clone().sub(lightCenter(d)).normalize()
 // The Lights dock can edit the Studio bank without overriding a protected
 // Photo Match, Muscle Study, or head render. Project its authored headings.
 const direction=clothDirection(d.az,d.el)
 return clothStudio.follow&&d.viewSpace&&!d.focus?direction.applyQuaternion(cam.quaternion):direction
}
function setLightDirection(d,world,round=false){
 const angles=directionAngles(world), from=round?labInputAngles:directionAngles
 if(d.viewSpace&&isClothStudio()){
  d.worldAngles=angles
  Object.assign(d,from(world.clone().applyQuaternion(cam.quaternion.clone().invert())))
 }else Object.assign(d,from(world))
}
function positionLight(l,d){
 const relative=viewLight(d),stored=d.worldAngles
 const direction=clothDirection(!relative&&d.viewSpace&&stored?stored.az:d.az,!relative&&d.viewSpace&&stored?stored.el:d.el)
 if(relative){
  direction.applyQuaternion(cam.quaternion)
  d.worldAngles=directionAngles(direction)
 }
 const center=lightCenter(d)
 const labPosition=useClothRoom()&&!d.focus&&d.clothSource===true
 let distance=labPosition?1:manualDirect(d)?directMount:l.isSpotLight?(d.mount??1.5):1.5
 if(l.target)l.target.position.copy(center)
 if(l.isDirectionalLight&&l.castShadow){
  // Cloth Lab's cloth form draws at 0.4 scale. Adapt the same caster
  // coverage to Main's full-sized figure, expanding for placed props.
  const placed=lab?.extent(center)||0
  const extent=Math.max(labPosition?.8:subject===planeSubject?.39:figure()?.85:.58,placed)
  if(!labPosition||placed>.8)distance=Math.max(distance,extent+.2)
  Object.assign(l.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,
   near:labPosition?.05:.04,far:labPosition&&placed<=.8?2:Math.max(5,distance+extent+.2)})
  l.shadow.camera.updateProjectionMatrix()
 }
 if(d.viewSpace&&useClothRoom())l.position.copy(center).addScaledVector(direction,distance)
 else{
  // Keep the original numeric placement path for every pre-existing world lamp.
  const a=d.az*rad,e=d.el*rad
  l.position.set(distance*Math.sin(a)*Math.cos(e),distance*Math.sin(e),distance*Math.cos(a)*Math.cos(e)).add(center)
 }
}
let sources=[]
function relight(){
 const setup=extraLighting[lightingPreset],room=useClothRoom(),bank=renderLights()
 previousRoomState=room;previousProtectedStudio=protectedStudio()
 // In Three r160 the radius parameter is sampled in PCF, not PCFSoft.
 // Keep the existing presets on their original filtering path.
 const first=studioShadowsOff()?null:bank.find(d=>d.on&&d.power>0&&d.type!=='Point')||bank[0]
 const explicit=first&&(manualSun(first)||manualDirect(first))
 const filter=(room||setup||explicit)?T.PCFShadowMap:T.PCFSoftShadowMap
 if(r.shadowMap.type!==filter){
  r.shadowMap.type=filter
  scene.traverse(o=>{
   if(Array.isArray(o.material))for(let m of o.material)m.needsUpdate=true
   else if(o.material)o.material.needsUpdate=true
  })
 }
 floor.material.opacity=setup?.floorShadow??.42
 for(let l of sources){scene.remove(l,l.target);l.shadow?.dispose()}sources=[]
 for(const d of bank){
 const broad=room&&d.clothSource?d.type==='Direct':manualDirect(d)
 let l=(d.type==='Spot'||broad)?new T.SpotLight():d.type==='Point'?new T.PointLight():new T.DirectionalLight()
 l.color.set(d.color);l.intensity=lightIntensity(l,d)
 if(l.target)scene.add(l.target)
 aimLight(l,d)
 if(d===first&&d.on&&d.power>0&&!l.isPointLight){l.castShadow=true;const planeStudy=subject===planeSubject&&!!model?.geometry?.userData.planeNormals;const size=room?2048:setup?.shadowSize??(planeStudy?2048:1024);l.shadow.mapSize.set(size,size);const extent=subject===planeSubject?.39:figure()?.85:.58;Object.assign(l.shadow.camera,{near:room?.05:.04,far:room?2:5,left:-extent,right:extent,top:extent,bottom:-extent});l.shadow.camera.updateProjectionMatrix();l.shadow.normalBias=room?.0015:planeStudy?.00035:.001;l.shadow.bias=room?-.0002:planeStudy?-.00008:-.00015;l.shadow.radius=room?3:manualSun(d)?.72:manualDirect(d)?4.4:setup?.shadowRadius??(d.type=='Sun'?1:4)}
 positionLight(l,d);sources.push(l);scene.add(l)
 }r.shadowMap.needsUpdate=true;shade()
}
// The backdrop contributes diffuse fill. The photographed environment supplies
// the specular reflections, prefiltered by Three.js for material roughness.
let studioMap=null,loadingStudio=false,studioReady,clothRoom=null,clothRoomReady
function setMaterialRoom(){
 const useRoom=useClothRoom()
 const texture=useRoom?(clothRoom?.texture??studioMap):studioMap
 if(mat.envMap!==texture){mat.envMap=texture;mat.needsUpdate=true}
 const planes=subject==='Asaro Head'&&model?.geometry?.userData.planeNormals
 mat.envMapIntensity=useRoom?clothStudio.ambient/100*.7:planes?1.05-.22*(1-metal/100):1.05
}
function syncClothRoom(){
 if(clothRoomReady||clothRoom)return
 clothRoomReady=import('./cloth-studio-room.js?v=1').then(({RoomEnvironment})=>{
  const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(r)
  try{clothRoom=pmrem.fromScene(room,.04)}finally{room.dispose();pmrem.dispose()}
  setMaterialRoom();dirty=true
 }).catch(error=>{console.warn('Neutral Studio room unavailable; using the hosted HDR.',error)})
}
const reflectedFill={value:new T.Color()}, subjectRoomWeight={value:new T.Color(1,1,1)}
// Props retain reflection.js’s shared lamp-driven HDR uniform. Only the study
// subject switches to the neutral room under this preset.
mat.onBeforeCompile=shader=>{if(!useClothRoom())studioReflection(shader,reflectedFill,subjectRoomWeight)}
mat.customProgramCacheKey=()=>useClothRoom()?'luma-lab-neutral-room':'luma-authored-room'
mat.envMapIntensity=1.05
const finishes=[['Chrome','#c8cacc',100,6],['Silver','#faf8f1',100,23],['Gold','#ffd276',100,15],['Plaster','#e6d5bc',0,78]]
let studioPreview,studioRequest
function syncStudio(refine=false){
 if(loadingStudio)return
 // Keep the authored lights and a small copy of the same environment
 // until the active figure is usable. A late preview must never win.
 if(progressive&&!refine){
  studioPreview??=import('./RGBELoader.js').then(({RGBELoader})=>
   new RGBELoader().loadAsync('./progressive/studio-lite.hdr?v=1')
  ).then(texture=>{
   if(studioMap){texture.dispose();return}
   texture.mapping=T.EquirectangularReflectionMapping
   studioMap=texture;setMaterialRoom();dirty=true
  }).catch(error=>console.warn('Studio preview unavailable',error))
  return
 }
 loadingStudio=true
 const controller=studioRequest=new AbortController()
 studioReady=Promise.all([import('./RGBELoader.js'),asset('studio','./studio.hdr',controller.signal,'low')])
 .then(([{RGBELoader},data])=>{
  if(controller.signal.aborted)return
  const hdr=new RGBELoader().parse(data)
  const texture=new T.DataTexture(hdr.data,hdr.width,hdr.height,T.RGBAFormat,hdr.type)
  texture.colorSpace=T.LinearSRGBColorSpace
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.flipY=true;texture.needsUpdate=true
  texture.mapping=T.EquirectangularReflectionMapping
  const old=studioMap
  studioMap=texture;setMaterialRoom();dirty=true
  old?.dispose()
 }).catch(error=>{
  if(controller.signal.aborted)return
  loadingStudio=false
  console.warn('Studio reflections unavailable',error)
  if(!studioMap){msg.textContent='Studio reflections could not load. Try the material again.';setTimeout(()=>msg.textContent='',3200)}
 }).finally(()=>{if(studioRequest===controller)studioRequest=null})
}
function shade(){
 syncStudio()
 const labRoom=useClothRoom()
 const c=new T.Color(bg)
 document.body.style.backgroundColor=bg
 document.body.classList.toggle('light-stage',.2126*c.r+.7152*c.g+.0722*c.b>.32)
 sphere.material.uniforms.col.value.copy(c)
 sphere.visible=!labRoom;scene.background=labRoom?c:null
 const desiredTone=labRoom?nativeLabToneMapping():T.ACESFilmicToneMapping
 if(r.toneMapping!==desiredTone){r.toneMapping=desiredTone;mat.needsUpdate=true}
 if(labRoom){
  const fill=clothLightingFill(bg,clothStudio,lights)
  hemi.color.copy(fill.sky);hemi.groundColor.copy(fill.ground);hemi.intensity=fill.hemisphereIntensity
  clothBounceLight.color.copy(fill.bounceSky);clothBounceLight.groundColor.copy(fill.bounceGround)
  clothBounceLight.intensity=fill.bounceIntensity;clothBounceLight.visible=fill.bounceVisible
  reflectedFill.value.setRGB(0,0,0)
  syncClothRoom()
 }else{
  clothBounceLight.visible=false
  const fillBounce=isStudioPreset()?(isClothStudio()?clothStudio.bounce:worldStudioBounce):bounce
  reflectedFill.value.copy(c).multiplyScalar(fillBounce/55*.65)
  hemi.color.set('#e7ecff').multiplyScalar(.36).add(c.clone().multiplyScalar(fillBounce/28))
  hemi.groundColor.copy(c).multiplyScalar(fillBounce/10);hemi.intensity=extraLighting[lightingPreset]?.ambient??1
 }
 setMaterialRoom()
 const headShading=!!(model?.geometry?.userData.skull||model?.geometry?.userData.planeNormals)
 if(mat.vertexColors!==headShading){mat.vertexColors=headShading;mat.needsUpdate=true}
 mat.color.set(mode=='Clay'?clay:skin);fabric.color.set(suit);mat.roughness=rough/100;mat.metalness=metal/100;r.toneMappingExposure=(isClothStudio()?studioExposure:isStudioPreset()?worldStudioExposure:exposure)/100
 if(customModel)customModel.surface(library.get(ready)?.clay?mat:null)
 else if(model)model.material=model.geometry.userData.faceMaterials||(study?studyGhost:mat)
 const showCloth=!study
 if(textile.visible!==showCloth||lowerMaterial.visible!==showCloth){
  textile.visible=lowerMaterial.visible=showCloth;r.shadowMap.needsUpdate=true
 }
 dirty=true
}
function resetMatchLens(){
 perspCam.up.set(0,1,0)
 perspCam.clearViewOffset();perspCam.fov=31;projectCamera()
}
function selectLens(name,customFov){
 const opt=lenses[name]
 if(!opt&&name!=='Custom')return
 if(frame==='Match'){frame='Full';perspCam.clearViewOffset()}
 const target=ctrl.target,delta=cam.position.clone().sub(target)
 const distance=Math.max(.06,delta.length())
 const currentSpan=cam.isOrthographicCamera?orthoHeight/cam.zoom:spanFor(distance,perspCam.fov)
 const span=currentSpan/lensScale(lens)*lensScale(name)
 const next=name==='Orthographic'?orthoCam:perspCam
 if(next!==cam){next.position.copy(cam.position);next.up.copy(cam.up);cam=next;ctrl.object=next}
 lens=name
 if(cam.isOrthographicCamera)setOrthoHeight(span)
 else{
  cam.fov=customFov??opt.fov;projectCamera()
  if(customFov==null)cam.position.copy(target).add(delta.setLength(Math.min(8,Math.max(.06,distanceFor(span,cam.fov)))))
 }
 ctrl.update();overlay();renderCameraMenu();dirty=true
}
const planeSubject='Asaro Head'
const studyHead=()=>subject===planeSubject||subject==='Expression'
const planeViews={Front:0,'Three-quarter':-45,Profile:-90,Back:180,'Other ¾':45,'Other side':90}
const headPose={Turn:0,Nod:0,Tilt:0}
let planeMode='Simplified',skullMode=false
let planeEdges=null,showEdges=false
const guides=defaultGuides()
let guideLayer=null
function clearGuides(){
 guideLayer?.dispose()
 guideLayer=null
}
function syncGuides(){
 const active=guides.enabled&&tab==='Asaro'&&ready===planeSubject&&subject===planeSubject&&model
 if(!active&&!guideLayer)return
 if(!active||guideLayer?.head!==model)clearGuides()
 if(active){
  guideLayer??=construction(model,!!model.geometry.userData.skull)
  guideLayer.update(guides)
 }
 if(planeEdges)planeEdges.visible=showEdges&&(!active||modelOpacity(guides)>0)
 dirty=true
 r.shadowMap.needsUpdate=true
}
function guideControls(){
 const line=row()
 const toggle=btn(line,'Loomis construction',()=>{guides.enabled=!guides.enabled;ui()},guides.enabled)
 toggle.setAttribute('aria-pressed',String(guides.enabled))
 if(!guides.enabled)return
 const control=el(box,'div','','loomisControls'),parent=box
 box=control
 const title=el(box,'strong')
 let xrayButton
 const caption=()=>{
  if(xrayButton)xrayButton.disabled=guides.stage===1
  title.textContent=guides.stage+' / '+guideStages.length+' · '+guideStages[guides.stage-1]
 }
 caption()
 function range(label,key,min,max){
  slider(label,guides[key],min,max,value=>{guides[key]=value
   caption();syncGuides()})
  const input=box.lastElementChild.querySelector('input')
  input.setAttribute('aria-label',label)
  if(key==='stage'){
   const hint=()=>input.setAttribute('aria-valuetext',title.textContent)
   hint();input.addEventListener('input',hint)
  }
 }
 range('Stage','stage',1,guideStages.length)
 range('Guides %','opacity',0,100)
 range('Model %','model',0,100)
 const actions=row()
 const xray=btn(actions,'X-ray',()=>{guides.xray=!guides.xray;ui()},guides.xray)
 xray.setAttribute('aria-pressed',String(guides.xray))
 xrayButton=xray;caption()
 const tint=el(actions,'input')
 tint.type='color';tint.value=guides.color;tint.title='Guide colour'
 tint.setAttribute('aria-label',tint.title)
 tint.oninput=()=>{guides.color=tint.value;syncGuides()}
 btn(actions,'Reset guides',()=>{Object.assign(guides,defaultGuides(),{enabled:true});ui()})
 box=parent
}
// Extracting all crease edges is expensive on phones. Only the overlay
// and the second Study pane need them.
function ensurePlaneEdges(){
 if(planeEdges||model.geometry.userData.skull)return
 planeEdges=new T.LineSegments(new T.EdgesGeometry(model.geometry,13),new T.LineBasicMaterial({color:0x271f1b,transparent:true,opacity:.65,depthWrite:false}))
 planeEdges.scale.setScalar(1.002)
 planeEdges.visible=showEdges&&(!guideLayer||modelOpacity(guides)>0)
 model.add(planeEdges)
}
function orientHead(){
 if(subject!==planeSubject||ready!==subject||!model)return
 if(showEdges)ensurePlaneEdges()
 model.position.set(0,.36,0)
 model.rotation.set(headPose.Nod*rad,headPose.Turn*rad,-headPose.Tilt*rad,'YXZ')
 model.updateMatrixWorld()
 if(planeEdges)planeEdges.visible=showEdges&&(!guideLayer||modelOpacity(guides)>0)
 dirty=true;r.shadowMap.needsUpdate=true
}
function headModes(){
 const row=el(panel,'div','','row headModes')
 panel.prepend(row)
 const current=tab==='Expression'?'Expression':skullMode?'Skeleton':'Asaro Head'
 for(const name of ['Asaro Head','Skeleton','Expression']){
  const button=btn(row,name,()=>{
   if(name===current)return
   const next=name==='Expression'?'Expression':'Asaro'
   if(next==='Asaro')skullMode=name==='Skeleton'
   if(tab!==next)toolButtons.find(b=>b.dataset.tool===next).click()
   else{load();ui()}
  },name===current)
  button.setAttribute('aria-pressed',String(name===current))
 }
}
function headControls(){
 if(skullMode){
  section('Skull')
  const credit=el(box,'small')
  const link=el(credit,'a','BodyParts3D · © DBCLS · CC BY-SA 2.1 Japan ↗','muscle-source')
  link.href='./skull-credit.txt?v=2';link.target='_blank';link.rel='noopener'
 }else{
  section('Head planes')
  options(['Simplified','Detailed'],planeMode,next=>{
   if(next!==planeMode){planeMode=next;load()}
  })
  el(box,'small',planeMode==='Detailed'?'Detailed planes on both sides.':'Original study with simple planes on one side and detailed planes on the other.')
  {
   const credit=el(box,'small')
   const link=el(credit,'a','Asaro study by IdonKorch · CC BY 4.0 ↗','muscle-source')
   link.href='./asaro-credit.txt';link.target='_blank';link.rel='noopener'
  }
 }
 if(tab==='Asaro')guideControls()
 for(const pair of [['Front','Back'],['Three-quarter','Other ¾'],['Profile','Other side']]){
  const views=row()
  for(const label of pair)btn(views,label,()=>{view(label);ui()},frame===label,label)
 }
 if(ready!==planeSubject)return
 for(const [key,max] of [['Turn',180],['Nod',70],['Tilt',70]]){
  slider(key+' °',headPose[key],-max,max,n=>{headPose[key]=n;orientHead()})
 }
 if(skullMode)return
 const line=row()
 const edge=btn(line,'Plane edges',()=>{showEdges=!showEdges;orientHead();ui()},showEdges)
 edge.setAttribute('aria-pressed',String(showEdges))
 el(box,'small','Drag to orbit. Change the head angles to turn the planes under a fixed light.')
}
function view(v){
 if(studyHead()&&!Object.hasOwn(planeViews,v))v='Front'
 if(v=='Match'&&!angles.matched)v='Full'
 if(frame=='Match'&&v!='Match'){resetMatchLens();lens='Standard'}
 if(v==='Match'&&cam!==perspCam){cam=perspCam;ctrl.object=perspCam}
 if(v==='Match')lens='Standard'
 frame=v
 if(v=='Match')matchCamera()
 else{
 let [y,d]=figure()?({Portrait:[.845,.69],Face:[.93,.33],Full:[.5,2.05],Back:[.5,2.05]}[v]):[.31,1.45]
 if(figure()&&(v=='Full'||v=='Back')&&ready==subject){
 let top=Math.max(1,...Object.values(positions()).map(p=>p.y-bodyOffset().y+.113));y=top/2;d*=top
 }
 if(studyHead()){y=subject==='Expression'?.355:.36;d=1.36}
 if(imported()){y=new T.Box3().setFromObject(model,true).getCenter(point()).y;d=2.1*Math.max(1,1/stageAspect)}
 const baseline=studyHead()?d*Math.max(1,.89/stageAspect):d*Math.max(1,.75/stageAspect)*(v=='Full'||v=='Back'?1.17:1)
 const span=spanFor(baseline,31)*lensScale(lens)
 if(cam.isOrthographicCamera)setOrthoHeight(span)
 const distance=cam.isOrthographicCamera?baseline:distanceFor(span,cam.fov)
 ctrl.target.set(0,y,0)
 if(studyHead()){
  const theta=planeViews[v]*rad
  cam.position.set(Math.sin(theta),0,Math.cos(theta))
 }else cam.position.set(v=='Portrait'?.36:0,.045,v=='Back'?-1:1)
 cam.position.normalize().multiplyScalar(distance).add(ctrl.target);ctrl.update();dirty=true
 }
 overlay();renderCameraMenu()
}
function renderCameraMenu(){
 const frames=$('#views'),modes=$('#lenses')
 const label=frame==='Match'?'Match':lens==='Orthographic'?'Ortho':lens==='Standard'?'View':lens
 $('#camera').dataset.tip=label==='View'?'View':'View · '+label
 $('#camera').setAttribute('aria-label','View options. Current lens: '+(frame==='Match'?'Photo Match':lens))
 $('#camera').title=frame==='Match'?'Photo Match':lens+' lens'
 frames.replaceChildren();modes.replaceChildren()
 for(let f of studyHead()?Object.keys(planeViews):figure()?(angles.matched?['Match','Full','Face','Back']:['Portrait','Face','Full','Back']):['Full','Back'])btn(frames,f,()=>view(f),frame===f).setAttribute('aria-pressed',String(frame===f))
 btn(frames,'Recenter',()=>view(frame),false,'Recenter current view')
 for(const [name,opt] of Object.entries(lenses)){
  const active=frame!=='Match'&&lens===name
  btn(modes,name,()=>{selectLens(name);if(tab==='Studio')ui()},active,opt.help).setAttribute('aria-pressed',String(active))
 }
 $('#lens-note').textContent=frame==='Match'?'Photo Match uses the photo’s perspective. Choosing a lens exits Match.':
 lens==='Custom'?'Custom lens · '+Math.round(cam.fov)+'°':lenses[lens].help
}
// Coalesce simultaneous requests. Never retain a failed download.
const previews=new Map()
const stockAssets=new Map()
let stockIds=null, studyStockReturn=null
function requestBuffer(file,signal){
 return fetch('./'+file,{signal}).then(response=>{
  if(!response.ok)throw Error('Missing figure data: '+file)
  return response.arrayBuffer()
 })
}
function geometryForRows(n,indices){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3))
 g.setIndex(new T.BufferAttribute(indices,1))
 return g
}
function decodeStock(buffer){
  const [magic,n,ni,armBytes,legBytes]=new Uint32Array(buffer,0,5)
  if(magic!==0x3154534c||!n||!ni||ni%3||20+24*n+4*ni+armBytes+legBytes!==buffer.byteLength)throw Error('Incomplete stock figure')
  const rows=new Float32Array(buffer,20,5*n),ids=new Uint32Array(buffer,20+20*n,n)
  const indices=new Uint32Array(buffer,20+24*n,ni)
  if(!indices.every(i=>i<n))throw Error('Invalid stock figure topology')
  const start=20+24*n+4*ni
  const arm=decodeArm(buffer,start,armBytes,n),legs=decodeLegs(buffer,start+armBytes,legBytes,n)
  return {rows,ids,indices,arm,legs}
}
function requestStock(s){
 if(!stockAssets.has(s)){
  const key=s.toLowerCase()
  const original=()=>requestBuffer(key+'.stock?v=3').then(decodeStock)
  const pending=progressive?packed(key+'-lite',undefined,'high').then(decodeStock).catch(original):original()
  stockAssets.set(s,pending.catch(error=>{stockAssets.delete(s);throw error}))
 }
 return stockAssets.get(s)
}
function canonicalStudyGeometry(buffer){
 const n=new Uint32Array(buffer,0,1)[0],rows=new Float32Array(buffer,4,n*5)
 const faces=new Uint32Array(buffer,4+n*20),idx=new Uint32Array(faces.length);let a=0,b=idx.length
 for(let i=0;i<faces.length;i+=3){const f=faces[i],h=faces[i+1],j=faces[i+2],cl=rows[5*f+4]+rows[5*h+4]+rows[5*j+4]>1,k=cl?(b-=3):a;if(!cl)a+=3;idx[k]=f;idx[k+1]=h;idx[k+2]=j}
 const g=geometryForRows(n,idx);g.addGroup(0,a,0);g.addGroup(a,idx.length-a,1)
 return {rows,g,n}
}
// Kept solely for an explicitly opened Muscle Study if its normal light atlas fails.
// Canonical surface assets are not part of ordinary posing or Photo Match.
async function mountStudyFallback(stage){
 if(!stockIds)return true
 if(!human()){endMuscleStudy();return false}
 const key=stage.subject.toLowerCase(),request=stage.fallbackRequest=new AbortController()
 let b,a,l
 try{[b,a,l]=await bodyBuffers(key,request.signal)}
 catch(error){request.abort();throw error}
 finally{if(stage.fallbackRequest===request)stage.fallbackRequest=null}
 if(request.signal.aborted||studyPending!==stage||model!==stage.model||subject!==stage.subject||full!==stage.geometry)return false
 const n=new Uint32Array(b,0,1)[0],arm=decodeArm(a,0,a.byteLength,n),legs=decodeLegs(l,0,l.byteLength,n)
 const {rows,g}=canonicalStudyGeometry(b)
 studyStockReturn={model,geometry:full,rows:base,ids:stockIds,arm:corrections[subject],legs:legData[subject],dense:g}
 lite=full;subset=stockIds;stockIds=null
 full=g;base=rows;corrections[subject]=arm;legData[subject]=legs;stage.geometry=g
 pose();return true
}
function restoreStockAfterStudy(){
 const old=studyStockReturn;if(!old)return
 studyStockReturn=null
 old.dense.dispose()
 if(old.model!==model)return
 full=old.geometry;model.geometry=full;base=old.rows;stockIds=old.ids
 corrections[subject]=old.arm;legData[subject]=old.legs;lite=null;subset=null
}
function previewBytes(key){
 if(!previews.has(key))previews.set(key,fetch('./'+key+'.fast').then(async response=>{
  if(!response.ok)throw Error('Preview unavailable')
  const data=await response.arrayBuffer()
  const n=new Uint32Array(data,0,1)[0]
  if(!n||data.byteLength<=4+4*n||(data.byteLength-4-4*n)%12)throw Error('Incomplete preview')
  return data
 }).catch(error=>{previews.delete(key);throw error}))
 return previews.get(key)
}
let loadingFigure,meshRequest,meshUpgrade,meshSource
function offerDetail(retry=false){
 detailButton.textContent=retry?'Retry detail':'Load full detail'
 detailButton.hidden=false
}
// Refine the existing object so camera, guides, rotation, live expressions
// and the user's current controls remain attached throughout the swap.
function refineMesh(){
 if(!meshSource||!full?.userData.preview||meshUpgrade)return meshUpgrade
 const source=meshSource,preview=full,owner=model
 const controller=meshRequest=new AbortController()
 meshUpgrade=source(false,controller.signal).then(g=>{
  if(controller.signal.aborted||owner!==model||full!==preview){g.dispose();return}
  if(planeEdges){
   const edges=new T.EdgesGeometry(g,13)
   planeEdges.geometry.dispose();planeEdges.geometry=edges
  }
  full=model.geometry=g
  if(subject==='Foot'){
   base=g.userData.rows;subset=preview.userData.ids;lite=preview
   pose(!!drag)
   return
  }
  preview.dispose()
  if(subject==='Expression')moveExpression()
  else orientHead()
 }).catch(error=>{
  if(controller.signal.aborted)return
  console.warn('Keeping interactive mesh',error)
  offerDetail(true)
 }).finally(()=>{if(meshRequest===controller)meshUpgrade=null})
 return meshUpgrade
}
function upgradeCurrent(){
 if(ready!==subject||behindCloth())return
 if(saveData){if(human()||full?.userData.preview)offerDetail();return}
 syncStudio(true)
 if(meshSource)refineMesh()
}
detailButton.onclick=()=>{
 saveData=false;detailButton.hidden=true
 upgradeCurrent()
 if(canRefineBody())detailView.schedule(subject)
}
function load(){
 const pending=loadFigure()
 loadingFigure=pending
 return pending
}
async function loadFigure(){
 meshRequest?.abort();meshSource=meshUpgrade=null
 detailButton.hidden=true
 detailView.clear()
 let id=++request,s=subject
 const keepHeadView=s===planeSubject&&ready===s&&model&&Object.hasOwn(planeViews,frame)
 msg.textContent=s===planeSubject&&skullMode?'Loading skull…':'Loading '+s.toLowerCase()+'…'
 try{
 let g,nextModel,nextHand
 if(imported()){
  nextModel=await library.load(s)
  if(id!==request){nextModel.dispose();return}
 }else if(human()){
 const hands=()=>prepareHands().then(kit=>{
   if(kit&&id===request&&ready===s){dirty=true;r.shadowMap.needsUpdate=true;if(tab==='Pose')ui()}
  })
  if(!progressive)hands()
  const stock=await requestStock(s);if(id!==request)return
  if(progressive)hands()
 base=stock.rows;stockIds=stock.ids;corrections[s]=stock.arm;legData[s]=stock.legs
 g=geometryForRows(stock.ids.length,stock.indices)
 }else if(s==='Hand'&&await prepareHands()){
  if(id!==request)return
  nextHand=handKit.single();g=nextHand.g
 }else if(s==='Hand'){
 if(id!==request)return
 const [raw,meta]=await Promise.all([fetch('./'+s+'.bin').then(x=>x.arrayBuffer()),fetch('./'+s+'.json').then(x=>x.json())]);if(id!=request)return
 digits=meta;let n=new Uint32Array(raw,0,1)[0];base=new Float32Array(raw,4,n*8)
 g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));g.setIndex(new T.BufferAttribute(new Uint32Array(raw,4+n*32),1))
 }else if(studyHead()||s==='Foot'){
  const {sex,style}=faceState,skull=skullMode,mode=skull?'Skeleton':planeMode
  const source=meshSource=async(preview,signal)=>{
   if(s==='Foot'){
    const raw=await (preview?packed('foot-lite',signal,'high'):asset('foot','./Foot.bin',signal))
    const n=new Uint32Array(raw,0,1)[0]
    const index=new Uint32Array(raw,4+n*(preview?36:32))
    if(!n||!index.length||index.length%3||index.some(i=>i>=n))throw Error('Invalid foot geometry')
    const foot=geometryForRows(n,index)
    foot.userData.rows=new Float32Array(raw,4,n*8)
    foot.userData.preview=preview
    if(preview)foot.userData.ids=new Uint32Array(raw,4+n*32,n)
    return foot
   }
   if(s==='Expression'){
    const face=await loadFace(sex,style,{preview,signal})
    Object.assign(face.userData,{sex,style})
    return face
   }
   const head=await importedHead(T,mode,{preview,signal})
   head.userData.skull=skull
   return head
  }
  const {signal}=meshRequest=new AbortController()
  const preview=progressive&&(s!=='Expression'||style==='Clay')
  const first=source(preview,signal).catch(error=>{
   if(signal.aborted||!preview)throw error
   return source(false,signal)
  })
  const [geometry,meta]=await Promise.all([first,s==='Foot'&&fetch('./Foot.json',{signal}).then(response=>response.json())])
  if(id!==request){geometry.dispose();return}
  g=geometry
  if(s==='Foot'){base=g.userData.rows;digits=meta}
 }else{
 g=s=='Cube'?new T.BoxGeometry(.53,.53,.53):s=='Ring'?new T.TorusGeometry(.23,.081,64,144):s=='Cylinder'?new T.CylinderGeometry(.25,.25,.6,128):new T.SphereGeometry(.3,128,96)
 g.translate(0,s=='Cube'?.265:s=='Ring'?.311:.3,0)
 }
 clearGuides()
 if(planeEdges){planeEdges.geometry.dispose();planeEdges.material.dispose();planeEdges=null}
 if(model){clearCloth();model.removeFromParent();full?.dispose();lite?.dispose()}
 customModel?.dispose();customModel=nextModel
 handStudy=nextHand;tipPoints=null
 full=g;lite=null;subset=null
 if(!human())stockIds=null
 if(part()&&!handStudy&&!g.userData.preview)previewBytes(s).then(bytes=>{
 if(full!=g)return
 let count=new Uint32Array(bytes,0,1)[0];subset=new Uint32Array(bytes,4,count)
 lite=new T.BufferGeometry();lite.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));lite.setIndex(new T.BufferAttribute(new Uint32Array(bytes,4+count*4),1))
 }).catch(()=>{if(full===g){lite=null;subset=null}})
 const switchingPlanes=!!model?.geometry?.userData.planeNormals!==!!g?.userData.planeNormals
 model=nextModel?.root||new T.Mesh(g,mat)
 if(switchingPlanes)resize()
 model.castShadow=model.receiveShadow=true;rotation.attach(model);ready=s;painter.select(human()?s:null);pose();relight();if(!keepHeadView)view(figure()?frame:'Full');msg.textContent='';ui()
 upgradeCurrent()
 if(comparing&&needsAtlas()&&human()&&!poseLocked())void beginMuscleStudy()
 }catch(e){
  if(id!==request)return
  if(imported()){subject=ready||'Female';msg.textContent='Could not open this character. Try another GLB.';ui();return}
  if(s===planeSubject&&skullMode){
   skullMode=false
   await load()
   if(subject===planeSubject&&!skullMode)msg.textContent='Skull unavailable. Select Skeleton to retry.'
   return
  }
  msg.textContent=studyHead()?'Head unavailable. Reload to retry.':'Could not load model. Reload to retry.'
  console.error(e)
 }
}
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
function bounded(work,ms,message){
 let timeout
 return Promise.race([work,new Promise((_,reject)=>{
  timeout=setTimeout(()=>reject(new Error(message)),ms)
 })]).finally(()=>clearTimeout(timeout))
}
let photoSelection=0
async function acceptPhoto(file){
 if(!file)return
 if(comparing&&poseLocked())endMuscleStudy()
 if(poseLocked()){msg.textContent='Turn off Muscle Study to import a photo.';return}
 const id=++photoSelection
 const pending=!human()?switchTo('Female'):loadingFigure
 const target=subject
 if(ready!==target){
  msg.textContent='Opening the figure for your photo…'
  try{await bounded(pending,30000,'Figure unavailable')}catch{}
 }
 if(id!==photoSelection||target!==subject)return
 if(ready!==target||!human()){msg.textContent='Figure unavailable. Reload Body and try the photo again.';return}
 if(tab==='Studio'){tab='Pose';showInspector(true)}
 await estimate(file)
}
async function estimate(file,restored=false){
 if(comparing&&poseLocked())endMuscleStudy()
 if(!file||poseLocked())return
 const ticket=++task
 detecting=ticket
 let stage='decode',source,failed=false
 try{
 mainJoints.cancel();if(drag)release({pointerId:drag.id})
 msg.textContent='Opening photo…'
 source=URL.createObjectURL(file)
 let img=new Image();img.src=source
 await bounded(img.decode(),15000,'Decode timeout')
 if(ticket!==task)return
 if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty image')
 stage='detect'
 if(human())pose()
 if(latestFile!==file)photoBuilds.clear()
 fitQuality=null
 lastPose=null;outlineResult=null;compareAmount=0;overlay()
 if(photo)URL.revokeObjectURL(photo)
 photo=source;source=null;latestFile=file
 note='Finding body landmarks…';msg.textContent=note;ui()
 let retained=restored
 if(!restored){
  try{sessionStorage.removeItem(sessionKey);retained=keep(img)}catch{retained=false}
 }
 const {detect,detectHands,detectFace}=await bounded(import('./detect.js?v=15'),15000,'Detector unavailable')
 if(ticket!==task)return
 let p=await bounded(detect(img,(name,n)=>{
  if(ticket===task&&detecting===ticket)msg.textContent='Matching '+name+' · Pass '+n+(name=='3D'?' / 6':' / 3')
 }),45000,'Pose detection timed out')
 if(ticket!==task||!figure())return
 p=uprightPose(p)
 if(p.inverted){
  const rotated=document.createElement('canvas')
  rotated.width=img.width;rotated.height=img.height
  const g=rotated.getContext('2d');g.translate(img.width,img.height);g.rotate(Math.PI);g.drawImage(img,0,0)
  img=rotated
 }
 // Optional details can be slow on the first visit. Work on a copy so
 // a late detector can never alter a pose the user is already editing.
 msg.textContent='Checking face and hands…'
 try{
  const extra=structuredClone(p)
  await bounded(Promise.all([detectFace(img,extra),detectHands(img,extra)]),8000,'Optional details timed out')
  p=extra
 }catch(error){console.warn('Using body landmarks for face and hands',error)}
 if(ticket!==task||!figure())return
 stage='fit'
 msg.textContent=p.mask?'Matching body outline…':'Applying pose…'
 await new Promise(resolve=>setTimeout(resolve,35))
 if(ticket!==task||!figure())return
 p.aspect=img.width/img.height;facing='Auto';cropMode='Auto'
 const previous=angles,priorVariants=variants,priorUndo=undo.slice()
 try{fitPhoto(p,!!p.flatPose)}
 catch(error){
  angles=previous;variants=priorVariants;undo=priorUndo;lastPose=null;outlineResult=null;pose()
  throw error
 }
 note=(retained?'':'Refresh unavailable in this browser. ')+(p.flatPose?'Pose matched on device in 2D. Adjust depth if needed.':'Pose matched on device in 3D.')
 }catch(e){
  if(ticket!==task)return
  failed=true
  const reason=String(e?.message||e)
  note=stage==='decode'?'This image could not be read. Try a JPEG, PNG or WebP file.':
   reason.startsWith('No pose')?reason:stage==='fit'?'The image opened, but the pose could not be applied. Try Re-analyse photo.':
   'The photo opened, but detection did not finish. Check your connection and select Re-analyse photo.'
  console.error(e)
  msg.textContent=note
 }finally{
  if(source)URL.revokeObjectURL(source)
  if(detecting===ticket)detecting=0
  if(ticket===task){
   if(human()&&!angles.matched)pose();else if(!saveData&&canRefineBody())detailView.schedule(subject)
   if(!failed||stage!=='decode')msg.textContent=''
   ui()
   if(comparing&&needsAtlas()&&human()&&!poseLocked())void beginMuscleStudy()
  }
 }
}
function el(parent,tag,text='',cls=''){let n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n}
function btn(p,t,f,active=false,title=''){let n=el(p,'button',t,active?'active':'');n.onclick=f;n.title=title||t;return n}
let box
function studyLabel(info){
 // Numbered atlas components are regional labels, not verified muscle names.
 return info.name.replace(/^(Left|Right) (.+) (\d+)$/,(_,side,region,n)=>side+' '+region.toLowerCase()+' · part '+n)
}
function refreshMuscleReadout(){
 const node=$('#muscle-readout')
 node.textContent=study?.selected?studyLabel(muscleInfo[study.selected]):''
 node.hidden=true
 $('#leader').hidden=true
 dirty=true
}
function positionLabel(){
 if(!study?.selected)return
 const label=$('#muscle-readout'),line=$('#leader'),mesh=study.anchorMesh
 label.hidden=line.hidden=true
 if(!drawnModel||!mesh?.visible||!mesh.parent)return
 const pos=mesh.geometry.attributes.position
 const p=new T.Vector3(),v=new T.Vector3()
 for(const [i,w] of study.anchorPoints)p.addScaledVector(v.fromBufferAttribute(pos,i),w)
 mesh.updateWorldMatrix(true,false)
 p.applyMatrix4(mesh.matrixWorld).project(drawnCamera||cam)
 if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)return
 const onLeft=comparing&&!independent&&paneMuscles[0]&&(!paneMuscles[1]||labelPane===0)
 const origin_x=onLeft?0:panes.dx,origin_y=onLeft?0:panes.dy
 const W=origin_x+panes.w,H=origin_y+panes.h,x=origin_x+(p.x+1)*panes.w/2,y=origin_y+(1-p.y)*panes.h/2
 label.hidden=line.hidden=false
 // Reserve space outside the projected muscle, including at high zoom.
 const bounds=new T.Box3().setFromBufferAttribute(pos)
 let minX=x,maxX=x,minY=y,maxY=y
 for(let i=0;i<8;i++){
  v.set((i&1?bounds.max:bounds.min).x,(i&2?bounds.max:bounds.min).y,(i&4?bounds.max:bounds.min).z)
   .applyMatrix4(mesh.matrixWorld).project(drawnCamera||cam)
  if(v.z< -1||v.z>1)continue
  const u=origin_x+(1+v.x)*panes.w/2,t=origin_y+(1-v.y)*panes.h/2
  minX=Math.min(minX,u);maxX=Math.max(maxX,u);minY=Math.min(minY,t);maxY=Math.max(maxY,t)
 }
 const pad=12
 label.style.maxWidth=Math.min(240,Math.max(68,panes.w*.52))+'px'
 const w=label.offsetWidth,h=label.offsetHeight
 const l=origin_x+pad,r=Math.max(l,W-pad-w)
 const t=origin_y+(comparing?46:pad),b=Math.max(t,H-h-(H>460?82:pad))
 const gap=Math.min(120,Math.max(64,panes.w*.15)),lift=Math.min(74,panes.h*.14)
 const side=x>origin_x+panes.w/2?1:-1
 const candidates=[]
 for(const dir of [side,-side]){
  const nx=dir>0?Math.max(maxX+24,x+gap):Math.min(minX-24,x-gap)-w
  for(const sign of [-1,1]){
   candidates.push([nx,y+sign*lift-h/2],[nx,sign<0?minY-28-h:maxY+28])
  }
 }
 candidates.push([x-w/2,Math.min(y-gap,minY-26)-h],[x-w/2,Math.max(y+gap,maxY+26)])
 let left=l,top=t,best=Infinity
 for(const [a,c] of candidates){
  const u=clamp(a,l,r),z=clamp(c,t,b)
  const overlap=Math.max(0,Math.min(u+w,maxX+10)-Math.max(u,minX-10))*Math.max(0,Math.min(z+h,maxY+10)-Math.max(z,minY-10))
  const distance=Math.hypot(x-clamp(x,u,u+w),y-clamp(y,z,z+h))
  const score=overlap*10+Math.abs(distance-gap)+Math.max(0,gap*.8-distance)*12+Math.abs(a-u)+Math.abs(c-z)
  if(score<best){best=score;left=u;top=z}
 }
 label.style.left=left+'px';label.style.top=top+'px'
 const dx=left+w/2-x,dy=top+h/2-y
 Object.assign(line.style,{left:x+'px',top:y+'px',width:Math.hypot(dx,dy)*Math.max(0,1-Math.min(w/2/Math.abs(dx),h/2/Math.abs(dy)))+'px',transform:'rotate('+Math.atan2(dy,dx)+'rad)'})
}
function selectMuscle(id,hit=null){
 if(!study||id&&!studyFrameCurrent(study))return
 const old=study.anchorMesh
 if(old&&study.originalPaint){
  const [color,glow,power]=study.originalPaint
  old.material.color.copy(color);old.material.emissive.copy(glow);old.material.emissiveIntensity=power
 }
 const mesh=hit?.object||study.volume.items.find(m=>m.userData.id===id&&m.visible)
 study.anchorMesh=mesh
 if(mesh){
  const m=mesh.material,g=mesh.geometry,pos=g.attributes.position
  study.originalPaint=[m.color.clone(),m.emissive.clone(),m.emissiveIntensity]
  m.color.set(0x33efe4);m.emissive.set(0x14bdb4);m.emissiveIntensity=.56
  if(hit){
   const {a,b,c}=hit.face
   const tri=new T.Triangle().setFromAttributeAndIndices(pos,a,b,c)
   const weights=tri.getBarycoord(mesh.worldToLocal(hit.point.clone()),new T.Vector3())||new T.Vector3(1,0,0)
   study.anchorPoints=[[a,weights.x],[b,weights.y],[c,weights.z]]
  }else{
   g.computeBoundingSphere()
   const v=new T.Vector3(),center=g.boundingSphere.center
   let best=Infinity,index=0
   for(let i=0;i<pos.count;i++){
    const d=v.fromBufferAttribute(pos,i).distanceToSquared(center)
    if(d<best){best=d;index=i}
   }
   study.anchorPoints=[[index,1]]
  }
 }
 study.selected=mesh?id:0
 refreshMuscleReadout()
 for(const button of panel.querySelectorAll('[data-muscle]')){
  const selected=Number(button.dataset.muscle)===id
  button.setAttribute('aria-pressed',String(selected));button.classList.toggle('active',selected)
 }
}
function focusStudy(){
 if(!inspector.hidden)$('#study-toggle')?.focus({preventScroll:true})
}
// Explicit phone close-up. This is a camera affordance, never a pose edit or anatomically enlarged hit target.
function restoreShinView(state){
 const snap=state?.shinView
 if(!snap)return false
 state.shinView=null
 // A deliberate lens/frame switch wins over an old close-up.
 if(snap.camera!==cam||snap.frame!==frame||snap.lens!==lens)return false
 ctrl.target.copy(snap.target);cam.position.copy(snap.position)
 if(cam.isOrthographicCamera){setOrthoHeight(snap.height);cam.zoom=snap.zoom;cam.updateProjectionMatrix()}
 ctrl.update();dirty=true;return true
}
function zoomToShin(){
 if(!study?.includeShin||frame==='Match')return
 if(study.shinView){restoreShinView(study);ui();return}
 const parts=study.volume.items.filter(m=>m.userData.id===7)
 if(!parts.length)return
 const bounds=new T.Box3().setFromObject(parts[0])
 for(const m of parts.slice(1))bounds.expandByObject(m)
 const sphere=bounds.getBoundingSphere(new T.Sphere())
 if(!Number.isFinite(sphere.radius)||sphere.radius<=0)return
 const region=bind('R'),sample=(p)=>{const y=p.y;leg(p,region,'R',1,1,0);shiftTrunk(p,y);return model.localToWorld(pelvic(p))}
 const zero=point(-.078,.16,-.010),sight=sample(zero.clone().add(point(-.0082,.0007,.0057))).sub(sample(zero.clone())).normalize()
 study.shinView={camera:cam,frame,lens,target:ctrl.target.clone(),position:cam.position.clone(),height:orthoHeight,zoom:cam.zoom}
 // Close the drawer on explicit zoom so the narrow shin muscle is not hidden by the UI.
 showInspector(false,true);resize()
 const aspect=Math.max(.15,stageAspect),size=2.48*sphere.radius/Math.min(1,aspect)
 let dist
 if(cam.isOrthographicCamera){setOrthoHeight(size);dist=Math.max(.3,sphere.radius*4)}
 else dist=distanceFor(size,cam.getEffectiveFOV())+sphere.radius*.34
 ctrl.target.copy(sphere.center);cam.position.copy(sphere.center).addScaledVector(sight,Math.max(ctrl.minDistance,dist))
 ctrl.update();dirty=true;ui()
}
function releaseStudySource(){

 studyPending?.fallbackRequest?.abort()
 if(!study)return
 study.cancelRestCheck?.()
 for(const request of study.addonRequests.values())request.abort()
 study.addonRequests.clear()
 study.flankRequest?.abort();study.flankRequest=null
 restoreShinView(study)
 disposeEcorche(study.volume.root)
 study.model.castShadow=study.originalCastShadow;r.shadowMap.needsUpdate=true
}
const studyGraphicsError='The 3D anatomy preview could not render. Switched back to the regular view.'
const studyContextError='Graphics connection was lost. Your pose is preserved. Wait for it to reconnect, or reload.'
const studyMapError='The 3D anatomy asset could not load. Normal view is unchanged. Try again.'
function clearStudyStatus(){
 if(msg.textContent===studyGraphicsError||msg.textContent===studyContextError||msg.textContent===studyMapError)msg.textContent=''
}
function endMuscleStudy(){
 if(!poseLocked())return
 releaseStudySource();study=null;studyPending=null;restoreStockAfterStudy();studyError='';clearStudyStatus()
 if(human()&&!detailView.rows(model.geometry))pose()
 studyGesture.cancel();shade();overlay();refreshMuscleReadout();ui();focusStudy()
}
function confirmStudyRendering(state){
 const context=r.getContext(),debug=r.debug,oldHandler=debug.onShaderError,oldCheck=debug.checkShaderErrors
 let failed=false
 debug.checkShaderErrors=true
 debug.onShaderError=(...args)=>{
  failed=true
  if(typeof oldHandler==='function')oldHandler(...args)
  else console.error('Anatomy preview shader failed',args[0].getProgramInfoLog(args[1]))
 }
 try{
  if(context.isContextLost())throw Error('WebGL context lost')
  cam.updateMatrixWorld();state.model.updateMatrixWorld(true);r.render(scene,cam)
  if(failed||context.isContextLost())throw Error('WebGL could not draw 3D anatomy')
 }finally{
  debug.onShaderError=oldHandler;debug.checkShaderErrors=oldCheck
 }
}
function failMuscleStudy(message){
 if(comparing){paneMuscles[1]=false;if(!independent)paneMuscles[0]=false}
 releaseStudySource();study=null;studyPending=null;restoreStockAfterStudy();studyError=message
 if(human()&&!r.getContext().isContextLost())pose()
 studyGesture.cancel();shade();overlay();refreshMuscleReadout();msg.textContent=message
 ui();focusStudy();dirty=true
}
canvas.addEventListener('webglcontextlost',event=>{
 event.preventDefault()
 surfaceLost=true
 canvas.style.visibility='hidden'
 if(!poseLocked())msg.textContent='Restoring 3D view…'
 if(poseLocked())failMuscleStudy(studyContextError)
})
canvas.addEventListener('webglcontextrestored',()=>{
 surfaceLost=false
 canvas.style.visibility=''
 if(msg.textContent==='Restoring 3D view…')msg.textContent=''
 refreshBodySurface()
 if(studyError!==studyContextError)return
 studyError='';clearStudyStatus();if(human())pose();shade();refreshMuscleReadout();ui();dirty=true
})
const flankDeadlineMs=8000
// Bound both headers and body; racing the signal also guards a fetch backend
// that ignores cancellation. Canceled/in-flight results never enter the cache.
async function readFlankWithin(request){
 const signal=request.signal
 let rejectCanceled
 const canceled=new Promise((resolve,reject)=>{
  rejectCanceled=()=>reject(new DOMException('Flank request canceled','AbortError'))
  if(signal.aborted)rejectCanceled()
  else signal.addEventListener('abort',rejectCanceled,{once:true})
 })
 const timeout=setTimeout(()=>request.abort(),flankDeadlineMs)
 try{
  const stored=rightFlankReady
  if(stored&&!signal.aborted)return stored
  return await Promise.race([canceled,(async()=>{
   if(signal.aborted)throw new DOMException('Flank request canceled','AbortError')
   const response=await fetch('./male-right-oblique.bin?v=1',{signal})
   if(signal.aborted)throw new DOMException('Flank request canceled','AbortError')
   if(!response.ok)throw Error('Right flank asset unavailable')
   const bytes=await response.arrayBuffer()
   if(signal.aborted)throw new DOMException('Flank request canceled','AbortError')
   return readOblique(bytes)
  })()])
 }finally{
  clearTimeout(timeout);signal.removeEventListener('abort',rejectCanceled)
 }
}
async function attachRightFlank(state){
 if(state!==study||state.model!==model||state.subject!==subject||state.geometry!==full||
    !state.canLoadOblique||state.includeOblique||state.flankRequest)return
 const request=new AbortController();state.flankRequest=request;state.flankStatus='loading'
 refreshFlankControls(state)
 const active=()=>study===state&&model===state.model&&subject===state.subject&&full===state.geometry&&state.flankRequest===request
 let extra
 try{
  const asset=await readFlankWithin(request)
  while(active()&&!request.signal.aborted&&!studyFrameCurrent(state))await afterStudyNativePose(request.signal)
  if(!active()||request.signal.aborted)return
  if(studyPoseKey()!==state.flankPoseKey||studyDragSurface()){state.flankStatus='edited';return}
  const place=obliquePose(T,asset,state.geometry.attributes.position.array,(p,y)=>{
   if(y>.51)torso(p,smooth((y-.51)/.225))
   shiftTrunk(p,y);return pelvic(p)
  },angles)
  extra=buildEcorche(T,[asset],place,muscleInfo)
  if(!flankShapeSupported(extra.items[0].geometry.attributes.position.array,asset)){
   state.flankStatus='shape';return
  }
  // Temporarily a sibling, so loss of the core context cannot dispose this
  // candidate twice. Both local groups share the same identity transform.
  state.model.add(extra.root)
  confirmStudyRendering(state)
  if(!active())return
  if(studyPoseKey()!==state.flankPoseKey||studyDragSurface()){state.flankStatus='edited';return}
  state.volume.root.add(extra.root);state.volume.items.push(...extra.items)
  rightFlankReady=asset
  state.includeOblique=true;state.flankStatus='';extra=undefined
 }catch{
  if(active()){
   if(r.getContext().isContextLost()){
    // Shared loss really invalidates all regions; the ordinary recovery path
    // remains the same, unlike a failure local to this optional shader.
    if(extra){disposeEcorche(extra.root);extra=undefined}
    failMuscleStudy(studyContextError)
   }else state.flankStatus='unavailable'
  }
 }finally{
  if(extra)disposeEcorche(extra.root)
  if(active()){
   state.flankRequest=null;r.shadowMap.needsUpdate=true;dirty=true
   refreshFlankControls(state)
  }
 }
}
function studyPoseKey(){
 return JSON.stringify(Object.entries(angles).filter(([k,v])=>!k.startsWith('body ')&&v!==0&&v!==false&&v!=null).sort(([a],[b])=>a.localeCompare(b)))+(frame==='Match'?'|match':'')
}
const rightLegPoseControls=['R hip','R knee','R ankle','R toe turn','R turnout','R open','Pelvic tilt','Pelvic pitch','Waist side','Waist depth','Hip lead','Hip side','Rib side','Rib depth','Rib lift','Rib shift']
function rightLegStudyKey(){return rightLegPoseControls.map(val).join('|')}
// Mirror the control labels, not the actual separately sourced geometry.
const leftShinPoseControls=rightLegPoseControls.map(k=>k.startsWith('R ')?'L '+k.slice(2):k).filter(k=>k!=='L ankle')
function leftShinStudyKey(){return leftShinPoseControls.map(val).join('|')}
function currentLeftShinHold(){return leftShinHold(subject,angles,frame==='Match'||!!angles.matched)}
function studyDragSurface(){return !!lite&&model?.geometry===lite}
function studyRenderKey(poseKey=studyPoseKey(),reduced=studyDragSurface()){
 return poseKey+(reduced?'|lite':'|full')
}
// The live key was committed by the last completed native pose. A changed
// input can queue that pose while an optional model fetch completes now.
function studyFrameCurrent(state){
 return !queued&&state.livePoseKey===studyRenderKey()&&state.legKey===rightLegStudyKey()
}
const studyPoseWaiters=new Set()
function afterStudyNativePose(signal){
 return new Promise(resolve=>{
  const done=()=>{
   studyPoseWaiters.delete(done);signal.removeEventListener('abort',done);resolve()
  }
  if(signal.aborted){done();return}
  studyPoseWaiters.add(done);signal.addEventListener('abort',done,{once:true})
  // Share the natural pose frame; never render a second partial pose here.
  if(!queued)queuePose()
 })
}
function cheraStudyFit(id,expectFull=false){
 if(subject!=='Female')return null
 const match=frame==='Match'||!!angles.matched
 const live=id===52?leftElbowLiveFit(angles,match):null
 // Only the authored left forearm has a separate certified drag-surface fit.
 if(!expectFull&&studyDragSurface())return live
 const fixed=cheraPoseFit(id,angles,match)
 return live&&(live.angle>0||!fixed)?live:fixed
}
function unchangedCheRaAnchors(){
 const same=(ps,fn)=>ps.every(p=>fn(p.clone()).distanceToSquared(p)<=1e-16)
 let mask=0
 for(const [side,s]of ['L','R'].entries()){
  const b=bind(s),a=b.a
  const upper=[b.shoulder,b.elbow,point(a*.127,.718,-.038)]
  const fore=[b.elbow,b.wrist,point(a*.185,.576,-.018)]
  const girdle=[point(a*.024,.788,.012),point(a*.062,.805,-.019),point(a*.081,.773,.023)]
  const collar=[point(a*.016,.807,.02),point(a*.029,.815,.029),point(a*.012,.818,.036)]
  const skull=[point(a*.023,.905,.041),point(a*.013,.918,.005),point(a*.010,.927,.031)]
  const armAt=(p,below)=>{
   const y=p.y,w=below?1:0
   arm(p,b,s,1,w,w,w);clavicle(p,b,s,1);torso(p);shiftTrunk(p,y,1);return pelvic(p)
  }
  const up=same(upper,p=>armAt(p,false))
  const shoulder=up&&same(girdle,p=>{const y=p.y;clavicle(p,b,s,1);torso(p);shiftTrunk(p,y,1);return pelvic(p)})
  const lower=same(fore,p=>armAt(p,true))
  const neck=same(collar,p=>{const y=p.y;torso(p);shiftTrunk(p,y,0);return pelvic(p)})
   &&same(skull,p=>{head(p,1);const o=manualHeadOffset();if(o)p.add(o);return pelvic(torso(p))})
  if(up)mask|=1<<side
  if(shoulder)mask|=1<<(side+2)
  if(lower)mask|=1<<(side+4)
  if(neck)mask|=1<<(side+6)
 }
 return mask
}
const restGuardSupport=restGuardRegions(neutralCheRaBounds)
const allCheRa=(1<<cheraSpecs.length)-1
// Actual V13 neutral lite evidence a745b35e…: both upper arms and both
// forearms clear the existing fit tolerance. Don't assume the same for
// the shoulder or neck on the coarse mesh.
const liteRestMask=(1<<0)|(1<<1)|(1<<4)|(1<<5)
const restFit=Object.freeze({kind:'rest',angle:0})
// A verified pure elbow may coexist with unrelated changes only when actual
// source-bone anchors and the current skin near the whole forearm still match
// the analytically certified pure-elbow host. This is not a preset whitelist.
const elbowReferenceCache=new WeakMap()
function independentLeftElbowFit(reduced){
 const angle=angles['L bend']??0
 if(!Number.isFinite(angle)||angle<=0||angle>45)return null
 const B=bind('L'),probes=[B.elbow,B.wrist,point(.185,.576,-.018)]
 for(const p of probes){
  const expected=turn(p.clone(),B.elbow,X,-angle),q=p.clone(),y=q.y
  arm(q,B,'L',1,1,1,1);clavicle(q,B,'L',1);torso(q);shiftTrunk(q,y,1);pelvic(q)
  if(q.distanceToSquared(expected)>1e-16)return null
 }
 const geometry=model.geometry,n=geometry.attributes.position.count
 const sub=reduced?subset:null
 if(!(base instanceof Float32Array)||base.length!==169362*5||n!==(reduced?29309:169362)||
    (reduced&&(!(sub instanceof Uint32Array)||sub.length!==n)))return null
 let kernel=elbowReferenceCache.get(geometry)
 if(!kernel||kernel.base!==base||kernel.subset!==sub){
  const native=new Float32Array(3*n),weights=new Float64Array(n),mixes=new Float64Array(n),moving=[]
  const limb=B.elbow.clone().sub(B.wrist).normalize()
  for(let k=0,j=0;k<n;k++,j+=3){
   const i=(sub?sub[k]:k)*5,x=base[i],y=base[i+1],z=base[i+2],w=x>0?base[i+3]:0
   native[j]=x;native[j+1]=y;native[j+2]=z
   if(!w)continue
   const axial=(x-B.elbow.x)*limb.x+(y-B.elbow.y)*limb.y+(z-B.elbow.z)*limb.z
   const el=w*smooth((.035-axial)/.07)
   if(!el)continue
   weights[k]=el;moving.push(k)
   if(w<.45&&y>.58&&y<.81){
    const side=smooth((Math.abs(x)-.073)/.035)
    mixes[k]=(1-smooth(w/.45))*(1-side)*(1-smooth((y-.735)/.068))*smooth((y-.58)/.056)
   }
  }
  kernel={base,subset:sub,native,weights,mixes,moving,reference:native.slice(),angle:null}
  elbowReferenceCache.set(geometry,kernel)
 }
 if(kernel.angle!==angle){
  const {native,weights,mixes,reference,moving}=kernel
  for(const k of moving){
   const j=3*k,t=-angle*rad*weights[k],s=Math.sin(t),c=Math.cos(t),m=mixes[k]
   const y=native[j+1],z=native[j+2],dy=y-.635,dz=z+.015
   const py=.635+c*dy-s*dz,pz=-.015+s*dy+c*dz
   reference[j+1]=py+(y-py)*m;reference[j+2]=pz+(z-pz)*m
  }
  kernel.angle=angle
 }
 const fit={kind:'elbow-left',angle},box=cheraMotionBox(52,fit)
 if(!box)return null
 const focus=restGuardRegions([{id:52,min:box.min,max:box.max}])
 // Projection roundoff is padded by a small fraction of the existing
 // certified minimum gap, never treated as a changed joint allowance.
 const immediate=!!quickUnchangedMask(base,geometry.attributes.position.array,focus,1,sub,kernel.reference)
 return {fit,box,reference:kernel.reference,immediate}
}
function resolveStudyCheRaPlan(){
 const fits=new Map()
 if(subject!=='Female'||frame==='Match'||angles.matched)return {fits,unresolved:0}
 for(const spec of cheraSpecs){
  const fit=cheraStudyFit(spec.id)
  if(fit)fits.set(spec.id,fit)
 }
 if(fits.size===cheraSpecs.length)return {fits,unresolved:0}
 const reduced=studyDragSurface(),geometry=model.geometry
 if(geometry!==full&&!reduced)return {fits,unresolved:0}
 let forearm=null
 if(!fits.has(52)&&[...fits.values()].every(fit=>fit.kind==='rest')){
  const independent=independentLeftElbowFit(reduced)
  if(independent?.immediate)fits.set(52,independent.fit)
  else if(!reduced&&independent)forearm=independent
 }
 const moving=[]
 for(const [id,fit] of fits)if(fit.kind!=='rest')moving.push({id,fit})
 let candidateMask=(reduced?liteRestMask:allCheRa)&unchangedCheRaAnchors()
 for(let i=0;i<cheraSpecs.length;i++){
  const {id}=cheraSpecs[i]
  if(fits.has(id)||!restCompatibleWithMoving(id,moving))candidateMask&=~(1<<i)
 }
 if(!candidateMask)return {fits,unresolved:0,forearm}
 const safe=quickUnchangedMask(base,geometry.attributes.position.array,restGuardSupport,candidateMask,reduced?subset:null)
 for(let i=0;i<cheraSpecs.length;i++)if(safe&(1<<i))fits.set(cheraSpecs[i].id,restFit)
 return {fits,unresolved:reduced?0:candidateMask&~safe,forearm}
}
function installStudyCheRaPlan(state){
 state.cancelRestCheck?.()
 const {fits,unresolved,forearm}=resolveStudyCheRaPlan()
 state.cheraFits=fits;state.restCandidate=unresolved;state.forearmCheck=forearm;state.cheraEligible=fits.size
}
function requestUnchangedCheRa(state){
 const candidate=state.restCandidate,forearm=state.forearmCheck
 if((!candidate&&!forearm)||study!==state||state.cancelRestCheck||studyDragSurface())return
 const key=state.livePoseKey
 let worker,timer,finished=false
 const finish=(result)=>{
  if(finished)return
  finished=true;clearTimeout(timer);worker?.terminate()
  if(state.cancelRestCheck===cancel)state.cancelRestCheck=null
  const mask=Number.isInteger(result)?result:result?.mask||0
  const elbow=!!(forearm&&result?.forearm===true&&[...state.cheraFits.values()].every(fit=>fit.kind==='rest'))
  if((!mask&&!elbow)||study!==state||model!==state.model||full!==state.geometry||
     key!==state.livePoseKey||!studyFrameCurrent(state)||studyDragSurface())return
  state.restCandidate=0;state.forearmCheck=null
  for(let i=0;i<cheraSpecs.length;i++)if(mask&candidate&(1<<i))state.cheraFits.set(cheraSpecs[i].id,restFit)
  if(elbow){
   const moving=[{id:52,fit:forearm.fit}]
   for(const [id,fit] of state.cheraFits)if(fit.kind==='rest'&&!restCompatibleWithMoving(id,moving))state.cheraFits.delete(id)
   state.cheraFits.set(52,forearm.fit)
  }
  updateStudyCheRaMeshes(state)
  if(!state.atlasActive&&state.selected&&!state.volume.items.some(m=>m.userData.id===state.selected&&m.visible!==false))selectMuscle(0)
  r.shadowMap.needsUpdate=true;dirty=true
  refreshStudyAddonControls(state)
 }
 const cancel=()=>finish(0)
 try{
  worker=new Worker(new URL('./chera-rest-worker.js?v=1',import.meta.url),{type:'module'})
  state.cancelRestCheck=cancel
  timer=setTimeout(cancel,1800);worker.onmessage=e=>finish(e.data);worker.onerror=cancel
  const rest=base.slice(),current=state.geometry.attributes.position.array.slice(),triangles=state.geometry.index.array.slice()
  const probe=forearm?{reference:forearm.reference.slice(),...forearm.box}:null
  const transfer=[rest.buffer,current.buffer,triangles.buffer]
  if(probe)transfer.push(probe.reference.buffer)
  worker.postMessage({rest,current,triangles,anchorMask:candidate,forearm:probe},transfer)
 }catch{cancel()}
}

const cheraAddon=spec=>({id:spec.id,url:'./'+spec.asset+'?study=1',decode:b=>readCheRaPart(b,spec)})
function makeLegStudyPlace(){
 const region=bind('R')
 const deg=val('R knee'),slide=samplePatellarGuide(subject,deg)
 return (v,k,id)=>{
  alignLateralQuadriceps(v,subject,id)
  const y=v.y
  if(id===7){leg(v,region,'R',1,1,0);shiftTrunk(v,y);return pelvic(v)}
  const gap=subject==='Male'&&id===3?sampleMedialGlide(v.x,y,v.z,deg):0
  const w=id===4?1:id===6?0:.76*smooth((k-.15)/.24)
  if(k&&deg)turn(v,region.knee,X,k*deg)
  v.y+=slide[0]*w;v.z+=slide[1]*w
  if(gap){v.x+=gap*medialGlideAxis[0];v.y+=gap*medialGlideAxis[1];v.z+=gap*medialGlideAxis[2]}
  leg(v,region,'R',1,0,0);shiftTrunk(v,y);return pelvic(v)
 }
}
function makeLeftShinStudyPlace(){
 const region=bind('L')
 return v=>{const y=v.y;leg(v,region,'L',1,1,0);shiftTrunk(v,y);return pelvic(v)}
}
function currentStaticFaceEligible(){
 return canShowStaticFace(subject,angles,model.geometry===full&&!drag&&!settle&&!queued,frame==='Match')
}
const staticFaceAddons=staticFaceSpecs.map(spec=>({id:spec.id,url:'./'+spec.asset+'?study=1',decode:b=>readStaticRestPart(b,spec)}))
const leftShinAddon=figure=>({id:leftShinId,url:'./'+figure.toLowerCase()+'-left-shin.bin?v=1',decode:readLeftShinAddon})
// Keep only the last atlas. Meshes and mutable vertex buffers remain per study.
let recentAtlas
function figureStudy(figure){
 if(recentAtlas?.figure===figure)return recentAtlas.pending
 const pending=readAtlasData(figure).catch(error=>{
  if(recentAtlas?.pending===pending)recentAtlas=null
  throw error
 })
 recentAtlas={figure,pending}
 return pending
}
async function readAtlasData(figure){
 const [parts,binding]=await Promise.all([loadAtlas(muscleInfo,figure),fetch('./'+figure+'-bind.bin').then(r=>{
  if(!r.ok)throw Error('Missing pose binding')
  return r.arrayBuffer()
 })])
 return {parts,binding}
}
async function beginMuscleStudy(){
 if(poseLocked()||!human()||ready!==subject||!model||detecting)return
 const requestedFlank=subject==='Male',matching=frame==='Match'||!!angles.matched
 const canLoadOblique=requestedFlank&&!matching&&flankPoseSupported(angles)
 const addons=[{id:7,url:'./'+subject.toLowerCase()+'-right-shin.bin?v=3',decode:readShin}]
 const leftShin=leftShinAddon(subject),leftHold=currentLeftShinHold()
 if(!leftHold)addons.push(leftShin)
 const stage={subject,model,geometry:full,includeShin:false,includeOblique:false,canLoadOblique,cheraEligible:0,addons,leftShin,leftHold,
  addonRequests:new Map(),addonStates:new Map([[7,'loading'],[leftShinId,leftHold?'pose':'loading']]),liveParts:new Map(),
  cheraFits:new Map(),restCandidate:0,cancelRestCheck:null,staticFaceEligible:false,
  flankPoseKey:studyPoseKey(),livePoseKey:studyPoseKey()+'|full',legKey:rightLegStudyKey(),
  flankOriginalStatus:requestedFlank?(matching?'match':canLoadOblique?'loading':'pose'):'',
  flankStatus:requestedFlank?(matching?'match':canLoadOblique?'loading':'pose'):''}
 studyPending=stage;studyError='';clearStudyStatus()
 const activeDrag=drag;drag=null;ctrl.enabled=true
 if(activeDrag&&main.hasPointerCapture(activeDrag.id))main.releasePointerCapture(activeDrag.id)
 clearTimeout(settle);settle=null
 // Preserve a settled main mesh when the user turns on anatomy.
 if(!detailView.rows(model.geometry)||queued||activeDrag)pose()
 ui();focusStudy()
 if(human()){
  try{
   const key=stage.subject.toLowerCase()
   const [{parts,binding},rows]=await Promise.all([figureStudy(key),detailView.restRows()])
   if(!rows)throw Error('Main body rest surface unavailable')
   if(studyPending!==stage||subject!==stage.subject||model!==stage.model||full!==stage.geometry)return
   const volume=buildEcorche(T,parts,v=>v,muscleInfo)
   try{
    // Reuse the main rig's posed coordinates, including shoulder corrections
    // and sculpting. Never run a second body pose for the muscle overlay.
    const deform=bindFemale(binding,rows,volume.items,{rows:base,ids:stockIds})
    stage.deform=()=>{
     const g=model.geometry
     deform(g.attributes.position.array,g===full)
     stage.tissue?.update(g,null,g===full?base:rows)
    }
    if(subject==='Female'){
     stage.tissue=breastLayer(T,base,volume.items.find(m=>muscleInfo[m.userData.id]?.name.endsWith('Pectoralis major'))?.material)
     stage.tissue.set(true,84)
     volume.root.add(stage.tissue.mesh)
    }
    stage.deform()
   }catch(error){disposeEcorche(volume.root);throw error}
   stage.atlasActive=true;stage.flankStatus='';stage.canLoadOblique=false
   stage.livePoseKey=studyRenderKey()
   stage.legKey=rightLegStudyKey()
   stage.addonStates.clear()
   stage.volume=volume
  }catch(error){
   if(studyPending!==stage)return
   console.error(error);stage.atlasError=true
  }
 }
 if(!stage.atlasActive){
 try{if(!await mountStudyFallback(stage))return}
 catch(error){if(studyPending===stage){failMuscleStudy(studyMapError);console.error(error)}return}
 stage.staticFaceEligible=currentStaticFaceEligible()
 if(stage.staticFaceEligible)for(const addon of staticFaceAddons){
  addons.push(addon);stage.addonStates.set(addon.id,'loading')
 }
 installStudyCheRaPlan(stage)
 for(const spec of cheraSpecs)if(stage.cheraFits.has(spec.id)){
  addons.push(cheraAddon(spec));stage.addonStates.set(spec.id,'loading')
 }
 }
 ui();focusStudy()
 try{
  if(!stage.atlasActive){
  let waiting=studyCache.get(subject)
  if(!waiting){
   waiting=fetch('./'+subject.toLowerCase()+'-thigh.bin?v=4').then(response=>{
    if(!response.ok)throw Error('Anatomy asset unavailable')
    return response.arrayBuffer()
   }).then(readEcorche)
   studyCache.set(subject,waiting)
   waiting.catch(()=>{if(studyCache.get(stage.subject)===waiting)studyCache.delete(stage.subject)})
  }
  const parts=await waiting
  if(studyPending!==stage||subject!==stage.subject||model!==stage.model||full!==stage.geometry)return
  const volume=buildEcorche(T,parts,makeLegStudyPlace(),muscleInfo)
  for(let i=0;i<parts.length;i++)stage.liveParts.set(parts[i].id,{part:parts[i],mesh:volume.items[i],fitKey:''})
  stage.volume=volume
  }
  const volume=stage.volume
  const originalCastShadow=model.castShadow
  model.add(volume.root);model.castShadow=false;r.shadowMap.needsUpdate=true
  study={...stage,volume,originalCastShadow,selected:0}
  shade()
  try{confirmStudyRendering(study)}
  catch(error){
   failMuscleStudy(r.getContext().isContextLost()?studyContextError:studyGraphicsError)
   console.error(error);return
  }
  if(studyPending!==stage)return
  studyPending=null
  if(comparing)resize()
  overlay();refreshMuscleReadout();ui();focusStudy()
  // The thigh is mounted and rendered first. Optional parts are independent.
  const state=study
  if(state.atlasActive)return
  for(const addon of state.addons)void attachStudyAddon(state,addon)
  if(canLoadOblique)void attachRightFlank(state)
  requestUnchangedCheRa(state)
 }catch(e){
  if(studyPending!==stage)return
  failMuscleStudy(studyMapError);console.error(e)
 }
}
// On cancellation (including the request deadline), do not depend on the
// transport honoring the AbortSignal. A failed optional mesh never owns the leg.
async function fetchStudyAddon(addon,request){
 const signal=request.signal
 let cancel
 const canceled=new Promise((_,reject)=>{
  cancel=()=>reject(new DOMException('Anatomy load canceled','AbortError'))
  if(signal.aborted)cancel()
  else signal.addEventListener('abort',cancel,{once:true})
 })
 const timer=setTimeout(()=>request.abort(),6500)
 try{
  const existing=addonCache.get(addon.url)
  if(existing&&!signal.aborted)return existing
  return await Promise.race([canceled,(async()=>{
   if(signal.aborted)throw new DOMException('Anatomy load canceled','AbortError')
   const response=await fetch(addon.url,{signal})
   if(!response.ok)throw Error('Anatomy region unavailable')
   const bytes=await response.arrayBuffer()
   if(signal.aborted)throw new DOMException('Anatomy load canceled','AbortError')
   return addon.decode(bytes)
  })()])
 }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
}
async function attachStudyAddon(state,addon){
 if(study!==state||model!==state.model||subject!==state.subject||full!==state.geometry||state.addonRequests.has(addon.id))return
 const request=new AbortController()
 state.addonRequests.set(addon.id,request)
 const active=()=>study===state&&model===state.model&&subject===state.subject&&full===state.geometry&&state.addonRequests.get(addon.id)===request
 let extra
 try{
  const parts=await fetchStudyAddon(addon,request)
  // Recheck after every wake, including when input changes again before
  // the fetch continuation. Canceling Study also releases this wait.
  while(active()&&!request.signal.aborted&&!studyFrameCurrent(state))await afterStudyNativePose(request.signal)
  if(!active()||request.signal.aborted)return
  let fit
  if(parts.length!==1||parts[0].id!==addon.id)throw Error('Wrong optional anatomy mesh')
  if(addon.id===leftShinId){
   state.leftHold=currentLeftShinHold()
   if(state.leftHold){
    addonCache.set(addon.url,parts);state.addonStates.set(addon.id,'pose');return
   }
  }else if(staticFaceIds.has(addon.id)){
   if(!currentStaticFaceEligible()){
    addonCache.set(addon.url,parts);state.addonStates.set(addon.id,'pose');return
   }
  }else if(addon.id!==7){
   fit=state.cheraFits.get(addon.id)
   if(!fit){
    addonCache.set(addon.url,parts)
    state.addonStates.set(addon.id,'pose');return
   }
  }
  const place=addon.id===7?makeLegStudyPlace():addon.id===leftShinId?makeLeftShinStudyPlace():staticFaceIds.has(addon.id)?v=>v:v=>placeCheRaForPose(v,fit)
  extra=buildEcorche(T,parts,place,muscleInfo)
  // A failed optional draw rolls back only this group; siblings stay mounted.
  state.model.add(extra.root)
  confirmStudyRendering(state)
  if(!active())return
  state.volume.root.add(extra.root);state.volume.items.push(...extra.items)
  state.liveParts.set(addon.id,{part:parts[0],mesh:extra.items[0],fitKey:addon.id===leftShinId?leftShinStudyKey():currentCheRaFitKey(fit)})
  if(addon.id===7)state.includeShin=true
  state.addonStates.set(addon.id,'ready');addonCache.set(addon.url,parts);extra=null
 }catch{
  if(active()){
   if(r.getContext().isContextLost()){
    if(extra){disposeEcorche(extra.root);extra=null}
    failMuscleStudy(studyContextError)
   }else state.addonStates.set(addon.id,'unavailable')
  }
 }finally{
  if(extra)disposeEcorche(extra.root)
  if(active()){
   state.addonRequests.delete(addon.id)
   r.shadowMap.needsUpdate=true;dirty=true
   refreshStudyAddonControls(state)
  }
 }
}
function rewriteStudyMesh(record,place,liveForearm=null){
 const g=record.mesh.geometry,p=g.attributes.position,out=p.array,rest=record.part.rest
 if(liveForearm)writeLiveLeftForearm(rest,out,liveForearm)
 else{
  const v=point()
  for(let i=0,j=0;i<rest.length;i+=4,j+=3)place(v.fromArray(rest,i),rest[i+3],record.part.id).toArray(out,j)
 }
 p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
}
function updateStudyLeftShin(state){
 const hold=currentLeftShinHold(),q=state.liveParts.get(leftShinId)
 state.leftHold=hold
 if(q){
  if(!hold){
   const key=leftShinStudyKey()
   if(q.fitKey!==key){rewriteStudyMesh(q,makeLeftShinStudyPlace());q.fitKey=key}
  }
  q.mesh.visible=!hold
  state.addonStates.set(leftShinId,hold?'pose':'ready')
 }else if(hold){
  if(state.addonStates.get(leftShinId)!=='unavailable')state.addonStates.set(leftShinId,'pose')
 }else if(!state.addonRequests.has(leftShinId)&&state.addonStates.get(leftShinId)!=='unavailable'){
  state.addonStates.set(leftShinId,'loading');void attachStudyAddon(state,state.leftShin)
 }
}
function updateStudyStaticFace(state,eligible){
 for(const addon of staticFaceAddons){
  const {id}=addon,q=state.liveParts.get(id)
  if(q){
   q.mesh.visible=eligible
   state.addonStates.set(id,eligible?'ready':'pose')
  }else if(eligible&&!state.addonRequests.has(id)&&state.addonStates.get(id)!=='unavailable'){
   state.addonStates.set(id,'loading');void attachStudyAddon(state,addon)
  }else if(!eligible&&state.addonStates.get(id)==='loading')state.addonStates.set(id,'pose')
 }
}
// Runs after the native figure pose. All visible anatomy is now either
// updated to this very pose or hidden; never keep a stale placed mesh pickable.
function updateLiveCheRaAfterPose(){
 const state=study
 if(!state||state.model!==model||state.subject!==subject||state.geometry!==full)return
 const poseKey=studyPoseKey(),reduced=studyDragSurface(),key=studyRenderKey(poseKey,reduced),legKey=rightLegStudyKey()
 if(state.atlasActive){
  state.livePoseKey=key;state.legKey=legKey
  state.deform()
  r.shadowMap.needsUpdate=true;dirty=true
  return
 }
 const staticFaceEligible=currentStaticFaceEligible()
 if(key===state.livePoseKey&&legKey===state.legKey&&staticFaceEligible===state.staticFaceEligible)return
 state.livePoseKey=key
 state.staticFaceEligible=staticFaceEligible
 if(legKey!==state.legKey){
  const place=makeLegStudyPlace()
  for(const [id,q] of state.liveParts)if(id>=1&&id<=7)rewriteStudyMesh(q,place)
  state.legKey=legKey
 }
 updateStudyLeftShin(state)
 updateStudyStaticFace(state,staticFaceEligible)
 installStudyCheRaPlan(state)
 updateStudyCheRaMeshes(state)
 requestUnchangedCheRa(state)
 if(subject==='Male'){
  const current=!reduced&&poseKey===state.flankPoseKey
  for(const m of state.volume.items)if(m.userData.id===obliqueId)m.visible=current
  if(!current)state.flankStatus='edited'
  else if(state.flankStatus==='edited'){
   state.flankStatus=state.includeOblique?'':state.flankOriginalStatus
   if(state.canLoadOblique&&!state.includeOblique&&!state.flankRequest)void attachRightFlank(state)
  }
 }
 if(!state.atlasActive&&state.selected&&!state.volume.items.some(m=>m.userData.id===state.selected&&m.visible!==false))selectMuscle(0)
 r.shadowMap.needsUpdate=true;dirty=true
 if(subject==='Male')refreshFlankControls(state)
 else refreshStudyAddonControls(state)
}
function updateStudyCheRaMeshes(state){
 state.cheraEligible=state.cheraFits.size
 if(state.subject==='Female')for(const spec of cheraSpecs){
  const fit=state.cheraFits.get(spec.id),q=state.liveParts.get(spec.id)
  if(q){
   q.mesh.visible=!!fit
   if(fit){
    const newKey=currentCheRaFitKey(fit)
    if(q.fitKey!==newKey){
     rewriteStudyMesh(q,v=>placeCheRaForPose(v,fit),spec.id===52&&isLiveLeftForearm(fit)?fit:null)
     q.fitKey=newKey
    }
   }
  }else if(fit&&!state.addonRequests.has(spec.id)&&state.addonStates.get(spec.id)!=='unavailable'){
   state.addonStates.set(spec.id,'loading')
   void attachStudyAddon(state,cheraAddon(spec))
  }else if(!fit&&state.addonStates.get(spec.id)==='loading'){
   state.addonStates.set(spec.id,'pose')
  }
 }
}
function appendStudyChoice(choices,id,state){
 const info=muscleInfo[id],button=btn(choices,studyLabel(info),()=>selectMuscle(id),state.selected===id)
 button.dataset.muscle=id;button.setAttribute('aria-pressed',String(state.selected===id))
 button.style.setProperty('--study-mark',info.color)
 if(choices.nodeType===11)return
 const after=Array.from(choices.children).find(n=>Number(n.dataset.muscle)>id)
 if(after)choices.insertBefore(button,after)
}
function refreshStudyAddonControls(state){
 if(state!==study)return
 const note=$('#study-addon-status'),credit=$('#study-chera-credit'),zoom=$('#study-shin-zoom')
 const choices=$('#study-structures')?.querySelector('.muscle-choices')
 if(!note||!choices)return
 if(state.atlasActive){
  note.hidden=false;note.textContent=state.subject+' pose study · 116 muscle pieces per side plus tendons. Right side mirrored. Numbered parts indicate approximate regions.'
  if(credit)credit.hidden=false
  if(zoom)zoom.hidden=true

  return
 }
 const scroll=readPoseDrawerScroll(),rows=Array.from(state.addonStates)
 const loading=rows.some(([,s])=>s==='loading'),missing=rows.some(([,s])=>s==='unavailable')
 const cheReady=state.volume.items.filter(m=>m.userData.id>=40&&!staticFaceIds.has(m.userData.id)&&m.visible!==false).length
 const withheld=state.subject==='Female'&&(state.cheraEligible<cheraSpecs.length||rows.some(([id,s])=>id>=40&&!staticFaceIds.has(id)&&s==='pose'))
 const notes=[]
 if(state.atlasError)notes.push('Full pose study unavailable. Showing individual regions.')
 if(state.leftHold)notes.push(state.leftHold)
 if(loading)notes.push('Loading additional structures…')
 else if(missing)notes.push('Some structures couldn’t load. Available ones stay visible.')
 if(withheld)notes.push(state.cheraEligible?'Other CheRa muscles are not yet verified for this pose.':
  'No CheRa fit is verified for this pose.')
 if(withheld)notes.push('You can edit in Muscle Study. Reset pose shows the verified Rest shapes.')
 else if(cheReady&&!loading&&!missing)notes.push('CheRa at Rest: authored left shapes and separately labeled right mirrors.')
 const text=notes.join(' ')
 if(note.textContent!==text)note.textContent=text
 note.hidden=!text
 if(credit)credit.hidden=!cheReady&&!staticFaceAddons.some(({id})=>state.liveParts.get(id)?.mesh.visible)
 if(zoom)zoom.hidden=!state.includeShin||frame==='Match'
 for(const item of state.volume.items){
  const id=item.userData.id,visible=item.visible!==false
  const existing=choices.querySelector('[data-muscle="'+id+'"]')
  if(existing){existing.hidden=!visible;existing.disabled=!visible}
  else if(visible)appendStudyChoice(choices,id,state)
 }
 restorePoseDrawerScroll(scroll)
}
function refreshFlankControls(state){
 if(state!==study)return
 const note=$('#study-flank-status'),credit=$('#study-flank-credit')
 if(!note||!credit)return
 const scroll=readPoseDrawerScroll()
 const text=state.flankStatus==='edited'?'Right flank is hidden in the changed pose until its live fit is checked.':
  state.includeOblique?'Right flank: external oblique.':
  ({pose:'Right flank isn’t supported at this torso or hip angle.',
    match:'Right flank isn’t supported in Photo Match.',
    shape:'Right flank isn’t shown in this pose.',
    loading:'Loading right flank…',
    unavailable:'Right flank couldn’t load. Available structures stay visible.'})[state.flankStatus]||''
 if(note.textContent!==text)note.textContent=text
 note.hidden=!text;credit.hidden=!state.includeOblique||state.flankStatus==='edited'
 refreshStudyAddonControls(state)
 restorePoseDrawerScroll(scroll)
}
function studyUI(){
 section('Anatomy')
 const pending=!!studyPending
 if(comparing||embedded){
  el(box,'small','Choose Normal Body or Muscles above each view.')
 }else{
  const toggle=btn(box,pending?'Cancel loading':'Muscles',poseLocked()?endMuscleStudy:beginMuscleStudy,!!study)
  toggle.id='study-toggle';toggle.setAttribute('aria-pressed',String(!!study))
  if(detecting)toggle.disabled=true
 }
 if(pending){el(box,'small','Loading the 3D anatomy…');return}
 if(!study){
  el(box,'small',studyError||(detecting?'Finish Photo Match before starting Muscle Study.':
   'Muscles follow the figure as you pose it.'))
  return
 }
 el(box,'small','Tap a colored structure to name it. Drag a blue joint to pose or select it to show rotation arcs. Drag the canvas to orbit.')
 if(study.subject==='Female'&&!study.atlasActive){
  el(box,'small','Left forearm: select the blue left elbow and adjust Bend (0°–45°) in Joints. Move repositions the arm.').id='study-left-elbow-tip'
  el(box,'small','With other joints at Rest, add Reach (±15°) to Bend, or use Left hand → Twist (±8°) with Bend at 24°–36°. Reach and Palm twist together aren’t supported yet.')
 }
 if(photo&&compareAmount)el(box,'small','The photo overlay is hidden until Muscle Study is off.')
 const note=el(box,'small');note.id='study-addon-status';note.setAttribute('role','status')
 const zoom=btn(box,study.shinView?'Restore previous view':'Zoom to right shin',zoomToShin,!!study.shinView)
 zoom.id='study-shin-zoom';zoom.hidden=true
 const names=el(box,'details');names.id='study-structures';el(names,'summary','Choose a structure by name')
 const choices=el(names,'div','','muscle-choices')
 const current=study
 const fillChoices=()=>{
  if(current!==study||!names.open||choices.childElementCount)return
  const batch=document.createDocumentFragment()
  for(const m of current.volume.items)if(m.visible!==false)appendStudyChoice(batch,m.userData.id,current)
  choices.append(batch)
 }
 if(study.atlasActive)names.addEventListener('toggle',fillChoices)
 else for(const {visible,userData:{id}} of study.volume.items)if(visible!==false)appendStudyChoice(choices,id,study)
 const credits=el(box,'details');el(credits,'summary','Anatomy credits')
 const source=el(credits,'small')
 const link=el(source,'a','University of Denver source & license','muscle-source')
 link.href='./ecorche-sources.txt';link.target='_blank';link.rel='noopener'
 if(study.atlasActive||study.subject==='Female'){
  const credit=el(credits,'small');credit.id='study-chera-credit';credit.hidden=true
  const ref=el(credit,'a','CheRa source, license & mirror notice','muscle-source')
  ref.href='./female-chera-sources.txt';ref.target='_blank';ref.rel='noopener'
 }
 if(study.flankStatus||study.includeOblique){
  const f=el(box,'small');f.id='study-flank-status';f.setAttribute('role','status')
  const credit=el(credits,'small');credit.id='study-flank-credit'
  const ref=el(credit,'a','Right flank source & license','muscle-source')
  ref.href='./oblique-sources.txt';ref.target='_blank';ref.rel='noopener'
  refreshFlankControls(study)
 }else refreshStudyAddonControls(study)
}
function section(t){box=el(panel,'section');el(box,'h3',t)}
function row(){return el(box,'div','','row')}
function options(list,val,cb){let p=row();for(let n of list)btn(p,n,()=>{cb(n);ui()},n==val)}
function slider(t,v,min,max,set,step=1){let l=el(box,'label');el(l,'span',t);let n=el(l,'input'),o=el(l,'output',Math.round(v)),poseInput=tab==='Pose';Object.assign(n,{type:'range',min,max,step,value:v});n.oninput=()=>{if(poseInput&&poseEditBlocked())return;o.value=n.value;set(+n.value)}}
function color(t,v,set){let l=el(box,'label');el(l,'span',t);el(l,'i');let c=el(l,'code',v.toUpperCase()),n=el(l,'input');n.type='color';n.value=v;n.oninput=()=>{c.textContent=n.value.toUpperCase();set(n.value);shade()}}
// Fitted garments use the same posed triangles as the figure. Cache cut edges
// for both drag and final resolution so a bend never moves the cuff up the arm.
const clothing={fit:'Relaxed',cut:'Off',fabric:'Cotton',fold:'Drape',amount:60,color:'#eee9de'}
const textiles={
 Cotton:['#eee9de',.83,.22,1,1],Silk:['#c89c92',.31,.95,1.35,.78],
 Linen:['#c8b694',.94,.13,.84,1.16],Denim:['#425777',.75,.28,.67,1.36]
}
const textile=new T.MeshPhysicalMaterial({side:T.DoubleSide,sheen:1})
const patterns=new Map()
const pants={...clothing,fabric:'Denim',color:textiles.Denim[0]},lowerMaterial=textile.clone(),lowerPatterns=new Map()
const defaultTop={...clothing},defaultBottom={...pants}
let wardrobe='Tops'
// Material-space measurements stay fixed to the pattern during posing.
function stitch(material,lower){
 const weave={value:0}
 material.userData.weave=weave
 material.customProgramCacheKey=()=>lower?'trouser-v1':'jersey-v1'
 material.onBeforeCompile=s=>{
  s.uniforms.weave=weave
  s.vertexShader='attribute vec4 patternPt; varying vec4 cutPt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncutPt=patternPt;')
  s.fragmentShader=`varying vec4 cutPt;
uniform float weave;
float threadLine(float d,float width){
 float aa=max(.00008,fwidth(d)*.65);
 return 1.-smoothstep(width-aa,width+aa,abs(d));
}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 vec3 clothP=cutPt.xyz;
 float ax=abs(clothP.x),cy=clothP.y,cz=clothP.z,edgeD=cutPt.w;
 float frontPanel=smoothstep(.008,.03,cz);
 float seam=threadLine(edgeD-.007,.00095);
 float along=clothP.x+cz*.71;
 float trim=1.-smoothstep(.007,.008,edgeD);
 float piping=0.;
 ${lower?`
 float sideLine=threadLine(cz+.012,.0014)*smoothstep(.028,.048,ax);
 float pocket=threadLine(cy-.548+.59*(ax-.046),.0016)*smoothstep(.038,.049,ax)*frontPanel;
 float fly=threadLine(clothP.x-.008,.0011)*frontPanel*smoothstep(.464,.481,cy);
 float belt=threadLine(cy-.535,.0018);
 float loop=threadLine(ax-.048,.004)*smoothstep(.53,.535,cy)*smoothstep(.025,.043,abs(cz));
 trim=max(trim,smoothstep(.532,.536,cy));
 piping=max(max(sideLine,pocket),max(fly,belt));
 seam=max(seam,max(threadLine(cy-.539,.0007),threadLine(cy-.557,.0007)));
 diffuseColor.rgb*=1.+.18*loop-.21*threadLine(abs(ax-.048)-.004,.0008)*loop;
 float buttonD=length(vec2(clothP.x,cy-.548));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.39,.18),threadLine(buttonD,.0044)*frontPanel);
 `:`
 float sideLine=threadLine(cz-.006,.00125)*smoothstep(.058,.079,ax)*(1.-smoothstep(.71,.75,cy));
 piping=max(sideLine,threadLine(ax-.108,.00115)*smoothstep(.746,.774,cy));
 `}
 float dash=.5+.5*sin(along*1450.);
 float aa=length(fwidth(clothP));
 float ribbing=sin(along*2020.)*(1.-smoothstep(.0006,.0025,aa));
 float diagonal=sin((along+cy*.68)*2790.);
 float grain=sin(cy*2350.)*sin(along*2650.);
 float thread=mix(grain,diagonal,step(2.5,weave))*(1.-smoothstep(.0005,.002,aa));
 diffuseColor.rgb*=1.-.16*trim-.34*piping-.28*seam+.11*ribbing*trim+.095*thread;
 diffuseColor.rgb+=vec3(.10,.075,.045)*seam*dash;
 `)
 }
}
stitch(textile,false);stitch(lowerMaterial,true)

// Collect the newly cut edges and fold their allowance back into the garment.
function finishPattern(geo,links,faces,cut,legs,hem,cuff){
 const n=links.length/7,pt=[],boundary=[],back=new Map(),rim=[]
 for(let i=0;i<links.length;i+=7){
  let [x,y,z,w]=links.slice(i+3,i+7)
  const d=legs?Math.min(.561-y,y-({Pants:.059,Shorts:.345,Capris:.19}[cut])):
   cut.endsWith('sleeve')?Math.min(y-.532,.762-y):Math.min(neckline(x,z)-y,y-hem-(cuff-hem)*smooth(w))
  pt.push(x,y,z,Math.max(0,d))
 }
 function inside(i){
  if(back.has(i))return back.get(i)
  let id=n+boundary.length;boundary.push(i);back.set(i,id)
  pt.push(...pt.slice(i*4,i*4+4));return id
 }
 for(let i=0;i<faces.length;i+=3)for(let j=0;j<3;j++){
  let a=faces[i+j],b=faces[i+(j+1)%3]
  if(links[7*a]===links[7*a+1]||links[7*b]===links[7*b+1])continue
  let c=inside(a),d=inside(b);rim.push(b,a,c,b,c,d)
 }
 geo.setAttribute('patternPt',new T.Float32BufferAttribute(pt,4))
 geo.setIndex(faces.concat(rim));geo.setAttribute('position',new T.BufferAttribute(new Float32Array(pt.length/4*3),3))
 return boundary
}
function neckline(x,z){
 return .844-(.021+.024*smooth((z+.009)/.045))*smooth((.068-Math.abs(x))/.041)
}
// Rotate radial ease with the underlying segment, independent of surface
// curvature so the cloth can bridge the waist, calf and inside of the elbow.
function garmentFrames(legs){
 return ['R','L'].map(s=>{
  const b=bind(s),frames=[]
  for(let i=0;i<=64;i++){
   let y=i/64
   const fn=v=>{
    if(legs)leg(v,b,s,smooth((.56-y)/.11),smooth((.317-y)/.1))
    else{
     arm(v,b,s,1,smooth((.67-y)/.07))
     clavicle(v,b,s,1);torso(v)
    }
    return pelvic(v)
   }
   let o=fn(point()),a=fn(point(1,0,0)).sub(o),c=fn(point(0,0,1)).sub(o)
   frames.push([a,c])
  }
  return frames
 })
}

function clearCloth(){
 clearLayer(patterns);clearLayer(lowerPatterns)
}
function clearLayer(patterns){
 for(let {mesh} of patterns.values()){mesh.removeFromParent();mesh.geometry.dispose()}
 patterns.clear()
}
// Tension across neighbouring panels softens the anatomical hollows.
function panelGraph(faces,count){
 const offsets=new Uint32Array(count+1)
 for(const i of faces)offsets[i+1]+=2
 for(let i=1;i<=count;i++)offsets[i]+=offsets[i-1]
 const at=offsets.slice(),adj=new Uint32Array(faces.length*2)
 for(let i=0;i<faces.length;i+=3)for(let j=0;j<3;j++){
  const a=faces[i+j];adj[at[a]++]=3*faces[i+(j+1)%3];adj[at[a]++]=3*faces[i+(j+2)%3]
 }
 return {offsets,adj,tmp:new Float32Array(count*3)}
}
function tension(graph,p,edge,legs,preview){
 const {offsets,adj,tmp}=graph
 for(let step=0;step<(preview?2:legs?5:12);step++){
  for(let i=0;i<offsets.length-1;i++){
   let a=offsets[i],b=offsets[i+1],j=i*3,x=0,y=0,z=0
   for(let k=a;k<b;k++){let n=adj[k];x+=p[n];y+=p[n+1];z+=p[n+2]}
   const f=edge[i*4+3]<.004?.09:.56
   tmp[j]=p[j]*(1-f)+x*f/(b-a)
   tmp[j+1]=p[j+1]*(1-f)+y*f/(b-a)
   tmp[j+2]=p[j+2]*(1-f)+z*f/(b-a)
  }
  p.set(tmp)
 }
}

function tailor(g,clothing,textile,legs){
 const ids=g.index.array,n=g.attributes.position.count,edges=new Map(),links=[],faces=[],dist=new Float32Array(n)
 const cut=clothing.cut,single=cut.endsWith('sleeve'),hem=cut=='Crop'?.601:.505,cuff=cut=='Long'?.532:.682
 const at=i=>(g===lite?subset[i]:i)*5
 for(let i=0;i<n;i++){
  let k=at(i),x=base[k],y=base[k+1],w=base[k+3]
  dist[i]=legs?Math.min(.561-y,y-({Pants:.059,Shorts:.345,Capris:.19}[cut]),.045-w):single?Math.min((cut=='L sleeve'?x:-x)-.075,y-.532,.762-y,(w-.5)*.1):
   Math.min(neckline(x,base[k+2])-y,y-hem-(cuff-hem)*smooth(w))
 }
 function edge(a,b){
  if(a>b)[a,b]=[b,a]
  let key=a*n+b
  if(edges.has(key))return edges.get(key)
  let t=a==b?0:dist[a]/(dist[a]-dist[b]),i=links.length/7
  edges.set(key,i);links.push(a*3,b*3,t)
  for(let j=0;j<4;j++)links.push(base[at(a)+j]*(1-t)+base[at(b)+j]*t)
  return i
 }
 for(let i=0;i<ids.length;i+=3){
  if(dist[ids[i]]<=0&&dist[ids[i+1]]<=0&&dist[ids[i+2]]<=0)continue
  let poly=[]
  for(let j=0;j<3;j++){
   let a=ids[i+j],b=ids[i+(j+1)%3]
   if(dist[a]>0)poly.push(edge(a,a))
   if((dist[a]>0)!=(dist[b]>0))poly.push(edge(a,b))
  }
  for(let j=2;j<poly.length;j++)faces.push(poly[0],poly[j-1],poly[j])
 }
 const geo=new T.BufferGeometry(),mesh=new T.Mesh(geo,textile)
 const boundary=finishPattern(geo,links,faces,cut,legs,hem,cuff)
 mesh.receiveShadow=mesh.castShadow=true;model.add(mesh)
 return {mesh,graph:panelGraph(faces,links.length/7),boundary,links:new Float32Array(links)}
}
function updateCloth(){
 updateLayer(clothing,textile,patterns,false)
 updateLayer(pants,lowerMaterial,lowerPatterns,true)
}
function updateLayer(clothing,textile,patterns,legs){
 dirty=true;r.shadowMap.needsUpdate=true
 if(!human()||subject!=ready||!model||clothing.cut=='Off')return
 const g=detailView.rows(model.geometry)?full:model.geometry
 if(!patterns.has(g))patterns.set(g,tailor(g,clothing,textile,legs))
 for(let [src,v] of patterns)v.mesh.visible=src===g
 const {mesh,links,boundary,graph}=patterns.get(g),geo=mesh.geometry,out=geo.attributes.position
 const P=g.attributes.position.array,N=g.attributes.normal.array
 let [,rough,sheen,freq,amp]=textiles[clothing.fabric]
 textile.color.set(clothing.color);textile.sheenColor.copy(textile.color).lerp(new T.Color(1,1,1),.3)
 textile.roughness=rough;textile.sheen=sheen;textile.sheenRoughness=Math.max(.25,rough*.88)
 textile.userData.weave.value=Object.keys(textiles).indexOf(clothing.fabric)
 const ease=({Slim:.16,Regular:.63,Relaxed:1.12})[clothing.fit||'Relaxed']*(clothing.fabric=='Silk'?.84:1)
 const frames=garmentFrames(legs),delta=point(),temp=point(),center=point()
 const stems=legs?null:frames[0].map((_,i)=>{
  const fn=v=>pelvic(torso(v,smooth((i/64-.51)/.225))),o=fn(point())
  return [fn(point(1,0,0)).sub(o),fn(point(0,0,1)).sub(o)]
 })
 const wave=Math.sin,amount=clothing.amount*.00009*amp,curve=val('Waist depth')*.00033,lean=val('Lean')*.006
 const bendL=val('L bend')/145,bendR=val('R bend')/145
 for(let i=0,j=0;i<links.length;i+=7){
  const a=links[i],b=links[i+1],t=links[i+2],x=links[i+3],y=links[i+4],z=links[i+5],w=links[i+6]
  let u=x-w*Math.sign(x)*(.154-(y-.635)*.44),h=y-.635
  let bend=w*(x>0?bendL:bendR),pinch=Math.exp(-h*h*600)
  if(legs){
   h=y-.269;u=x-Math.sign(x)*(.078-.02*smooth((y-.27)/.22))
   bend=val((x>0?'L':'R')+' knee')/130
   pinch=.24+.7*Math.exp(-h*h*680)+.65*Math.exp(-((y-.093)**2)*900)+.5*Math.exp(-((y-.44)**2)*600)
  }
  let v=h+curve*pinch*(1-w)+u*lean*(1-w)+bend*z*.44
  let q=wave(u*39+z*25+v*15),phase
  switch(clothing.fold){
   case 'Stacked':phase=245*v+1.1*q;break
   case 'Diagonal':phase=167*(v+.68*u-.3*z)+q;break
   case 'Gathered':phase=220*u+119*z+2.7*wave(v*30+u*22);break
   default:phase=138*(v-3.2*u*u)+1.6*q+z*37
  }
  const ridge=.5+.5*wave(phase*freq+.44*wave(u*64-h*83))
  const edgeD=geo.attributes.patternPt.array[i/7*4+3]
  const trim=1-smooth((edgeD-.004)/.006),side=x<0?-1:1
  let ex=0,ez=0
  const pleat=wave(116*u+42*z+3*q+11*y)+.42*wave(207*u-77*z+19*h)
  if(legs){
   const tube=1-smooth((y-.34)/.099)
   const cx=.074-.009*smooth((y-.08)/.2)-.005*smooth((y-.3)/.1)
   const cz=-.023+.018*smooth((y-.16)/.1)+.015*smooth((y-.31)/.1)
   let a=x-side*cx,b=z-cz,radius=Math.max(.009,Math.hypot(a,b))
   const room=Math.max(.004,.05+.009*smooth((y-.24)/.2)-radius)*(.97-.45*smooth((y-.25)/.148)*smooth(-side*a/.034))
   ex=tube*a/radius*room;ez=tube*b/radius*room

  }else{
   const radius=Math.max(.01,Math.hypot(u,z+.008))
   let opening=.011+.012*(1-smooth(edgeD/.085))
   ex=w*opening*u/radius;ez=w*opening*(z+.008)/radius
   const fall=smooth((.756-y)/.136)
   const drop=(1-w)*smooth((.796-y)/.058)
   ex+=drop*x*fall*(.49-.32*smooth((.608-y)/.087))
   ez+=drop*(z>.01?smooth((z-.01)/.044)*Math.max(0,.106-z-.022*(Math.abs(x)/.09)**2):-smooth((.01-z)/.04)*Math.max(0,.064+z))
   if(z>.02&&subject==='Female'){
    const tuck=smooth((z-.02)/.032)*smooth((y-.603)/.076)*smooth((.73-y)/.046)
    ez+=.009*tuck*(1-w)
   }
  }
  const compression=legs?pinch:.38+.64*pinch+.6*bend*pinch
  const gather=amount*compression*(.45*pleat+1.23*ridge*ridge+.14*q)
  const band=legs?smooth((y-.529)/.007):0
  const d=.0055+.003*trim+.003*band+(1-trim*.85)*(1-band)*(.004*ease+(1-legs)*.004*(1-w)*smooth((.59-y)/.04)+gather)
  const f=frames[x>0?1:0],idx=y*64|0,m=y*64-idx
  const ax=f[idx][0],az=f[idx][1],bx=f[idx+1][0],bz=f[idx+1][1]
  delta.copy(ax).lerp(bx,m).multiplyScalar(ex).addScaledVector(temp.copy(az).lerp(bz,m),ez)
  if(!legs&&w<1){
   const trans=stems[idx],next=stems[idx+1]
   center.copy(trans[0]).lerp(next[0],m).multiplyScalar(ex).addScaledVector(temp.copy(trans[1]).lerp(next[1],m),ez)
   delta.lerp(center,1-smooth(w))
  }
  delta.multiplyScalar((legs?ease:Math.min(ease,.89))*(1-.85*band))
  for(let k=0;k<3;k++)out.array[j++]=(P[a+k]+N[a+k]*d)*(1-t)+(P[b+k]+N[b+k]*d)*t+delta.getComponent(k)
 }
 tension(graph,out.array,geo.attributes.patternPt.array,legs,g===lite)
 // Keep the relaxed panel outside its supporting surface after smoothing.
 // Project along the interpolated normal, preserving tangential drape.
 const pos=out.array
 for(let i=0,j=0;i<links.length;i+=7,j+=3){
  const a=links[i],b=links[i+1],t=links[i+2],s=1-t
  const nx=N[a]*s+N[b]*t,ny=N[a+1]*s+N[b+1]*t,nz=N[a+2]*s+N[b+2]*t
  const gap=nx*(pos[j]-P[a]*s-P[b]*t)+ny*(pos[j+1]-P[a+1]*s-P[b+1]*t)+nz*(pos[j+2]-P[a+2]*s-P[b+2]*t)
  if(gap<.0018){
   const push=(.0018-gap)/Math.max(.12,nx*nx+ny*ny+nz*nz)
   pos[j]+=nx*push;pos[j+1]+=ny*push;pos[j+2]+=nz*push
  }
 }
 // Turn the cut edge inward so openings have a visible fabric thickness.
 for(let j=0;j<boundary.length;j++){
  let src=boundary[j],a=links[src*7],b=links[src*7+1],t=links[src*7+2]
  for(let k=0;k<3;k++){
   let val=out.array[src*3+k],skin=P[a+k]*(1-t)+P[b+k]*t
   out.array[(links.length/7+j)*3+k]=val+.31*(skin-val)
  }
 }
 out.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
}
function clothUI(){
 section('Clothing')
 if(!human()){el(box,'small','Choose a figure to fit clothing.');options(['Female','Male'],subject,switchTo);return}
 if(ready!=subject)return
 options(['Tops','Bottoms'],wardrobe,n=>wardrobe=n)
 if(wardrobe=='Bottoms')layerUI(pants,lowerMaterial,lowerPatterns,true)
 else layerUI(clothing,textile,patterns,false)
}
function layerUI(clothing,textile,patterns,legs){
 const cut=n=>{clearLayer(patterns);clothing.cut=n;updateCloth()}
 if(legs)options(['Off','Pants','Shorts','Capris'],clothing.cut,cut)
 else{
 options(['Off','Crop','Tee','Long'],clothing.cut,cut)
 options(['L sleeve','R sleeve'],clothing.cut,cut)}
 if(clothing.cut=='Off'){el(box,'small',legs?'Choose a length. Your top stays on.':'Choose a top or a single sleeve to study folds on the posed figure.');return}
 section('Fit')
 options(['Slim','Regular','Relaxed'],clothing.fit||'Relaxed',n=>{clothing.fit=n;updateCloth()})
 section('Fabric')
 options(Object.keys(textiles),clothing.fabric,n=>{clothing.fabric=n;clothing.color=textiles[n][0];updateCloth()})
 color('Colour',clothing.color,n=>{clothing.color=n;textile.color.set(n);textile.sheenColor.copy(textile.color).lerp(new T.Color(1,1,1),.3);dirty=true})
 section('Folds')
 for(let pair of [['Drape','Diagonal'],['Stacked','Gathered']])options(pair,clothing.fold,n=>{clothing.fold=n;updateCloth()})
 slider('Depth',clothing.amount,0,100,n=>{clothing.amount=n;updateCloth()})
 el(box,'small',legs?'Folds follow the hips and knees.':'Folds follow the waist and elbows. Use Pose to adjust the figure.')
}

// Presentation only: closing the inspector never exits a tool or resets a pose.
const toolButtons=[...$('#tabs').querySelectorAll('[data-tool]')]
const viewPicker=$('#view-picker'),cameraButton=$('#camera')
function readPoseDrawerScroll(button){
 if(!['Pose','Anatomy'].includes(tab)||inspector.hidden)return null
 const quick=$('#quick'),r=inspector.getBoundingClientRect(),q=quick?.getBoundingClientRect()
 // Anchor a visible Quick poses section so status messages changing height
 // above it don't move the controls. Outside that section preserve pixels.
 const anchor=button||(q&&q.top<r.bottom&&q.bottom>r.top?quick:null)
 return {top:inspector.scrollTop,key:button?.dataset.quickPose,
  refocus:button&&document.activeElement===button,section:anchor===quick&&!!quick,
  y:anchor?anchor.getBoundingClientRect().top:undefined}
}
function restorePoseDrawerScroll(scroll){
 if(!scroll||!['Pose','Anatomy'].includes(tab)||inspector.hidden)return
 const target=scroll.key===undefined?null:
  Array.from(panel.querySelectorAll('[data-quick-pose]')).find(node=>node.dataset.quickPose===scroll.key)
 const anchor=target||(scroll.section?$('#quick'):null)
 if(scroll.refocus)target?.focus({preventScroll:true})
 // Always restore in the same synchronous mutation; never queue an old offset
 // that could override a subsequent wheel, touch scroll or drawer switch.
 inspector.scrollTop=anchor?inspector.scrollTop+anchor.getBoundingClientRect().top-scroll.y:scroll.top
}
function syncDock(){
 const active=surfaceSelected?independent.workspace.state():{tab,open:!inspector.hidden}
 for(const b of toolButtons){
  const current=b.dataset.tool===active.tab
  b.dataset.current=String(current);b.setAttribute('aria-expanded',String(current&&active.open))
  if(current)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')
 }
 $('#tool-title').textContent=tab==='Asaro'?'Head':tab;syncResetActions()
}
function showInspector(open,returnFocus=false){
 if(!open)rotation.close()
 inspector.hidden=!open;document.body.classList.toggle('panel-open',open);syncDock()

 if(returnFocus)toolButtons.find(b=>b.dataset.tool===tab)?.focus({preventScroll:true})
}
function cameraMenu(open,returnFocus=false){
 document.body.classList.toggle('view-open',open)
 viewPicker.hidden=!open;cameraButton.setAttribute('aria-expanded',String(open))
 if(returnFocus)cameraButton.focus({preventScroll:true})
}
let lastFigure='Female'
for(const b of toolButtons)b.addEventListener('click',()=>{
 if(surfaceSelected){independent.workspace.tool(b.dataset.tool);return}
 const next=b.dataset.tool,open=inspector.hidden||tab!==next||next==='Asaro'&&subject!==planeSubject||next==='Expression'&&subject!=='Expression'
 if(['Asaro','Expression'].includes(next)&&!comparing&&studyPending)endMuscleStudy()
 if(human())lastFigure=subject
 if(comparing&&next!==tab&&['Asaro','Expression'].includes(next))resumeMuscles=false
 if(next==='Anatomy'&&!human())switchTo(lastFigure)
 if(next==='Pose'&&(subject==='Expression'||subject===planeSubject))switchTo(lastFigure)
 if(next==='Expression'&&subject!=='Expression'){
  if(poseLocked())endMuscleStudy()
  switchTo('Expression')
 }
 if(next==='Asaro'&&subject!==planeSubject){
  if(poseLocked())endMuscleStudy()

  switchTo(planeSubject)
 }
 cameraMenu(false);tab=next;syncClothStudioView();showInspector(open);inspector.scrollTop=0;ui()
 if(open)inspector.querySelector('#dismiss')?.focus({preventScroll:true})
})
function toggleSidebar(open){
 cameraMenu(false)
 showInspector(open)
}
const bindSidebar=embedded?null:sidebar(inspector,inspector.querySelector('.inspector-head'),toggleSidebar,$('#dismiss'))
if(embedded)$('#dismiss').remove()
cameraButton.onclick=()=>{const open=viewPicker.hidden;cameraMenu(open);if(open)($('#lenses .active')||$('#views .active'))?.focus({preventScroll:true})}
viewPicker.addEventListener('click',e=>{if(e.target.closest('button'))cameraMenu(false,true)})
document.addEventListener('pointerdown',e=>{if(!viewPicker.hidden&&!viewPicker.contains(e.target)&&!cameraButton.contains(e.target))cameraMenu(false)})
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||$('dialog[open]'))return
 if(!viewPicker.hidden){cameraMenu(false,true);e.preventDefault()}
 else if($('#turn-tools')){rotation.close();cameraButton.focus();e.preventDefault()}
 else if(surfaceSelected){independent.workspace.dismiss();e.preventDefault()}
 else if(!inspector.hidden){showInspector(false,true);e.preventDefault()}
})
// Small adapter between the studio rig and the optional experimental workspace.
function labRig(){
 const points=viewportPositions(true),offset=bodyOffset()
 const face=v=>pelvic(torso(head(v)))
 const axes=fn=>{const o=fn(point());return [X,Y,Z].map(v=>fn(v.clone()).sub(o).normalize())}
 points.hipFrame=axes(pelvic)
 points.ribFrame=axes(v=>pelvic(torso(v)))
 const origin=face(point())
 points.face=[X,Y,Z].map(axis=>face(axis.clone()).sub(origin).normalize())
 for(const s of ['L','R']){
  const b=bind(s),key=s+' '
  b.axis=b.elbow.clone().sub(b.wrist).normalize()
  const handPoint=p=>pelvic(torso(clavicle(arm(p,b,s,1,1,1,1),b,s,1))).add(offset)
  const palmCenter=handPoint(b.wrist.clone())
  points[key+'palm']=handPoint(b.wrist.clone().addScaledVector(X,.02)).sub(palmCenter).normalize()
  points[key+'tip']=handPoint(b.wrist.clone().addScaledVector(b.axis,-.1))
  const footPoint=p=>{
   leg(p,b,s,1,1,1);shiftTrunk(p,.03);return pelvic(p).add(offset)
  }
  points[key+'toe']=footPoint(b.ankle.clone().add(point(b.a*.014,-.026,.107)))
  points[key+'ankleAxis']=footPoint(b.ankle.clone().addScaledVector(X,.03)).sub(footPoint(b.ankle.clone())).normalize()
 }
 shapeJoints(points)
 for(const [name,v] of Object.entries(points))if(v.isVector3&&!/palm|ankleAxis/.test(name))v.applyMatrix4(rotation.group.matrixWorld)
 return points
}
function labSnapshot(preset){
 const original=angles
 try{
  angles={...(preset||original)}
  const geometry=new T.BufferGeometry(),p=new Float32Array(full.attributes.position.array.length)
  geometry.setIndex(full.index.clone());geometry.setAttribute('position',new T.BufferAttribute(p,3))
  writePoseVertices(p,null);shapeSkin(p,base);easeShoulders(geometry,p);geometry.computeVertexNormals();geometry.computeBoundingSphere()
  if(handKit&&human()){
   const fit=handKit.fit(geometry,base,handKit.low,subject)
   const snapshot=fit(angles,wristRotation,1+builds[subject][0]*.0011).clone()
   geometry.dispose()
   return snapshot
  }
  return geometry
 }finally{angles=original}
}
let lab
function renderStudio(){
 syncClothStudioView()
 const authored=lightRoom(renderLights())
 if(useClothRoom())subjectRoomWeight.value.setRGB(1,1,1)
 else subjectRoomWeight.value.copy(authored)
 if(lab&&(tab==='Perspective'||lab.targets().length||lab.emptyMain()&&['Lights','Studio'].includes(tab))){
  lab.render(tab==='Perspective',['Perspective','Lights','Studio'].includes(tab),panes,drawStudio)
 }else{
  lab?.hide();drawStudio(cam)
 }
}
function ensureLab(){
 lab??=createLab({scene,canvas,ui,reflect:()=>syncStudio(),environment:()=>studioMap,syncLights:()=>{syncClothStudioView();const bank=renderLights();sources.forEach((l,i)=>positionLight(l,bank[i]))},dirty:()=>dirty=true,rig:labRig,snapshot:labSnapshot,
  neutral:()=>({headScale:headRatio(builds[subject]),rows:detailView.rows(model.geometry)??base,indices:model.geometry===lite?subset:null}),
  read:()=>({scene,canvas,r,cam,ctrl,model,floor,sphere,ready,subject,poses,saved,human:human()})})
}
function labPanel(){
 ensureLab();lab.panel(panel)
}

function moveExpression(update=true){
 if(ready!=='Expression'||subject!=='Expression'||!model)return
 if(update)full.userData.applyFace(faceState)
 model.position.set(0,full.userData.style==='Clay'?.355:.39,0)
 model.rotation.set(faceState.Nod*rad,faceState.Turn*rad,-faceState.Tilt*rad,'YXZ')
 model.updateMatrixWorld()
 dirty=true;r.shadowMap.needsUpdate=true
}
function expressionPanel(){
 const f=faceState
 section('Model')
 options(['Clay','Human'],f.style,n=>{if(n!==f.style){f.style=n;load()}})
 options(['Female','Male'],f.sex,n=>{if(n!==f.sex){f.sex=n;load()}})
 if(ready!=='Expression'||full?.userData.sex!==f.sex||full?.userData.style!==f.style){
  el(box,'small','Loading the head…')
  btn(box,'Retry',()=>load())
  return
 }
 function setPreset(name){
  f.name=name;f.extra={};f.strength=f.strength||145
  moveExpression();ui()
 }
 section('Expression')
 slider('Intensity %',f.strength,0,200,n=>{f.strength=n;for(const b of picks.children)b.classList.toggle('active',Number(b.dataset.strength)===n);moveExpression()})
 const picks=row()
 for(const [label,value] of [['Soft',60],['Natural',100],['Bold',145],['Extreme',200]])btn(picks,label,()=>{f.strength=value;moveExpression();ui()},f.strength===value).dataset.strength=value
 const grid=el(box,'div','','grid')
 for(const name of Object.keys(expressions)){
  const b=btn(grid,name,()=>setPreset(name),name===f.name)
  b.setAttribute('aria-pressed',String(name===f.name))
 }
 section('Fine adjustments')
 el(box,'small','Adjust the selected expression. Choose a preset to clear these changes.')
 for(const [title,controls] of [
  ['Brows and eyes',[['Inner brow','browInnerUp'],['Outer brow','browOuterUp'],['Furrow','browDown'],['Wide eyes','eyeWide'],['Squint','eyeSquint'],['Left blink','eyeBlinkLeft'],['Right blink','eyeBlinkRight']]],
  ['Mouth and jaw',[['Smile','mouthSmile'],['Frown','mouthFrown'],['Pucker','mouthPucker'],['Lip press','mouthPress'],['Jaw open','jawOpen'],['Jaw left','jawLeft'],['Jaw right','jawRight']]],
  ['Nose and cheeks',[['Sneer','noseSneer'],['Cheek lift','cheekSquint'],['Puff','cheekPuff']]]
 ]){
  const parent=box,group=el(parent,'details');el(group,'summary',title);box=el(group,'div','','fine')
  for(const [label,k] of controls)slider(label,f.extra[k]||0,-100,100,n=>{f.extra[k]=n;moveExpression()})
  box=parent
 }
 section('Head angle')
 for(const pair of [['Front','Three-quarter','Profile'],['Back','Other ¾','Other side']]){
  const p=row()
  for(const label of pair)btn(p,label,()=>{view(label);ui()},frame===label)
 }
 for(const [key,limit] of [['Turn',180],['Nod',65],['Tilt',60]])slider(key+' °',f[key],-limit,limit,n=>{f[key]=n;moveExpression(false)})
 const link=el(box,'a','Expression models · Credits and licenses','muscle-source')
 link.href='./expression-credits.txt';link.target='_blank';link.rel='noopener'
}

const lightingKey='luma.savedLighting.v1'
let lightingSaves=[]
try{
 const records=JSON.parse(localStorage.getItem(lightingKey)||'[]')
 if(Array.isArray(records))lightingSaves=records.filter(x=>x&&typeof x.name==='string'&&Array.isArray(x.items)&&x.items.length&&x.items.length<=12&&x.items.every(d=>d&&['Sun','Spot','Direct','Point'].includes(d.type)&&[d.power,d.az,d.el].every(Number.isFinite)))
}catch{}
function writeLighting(next){
 try{localStorage.setItem(lightingKey,JSON.stringify(next))}
 catch{return false}
 lightingSaves=next;return true
}
function lightingLibrary(){
 const line=row(),region=el(box,'div','','lighting-save-slot')
 let active=null
 function close(restore=false){
  if(!active)return
  const trigger=active;active=null
  region.replaceChildren();trigger.setAttribute('aria-expanded','false')
  if(restore)trigger.focus()
 }
 function open(single,trigger){
  if(active===trigger){close(true);return}
  close();active=trigger;trigger.setAttribute('aria-expanded','true')
  const form=el(region,'form','','lighting-save-form')
  const title=single?'Light name':'Setup name'
  form.setAttribute('aria-label',single?'Save selected light':'Save lighting setup')
  const label=el(form,'label',title),input=el(form,'input')
  label.htmlFor=input.id='lighting-save-name'
  input.type='text';input.autocomplete='off'
  input.placeholder=single?'e.g. Warm rim light':'e.g. Sunset studio'
  const error=el(form,'small','','lighting-save-feedback')
  error.id='lighting-save-feedback';error.setAttribute('aria-live','polite')
  input.setAttribute('aria-describedby',error.id)
  const actions=el(form,'div','','row')
  const submit=el(actions,'button','Save','active');submit.type='submit'
  const cancel=btn(actions,'Cancel',()=>close(true));cancel.type='button'
  form.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();close(true)}
  })
  input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');error.textContent=''})
  form.addEventListener('submit',e=>{
   e.preventDefault()
   const name=input.value.trim()
   if(!name){
    error.textContent=single?'Enter a name for this light.':'Enter a name for this setup.'
    input.setAttribute('aria-invalid','true');input.focus();return
   }
   const item={name,single,items:(single?[lights[selected]]:lights).map(d=>({...d})),bg,lightingPreset,selected}
   if(!single&&isStudioPreset()){
    if(isClothStudio())item.clothStudio={...clothStudio}
    else item.worldStudio={bounce:worldStudioBounce,shadows:clothStudio.shadows}
   }
   if(!writeLighting([item,...lightingSaves])){
    error.textContent='Could not save on this device. Check available storage and try again.'
    input.focus();return
   }
   ui()
   requestAnimationFrame(()=>panel.querySelector('[data-lighting-save="'+(single?'light':'setup')+'"]')?.focus({preventScroll:true}))
  })
  input.focus()
 }
 region.id='lighting-save-region'
 for(const [single,label] of [[true,'Save light'],[false,'Save setup']]){
  const trigger=btn(line,label,()=>open(single,trigger))
  trigger.dataset.lightingSave=single?'light':'setup'
  trigger.setAttribute('aria-controls',region.id);trigger.setAttribute('aria-expanded','false')
 }
 if(!lightingSaves.length)return
 section('Saved lighting')
 lightingSaves.forEach((item,index)=>{
  const r=row()
  const apply=btn(r,item.name,()=>{
   const copy=item.items.map(d=>({...d,focus:lab?.target(d.focus)?d.focus:''}))
   if(item.single){
    const d=copy[0]
    if(d.viewSpace&&(!isClothStudio()||!clothStudio.follow||d.focus)){
     if(d.worldAngles)Object.assign(d,d.worldAngles)
     d.viewSpace=false
    }
    lights[selected]=d
   }else{
    const fromOptIn=item.lightingPreset===LEGACY_CLOTH_STUDIO
    const fromTaggedStudio=item.lightingPreset===studioPreset&&!item.worldStudio&&
     !!item.clothStudio&&copy.some(d=>d.clothSource===true)
    lights=copy;selected=clamp(item.selected||0,0,lights.length-1);bg=item.bg
    lightingPreset=fromOptIn?studioPreset:item.lightingPreset
    recalledClothStudio=fromOptIn||fromTaggedStudio
    if(isStudioPreset()){
     clothStudio=studioRoomSettings(isClothStudio()?item.clothStudio:item.worldStudio??item.clothStudio)
     if(!isClothStudio())worldStudioBounce=clothStudio.bounce
     authoredStudioFallback=isClothStudio()?originalStudioBank():copy
    }
   }
   previousViewTab=null
   relight();if(!item.single)rememberLightResetRecipe(null);ui()
  })
  apply.style.overflowWrap='anywhere'
  btn(r,'Delete',()=>{if(!confirm('Delete “'+item.name+'”?'))return
   if(writeLighting(lightingSaves.filter((_,i)=>i!==index)))ui()
   else{let msg=r.nextElementSibling;msg.textContent='Could not delete on this device. Check available storage and try again.';msg.setAttribute('role','status')}}).style.flex='0'
  el(box,'small',item.single?'Replaces the selected light':'Restores all lights and backdrop')
 })
}
const lightingPresetChoices=[studioPreset,'Dusk','Neon','Overcast','Hard Window','Rim Light','Warm Lamp',
 'Rembrandt','Butterfly','Split','Top Light','Moonlight','Firelight','Pink Sunset','Peach Dawn',
 'Blue Hour','Golden Hour','Lavender Sky','Coral Horizon']
function lightingPresetPicker(current){
 const picker=el(box,'details','','scene-picker')
 picker.id='lighting-preset-picker'
 const head=el(picker,'summary')
 el(head,'span','Preset')
 el(head,'strong',current||'Custom')
 const menu=el(el(picker,'div','','scene-menu'),'div','','scene-options')
 const buttons=lightingPresetChoices.map(name=>{
  const pick=btn(menu,name,()=>{
   preset(name);ui()
   $('#lighting-preset-picker > summary')?.focus({preventScroll:true})
  },name===current)
  pick.setAttribute('aria-label',name)
  pick.setAttribute('aria-pressed',String(name===current))
  return pick
 })
 picker.onkeydown=e=>{
  if(e.key==='Escape'&&picker.open){
   e.preventDefault();e.stopPropagation();picker.open=false;head.focus({preventScroll:true})
  }else if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();picker.open=true
   const i=buttons.indexOf(e.target),dir=e.key==='ArrowDown'?1:-1
   buttons[i<0?dir===1?0:buttons.length-1:(i+dir+buttons.length)%buttons.length]?.focus()
  }
 }
}
let refreshTools=()=>{}
function environmentFields(){
 color('Backdrop',bg,x=>bg=x)
 let palette=row();for(let c of ['#000000',originalStudioBackdrop,'#736864','#bcb6aa','#637766','#445f87','#5a3030','#923d79']){let b=btn(palette,'',()=>{bg=c;shade();ui()},false,c);b.className='swatch';b.style.background=c;b.setAttribute('aria-label',c)}
 slider('Bounce',isClothStudio()?clothStudio.bounce:isStudioPreset()?worldStudioBounce:bounce,0,100,x=>{
  if(isClothStudio())clothStudio.bounce=x;else if(isStudioPreset())worldStudioBounce=x;else bounce=x;shade()
 })
 slider('Exposure',isClothStudio()?studioExposure:isStudioPreset()?worldStudioExposure:exposure,10,250,x=>{
  if(isClothStudio())studioExposure=x;else if(isStudioPreset())worldStudioExposure=x;else exposure=x;shade()
 })
}
function ui(){
 if(!embedded)queueMicrotask(()=>queueMicrotask(refreshTools))
 mainJoints.sync()
 rotation.close()
 panel.replaceChildren();dirty=true;syncDock()
 syncGuides()
 document.body.classList.toggle('lab-open',tab==='Perspective')
 if(embedded){
  window.frameElement?.studyLabel?.(subject,human(),!!study,!!studyPending,ready!==subject||!!detecting)
  const exit=btn(panel,'Exit Study Mode',()=>window.frameElement?.exitStudy(),true,'Exit Study Mode')
  exit.id='compare-mode'
 }else{
  const action=btn(panel,comparing?'Exit Study Mode':'Study Mode',compareToggle,comparing,'Compare two views')
  action.id='compare-mode'
  action.disabled=!comparing&&(!!studyPending||!model||ready!==subject||!!detecting)
  action.setAttribute('aria-pressed',String(comparing))
  if(comparing)resize()
 }
 if(tab==='Anatomy'){
  if(human()&&ready===subject)studyUI()
  else el(panel,'small','Loading figure…')
  syncResetActions()
  return
 }
 painter.controls(panel)
 if(tab==='Perspective'){labPanel();syncResetActions();return}
 if(tab==='Asaro'||tab==='Expression')headModes()
 if(tab==='Expression'){expressionPanel();return}
 if(tab==='Asaro'){headControls();return}
 if(tab=='Studio'){
 section('Subject')
 if(poseLocked()&&!comparing)el(box,'small','Turn off Muscle Study to switch the figure.')
 else{
  const choose=n=>{if(n==subject)return;switchTo(n)}
  options(['Female','Male','Hand','Foot'],subject,choose);library.panel(box,photoFile);options(['Sphere','Cube','Ring','Cylinder'],subject,choose)
  if(subject===planeSubject)headControls()
 }
 if((subject!=='Expression'||faceState.style==='Clay')&&(!imported()||library.get(subject)?.clay)){
 section('Surface');options(['Clay','Skin'],mode,n=>{mode=n;if(n=='Skin'){metal=0;rough=58}shade()})
 if(mode=='Clay')color('Base colour',clay,x=>clay=x)
 else{color('Skin tone',skin,x=>skin=x)}
 slider('Roughness',rough,0,100,x=>{rough=x;shade()});slider('Metallic',metal,0,100,x=>{metal=x;shade()})

 let finish=row()
 for(let [name,c,m,r] of finishes){
  if(name=='Gold')finish=row()
  btn(finish,name,()=>{mode='Clay';clay=c;metal=m;rough=r;shade();ui()})
 }
 el(box,'small','Roughness softens the reflected studio. Metallic controls the surface finish.')
 }
 section('Environment');environmentFields()
 section('Camera')
 if(cam.isOrthographicCamera)el(box,'small','Orthographic · Pinch or scroll to adjust scale. Switch lenses from View.')
 else if(frame==='Match')el(box,'small','Photo Match uses the reference lens. Choose a lens from View to exit Match.')
 else slider('Lens °',cam.fov,12,80,x=>selectLens('Custom',x))
 el(box,'small','Drag to orbit · Pinch or scroll to zoom · Two fingers or right drag to pan. Bounce uses approximate coloured fill.')
 el(box,'small','Figures by Blender Studio & community · CC0')
 }else if(tab=='Lights'){
 el(panel,'small','Drag any numbered light. Each handle matches its source below. Flip moves it to the opposite side.','lightTip');section('Lighting presets')
 const applied=isStudioPreset()?studioPreset:lights.some(l=>manualSun(l)||manualDirect(l))?'':lightingPreset
 lightingPresetPicker(applied)
 if(extraLighting[applied]?.caption)el(box,'small',extraLighting[applied].caption)
 section('Light sources')
 const bank=el(box,'div')
 bank.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px'
 lights.forEach((l,i)=>{
  const pick=btn(bank,(i+1)+' · '+l.type+(l.on?'':' · Off'),()=>{selected=i;ui()},i===selected)
  pick.setAttribute('aria-pressed',String(i===selected))
  pick.style.paddingInline='3px'
 })
 btn(box,lights.length===maxLights?'12 lights added':'＋ Add light · '+lights.length+' / '+maxLights,addLight).disabled=lights.length>=maxLights
 let d=lights[selected];section('Source '+(selected+1));options(['Sun','Direct','Spot','Point'],d.type,t=>setLightType(d,t))
 const targets=lab?.targets()||[]
 const canAim=d.type==='Spot'||d.type==='Point'||(isClothStudio()&&d.clothSource?d.type==='Direct':manualDirect(d))
 if(targets.length&&canAim){
  el(box,'small','Light target')
  const picker=el(box,'select');picker.setAttribute('aria-label','Light target')
  el(picker,'option','Main model').value=''
  for(const o of targets)el(picker,'option',o.name).value=o.id
  picker.value=targets.some(o=>o.id===d.focus)?d.focus:''
  picker.onchange=()=>{
   const dir=sourceWorldDirection(selected)
   d.focus=picker.value
   if(isClothStudio()&&d.clothSource){
    d.viewSpace=clothStudio.follow&&!d.focus
    setLightDirection(d,dir)
   }
   adjustLight(d)
  }
 }
 color('Colour',d.color,x=>{d.color=x;adjustLight(d)})
 for(let [k,t,l,h] of [['power','Intensity',0,800],['az','Azimuth °',-180,180],['el','Elevation °',-90,90],['angle','Cone °',5,80]])if(k!='angle'||d.type=='Spot'){slider(t,d[k],l,h,x=>{d[k]=x;adjustLight(d)},isClothStudio()&&k==='power'?5:1);box.lastChild.querySelector('input').dataset.light=k}
 let p=row();btn(p,'Flip',()=>{
 const v=sourceWorldDirection(selected).reflect(cam.getWorldDirection(point()))
 if(isClothStudio())clothLightSides[selected]=-(clothLightSides[selected]??1)
 setLightDirection(d,v,isClothStudio());adjustLight(d);ui()
 });btn(p,d.on?'Turn off':'Turn on',()=>{d.on=!d.on;relight();ui()});if(lights.length>1)btn(p,'Remove',()=>{lights.splice(selected,1);selected=isStudioPreset()?Math.min(selected,lights.length-1):0;relight();ui()})
 if(isStudioPreset()){
  const shadows=btn(box,'Cast shadows',()=>{clothStudio.shadows=!clothStudio.shadows;relight();ui()},clothStudio.shadows)
  shadows.setAttribute('aria-pressed',String(clothStudio.shadows))
 }
 el(box,'small',(manualDirect(d)||isClothStudio()&&d.clothSource&&d.type==='Direct')?'Direct is a nearby studio key with a wide beam and distance falloff. Choose Spot for an adjustable cone.':manualSun(d)?'Sun casts parallel rays from far away, so brightness doesn’t drop with distance.':d.type==='Direct'?'This preset uses its original directional key. Choose Direct for a nearby studio key.':'The first enabled Sun, Direct or Spot casts shadows.')
 lightingLibrary()
 }else{
 poseUI()
 }
}
const part=()=>subject==='Hand'||subject==='Foot',hand=()=>subject==='Hand'
let ready='',digits,joint='Chest',handles=true,undo=[],saved=[],modeTool='Move'
const V=T.Vector3,point=(...a)=>new V(...a),val=k=>angles[k]||0,turn=(v,p,axis,t)=>v.sub(p).applyAxisAngle(axis,t*rad).add(p),X=point(1,0,0),Y=point(0,1,0),Z=point(0,0,1)
const chest=point(0,.58,0),neck=point(0,.85,0)
let corrections={}
function decodeArm(bytes,start,length,count){
 const n=new Uint32Array(bytes,start,1)[0]
 if(4+88*n!==length)throw Error('Invalid shoulder corrections')
 const index=new Uint32Array(bytes,start+4,n),delta=new Float32Array(bytes,start+4+4*n,21*n)
 const offsets=new Uint32Array(count)
 for(let i=0;i<n;i++){if(index[i]>=count)throw Error('Invalid shoulder point');offsets[index[i]]=i+1}
 return {offsets,delta,n:n*3}
}
function correct(v,idx,side,x,y,d=corrections[subject]){
 const k=d.offsets[idx]-1,l=val(side+' lift')
 if(k<0||l<=0)return
 let i=l>=145?6:Math.floor(l/25),t=clamp((l-(i==6?145:i*25))/(i==6?19:i==5?20:25)),a=k*3+i*d.n,b=a-d.n
 let f=1-.65*clamp(Math.abs(val(side+' reach'))/90)
 v.x+=f*(t*d.delta[a]+(i?(1-t)*d.delta[b]:0))
 let dy=f*(t*d.delta[a+1]+(i?(1-t)*d.delta[b+1]:0))
 // Keep the baked deltoid volume and beneath-arm support. Limit only the
 // extra positive lift at the small acromion cap in low/middle arm raises.
 if(dy>0&&!angles.matched){
  const strength=smooth((l-11)/21)*(1-smooth((l-77)/27))
  if(strength&&y>.782&&y<.853){
   const cap=smooth((y-.782)/.024)*(1-smooth((y-.833)/.020)),
    flank=1-smooth((Math.abs(Math.abs(x)-(subject==='Male'?.124:.113))-.024)/.028);
   dy*=1-.94*strength*cap*flank
  }
 }
 v.y+=dy
 v.z+=f*(t*d.delta[a+2]+(i?(1-t)*d.delta[b+2]:0))
}

// Effective joint angles are derived from the request, never accumulated
// into the saved pose. Couple adjacent axes only near their common limit.
function jointFrame(b,s){
 const k=s+' ',get=name=>val(k+name)
 const bend=clamp(get('bend'),0,135),cross=clamp(get('cross'),0,122)
 const elbow=Math.max(1,Math.hypot(bend,cross)/140)
 b.bend=bend/elbow;b.cross=cross/elbow
 const wrist=clamp(get('wrist'),-65,65),side=clamp(get('side'),-48,48)
 const limit=Math.max(1,Math.hypot(wrist/70,side/52))
 b.flex=wrist/limit;b.side=side/limit
 b.roll=clamp(get('roll'),-75,75)
 const palm=clamp(get('palm'),-135,135)
 b.palm=Math.abs(palm)<=85?palm:Math.sign(palm)*(85+25*Math.tanh((Math.abs(palm)-85)/25))
 b.hipFlex=clamp(get('hip'),-40,120)
 b.kneeFlex=clamp(get('knee'),0,135)
 const outward=clamp(get('open'),-28,82),yaw=clamp(get('turnout'),-47,85)
 const socket=Math.max(1,Math.hypot(Math.max(0,b.hipFlex)/155,outward/98,yaw/105))
 b.abduct=outward/socket;b.turnout=yaw/socket
 // Separate inward-moving thighs only where their paths overlap in depth.
 // Open the hip rather than directly displacing the knee or ankle.
 if(b.abduct<0){
  const other=s==='L'?'R ':'L ',otherHip=clamp(val(other+'hip'),-40,120)
  const overlap=1-smooth((Math.abs(b.hipFlex-otherHip)-4)/19)
  const upright=smooth((Math.cos(rad*b.hipFlex)-.22)/.62)
  const opposite=clamp(val(other+'open'),-28,82)
  const span=2*Math.abs(b.knee.x)
  const closing=b.abduct+opposite
  const clearance=(span-.071)/(.233*rad)
  const share=-b.abduct/Math.max(.001,-b.abduct-Math.min(0,opposite))
  b.abduct+=overlap*upright*share*Math.max(0,-closing-clearance)
 }
 b.raise=smooth((get('lift')-32)/108)
 b.protract=Math.sin(rad*clamp(get('reach'),-55,90))
 b.glide=.012*b.protract-.004*b.raise
 b.retract=.005*Math.abs(b.protract)
 b.upper=b.shoulder.clone().sub(b.elbow).normalize()
 b.axis=b.elbow.clone().sub(b.wrist).normalize()
 b.foreLength=b.elbow.distanceTo(b.wrist)
 b.femur=b.hip.clone().sub(b.knee).normalize()
 b.squeeze=smooth((Math.hypot(b.bend,b.cross)-15)/105)
 b.foldKnee=smooth((b.kneeFlex-30)/100)
 b.spiral=smooth(Math.abs(b.roll)/75)
 b.pronation=smooth(Math.abs(b.palm)/110)
 return b
}

// Sample both arm segments against the chest, waist and pelvis in the
// shoulder's frame. Swing the whole limb, preserving both bone lengths.
function armContact(b,s){
 b.checked=true
 if(val(s+' lift')>=0&&!b.cross&&!b.bend&&!val(s+' shrug')&&!val('Twist')&&!val('Bow')&&!val('Lean'))return
 const posed=(p,lower)=>clavicle(arm(p.clone(),b,s,1,lower),b,s,1)
 const root=posed(b.shoulder,0),el=posed(b.elbow,0),end=posed(b.wrist,1)
 const male=subject==='Male'
 const local=(y,z)=>{
  const p=torso(point(0,y,z),smooth((y-.51)/.225))
  for(const [joint,axis,name,scale] of [[lumbar,X,'Bow',1],[lumbar,Z,'Lean',1],[lumbar,Y,'Twist',.4],[rib,X,'Arch',1],[rib,Z,'Curve',1],[rib,Y,'Twist',.6]]){
   if(val(name))turn(p,joint,axis,-scale*val(name))
  }
  return p
 }
 const bodies=[[local(.714,.012),male?.116:.108,.101,.094],
  [local(.61,.008),male?.102:.088,.091,.076],[local(.511,.003),.114,.086,.085]]
 // Include the head for folded, raised arms. The skull shares the upper
 // torso transform, so its centre is already in this local frame.
 if(b.bend||b.cross)bodies.push([head(point(0,.923,.025)),.075,.089,.081])
 const q=new T.Quaternion(),v=point(),force=point(),normal=point(),axis=point(),step=new T.Quaternion()
 let total=0
 for(let pass=0;pass<5;pass++){
  force.set(0,0,0)
  for(let i=2;i<=10;i++){
   if(i<=5)v.lerpVectors(root,el,i/5)
   else v.lerpVectors(el,end,(i-5)/5)
   for(const [c,rx,ry,rz] of bodies){
    const x=(v.x-c.x)/rx,y=(v.y-c.y)/ry,z=(v.z-c.z)/rz
    const d=x*x+y*y+z*z
    if(d>=1)continue
    normal.set(x/rx,y/ry,z/rz)
    if(normal.lengthSq()<1e-8)normal.set(b.a,0,0)
    normal.normalize()
    axis.subVectors(v,root).cross(normal)
    force.addScaledVector(axis,(1-Math.sqrt(d))/Math.max(.005,v.distanceToSquared(root)))
   }
  }
  const amount=Math.min(.09,.36-total,force.length()*.075)
  if(amount<1e-6)break
  step.setFromAxisAngle(force.normalize(),amount)
  for(const p of [el,end])p.sub(root).applyQuaternion(step).add(root)
  q.premultiply(step);total+=amount
 }
 if(total>0){b.contact=q;b.anchor=root;b.partial=new T.Quaternion()}
}

// Local pose-space shapes. The middle keys model the muscle belly, the
// flanking keys taper to zero at the tendons. Work before joint rotation.
function barrel(v,origin,axis,d,gain){
 if(!gain)return
 v.x+=(v.x-origin.x-axis.x*d)*gain
 v.y+=(v.y-origin.y-axis.y*d)*gain
 v.z+=(v.z-origin.z-axis.z*d)*gain
}
function armShape(v,b,w,axial){
 const d=(v.x-b.elbow.x)*b.upper.x+(v.y-b.elbow.y)*b.upper.y+(v.z-b.elbow.z)*b.upper.z
 const belly=smooth(1-Math.abs(d-.067)/.067)
 const tip=smooth(1-Math.abs(d)/.031)
 const fore=smooth(1-Math.abs(axial+.05)/.056)
 const flex=b.squeeze
 barrel(v,b.elbow,b.upper,d,w*(belly*(.064*flex+.024*b.spiral+.027*flex*b.spiral)+tip*.036*flex))
 barrel(v,b.elbow,b.axis,axial,w*fore*(.034*b.pronation+.028*flex))
 v.z+=w*belly*flex*.0027
}
function legShape(v,b,h){
 const d=(v.x-b.knee.x)*b.femur.x+(v.y-b.knee.y)*b.femur.y+(v.z-b.knee.z)*b.femur.z
 const belly=smooth(1-Math.abs(d-.088)/.081)
 const fold=b.foldKnee,flex=smooth((b.hipFlex-35)/85)
 barrel(v,b.knee,b.femur,d,h*(belly*(.025*fold+.032*flex*fold)+.03*fold*smooth(1-Math.abs(d)/.04)))
 v.z+=h*belly*fold*.002
}
function trunkShape(v,b,x,y,z,w){
 if(y<.523||y>.84||w>=1)return
 const side=b.a,back=smooth((-z+.009)/.04)
 if(y>.675&&(b.raise||b.protract)){
  const blade=back*(1-w)*smooth(1-Math.abs(Math.abs(x)-.06)/.054)*smooth(1-Math.abs(y-.752)/.078)
  v.x+=blade*side*(.011*b.protract-.005*b.raise)
  v.y+=blade*(.013*b.raise+.005*b.protract)
  v.z-=blade*(.004*b.raise+.002*b.protract)
 }
 if(y>.725)return
 const waist=smooth(1-Math.abs(y-.619)/.096)*(1-w)
 const twist=Math.abs(val('Twist'))/55
 const compression=clamp((-x*val('Lean')+z*val('Bow'))*.14,-.46,.46)
 // Approximate volume conservation by cancelling longitudinal shortening
 // with transverse expansion, bounded so the compressed side cannot balloon.
 const factor=waist*(clamp(1/Math.sqrt(1-compression)-1,-.052,.075)+.018*twist*twist)
 v.x+=x*factor;v.z+=z*factor
}

function bind(s){
 let m=subject==='Male',a=s=='L'?1:-1
 return jointFrame({a,clavicle:point(a*.018,.783,.006),shoulder:point(a*(m?.115:.103),.786,-.006),elbow:point(a*(m?.177:.153),.635,m?.004:-.015),wrist:point(a*(m?.227:.211),.51,m?.04:.02),hip:point(a*.057,.502,.002),knee:point(a*(m?.081:.067),.269,-.008),ankle:point(a*.087,.048,-.012)},s)
}
// Rest-space pivots, child to parent. Mesh and joint frames use the same transforms.
const pelvis=point(0,.502,.002),lumbar=point(0,.565,0),rib=point(0,.687,0),cervical=point(0,.825,0)
function pelvic(v){
 if(val('Pelvic tilt'))turn(v,pelvis,Z,val('Pelvic tilt'))
 if(val('Pelvic pitch'))turn(v,pelvis,X,val('Pelvic pitch'))
 return v
}
function torso(v,t=1){
 const u=smooth((t-.5)*2),l=smooth(t*1.55)
 if(t){
  if(val('Twist'))turn(v,rib,Y,.6*(.55*u+.45*t)*val('Twist'))
  if(val('Curve'))turn(v,rib,Z,u*val('Curve'))
  if(val('Arch'))turn(v,rib,X,u*val('Arch'))
 }
 if(val('Twist'))turn(v,lumbar,Y,.4*(.55*l+.45*t)*val('Twist'))
 if(val('Lean'))turn(v,lumbar,Z,l*val('Lean'))
 if(val('Bow'))turn(v,lumbar,X,l*val('Bow'))
 return v
}
function clavicle(v,B,s,w){
 const t=val(s+' shrug')
 if(t&&w)turn(v,B.clavicle,Z,B.a*w*t)
 v.x-=B.a*w*B.retract;v.z+=B.glide*w
 if(B.contact&&w)v.sub(B.anchor).applyQuaternion(w>=1?B.contact:B.partial.identity().slerp(B.contact,w)).add(B.anchor)
 return v
}
function arm(v,B,s,w=1,el=1,wr=0,tw=0){
 if(!B.checked)armContact(B,s)
 let k=s+' ',a=B.a
 if(wr&&B.flex)turn(v,B.wrist,X,-wr*B.flex)
 if(wr&&B.side)turn(v,B.wrist,Z,a*wr*B.side)
 if(tw&&B.palm){
  turn(v,B.wrist,B.axis,a*tw*B.palm)
 }
 if(el&&B.cross)turn(v,B.elbow,Z,-a*el*B.cross)
 if(el&&B.bend)turn(v,B.elbow,X,-el*B.bend)
 if(B.roll){
  const along=(B.shoulder.x-v.x)*B.upper.x+(B.shoulder.y-v.y)*B.upper.y+(B.shoulder.z-v.z)*B.upper.z
  turn(v,B.shoulder,B.upper,a*w*B.roll*Math.max(el,smooth((along+.012)/.16)))
 }
 if(val(k+'reach'))turn(v,B.shoulder,X,-w*val(k+'reach'))
 if(val(k+'lift'))turn(v,B.shoulder,Z,a*w*val(k+'lift'))
 v.y+=w*.027*clamp(val(k+'lift')/110)
 return v
}
const legData={}
function decodeLegs(bytes,start,length,n){
 const end=start+length,view=new DataView(bytes),weight=new Float32Array(bytes,start,n)
 let pos=start+n*4
 function region(samples){
  const count=view.getUint32(pos,true);pos+=4
  if(pos+(4+6*samples)*count>end)throw Error('Incomplete leg corrections')
  const offsets=new Int32Array(n).fill(-1)
  for(let i=0;i<count;i++){
   const id=view.getUint32(pos+4*i,true);if(id>=n)throw Error('Invalid leg point');offsets[id]=3*i
  }
  pos+=4*count
  const delta=new Int16Array(bytes,pos,count*3*samples);pos+=delta.byteLength
  return {offsets,delta,size:3*count}
 }
 const hip=region(4),knee=region(3)
 if(pos!==end)throw Error('Invalid leg corrections')
 return {weight,hip,knee}
}
function adjustLeg(v,region,i,deg,knee){
 let o=region.offsets[i];if(o<0||!deg)return
 let {size,delta}=region,start,stop,t
 if(deg<0){start=-1;stop=0;t=-deg/40}
 else{
 let level=deg<=45?0:deg<=90?1:2
 start=level?level-(knee?1:0):-1;stop=level+(knee?0:1)
 t=(deg-level*45)/(!knee&&level==2?20:45)
 }
 let a=start*size+o,b=stop*size+o,f=clamp(t)/500000,g=start<0?0:(1-clamp(t))/500000
 v.x+=delta[b]*f+(g?delta[a]*g:0);v.y+=delta[b+1]*f+(g?delta[a+1]*g:0);v.z+=delta[b+2]*f+(g?delta[a+2]*g:0)
}

function leg(v,B,s,w=1,k=1,f=0,index=-1,offsets=legData[subject]){
 if(f&&val(s+' toe turn'))turn(v,B.ankle,Y,B.a*f*val(s+' toe turn'))
 if(f&&val(s+' ankle'))turn(v,B.ankle,X,f*val(s+' ankle'))
 if(k&&B.kneeFlex)turn(v,B.knee,X,k*B.kneeFlex)
 if(index>=0&&B.kneeFlex)adjustLeg(v,offsets.knee,index,B.kneeFlex,true)
 if(B.turnout){
  turn(v,B.hip,B.femur,B.a*w*B.turnout)
 }
 if(B.hipFlex)turn(v,B.hip,X,-w*B.hipFlex)
 if(index>=0&&B.hipFlex)adjustLeg(v,offsets.hip,index,B.hipFlex,false)
 if(B.abduct)turn(v,B.hip,Z,B.a*w*B.abduct)
 return v
}
function head(v,t=1){
 if(val('Forward'))v.z+=t*val('Forward')*.001
 if(val('Neck'))turn(v,cervical,X,t*val('Neck'));turn(v,neck,Y,t*val('Turn'));turn(v,neck,X,t*val('Nod'));return turn(v,neck,Z,t*val('Tilt'))}
// Share rotation down the central neck instead of packing the whole turn into
// a short waist-like crease. Keep the same head transform and a rigid skull.
// Move a manually posed skull through the upper-neck anchor, not around the
// lower skin pivot. Keep the exact solved skull orientation of the controls.
function manualHeadOffset(t=1){
 if(angles.matched||!['Forward','Neck','Turn','Nod','Tilt'].some(val))return null
 const c=point(0,.902,.024),m=turn(c.clone(),cervical,X,t*val('Neck'))
 m.z+=t*val('Forward')*.001
 return m.sub(head(c,t))
}
function neckTravel(headOffset){
 if(!headOffset)return null
 const amount=smooth((val('Nod')+.55*val('Neck')-28)/25)
  *smooth((Math.abs(val('Turn'))-33)/34)*smooth((Math.abs(val('Tilt'))-17)/22)
 if(!amount)return null
 // Under an unusually strong compound turn, follow the upper hinge along
 // the intervening cervical positions instead of dragging the collar with
 // a straight interpolation towards the final displaced head.
 const samples=[]
 for(let i=0;i<=32;i++){
  const t=i/32
  samples.push(manualHeadOffset(t).lerp(headOffset.clone().multiplyScalar(t),1-amount))
 }
 return samples
}
function neckSurfaceWeight(x,y,armWeight){
 if(y>=.881)return 1
 const u=clamp((y-.792)/.089),old=smooth((y-.821)/.06)
 // A near-linear interior with eased ends limits the strain between rings.
 const weight=(u<.11?u*u/.22:u>.89?.89-(1-u)*(1-u)/.22:u-.055)/.89
 const collar=(1-smooth((Math.abs(x)-.048)/.057))*(1-armWeight)
 return old+(weight-old)*collar
}
const names=()=>hand()?['Thumb','Index','Middle','Ring','Pinky']:['Big toe','Second','Third','Fourth','Little']
function digit(v,i,w){
 const p=pivs[i],q=tips[i],n=dn[i],t=clamp((v.y-p.y)/(q.y-p.y)),f=hand()?1:-1
 if(val(n+' tip'))turn(v,mids[i],X,w*f*val(n+' tip')*smooth((t-.35)/.26))
 turn(v,p,Z,w*val(n+' spread'));return turn(v,p,X,w*f*val(n+' curl'))
}
let pivs,tips,mids,dn
function bodyOffset(){return point(val('body x'),val('body y'),val('body z')).multiplyScalar(.01)}
let full,lite,subset,queued=0,settle
function queuePose(){
 detailView.cancel()
 if(queued)return;queued=requestAnimationFrame(()=>{queued=0;pose(!!drag||!!settle)})
}
function slidePose(){clearTimeout(settle);settle=setTimeout(()=>{settle=null;pose()},130);queuePose()}
const trunkKeys=['Waist side','Waist depth','Hip lead','Hip side','Rib side','Rib depth','Rib lift','Rib shift']
let waistTool='Depth'
function shiftTrunk(v,y,armWeight=0,settings=angles){
 if(armWeight>=1||y>.849)return v
 let front=1-armWeight,waist=smooth((y-.46)/.14)*(1-smooth((y-.60)/.116))*front,
 lower=(1-smooth((y-.487)/.18))*front,
 upper=smooth((y-.6)/.108)*(1-smooth((y-.71)/.135))*front
 v.x+=.001*((settings['Waist side']||0)*waist+(settings['Hip side']||0)*lower+(settings['Rib side']||0)*upper)
 v.z+=.001*((settings['Waist depth']||0)*waist+(settings['Hip lead']||0)*lower+(settings['Rib depth']||0)*upper)
 v.z+=.001*(settings["Rib lift"]||0)*upper*clamp((y-.70)/.026,-1,1)*smooth((v.z+.06)/.1)
 // A direct waist shift asks the pelvis to follow softly, not the feet.
 // Rest-space height keeps the falloff above the knee in every pose.
 if((settings['Waist side']||settings['Waist depth'])&&y>.315&&y<.596){
  const dx=.2*(settings['Waist side']||0),dz=.2*(settings['Waist depth']||0)
  const follow=smooth((y-.315)/.18)*(1-smooth((y-.518)/.078))*front
  const limit=Math.min(1,10/Math.hypot(dx,dz))*.001*follow
  v.x+=dx*limit;v.z+=dz*limit
 }
 const middle=upper*Math.exp(-(((y-.677)/.035)**2))
 v.x+=.001*(settings['Rib shift']||0)*middle
 v.y+=.001*(settings['Rib lift']||0)*upper*smooth((v.z+.045)/.11)
 return v
}
function trunkControls(){
 section(joint=='Waist'?'Waist & hips':'Ribcage')
 if(angles.contourFit)el(box,'small','Fitted to the visible outline. Use Overlay to fine-tune the pose.')
 if(joint=='Waist'){
  options(['Depth','Side bend'],waistTool,t=>waistTool=t)
  el(box,'small',waistTool=='Depth'?'Drag the waist up to push it forward, down to pull it back. Drag sideways to shift it.':'Drag sideways to lean and vertically to bend the torso.')
 }
 for(let [key,min,max] of controls(joint).filter(([k])=>trunkKeys.includes(k))){
  slider(key,val(key),min,max,x=>{angles[key]=x;slidePose()})
  let input=box.lastChild.querySelector('input');input.dataset.angle=key;input.onpointerdown=remember
 }
 btn(box,'Reset shape',()=>{remember();for(let k of trunkKeys)delete angles[k];refresh()})
}
function alignTrunk(p){
 if(!angles.partial||!p.contour||!human())return
 const {Yaw,Camera,D,scale,dx,dy}=angles,projection=model.geometry.attributes.position.array
 const pts=[],tmp=point(),h=p.contour.length,aspect=p.aspect,vertical=Math.min(1,1/aspect)
 // Fit the visible waist and rib edges, leaving the head and limb solution fixed.
 for(let i=0;i<base.length;i+=15){
  const y=base[i+1],w=base[i+3]
  if(y<.445||y>.793||w>.23)continue
  let v=tmp.fromArray(projection,i*3/5)
  turn(v,pelvis,X,-val('Pelvic pitch'));turn(v,pelvis,Z,-val('Pelvic tilt'))
  pts.push([v.clone(),y,w])
 }
 const sample=(v,y,w,a)=>{
  tmp.copy(v);shiftTrunk(tmp,y,w,a);pelvic(tmp);tmp.y-=.5
  tmp.applyAxisAngle(Y,-Yaw*rad).applyAxisAngle(X,Camera*rad)
  const f=scale*D/(D-tmp.z)
  return [tmp.x*f+dx,-tmp.y*f+dy]
 }
 const right=p.image[12],left=p.image[11],top=(left.y+right.y)/2,bottom=Math.min(vertical*.48,(p.image[23].y+p.image[24].y)/2)
 if(bottom-top<.12)return
 const rows=[]
 for(let i=0;i<24;i++){
  let y=top+(bottom-top)*(.23+i*.029)
  let edge=p.contour[Math.round((y/vertical+.5)*h)]
  if(!edge)continue
  let lo=Infinity,hi=-Infinity,l,r
  for(let t of pts){
   let [x,z]=sample(...t,{})
   if(Math.abs(z-y)>.009)continue
   if(x<lo){lo=x;l=t}
   if(x>hi){hi=x;r=t}
  }
  if(!l||hi-lo<.08)continue
  for(let j of [0,1]){
   const t=j?r:l,start=j?hi:lo,target=edge[j]
   if(Math.abs(start-target)>.115||Math.abs(target)>.485*Math.min(1,aspect))continue
   let covered=false
   for(let side of [0,1])for(let a of [11,13]){
    let u=p.image[a+side],v=p.image[a+2+side]
    if(Math.min(u.visibility,v.visibility)<.28)continue
    let b=v.x-u.x,c=v.y-u.y,f=clamp(((target-u.x)*b+(y-u.y)*c)/(b*b+c*c+.00001))
    if(Math.hypot(target-u.x-b*f,y-u.y-c*f)<.064)covered=true
   }
   if(covered)continue
   let slope=(edgeAt(y+.018,j)-edgeAt(y-.018,j))/.036
   function edgeAt(y,j){return p.contour[Math.round((y/vertical+.5)*h)]?.[j]??target}
   if(Math.abs(slope)>1.3)continue
   let [x0,y0]=sample(...t,{})
   let coeff=trunkKeys.map(k=>{let [x1,y1]=sample(...t,{[k]:10});return ((x1-x0)-slope*(y1-y0))/10})
   rows.push({coeff,err:target-start,y:t[1]})
  }
 }
 if(rows.length<6)return
 let b=trunkKeys.map(()=>0),limits=[21,36,49,32,18,25,19,16]
 function cost(){
  let sum=0
  for(let r of rows){
   let d=r.err
   for(let i=0;i<b.length;i++)d-=b[i]*r.coeff[i]
   sum+=Math.hypot(d,.016)-.016
  }
  for(let i=0;i<b.length;i++)sum+=.009*(b[i]/limits[i])**2
  return sum
 }
 const old=cost()
 for(let step of [20,12,8,5,3,2,1,1])for(let i of [2,1,5,6,0,3,4,7]){
  let best=cost(),prev=b[i],pick=prev
  for(let d of [-1,1]){
   b[i]=clamp(prev+step*d,-limits[i],limits[i]);let next=cost()
   if(next<best){best=next;pick=b[i]}
  }
  b[i]=pick
 }
 if(cost()<.88*old){
  trunkKeys.forEach((k,i)=>angles[k]=b[i])
  angles.contourFit=true;variants[0]={...angles};pose()
 }
}

// Keep each proximal thigh section following a coherent pivot. Instead of
// sliding the inner skin upward in world space, spread the hip rotation
// through the medial attachment and leave the pelvis and distal limb alone.
function thighWeight(x,y,z,w,b){
 if(!b.thighStrain||y<=.365||y>=.511)return w
 const near=Math.abs(x),axis=b.thighAxis
 const along=(x-b.hip.x)*axis.x+(y-b.hip.y)*axis.y+(z-b.hip.z)*axis.z
 const ring=smooth((along-.012)/.038)*(1-smooth((along-.092)/.039))
 const bond=smooth((near-.004)/.034)*smooth((w-.15)/.30)*(1-smooth((w-.88)/.12))
 const target=.43+.57*smooth((along+.005)/.087)
 return w+.72*b.thighStrain*ring*bond*clamp(target-w,-.08,.34)
}
// Guard the stretched inner contour in the thigh's own cross-section,
// not in world Y. Work only on the radius that has bulged beyond its rest
// envelope so the narrow side of the leg is not compressed to remove a lump.
function shapeThighSection(v,x,y,z,w,b){
 if(!b.thighStrain||y<=.358||y>=.518||w<.13)return
 const near=Math.abs(x)
 if(near>=.111)return
 const part=smooth((y-.358)/.067)*(1-smooth((y-.458)/.060))*smooth((near-.001)/.024)*(1-smooth((near-.047)/.064))*smooth((w-.13)/.30)
 if(!part)return
 const axis=b.thighAxis,posed=b.posedThighAxis
 let px=x-b.hip.x,py=y-b.hip.y,pz=z-b.hip.z
 const along=px*axis.x+py*axis.y+pz*axis.z
 const rest=Math.hypot(px-along*axis.x,py-along*axis.y,pz-along*axis.z)
 px=v.x-b.hip.x;py=v.y-b.hip.y;pz=v.z-b.hip.z
 const at=px*posed.x+py*posed.y+pz*posed.z
 const dx=px-at*posed.x,dy=py-at*posed.y,dz=pz-at*posed.z
 const radius=Math.hypot(dx,dy,dz),excess=radius-(rest*1.09+.006)
 if(excess<=0)return
 const delta=Math.min(.037,excess*.82)*part*b.thighStrain*smooth(excess/.009)/radius
 v.x-=dx*delta;v.y-=dy*delta;v.z-=dz*delta
}
// Relax the strained shoulder patch while locking the chest and distal arm.
const patches=new WeakMap()
function easeShoulders(g,p,rowsSource=base){
 const coarse=(!!stockIds&&rowsSource===base)||g===lite
 const power=['R','L'].map(s=>smooth((Math.max(val(s+' lift'),Math.abs(val(s+' reach')),Math.abs(val(s+' roll')))-22)/65))
 const bend=smooth((Math.hypot(val('Nod')+.7*val('Neck'),.65*val('Turn'),val('Tilt'),val('Forward')*.6)-12)/34)
 if(!power[0]&&!power[1]&&!bend)return
 power.push(bend)
 if(!patches.has(g)){
  const rows=new Map(),idx=g.index.array
  for(let i=0;i<p.length/3;i++){
   let k=(g===lite?subset[i]:i)*5,x=rowsSource[k],y=rowsSource[k+1],w=rowsSource[k+3]
   const t=smooth((y-.669)/.082)*smooth((.83-y)/.04)*smooth((Math.abs(x)-.058)/.046)*smooth((w+.035)/.26)
   const n=smooth((y-.782)/.042)*smooth((.889-y)/.033)*(1-smooth((Math.abs(x)-.029)/.036))*(1-w)
   if(n>t)rows.set(i,[3*i,2,n,[]])
   else if(t>0)rows.set(i,[3*i,x>0?1:0,t,[]])
  }
  for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++)rows.get(idx[i+j])?.[3].push(idx[i+(j+1)%3]*3,idx[i+(j+2)%3]*3)
  // Short edges in the simplified neck mesh should not be pulled
  // apart by a distant neighbour on the other side of a triangle.
  const restIndex=i=>(g===lite?subset[i/3]:i/3)*5
  for(const row of rows.values())if(row[1]===2){
   const a=restIndex(row[0])
   row[4]=row[3].map(i=>{
    const b=restIndex(i)
    return 1/Math.max(1e-8,(rowsSource[a]-rowsSource[b])**2+(rowsSource[a+1]-rowsSource[b+1])**2+(rowsSource[a+2]-rowsSource[b+2])**2)
   })
   const sum=row[4].reduce((x,y)=>x+y,0)
   row[4]=row[4].map(x=>x/sum)
  }
  patches.set(g,[[...rows.values()],new Float32Array(rows.size*3)])
 }
 let [rows,tmp]=patches.get(g)
 for(let pass=0;pass<(coarse?3:10);pass++){
  let j=0
  for(let [i,side,t,adj,weights] of rows)for(let c=0;c<3;c++){
   if(side===2){
    let delta=0
    for(let k=0;k<adj.length;k++)delta+=weights[k]*(p[adj[k]+c]-p[i+c])
    tmp[j++]=p[i+c]+(coarse?.2:.4)*t*bend*delta
    continue
   }
   if(!adj.length){tmp[j++]=p[i+c];continue}
   let sum=0;for(let n of adj)sum+=p[n+c]
   tmp[j++]=p[i+c]+.58*t*power[side]*(sum/(adj.length||1)-p[i+c])
  }
  j=0;for(let row of rows){let i=row[0];p[i]=tmp[j++];p[i+1]=tmp[j++];p[i+2]=tmp[j++]}
 }
}
// Sample the same rig for display, silhouette rendering and sparse derivatives.
function writePoseVertices(p,indices,detail=null,source=null){
 const rows=source?.rows??base,armOffsets=source?.arm??corrections[subject],legs=source?.legs??legData[subject]
 let v=point(),A=bind('L'),B=bind('R')
 if(part()){
 dn=names();pivs=digits.piv.map(a=>point(...a));tips=digits.tip.map(a=>point(...a));mids=pivs.map((p,i)=>p.clone().lerp(tips[i],.52))
 }
 if(human())for(const [b,s] of [[A,'L'],[B,'R']]){
  const elevation=val(s+' lift')
  b.fold=smooth((Math.hypot(elevation,.82*val(s+' reach'))-27)/105)
  b.elevation=smooth((elevation-52)/52)*(1-smooth((Math.abs(val(s+' reach'))-15)/65))
  if(b.elevation){
   const angle=elevation*rad+Math.atan2(Math.abs(b.elbow.x-b.shoulder.x),b.shoulder.y-b.elbow.y)
   b.cosLift=Math.cos(angle);b.sinLift=Math.sin(angle)
   b.capY=b.shoulder.y+.027*clamp(elevation/110)
   b.straight=1-smooth(Math.hypot(val(s+' bend'),val(s+' cross'))/65)
   b.armLength=b.shoulder.distanceTo(b.elbow)
  }
  const flex=val(s+' hip'),open=val(s+' open'),twist=val(s+' turnout')
  b.thighStrain=smooth((Math.hypot(.61*flex,Math.max(0,open),.51*twist)-27)/40)
  if(b.thighStrain){
   b.thighAxis=b.knee.clone().sub(b.hip).normalize()
   b.posedThighAxis=leg(b.knee.clone(),b,s,1,0).sub(b.hip).normalize()
  }
 }
 let isDetail=part(),headMoving=['Forward','Neck','Turn','Nod','Tilt'].some(val),headOffset=isDetail?null:manualHeadOffset();
 const extension=headOffset?smooth((-val('Nod')-.36*val('Neck')-8)/34)
  *(1-smooth((Math.hypot(.75*val('Turn'),val('Tilt'))-16)/31)):0,travel=neckTravel(headOffset)
for(let j=0;j<p.length;){let k=(indices?indices[j/3]:j/3)*(isDetail?8:5)
 v.fromArray(rows,k);let {x,y,z}=v
 if(isDetail){
 for(let i=0;i<5;i++){let w=rows[k+3+i]*smooth((y-pivs[i].y+.028)/.05);if(w>.0001)digit(v,i,w)}
 }else{
 let s=x>0?'L':'R',b=x>0?A:B,w=rows[k+3]
 if(detail)sculptSurface(v,x,y,z,w,x>0?detail.positive:detail.negative)
 if(w>0){
 // Use distances along each limb rather than world height for articulated joints.
 const axial=(x-b.elbow.x)*b.axis.x+(y-b.elbow.y)*b.axis.y+(z-b.elbow.z)*b.axis.z
 const wrist=(x-b.wrist.x)*b.axis.x+(y-b.wrist.y)*b.axis.y+(z-b.wrist.z)*b.axis.z
 if(b.squeeze||b.pronation||b.spiral)armShape(v,b,w,axial)
 const twistWeight=clamp(-axial/b.foreLength)
 arm(v,b,s,w,w*smooth((.035-axial)/.07),w*smooth((.022-wrist)/.044),w*(.65*twistWeight+.35*smooth(twistWeight)))
 }
 trunkShape(v,b,x,y,z,w)
 correct(v,k/5,s,x,y,armOffsets)
 // Keep the ribcage attached to the spine, blending into the deltoid near the armpit.
 if(w<.45&&y>.58&&y<.81){
 let side=smooth((Math.abs(x)-(subject=='Female'?.073:.08))/.035)
 let trunk=(1-smooth(w/.45))*(1-side)*(1-smooth((y-.735)/.068))*smooth((y-.58)/.056)
 if(trunk>0){v.x+=(x-v.x)*trunk;v.y+=(y-v.y)*trunk;v.z+=(z-v.z)*trunk}
 }
 // At high elevation the baked shoulder offsets overlap the rising deltoid.
 // Work in a frame parallel to the lifted upper arm, before shrug and torso.
 if(b.elevation&&y>.52&&y<.85&&w>0){
  const fade=b.elevation,ax=b.a*(v.x-b.shoulder.x),ay=v.y-b.capY
  const along=ax*b.sinLift-ay*b.cosLift
  const across=ax*b.cosLift+ay*b.sinLift
  const male=subject==='Male'
  // End the shoulder correction above the biceps belly. Its old tail
  // was still pushing the inner edge inward halfway down the arm.
  const patch=smooth((along+.028)/.065)*smooth(((male?.104:.089)-along)/(male?.05:.042))
  const inner=smooth((-across-(male?.014:.010))/(male?.034:.029))
  let offset=(male?.011:.0078)*patch*inner*smooth(w/.58)*fade
  // Smooth the two contours independently in elbow-relative coordinates.
  // Fade out for flexed arms so the elbow crease remains free to bend.
  if(w>.7&&b.straight){
   const d=along-b.armLength
   const bell=(center,span)=>smooth(1-Math.abs(d-center)/span)
   const outer=smooth((across-.001)/.015),inside=smooth((-across-.004)/.021)
   const upper=male?.0021*bell(-.033,.046):.0035*bell(-.038,.047)
   const lower=male?.0028*bell(-.017,.045):.0016*bell(-.066,.048)+.0015*bell(-.079,.036)*(1-smooth((val(s+" lift")-90)/32))
   const elbow=male?0:.0027*bell(.005,.045)
   offset+=fade*b.straight*smooth((w-.7)/.28)*(outer*upper+inside*(elbow-lower))
  }
  v.x+=b.a*b.cosLift*offset
  v.y+=b.sinLift*offset
  // Blend down the tiny crest between the clavicle and the arm.
  const crest=smooth((y-.776)/.036)*smooth((.849-y)/.022)*smooth(w/.34)*smooth((.66-w)/.26)
  v.y-=fade*crest*(male?.001:.0075)
 }
 // Anterior axillary fold. Lift the lateral chest into the pectoral
 // insertion, retaining the hollow below the fold and the sternum at rest.
 if(b.fold&&y>.655&&y<.812&&z>-.003&&w<.68){
  const female=subject==='Female',ax=Math.abs(x)*(female?1:.91)
  const outer=smooth((ax-.024)/.059)*(1-smooth((ax-.099)/.033))
  const front=smooth((z+.003)/.032)*(1-smooth((w-.24)/.44))
  const lift=b.fold*front*outer*smooth((y-.655)/.059)*(1-smooth((y-.756)/.056))
  const ridge=smooth(1-Math.abs(y-(.704+.69*(ax-.026)))/.037)
  v.y+=lift*(female?.017:.010)
  v.x+=b.a*lift*(female?.006:.004)
  v.z+=lift*((female?.010:.008)*ridge-.002)
 }
 if(w>0)clavicle(v,b,s,w)
 if(headMoving&&y>.792){
  const amount=neckSurfaceWeight(x,y,w)
  // Carry the neck centre along a smooth arc. Rotating the entire
  // column around the skull pivot compresses one side into a bulge.
  const blend=y<.881&&amount>0?(1-w)*(1-smooth((Math.abs(x)-.022)/.039))*smooth((y-.799)/.032)*smooth((.881-y)/.025):0
  const axis=blend?point(0,y,0):null
  head(v,amount)
  if(blend){
   const partial=head(axis.clone(),amount),end=head(axis.clone(),1)
   if(headOffset)end.add(headOffset)
   if(headOffset)partial.addScaledVector(headOffset,amount)
   v.addScaledVector(axis.lerp(end,amount).sub(partial),.55*blend)
  }
  if(travel&&amount<1){
   const t=32*amount,i=Math.floor(t),f=t-i
   v.addScaledVector(travel[i],1-f).addScaledVector(travel[i+1],f)
  }else if(headOffset)v.addScaledVector(headOffset,amount)
  if(extension&&y<.902){
   // Bending backward compresses the nape into a broad curve against the
   // upper back, rather than drawing it forward into an S-shaped notch.
   // Lock the shoulders, upper skull and unchanged matched poses.
   const lower=smooth((y-.793)/.045)*smooth((.902-y)/.045),
    central=(1-w)*(1-smooth((Math.abs(x)-.023)/.047)),
    back=1-smooth((z+.026)/.047),front=smooth((z-.021)/.034);
   v.z-=extension*central*lower*(.022*back+.008*front)
   v.y-=extension*central*lower*.004*front
  }
 }
 if(y<.599&&w<.99){
  const h=legs.weight[k/5],weight=thighWeight(x,y,z,h,b)
  if(b.foldKnee&&h>0&&y>.22)legShape(v,b,h)
  leg(v,b,s,weight,smooth((.317-y)/.1),smooth((.073-y)/.04),k/5,legs)
  shapeThighSection(v,x,y,z,h,b)
 }
 if(y>.51||w)torso(v,Math.max(w,smooth((y-.51)/.225)))
 shiftTrunk(v,y,w);pelvic(v)
 }
 v.toArray(p,j);j+=3
 }
 return p
}
const canRefineBody=()=>human()&&ready===subject&&model&&stockIds&&!detecting
const detailView=bodyDetail({
 onFailure:()=>offerDetail(true),
 eligible:()=>canRefineBody()&&!queued&&!settle&&!drag,
 snapshot:()=>({angles,shape:activeBuild()?bodyFrame():null}),
 create:(index,n)=>geometryForRows(n,index),
 show(g,{positions,normals}){
  const p=g.attributes.position
  p.array.set(positions);p.needsUpdate=true
  if(!g.attributes.normal)g.setAttribute('normal',new T.BufferAttribute(normals,3))
  else{g.attributes.normal.array.set(normals);g.attributes.normal.needsUpdate=true}
  g.computeBoundingBox();g.computeBoundingSphere()
  model.geometry=g;detailButton.hidden=true
  if(study?.atlasActive)updateLiveCheRaAfterPose()
  r.shadowMap.needsUpdate=true;dirty=true
 }
})
// Don't let a pending multi-megabyte body or face compete with Cloth.
const clothWorkspace=document.querySelector('#cloth-lab-workspace')
clothWorkspace.addEventListener('studio:open',()=>{
 if(!progressive||poseLocked())return
 if(studioRequest){studioRequest.abort();studioRequest=null;loadingStudio=false}
 if(meshUpgrade)meshRequest.abort()
 if(detailView.pending())detailView.clear()
})
clothWorkspace.addEventListener('close',()=>{
 if(!progressive||poseLocked())return
 upgradeCurrent()
 if(!saveData&&canRefineBody()&&!detailView.restRows())detailView.schedule(subject)
})
// One immutable pre-sculpt surface per geometry. Shape sliders do not change
// joint angles, so they can reuse the expensive articulated skin.
const poseCache=new WeakMap()
function pose(preview=false){
 if(ready!=subject||!model)return
 if(subject.startsWith('rig-')){
  dirty=true;r.shadowMap.needsUpdate=true;floor.position.y=-.004;return
 }
 dirty=true;model.position.copy(human()?bodyOffset():point());model.updateMatrixWorld();if(!human()&&!part()){floor.position.y=-.004;if(subject===planeSubject)orientHead();else if(subject==='Expression')moveExpression();return}
 if(handStudy&&hand()){
  tipPoints=handStudy.update(angles)
  floor.position.y=Math.min(-.004,full.boundingBox.min.y-.003)
  r.shadowMap.needsUpdate=true
  return
 }
 detailView.schedule(canRefineBody()&&(!saveData||poseLocked())&&(!behindCloth()||poseLocked())?subject:null)
 let reduced=!!(preview&&lite),g=model.geometry=reduced?lite:full,p=g.attributes.position.array
 // The simplified drag triangles are too coarse for the skin refinement.
 // Use the exact stock drag surface, then refine the full mesh on settle.
 const detail=!reduced&&human()&&!anatomyPaused()?anatomyPose(subject,angles):null
 if(human()&&!detecting){
  const key=JSON.stringify(angles),cached=poseCache.get(g)
  if(cached&&cached.rows===base&&cached.key===key)p.set(cached.vertices)
  else{
   writePoseVertices(p,reduced?subset:null,detail)
   const vertices=cached?.vertices??new Float32Array(p.length)
   vertices.set(p);poseCache.set(g,{rows:base,key,vertices})
  }
 }else writePoseVertices(p,reduced?subset:null,detail)
 if(human()){shapeSkin(p,base,reduced?subset:null);easeShoulders(g,p)}
 g.attributes.position.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();updateCloth()
 if(!preview){g.computeBoundingBox();floor.position.y=angles.matched&&human()?g.boundingBox.min.y-.002:-.004}
 updateLiveCheRaAfterPose()
 for(const done of studyPoseWaiters)done()
}
const builds={Female:standard(),Male:standard()}
let customizeBody=false
function activeBuild(){return ready===subject&&human()&&builds[subject].some(Boolean)}
function makeBodyField(){return bodyField(...bodyFrame())}
function bodyFrame(){
 const origin=pelvic(torso(point()))
 const axis=v=>pelvic(torso(v)).sub(origin).normalize()
 const rig=rawPositions(),shift=manualHeadOffset()
 if(shift)rig.Head=pelvic(torso(head(point(0,.932,.044)).add(shift))).add(bodyOffset())
 return [builds[subject],rig,bodyOffset(),axis(point(1,0,0)),axis(point(0,0,1)),
  pelvic(point(1,0,0)).sub(pelvic(point())).normalize()]
}
function shapeSkin(p,rows,indices,g){
 if(!activeBuild())return
 const deform=makeBodyField(),v=point()
 for(let j=0;j<p.length;j+=3){
  const k=5*(indices?indices[j/3]:j/3)
  deform(v.fromArray(p,j),rows[k],rows[k+1],rows[k+3]).toArray(p,j)
 }
 // Relax the deltoid after widening the raised arm, before skin binding.
 if(g)easeShoulders(g,p,rows)
}
const jointHeights={Pelvis:.502,Waist:.598,Chest:.719,Head:.932,shoulder:.786,elbow:.635,hand:.51,
 hip:.502,knee:.269,foot:.048,toe:.022,tip:.42,'Joints neck':.825}
function shapeJoints(ps){
 if(!activeBuild())return ps
 const deform=makeBodyField(),offset=bodyOffset()
 for(const [name,v] of Object.entries(ps)){
  const key=name.replace(/^[LR] /,''),y=jointHeights[key]
  if(y===undefined)continue
  deform(v.sub(offset),name.startsWith('R ')?-1:name.startsWith('L ')?1:0,y,['shoulder','elbow','hand','tip'].includes(key)?1:0).add(offset)
 }
 return ps
}
function positions(){return shapeJoints(rawPositions())}
function rememberBuild(){
 undo.push({build:builds[subject].slice(),pose:JSON.stringify(angles)})
 if(undo.length>40)undo.shift()
 syncResetActions()
}
function savedBodies(){
 try{
  const entries=JSON.parse(localStorage.getItem('luma.builds.'+subject)||'[]')
  if(Array.isArray(entries))return entries.filter(e=>typeof e?.name==='string'&&Array.isArray(e.values)&&
   [11,13,fields.length].includes(e.values.length)&&e.values.every(v=>Number.isInteger(v)&&Math.abs(v)<=100)).map(e=>({...e,values:Object.assign(standard(),e.values)}))
 }catch{}
 return []
}
function bodyPanel(){
 section('Body type')
 const picker=el(box,'select')
 picker.id='body-type';picker.setAttribute('aria-label','Body type')
 const saved=savedBodies(),list=presets[subject]
 const matches=values=>values.every((v,i)=>v===builds[subject][i])
 for(const name of Object.keys(list))el(picker,'option',name)
 if(saved.length){
  const group=el(picker,'optgroup');group.label='Saved on this device'
  saved.forEach((entry,i)=>{el(group,'option',entry.name).value='saved-'+i})
 }
 const custom=el(picker,'option','Custom');custom.disabled=true
 let remove
 const sync=()=>{
  const i=saved.findIndex(item=>matches(item.values))
  picker.value=i>=0?'saved-'+i:Object.keys(list).find(n=>matches(list[n]))||'Custom'
  if(remove)remove.hidden=i<0
 }
 sync()
 function choose(name){
  const values=list[name]??saved[Number(name.slice(6))]?.values
  if(!values||matches(values))return
  rememberBuild();builds[subject]=values.slice();refresh()
 }
 picker.onchange=()=>choose(picker.value)
 const buttons=row()
 const edit=btn(buttons,'Customize',()=>{customizeBody=!customizeBody;ui()},customizeBody)
 edit.setAttribute('aria-expanded',String(customizeBody))
 btn(buttons,'Reset body',()=>choose('Average'))
 const actions=row(),slot=el(box,'div','','lighting-save-slot')
 function persistBodies(next){
  try{localStorage.setItem('luma.builds.'+subject,JSON.stringify(next))}
  catch{el(slot,'small','Could not save. Check device storage.');return}
  ui()
 }
 const save=btn(actions,'Save body',()=>{
  slot.replaceChildren()
  const form=el(slot,'form','','lighting-save-form')
  const label=el(form,'label','Body name'),input=el(form,'input')
  input.id=label.htmlFor='body-save-name';input.type='text';input.maxLength=44
  input.placeholder='e.g. Character A';input.autocomplete='off'
  const status=el(form,'small','','lighting-save-feedback')
  status.setAttribute('aria-live','polite')
  const line=el(form,'div','','row')
  el(line,'button','Save','active').type='submit'
  function close(){slot.replaceChildren();save.focus()}
  btn(line,'Cancel',close).type='button'
  form.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){e.stopPropagation();e.preventDefault();close()}}
  form.onsubmit=e=>{
   e.preventDefault()
   const name=input.value.trim()
   if(!name){status.textContent='Enter a body name.';input.focus();return}
   if(saved.some(b=>b.name.toLowerCase()===name.toLowerCase())){
    status.textContent='That name is in use. Choose another.';return
   }
   persistBodies([{name,values:builds[subject].slice()},...saved])
  }
  input.focus()
 })
 remove=btn(actions,'Delete saved',()=>{
  const i=Number(picker.value.slice(6))
  if(picker.value.startsWith('saved-')&&saved[i]&&confirm('Delete saved body “'+saved[i].name+'”?'))
   persistBodies(saved.filter((_,j)=>j!==i))
 })
 sync()
 if(!customizeBody)return
 el(box,'small','Double-click a slider to reset just that value.')
 fields.forEach((name,i)=>{
  let started=false
  slider(name,builds[subject][i],-100,100,value=>{
   if(!started){rememberBuild();started=true}
   builds[subject][i]=value;sync();slidePose()
  })
  const input=box.lastElementChild.querySelector('input')
  input.setAttribute('aria-label',name)
  input.onchange=input.onblur=()=>{started=false}
  input.ondblclick=()=>{
   if(!builds[subject][i])return
   input.value=0;input.oninput();started=false
  }
 })
}
function rawPositions(){
 if(ready!=subject)return {}
 if(subject.startsWith("rig-"))return {}
 if(handStudy&&hand())return tipPoints??{}
 if(part())return Object.fromEntries(dn.map((n,i)=>[n,digit(tips[i].clone(),i,1)]))
 if(!human())return {}
 let obj={Pelvis:point(0,.515,0),Waist:torso(point(0,.598,.066),smooth((.598-.51)/.225)),Chest:torso(point(0,.719,.065),smooth((.719-.51)/.225)),Head:torso(head(point(0,.932,.044)))}
 for(let s of ['L','R']){
 let b=bind(s),k=s+' '
 obj[k+'shoulder']=arm(b.shoulder.clone(),b,s,1,0)
 obj[k+'elbow']=arm(b.elbow.clone(),b,s,1,0)
 obj[k+'hand']=arm(b.wrist.clone(),b,s)
 for(let name of ['shoulder','elbow','hand'])obj[k+name]=torso(clavicle(obj[k+name],b,s,1))
 obj[k+'hip']=b.hip;obj[k+'knee']=leg(b.knee.clone(),b,s,1,0);obj[k+'foot']=leg(b.ankle.clone(),b,s)
 }
 for(let [name,v] of Object.entries(obj)){
  if(name=='Chest'||name=='Waist')shiftTrunk(v,name=='Chest'?.719:.598)
  else if(/hip|knee|foot|Pelvis/.test(name))shiftTrunk(v,name=='Pelvis'?.515:name.endsWith('hip')?.502:.27)
  pelvic(v).add(bodyOffset())
 }
 return obj
}
function viewportPositions(raw=false){
 const p=rawPositions(),offset=p.Head&&!subject.startsWith("rig-")&&manualHeadOffset()
 if(offset)p.Head=pelvic(torso(head(point(0,.932,.044)).add(offset))).add(bodyOffset())
 return raw?p:shapeJoints(p)
}
function controls(j){
 if(handStudy&&hand())return j==='Thumb'?
  [['Thumb curl',-40,70],['Thumb tip',-35,90],['Thumb spread',-30,70]]:
  [[j+' curl',-35,100],[j+' tip',-8,115],[j+' spread',-30,30]]
 if(part())return [[j+' curl',-45,hand()?90:55],[j+' tip',-20,85],[j+' spread',-24,24]]
 if(j=='Pelvis')return [['body x',-55,55],['body y',-55,55],['body z',-55,55],['Pelvic tilt',-35,35],['Pelvic pitch',-30,30]]
 if(j=='Head')return [['Turn',-75,75],['Nod',-42,42],['Tilt',-48,48],['Neck',-24,24],['Forward',-15,35]]
 if(j=='Waist')return [['Waist side',-40,40],['Waist depth',-50,50],['Hip lead',-60,60],['Hip side',-45,45]]
 if(j=='Chest')return [['Twist',-55,55],['Lean',-38,38],['Bow',-38,60],['Curve',-30,30],['Arch',-26,26],['Rib side',-30,30],['Rib depth',-35,35],['Rib lift',-22,22],['Rib shift',-18,18]]
 let s=j[0]+' ',a=[['lift',-18,164],['reach',-55,110],['roll',-75,75]],l=[['hip',-40,120],['open',-28,82]]
 if(j.endsWith('hand'))a.push(['bend',0,135],['wrist',-65,65],['palm',-135,135],['side',-48,48],['cross',0,122])
 if(j.endsWith('elbow'))a.unshift(['bend',0,135])
 if(j.endsWith('foot'))l.push(['knee',0,135],['ankle',-40,60],['toe turn',-25,25])
 if(j.endsWith('knee'))l.unshift(['knee',0,135])
 l.push(['turnout',-47,85]);a.push(['shrug',-10,22]);return (/hip|knee|foot/.test(j)?l:a).map(([k,...r])=>[s+k,...r])
}
const main=stageNode,ray=new T.Raycaster()
let drag=null
const rotation=rotationControl(scene,$('#rotation-slot'),()=>{dirty=true;r.shadowMap.needsUpdate=true},section=>{
 cameraMenu(false)
 showInspector(true)
 panel.prepend(section)
 inspector.scrollTop=0
})
const rotationButton=$('#rotate-model')
rotationButton.append('Rotate model')
rotationButton.addEventListener('click',()=>{
 const close=$('#turn-tools button')
 if(close){
  close.addEventListener('click',()=>cameraButton.focus({preventScroll:true}),{once:true})
  requestAnimationFrame(()=>close.focus({preventScroll:true}))
 }
})
const canPoseHere=()=>!studyHead()&&!surfaceSelected&&!(lab?.emptyMain()&&['Perspective','Studio','Lights'].includes(tab))
const nativeJointsAllowed=()=>canPoseHere()&&human()&&ready===subject&&!poseEditBlocked()&&!detecting
function mainWidgetRig(values){
 const held=angles
 try{
  angles=values
  const ps=viewportPositions(true)
  ps.Pelvis=pelvic(point(0,.502,.002)).add(bodyOffset())
  ps['Joints neck']=pelvic(torso(point(0,.825,0))).add(bodyOffset())
  // The existing native leg also supplies the foot endpoint used by the other workspace.
  for(const side of ['L','R']){
   const b=bind(side)
   ps[side+' toe']=pelvic(shiftTrunk(leg(b.ankle.clone().add(point(b.a*.014,-.026,.107)),b,side,1,1,1),.03)).add(bodyOffset())
  }
  return shapeJoints(ps)
 }finally{angles=held}
}
function mainWidgetProject(v){
 const p=v.clone().applyMatrix4(rotation.group.matrixWorld).project(cam)
 return {x:(1+p.x)*panes.w/2,y:(1-p.y)*panes.h/2,z:p.z}
}
function mainWidgetBehind(p,rig,eye){
 // Occlusion highlights only: near-body silhouette follows Main's own
 // trunk reference dimensions, not the donor cloth collider or body mesh.
 const to=eye.clone().sub(p),len=to.length()
 if(!len)return false
 to.multiplyScalar(1/len)
 for(const [key,rx,ry,rz,offset] of [
  ['Chest',subject==='Male'?.116:.108,.101,.094,.053],
  ['Waist',subject==='Male'?.102:.088,.091,.076,.058],
  ['Pelvis',.114,.086,.085,0]
 ]){
  const c=rig[key].clone();c.z-=offset
  const d=p.clone().addScaledVector(to,.008).sub(c),x=d.x/rx,y=d.y/ry,z=d.z/rz,
   a=to.x/rx,b=to.y/ry,f=to.z/rz,A=a*a+b*b+f*f,B=x*a+y*b+z*f,C=x*x+y*y+z*z-1
  if(C<0)return true
  const discriminant=B*B-A*C
  if(discriminant>0){const t=(-B-Math.sqrt(discriminant))/A;if(t>=0&&t<len)return true}
 }
 return false
}
function syncMainWidgetAngles(){
 for(const control of panel.querySelectorAll('[data-angle]')){
  control.value=val(control.dataset.angle);if(control.nextElementSibling)control.nextElementSibling.value=Math.round(control.value)
 }
}
const paintBooks=embedded?window.frameElement.paintBooks:new Map()
const painter=bodyPainter({
 stage:stageNode,canvas,material:mat,books:paintBooks,redraw:()=>{dirty=true},
 read:()=>({model,camera:drawnCamera||cam,panes,
  rows:model&&(detailView.rows(model.geometry)??(model.geometry===lite&&studyStockReturn?studyStockReturn.rows:base)),
  available:human()&&ready===subject&&!detecting&&['Pose','Lights','Studio'].includes(tab)&&(!poseLocked()||comparing&&!independent)})
})
const mainJoints=nativeJointsWidget(main,{
 panes:()=>panes,allowed:nativeJointsAllowed,visible:()=>handles&&!document.body.classList.contains('view-open'),
 read:()=>angles,owner:()=>angles,rig:mainWidgetRig,
 project:mainWidgetProject,eye:()=>cam.position.clone().applyMatrix4(rotation.group.inverse),behind:mainWidgetBehind,
 dirty:()=>{dirty=true},busy:()=>!!drag,orbit:enabled=>{ctrl.enabled=enabled},
 focusReturn:()=>toolButtons.find(b=>b.dataset.tool==='Pose')?.focus({preventScroll:true}),
 focusHead(){if(joint!=='Head'){const top=inspector.scrollTop;joint='Head';ui();inspector.scrollTop=top}dirty=true},
 select(j){
  if(j&&joint!==j){const top=inspector.scrollTop;joint=j;ui();inspector.scrollTop=top}
  dirty=true
 },
 apply(next,owner){
  if(owner!==angles||!nativeJointsAllowed())return
  for(const [k,v] of Object.entries(next))angles[k]=v
  syncMainWidgetAngles();queuePose()
 },
 finish(before,commit,owner){
  if(owner!==angles)return
  const keys=new Set([...Object.keys(before),...Object.keys(angles)])
  const changed=[...keys].some(k=>(before[k]??0)!==(angles[k]??0))
  if(changed&&commit&&nativeJointsAllowed())rememberNativePose(before)
  else for(const k of keys){if(Object.hasOwn(before,k))angles[k]=before[k];else delete angles[k]}
  if(changed){
   syncMainWidgetAngles();clearTimeout(settle);settle=null;cancelAnimationFrame(queued);queued=0;pose()
  }
  syncResetActions()
 }
})
function screen(v){let p=v.clone().applyMatrix4(rotation.group.matrixWorld).project(cam);return {x:(1+p.x)*panes.w/2,y:(1-p.y)*panes.h/2}}
function markers(){
 mainJoints.update()
 rotation.update(tab!=='Lights',floor)
 rotationButton.disabled=ready!==subject||!model||poseEditBlocked()
 const digits=canPoseHere()&&part()&&handles&&ready===subject&&!document.body.classList.contains('view-open')
 mainJoints.digits(digits?viewportPositions():null,joint)
 $('#hint').hidden=!digits
 if(digits)$('#hint').textContent=joint+' · Drag the blue point'
}
function remember(){rememberNativePose(angles)}
function rememberNativePose(anglesToSave){
 if(poseEditBlocked())return
 const v=JSON.stringify(anglesToSave)
 if(undo.at(-1)===v)return
 undo.push(v);if(undo.length>40)undo.shift()
 syncResetActions()
}
// Reflect the articulation in the figure's own sagittal plane, not the view
// or scene. Local arm/leg axes already incorporate bind(side).a; their slider
// values (including front/back placement and its neutral backup) simply swap.
const mirrorOdd=new Set(['Pelvic tilt','Twist','Lean','Curve','Turn','Tilt','Waist side','Hip side','Rib side','Rib shift'])
function mirroredAngles(source){
 return Object.fromEntries(Object.entries(source).map(([k,v])=>{
  if(/^[LR] /.test(k))return [(k[0]==='L'?'R':'L')+k.slice(1),v]
  return [k,mirrorOdd.has(k)?-v:v]
 }))
}
function drawMirroredPose(){pose();overlay();ui()}
function mirrorPose(){
 if(poseEditBlocked()||!figure()||ready!==subject)return
 mainJoints.cancel()
 const button=$('#mirror-pose'),refocus=button&&document.activeElement===button
 const before=JSON.stringify(angles),next=mirroredAngles(angles)
 if(!Object.keys(next).some(k=>next[k]!==angles[k])&&!compareAmount)return
 // Only this action temporarily hides the comparison. Its undo can restore
 // that opacity, but must never apply it to a subsequently imported photo.
 undo.push({mirrorPose:before,photo,compareAmount});if(undo.length>40)undo.shift()
 angles=next;compareAmount=0;drawMirroredPose()
 if(refocus)$('#mirror-pose')?.focus({preventScroll:true})
}
function undoPose(){
 if(poseEditBlocked())return
 mainJoints.cancel()
 if(!undo.length){msg.textContent='No earlier pose';setTimeout(()=>msg.textContent='',1200);return}
 const previous=undo.pop()
 if(previous.build){builds[subject]=previous.build;angles=JSON.parse(previous.pose);refresh();return}
 if(typeof previous==='string'){angles=JSON.parse(previous);refresh();return}
 if(previous.resetPose!==undefined){
  angles=JSON.parse(previous.resetPose)
  if(previous.photo===photo&&previous.matchView&&angles.matched&&equalResetState(previous.afterView,perspectiveResetState()))view('Match')
  refresh();return
 }
 angles=JSON.parse(previous.mirrorPose)
 if(photo===previous.photo)compareAmount=previous.compareAmount
 drawMirroredPose()
}
function refresh(){pose();ui();if(!study&&frame=='Match')view(angles.matched?'Match':'Full')}
function switchTo(n){
 if(n===subject)return
 if(comparing&&poseLocked()){resumeMuscles=false;endMuscleStudy()}
 if(poseLocked())return
 mainJoints.clear()
 clearTimeout(settle);settle=null;cancelAnimationFrame(queued);queued=0
 if(drag){drag=null;ctrl.enabled=true}
 let keepMatch=angles.matched&&['Male','Female'].includes(n);compareAmount=0;overlay();if(frame=='Match'){resetMatchLens();lens='Standard'}cancelPhotoFit();msg.textContent='';subject=n;joint=part()?names()[1]:'Chest';undo=[];frame=keepMatch?'Match':'Full';return load()}
function pick(e,x,y){
 if(e.target.dataset.j){
  if(e.target.hasAttribute('data-native-head')||e.pointerType!=='touch')return e.target.dataset.j
  let best=e.target.dataset.j,distance=Infinity
  for(const [k,v] of Object.entries(viewportPositions())){
   const q=screen(v),d=(q.x-x)**2+(q.y-y)**2
   if(d<distance){best=k;distance=d}
  }
  return best
 }
 if(!model||e.target!==canvas||(!figure()&&!part()))return
 ray.setFromCamera({x:2*x/panes.w-1,y:1-2*y/panes.h},cam)
 let h=withHands(()=>ray.intersectObject(model,imported())[0]);if(!h)return
 if(human()&&handKit){
  const count=model.geometry.attributes.position.count,last=Math.max(h.face.a,h.face.b,h.face.c)
  if(last>=count)return (last<count+handKit.low.geometry.attributes.position.count?'R ':'L ')+'hand'
 }
 if(human()){
 const hitRows=detailView.rows(model.geometry)??base
 let i=(model.geometry===lite?subset[h.face.a]:h.face.a)*5,side=hitRows[i]>0?'L ':'R ',height=hitRows[i+1]
 if(hitRows[i+3]>.48)return side+(height<.578?'hand':height<.737?'elbow':'shoulder')
 if(height<.47)return side+(height<.16?'foot':height<.39?'knee':'hip')
 if(height<.535)return 'Pelvis'
 if(height<.658)return 'Waist'
 return height>.855?'Head':'Chest'
 }
 h.point.applyMatrix4(rotation.group.inverse)
 let list=Object.entries(positions()).sort((a,b)=>a[1].distanceTo(h.point)-b[1].distanceTo(h.point))
 if(!list.length)return
 if(human()&&Math.abs(h.point.x)<.07&&h.point.y>.57&&h.point.y<.81)return 'Chest'
 return list[0][0]
}
main.addEventListener('pointerdown',e=>{
 if(poseEditBlocked()){studyGesture.cancel();return}
 if(mainJoints.owns(e.target))return
 if(study&&e.target===canvas){
  // The canvas stays with OrbitControls: a short single click names anatomy;
  // orbit, pinch and a press on a real rig handle are never anatomy taps.
  studyGesture.from(e,!drag);return
 }
 if(stageNode.classList.contains('painting'))return
 if(!canPoseHere()||!e.isPrimary||e.button!==0||ready!==subject||drag||detecting&&human())return
 if(study&&!e.target.hasAttribute('data-native-head'))return
 const rect=main.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,j=pick(e,x>=panes.w?x-panes.dx:x,y>=panes.h?y-panes.dy:y)
 if(!j)return
 const p=viewportPositions()[j]
 if(!p)return
 studyGesture.cancel()
 e.preventDefault();e.stopPropagation();main.setPointerCapture(e.pointerId);ctrl.enabled=false
 const headGuide=e.target.hasAttribute('data-native-head')
 if(headGuide)mainJoints.selectHead()
 joint=j;drag={j,world:p.clone(),id:e.pointerId,x,y,base:{...angles},p:screen(p),headGuide}
 if(!headGuide)remember()
 // Keep the active anatomy chooser/reading position when bringing up a joint.
 const top=inspector.scrollTop,open=!!(study&&$('#study-structures')?.open)
 ui()
 if(open){const names=$('#study-structures');if(names)names.open=true}
 inspector.scrollTop=top
},true)
function planePoint(x,y,center){
 ray.setFromCamera({x:2*x/panes.w-1,y:1-2*y/panes.h},cam)
 const pivot=center.clone().applyMatrix4(rotation.group.matrixWorld)
 return ray.ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(point()),pivot),point()).applyMatrix4(rotation.group.inverse)
}
function solve(x,y){
 if(poseEditBlocked())return
 let lower=/foot|knee|hip/.test(joint),end=/hand|foot/.test(joint),prefix=joint[0]+' '
 let root=prefix+(lower?'hip':'shoulder'),mid=prefix+(lower?'knee':'elbow'),tip=prefix+(lower?'foot':'hand')
 let ps=positions(),center=drag?.world||ps[joint],target=planePoint(x,y,center)
 if(joint=='Pelvis'||joint.endsWith('hip')){
  const movement=target.sub(center)
  for(let axis of ['x','y','z'])angles['body '+axis]=clamp((drag.base['body '+axis]||0)+movement[axis]*100,-55,55)
  return
 }
 if(joint.endsWith('shoulder')){
 const delta=target.sub(center),sign=prefix=='L '?1:-1,b=drag?.base||{}
 angles.Lean=clamp((b.Lean||0)+(Math.abs(delta.x)>Math.abs(delta.y)?-delta.x*215:sign*delta.y*325),-38,38)
 angles.Twist=clamp((b.Twist||0)-sign*delta.z*300,-55,55)
 return
 }
 let vars=controls(joint).filter(([k])=>!/wrist|palm|side|cross|ankle|toe turn/.test(k))
 if(!end)vars=vars.slice(1)
 let origin=ps[root],upper=origin.distanceTo(ps[mid]),fore=ps[mid].distanceTo(ps[tip])
 let dir=target.clone().sub(origin),len=clamp(dir.length(),end?Math.abs(upper-fore)+.035:upper,end?upper+fore-.00001:upper)
 dir.normalize()
 let along=end?(upper*upper-fore*fore+len*len)/(2*len):upper
 let pole=point((lower?.11:.46)*(prefix=='L '?1:-1),lower?-.1:-.55,lower?1:-1)
 pole.addScaledVector(dir,-pole.dot(dir)).normalize()
 let elbow=origin.clone().addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)))
 let depth=lower?0:val(prefix+'depth')
 if(depth){
 vars=vars.filter(([k])=>!k.endsWith('roll')).map(([k,l,h])=>k.endsWith('reach')?[k,depth>0?30:-55,depth>0?85:-32]:k.endsWith('bend')?[k,0,depth>0?100:12]:[k,l,h])
 if(end)vars.push([prefix+'cross',0,122])
 }
 const ref={...angles},screenGoal=screen(target),scale=panes.h/1.25
 // Near straight extension the wrist can reach nearly the same point with
 // many upper-arm spins. A position drag should not use that ambiguity to
 // twist the user's hand; keep deliberate rotation controls independent.
 const lengthRatio=len/(upper+fore),keepHand=!subject.startsWith("rig-")&&end&&!lower&&!depth&&!angles.matched&&drag
 const rollKey=prefix+'roll',heldRoll=drag?.base[rollKey]||0
 let carryRoll=keepHand?(.12+.88*smooth((lengthRatio-.73)/.25))*(scale*.00078)**2:0
 let rollStart=val(rollKey),lo=-75,hi=75
 if(keepHand){
  const prev=drag.lastHandPoint??drag.p??screen(ps[joint])
  const step=8+Math.min(60,Math.hypot(x-prev.x,y-prev.y)*.72)
  lo=Math.max(lo,rollStart-step);hi=Math.min(hi,rollStart+step)
  drag.lastHandPoint={x,y}
  vars=vars.map(([k,a,b])=>k===rollKey?[k,lo,hi]:[k,a,b])
 }
 const viewDirection=keepHand?cam.getWorldDirection(point()).transformDirection(rotation.group.inverse):null,previousTip=ps[joint],
  reachKey=prefix+'reach',heldReach=drag?.base[reachKey]||0,
  branchWeight=keepHand?smooth((Math.abs(viewDirection.z)-.28)/.43):0
 // A roll setting can stay fixed while the palm spins through a different
 // elbow branch. Compare a palm-width axis after removing forearm swing.
 const s=prefix[0],m=subject==='Male';
 const palmFrame=p=>{
  const wristRig=bind(s),a=wristRig.a,z=m?.063:.044,x=m?.247:.238,
   skin=(xx,y,zz)=>pelvic(torso(clavicle(arm(point(a*xx,y,zz),wristRig,s,1,1,1,1),wristRig,s,1))),
   axis=p[joint].clone().sub(p[mid]).normalize(),
   side=skin(x+.012,.462,z+.020).sub(skin(x-.010,.472,z-.018));
  return {axis,side:side.addScaledVector(axis,-side.dot(axis)).normalize()}
 }
 const initialPalm=keepHand?palmFrame(ps):null,palmQ=keepHand?new T.Quaternion():null,
  grip=keepHand?(drag.grip??=initialPalm):null;
 function palmTurn(f,prior){
  const carried=prior.side.clone().applyQuaternion(palmQ.setFromUnitVectors(prior.axis,f.axis))
  return 1-clamp(f.side.dot(carried),-1,1)
 }
 const error=()=>{
  let p=positions(),q=screen(p[joint])
  let cost=(q.x-screenGoal.x)**2+(q.y-screenGoal.y)**2
  cost+=scale*scale*(.045*p[mid].distanceToSquared(elbow)+.012*p[joint].distanceToSquared(target))
  if(depth){
 let local=p[tip].clone().sub(bodyOffset())
 turn(local,chest,X,-val('Bow'));turn(local,chest,Z,-val('Lean'));turn(local,chest,Y,-val('Twist'))
 cost+=scale*scale*6*Math.max(0,.105-depth*local.z)**2
 }
 for(let [k] of vars)cost+=.00065*(val(k)-(ref[k]||0))**2
  if(keepHand){
   cost+=carryRoll*(val(rollKey)-heldRoll)**2
   const jump=(p[joint].x-previousTip.x)*viewDirection.x+(p[joint].y-previousTip.y)*viewDirection.y
    +(p[joint].z-previousTip.z)*viewDirection.z
   const depthMove=(p[joint].x-center.x)*viewDirection.x+(p[joint].y-center.y)*viewDirection.y
    +(p[joint].z-center.z)*viewDirection.z, palm=palmFrame(p);
   cost+=scale*scale*(.015*jump*jump+.025*depthMove*depthMove
     +.00032*palmTurn(palm,initialPalm)+.00010*palmTurn(palm,grip))
   // With a front-facing camera, a 2D cursor does not establish whether the
   // upper arm should cross from in front to behind. Prefer the established
   // shoulder branch unless reaching the cursor actually needs that change.
   cost+=branchWeight*(scale*.00038)**2*(val(reachKey)-heldReach)**2
  }
  return cost
 }
 let oldJoint=drag?.j||joint
 const search=list=>{
  if(end&&!depth){
   let score=error(),bend=clamp(Math.acos(clamp((len*len-upper*upper-fore*fore)/(2*upper*fore),-1,1))/rad-(lower?0:14),0,135)
   let key=prefix+(lower?'knee':'bend'),old=val(key)
   angles[key]=bend
   if(error()>score)angles[key]=old
  }
  for(let step of [45,24,12,6,3,1.5,.75])for(let [k,l,h] of list){
   let old=val(k),best=old,m=error()
   for(let sign of [-1,1]){angles[k]=clamp(old+step*sign,l,h);let d=error();if(d<m){m=d;best=angles[k]}}
   angles[k]=best
  }
 }
 if(keepHand){
  // First try to move the wrist without reorienting it. If this cannot
  // track the pointer, allow the normal arm branch to help with positioning.
  angles[rollKey]=clamp(heldRoll,lo,hi)
  search(vars.filter(([k])=>k!==rollKey))
  const p=screen(positions()[joint]),tight=Math.max(2.5,scale*.0055),
   miss=Math.hypot(p.x-screenGoal.x,p.y-screenGoal.y)
  const change=Math.abs(val(reachKey)-heldReach)*branchWeight
  if(miss>tight||change>13||palmTurn(palmFrame(positions()),initialPalm)>.065){
   carryRoll*=1-.70*smooth((miss-tight)/(.055*scale))
   let chosen=vars.map(([k])=>val(k)),score=error()
   const keepBest=()=>{
    search(vars)
    const loss=error()
    if(loss<score){score=loss;chosen=vars.map(([k])=>val(k))}
   }
   for(let [k] of vars)angles[k]=ref[k]||0
   keepBest()
   if(change>13){
    vars.forEach(([k],i)=>angles[k]=chosen[i])
    angles[reachKey]=heldReach
    keepBest()
   }
   vars.forEach(([k],i)=>angles[k]=chosen[i])
  }
 }else search(vars)
 joint=oldJoint
}
main.addEventListener('pointermove',e=>{
 if(study&&!drag){studyGesture.update(e);return}
 if(!drag||drag.id!=e.pointerId)return
 let b=main.getBoundingClientRect(),dx=e.clientX-b.left-drag.x,dy=e.clientY-b.top-drag.y
 // Selecting the blue Head point is not a pose edit. Its native drag is.
 if(drag.headGuide&&Math.hypot(dx,dy)<4)return
 let list=controls(joint)
 if(joint=='Waist'){
 const set=(k,d,l)=>angles[k]=clamp((drag.base[k]||0)+d,-l,l)
 if(waistTool=='Depth'&&modeTool=='Move'){set('Waist side',dx*.31,40);set('Waist depth',-dy*.4,50)}
 else{set('Lean',-dx*.26,38);set('Bow',dy*.3,38)}
 }else if(joint=='Head'){
 const setting=(key,change)=>{let [,lo,hi]=list.find(([k])=>k===key);angles[key]=clamp((drag.base[key]||0)+change,lo,hi)}
 if(headGesture=='Forward')setting('Forward',-dy*.34)
 else if(headGesture=='Tilt'){setting('Tilt',-dx*.43);setting('Neck',dy*.3)}
 else{setting('Turn',dx*.57);setting('Nod',dy*.4)}
 if(drag.headGuide&&list.some(([key])=>val(key)!==(drag.base[key]||0))){
  drag.headGuide=false;rememberNativePose(drag.base)
 }
 }else if(modeTool=='Move'&&joint=='Chest'){
 const delta=planePoint(drag.p.x+dx,drag.p.y+dy,drag.world).sub(drag.world)
 angles.Lean=clamp((drag.base.Lean||0)-delta.x*275,-38,38)
 angles.Bow=clamp((drag.base.Bow||0)+delta.z*275-delta.y*180,-38,60)
 }else if(modeTool=='Move'&&!part()&&!/Chest|Head/.test(joint))solve(drag.p.x+dx,drag.p.y+dy)
 else{
 let axes=part()?[list[2],list[0]]:joint=='Chest'?[list[0],list[2]]:joint.endsWith('hand')?[list[wristAxis=='Side'?6:5],list[4]]:joint.endsWith('foot')?[list[1],list[3]]:list
 axes.slice(0,2).forEach(([k,l,h],i)=>angles[k]=clamp((drag.base[k]||0)+(i?dy:dx)*.64,l,h))
 }
 for(let input of panel.querySelectorAll('[data-angle]')){input.value=val(input.dataset.angle);input.nextElementSibling.value=Math.round(input.value)}
 queuePose()
})
function release(e){if(!drag||drag.id!=e.pointerId||e.type=='lostpointercapture'&&e.target!==main)return;drag=null;ctrl.enabled=true;cancelAnimationFrame(queued);queued=0;pose()}
for(let ev of ['pointerup','pointercancel','lostpointercapture'])main.addEventListener(ev,release)
window.addEventListener('blur',()=>{
 if(drag)release({id:drag.id})
 studyGesture.cancel();moves.clear()
})
function liveStudyPickables(state){
 // Three's raycaster does not reject invisible ancestors. The independent live
 // geometry integration may hide unsupported/outdated meshes between frames.
 return state.volume.items.filter(mesh=>{
  let attached=false
  for(let p=mesh;p;p=p.parent){
   if(p.visible===false)return false
   if(p===state.volume.root)attached=true
   if(p===state.model)return attached
  }
  return false
 })
}
main.addEventListener('pointerup',e=>{
 if(!drawnModel||!studyGesture.finish(e,!!study&&!drag&&e.target===canvas)||model!==study.model||full!==study.geometry||!studyFrameCurrent(study))return
 const b=canvas.getBoundingClientRect()
 if(!b.width||!b.height||e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)return
 cam.updateMatrixWorld();model.updateMatrixWorld(true)
 const left=comparing&&!independent&&(panes.dx?e.clientX-b.left<panes.dx:e.clientY-b.top<panes.dy)
 if(comparing&&!paneMuscles[left?0:1])return
 labelPane=left?0:1
 const px=e.clientX-b.left-(left?0:panes.dx),py=e.clientY-b.top-(left?0:panes.dy)
 if(px<0||py<0)return
 ray.setFromCamera({x:px/panes.w*2-1,y:1-py/panes.h*2},drawnCamera||cam)
 const hit=ray.intersectObjects(liveStudyPickables(study),false)[0]
 selectMuscle(hit?.object.userData.id||0,hit)
})
for(const ev of ['pointercancel','lostpointercapture'])main.addEventListener(ev,()=>studyGesture.cancel())
const poses={Rest:{},Reach:{'L lift':112,'L bend':8,'R bend':22,'R lift':-8,Turn:23,Nod:-12,Lean:4},Stride:{'L hip':28,'R hip':-19,'R knee':25,'L reach':-22,'R reach':32,'R bend':25,Twist:9},Balance:{'L lift':70,'R lift':70,'L hip':64,'L knee':93,Lean:8},Wave:{'R lift':116,'R bend':35,'R wrist':-22,'L bend':15,Tilt:10},Run:{'L hip':58,'L knee':65,'R hip':-22,'R knee':92,'L reach':-35,'R reach':30,'R bend':68,'L bend':95,Bow:18},Twist:{Twist:43,Turn:22,'L bend':43,'R bend':62,'R reach':24},Sit:{'L hip':90,'R hip':90,'L knee':90,'R knee':90,'R bend':75,'L bend':75,Bow:8},Stretch:{'L lift':137,'R lift':137,Lean:15,Tilt:10},Guard:{'R reach':43,'L reach':54,'L bend':92,'R bend':101,'L roll':-25,'R roll':-25,Twist:17}}
const storeKey='luma-poses-2'
try{saved=JSON.parse(localStorage.getItem(storeKey)||'[]')}catch{}
function persist(){try{localStorage.setItem(storeKey,JSON.stringify(saved))}catch{alert('Storage blocked. This pose is available only for this session.')}}
function apply(a,quickButton,build){
 if(poseEditBlocked())return
 mainJoints.cancel()
 const scroll=quickButton?readPoseDrawerScroll(quickButton):null
 const structuresOpen=scroll&&$('#study-structures')?.open
 if(build){rememberBuild();builds[subject]=Object.assign(standard(),build)}else remember()
 angles={...a};refresh();if(!study)view(a.matched?'Match':'Full')
 if(structuresOpen){const details=$('#study-structures');if(details)details.open=true}
 restorePoseDrawerScroll(scroll)
}
let wristAxis='Side'
function setDepth(s,d){
 if(poseEditBlocked())return
 remember()
 let k=s+' ',old=angles[k+'neutral']
 if(!val(k+'depth')&&d)angles[k+'neutral']=['lift','reach','roll','bend','cross'].map(t=>val(k+t))
 angles[k+'depth']=d
 let values=d?[-10,d>0?39:-49,0,0,105]:(old||[0,0,0,0,0])
 ;['lift','reach','roll','bend','cross'].forEach((t,i)=>angles[k+t]=values[i])
 if(!d)delete angles[k+'neutral']
 refresh()
}
function gestureControls(){
 section('Hand gestures')
 const line=row()
 for(const s of ['L','R']){
  const side=s==='L'?'Left':'Right',key=s+' gesture'
  const column=el(line,'div')
  el(column,'small',side)
  const menu=el(column,'select');menu.setAttribute('aria-label',side+' hand gesture')
  handKit.gestures.forEach(([name],i)=>{el(menu,'option',name).value=i})
  menu.value=val(key)
  menu.onchange=()=>{remember();angles[key]=+menu.value;dirty=true;r.shadowMap.needsUpdate=true;syncResetActions()}
 }
}
function armTools(){
 let s=joint[0],k=s+' '
 section((s=='L'?'Left':'Right')+' arm · Placement')
 let line=row()
 for(let [label,d] of [['Front',1],['Free',0],['Back',-1]])btn(line,label,()=>setDepth(s,d),val(k+'depth')==d)
 if(!joint.endsWith('hand')){btn(box,'Rotate this hand',()=>{joint=k+'hand';modeTool='Rotate';ui()});return}
 let p=row()
 for(let name of ['Side','Twist'])btn(p,'Drag · '+name,()=>{wristAxis=name;modeTool='Rotate';ui()},modeTool=='Rotate'&&wristAxis==name)
 for(let [label,key,r] of [['Bend','wrist',65],['Sideways','side',48],['Twist','palm',135]]){
 slider(label,val(k+key),-r,r,v=>{angles[k+key]=v;slidePose()})
 let input=box.lastChild.querySelector('input');input.dataset.angle=k+key;input.onpointerdown=remember
 }
}
// Panel controls are rebuilt during asset loading and pose changes. Keep
// the native file input mounted even while the system picker is open.
const photoInput=document.createElement('input')
photoInput.id='pose-photo-input'
photoInput.type='file';photoInput.accept='image/*,.jpg,.jpeg,.png,.webp'
photoInput.hidden=true
document.body.append(photoInput)
photoInput.onchange=()=>{
 const file=photoInput.files?.[0]
 photoInput.value=''
 void acceptPhoto(file)
}
function photoFile(row){
 const pick=btn(row(),'Import photo',()=>photoInput.click(),false,'Import a pose from a photo or paste an image')
 pick.id='import-photo'
 if(human()&&!photo)modePicker(pick.parentElement.parentElement,false)
}
let headGesture='Look'
function poseUI(){
 if(poseEditBlocked()){el(panel,'small','Loading muscles…');return}
 if(!study||comparing){section('Subject');options(['Female','Male','Hand','Foot'],subject,switchTo)
  box.id='upload'
  library.panel(box,photoFile);options(['Sphere','Cube','Ring','Cylinder'],subject,switchTo)
  if(figure()&&photo){
 let img=el(box,'img');img.id='thumb';img.src=photo;btn(box,'Re-analyse photo',()=>estimate(latestFile));btn(box,'Remove reference',()=>{const fitting=cancelPhotoFit();lastPose=null;outlineResult=null;compareAmount=0;overlay();clearReference();msg.textContent='';URL.revokeObjectURL(photo);photo=note='';if(fitting&&human()&&!angles.matched)pose();ui()})
   if(note)el(box,'small',note).setAttribute('role','status')
  }
 }
 if(subject===planeSubject){headControls();return}
 if(!figure()&&!part()||ready!=subject)return
 if(detecting&&human())return
 fittingControls()
 if(figure()){if(human()){bodyPanel();if(handKit&&(!study||comparing))gestureControls();if((embedded||comparing)&&study)studyUI()}section('Pose editing')}
 if(handStudy&&hand()){
  section('Hand')
  options(['Right','Left'],angles.leftHand?'Left':'Right',side=>{remember();angles.leftHand=side==='Left';pose()})
 }
 const editingSection=figure()?row():box
 if(figure())btn(editingSection,'Mirror pose',mirrorPose,false,'Swap the left and right sides of this pose without moving the camera').id='mirror-pose'
 if(figure()&&!/hand|elbow|shoulder/.test(joint)){el(box,'small',study?'Drag a joint handle to pose it. Tap the muscle to name it and drag the canvas to orbit.':'Tap the waist, chest or a limb to pose it. Drag empty space to orbit.');let line=row();btn(line,'Quick poses',()=>$('#quick').scrollIntoView({block:'start'}));btn(line,'Saved',()=>$('#book').scrollIntoView({block:'start'}))}
 let p=row()
 for(let t of ['Move','Rotate'])btn(p,t,()=>{mainJoints.cancel();modeTool=t;handles=true;ui()},modeTool==t&&handles)
 btn(p,handles?'Hide rig':'Show rig',()=>{mainJoints.cancel();handles=!handles;ui()})
 if(figure()&&/hand|elbow|shoulder/.test(joint)){armTools();let line=row();btn(line,"Quick poses",()=>$("#quick").scrollIntoView({block:"start"}));btn(line,"Saved",()=>$("#book").scrollIntoView({block:"start"}))}
 if(figure()&&(joint=='Waist'||joint=='Chest')){
  options(['Waist','Chest'],joint,n=>{joint=n;handles=true;modeTool='Move'})
  trunkControls()
 }
 if(figure()&&joint=='Head'){
  section('Head & neck')
  options(['Look','Tilt','Forward'],headGesture,n=>headGesture=n)
  el(box,'small',headGesture=='Look'?'Drag the head to turn or raise the chin.':headGesture=='Tilt'?'Drag sideways to tilt the head. Drag up or down to bend the neck.':'Drag up to bring the head forward, down to pull it back.')
  for(let [key,min,max] of controls('Head')){
   slider(({Nod:'Chin',Forward:'Forward',Neck:'Neck bend'})[key]||key,val(key),min,max,x=>{angles[key]=x;slidePose()})
   let input=box.lastChild.querySelector('input');input.dataset.angle=key;input.onpointerdown=remember
  }
  btn(box,'Reset head',()=>{remember();for(let [key] of controls('Head'))delete angles[key];refresh()})
 }
 section(part()?'Digit controls':'Fine adjustments')
 if(figure()){box=el(box,'div','','fine');box.id='pose-joints'}
 let sel=el(box,'select');sel.setAttribute('aria-label','Select joint')
 for(let k of Object.keys(positions())){let o=el(sel,'option',k.replace(/^L /,'Left ').replace(/^R /,'Right '));o.value=k}
 sel.value=joint;sel.onchange=()=>{joint=sel.value;handles=true;ui()}
 for(let [k,l,h] of joint=='Head'?[]:controls(joint).filter(([k])=>!trunkKeys.includes(k))){
 const fingerLabel=handStudy&&hand()?(joint==='Thumb'?['Across','Curl','Lift']:['Knuckle','Curl','Spread'])[['curl','tip','spread'].indexOf(k.split(' ')[1])]:null
 slider(fingerLabel||k.replace(/^([LR] |Thumb |Index |Middle |Ring |Pinky |Big toe |Second |Third |Fourth |Little )/,'').replace(/^./,c=>c.toUpperCase()),val(k),l,h,x=>{angles[k]=x;slidePose()})
 let input=box.lastChild.querySelector('input');input.dataset.angle=k;input.onpointerdown=remember
 }
 p=row();btn(p,'Reset joint',()=>{remember();for(let [k] of controls(joint))delete angles[k];if(/hand|elbow|shoulder/.test(joint)){for(let a of ['depth','neutral','cross','gesture'])delete angles[joint[0]+' '+a]}refresh()})
 if(figure())p=editingSection;btn(p,'Save pose',()=>{let n=prompt('Name this pose',(library.get(subject)?.name||subject)+' '+(saved.length+1));if(n?.trim()){saved.push({n:n.trim(),subject,build:builds[subject]?.slice(),a:{...angles}});persist();ui()}})
 section('Quick poses');box.id='quick';p=row();p.className='grid'
 if(figure())for(let [n,a] of Object.entries(poses))btn(p,n,e=>apply(a,e.currentTarget)).dataset.quickPose=n
 else if(handStudy&&hand())for(const [name,preset] of handKit.gestures)
  btn(p,name,e=>apply({...preset,leftHand:!!angles.leftHand},e.currentTarget)).dataset.quickPose=name
 else for(let [name,bend,spread] of (hand()?[['Open',0,0],['Fan',0,9],['Fist',75,0],['Point',72,0]]:[['Rest',0,0],['Spread',0,6],['Curl',38,0]]))btn(p,name,e=>{
 let a={};names().forEach((k,i)=>{let b=name=='Point'&&i==1?0:bend;a[k+' curl']=b;a[k+' tip']=b*.85;a[k+' spread']=(i-2)*spread*(hand()?1:-1)});apply(a,e.currentTarget)}).dataset.quickPose=name
 if(nativeJointsAllowed()){
  section('Joints');box.id='main-joints-section';box.append(mainJoints.panel())
 }
 section('Saved on this device');box.id='book'
 let count=0;for(let item of saved)if(item.subject==subject||figure()&&['Male','Female'].includes(item.subject)){
 count++;let line=row();btn(line,item.n,()=>apply(item.a,null,item.subject===subject?item.build:null));btn(line,'Delete',()=>{if(confirm('Delete '+item.n+'?')){saved.splice(saved.indexOf(item),1);persist();ui()}}).style.flex='0'
 }
 if(!count)el(box,'small','Save a pose to reuse it here.')
}
// The existing Pose undo stack is independent of workspace-specific Reset.
const resetUndo=new Map()
let lightResetRecipe=null
const equalResetState=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const cleanAdjustments=values=>Object.fromEntries(Object.entries(values).filter(([,v])=>v!==0))
function lightResetState(){
 return {sources:structuredClone(lights),shadows:clothStudio.shadows,sides:[...clothLightSides],selected}
}
function rememberLightResetRecipe(name){
 // Snapshot only a recipe or setup we just explicitly applied, never a guess.
 lightResetRecipe={name,state:lightResetState()}
 resetUndo.delete('lights')
}
function restoreLightResetState(s,keepSelection=false){
 const target=keepSelection?selected:s.selected
 lights=structuredClone(s.sources);selected=Math.min(target,lights.length-1)
 clothStudio.shadows=s.shadows;clothLightSides.splice(0,clothLightSides.length,...s.sides)
 previousViewTab=null;relight()
}
function studioResetState(){
 const room=isClothStudio()?'legacy':isStudioPreset()?'world':'other'
 return {room,preset:lightingPreset,mode,clay,skin,rough,metal,bg,
  bounce:room==='legacy'?clothStudio.bounce:room==='world'?worldStudioBounce:bounce,
  exposure:room==='legacy'?studioExposure:room==='world'?worldStudioExposure:exposure,
  ...(room==='legacy'?{ambient:clothStudio.ambient}:{})}
}
function defaultStudioResetState(s){
 const room=s.room,legacy=room==='legacy',preset=legacy?studioRoomSettings():null
 return {...s,mode:'Clay',clay:'#e6d5bc',skin:'#b97d5b',rough:65,metal:0,
  bg:legacy?CLOTH_BACKDROP:originalStudioBackdrop,bounce:preset?.bounce??55,
  exposure:legacy?100:110,...(legacy?{ambient:preset.ambient}:{})}
}
function restoreStudioResetState(s){
 ;({mode,clay,skin,rough,metal,bg}=s)
 if(s.room==='legacy'){clothStudio.ambient=s.ambient;clothStudio.bounce=s.bounce;studioExposure=s.exposure}
 else if(s.room==='world'){worldStudioBounce=s.bounce;worldStudioExposure=s.exposure}
 else{bounce=s.bounce;exposure=s.exposure}
 shade()
}
function perspectiveResetState(){
 const round=a=>a.map(v=>Math.round(v*1e8)/1e8),fitted=lab?.fitView()??null
 return {frame,lens,position:round(cam.position.toArray()),target:round(ctrl.target.toArray()),
  up:round(cam.up.toArray()),orthoHeight,zoom:cam.zoom,fov:perspCam.fov,
  fitted:fitted?{target:round(fitted.target),scale:Math.round(fitted.scale*1e8)/1e8}:null}
}
function restorePerspectiveResetState(s){
 frame=s.frame;lens=s.lens;perspCam.fov=s.fov;orthoHeight=s.orthoHeight
 cam.position.fromArray(s.position);cam.up.fromArray(s.up);cam.zoom=s.zoom;ctrl.target.fromArray(s.target)
 projectCamera();ctrl.update();lab?.restoreFitView(s.fitted);overlay();renderCameraMenu();dirty=true
}
function getResetAction(){
 if(tab==='Perspective')return {key:'perspective',label:'Reset Perspective scene',hint:frame==='Match'?'Choose a regular view before resetting Perspective.':'Remove placed objects and recenter the view. Undo restores both. Keeps the main model, guides and lens.',
  available:!!lab&&frame!=='Match',
  read:()=>({...perspectiveResetState(),placedRevision:lab?.placedRevision()??0,subject}),
  reset:()=>{lab.clearPlacedForReset();view(frame);lab.recenterFitView()},
  restore:before=>{
   if(before.placedRevision!==lab.placedRevision()&&!lab.restorePlacedAfterReset(before.placedRevision))return
   restorePerspectiveResetState(before)
  },
  commit:(before,after)=>{if(before.placedRevision===after.placedRevision)lab.forgetPlacedReset()}}
 if(tab==='Lights')return {key:'lights',label:lightResetRecipe?.name?'Reset '+lightResetRecipe.name+' lighting':'Reset lighting',
  hint:lightResetRecipe?.name?'Restore the '+lightResetRecipe.name+' lamps and shadows. Keeps the backdrop and saved lighting.':'Restore the last applied lamps and shadows. Keeps the backdrop and saved lighting.',
  available:!!lightResetRecipe,read:lightResetState,reset:()=>restoreLightResetState(lightResetRecipe.state,true),restore:restoreLightResetState}
 if(tab==='Studio')return {key:'studio',label:'Reset Studio appearance',hint:'Reset the surface and atmosphere. Keeps the model, pose, lamps and camera.',
  available:true,read:studioResetState,reset:before=>restoreStudioResetState(defaultStudioResetState(before)),restore:restoreStudioResetState}
 if(tab==='Asaro'||tab==='Pose'&&subject===planeSubject)return {key:'asaro',label:'Reset head',hint:skullMode?'Reset the skull angle. Keeps lighting and camera.':'Reset the head angle and plane edges. Keeps the selected model, lighting and camera.',
  available:subject===planeSubject,read:()=>({...headPose,showEdges,planeMode}),
  reset:()=>{Object.assign(headPose,{Turn:0,Nod:0,Tilt:0});if(!skullMode)showEdges=false;orientHead()},
  restore:s=>{Object.assign(headPose,{Turn:s.Turn,Nod:s.Nod,Tilt:s.Tilt});showEdges=s.showEdges;orientHead()}}
 if(tab==='Expression'||tab==='Pose'&&subject==='Expression')return {key:'expression',label:'Reset expression',hint:'Reset the expression and head angle. Keeps the selected model, lighting and camera.',
  available:subject==='Expression',read:()=>({sex:faceState.sex,style:faceState.style,
   name:faceState.name,extra:structuredClone(cleanAdjustments(faceState.extra)),strength:faceState.strength,Turn:faceState.Turn,Nod:faceState.Nod,Tilt:faceState.Tilt}),
  reset:()=>{Object.assign(faceState,{name:'Neutral',extra:{},strength:145,Turn:0,Nod:0,Tilt:0});moveExpression()},
  restore:s=>{Object.assign(faceState,{name:s.name,extra:structuredClone(s.extra),strength:s.strength,Turn:s.Turn,Nod:s.Nod,Tilt:s.Tilt});moveExpression()}}
 return {key:'pose',label:'Reset pose to rest',hint:'Reset the active pose. Keeps the figure, camera and lighting. Photo Match returns to its normal view.',available:figure()||part()}
}
function readyForReset(action){return ready===subject&&!poseEditBlocked()&&action.available}
function currentResetUndo(action){
 const entry=resetUndo.get(action.key)
 return entry&&equalResetState(entry.after,action.read())?entry:null
}
function syncResetActions(){
 if(surfaceSelected){
  for(const id of ['#undo','#reset']){
   const from=independent.contentDocument.querySelector(id),to=$(id)
   to.disabled=from.disabled;to.title=from.title;to.dataset.tip=from.dataset.tip
   to.setAttribute('aria-label',from.getAttribute('aria-label'))
  }
  return
 }
 const action=getResetAction(),reset=$('#reset'),undoButton=$('#undo')
 reset.dataset.tip=action.label;reset.title=action.hint;reset.setAttribute('aria-label',action.label)
 reset.disabled=!readyForReset(action)
 const undoLabel=action.key==='pose'?'Undo last pose change':'Undo '+action.label.toLowerCase()
 undoButton.dataset.tip=undoLabel;undoButton.title=undoLabel;undoButton.setAttribute('aria-label',undoLabel)
 undoButton.disabled=!readyForReset(action)||(action.key==='pose'?!undo.length:!currentResetUndo(action))
 if(embedded)window.frameElement?.refreshDock?.()
}
for(const id of ['#undo','#reset','#camera'])$(id).addEventListener('click',e=>{
 if(!surfaceSelected)return
 e.stopImmediatePropagation()
 independent.contentDocument.querySelector(id).click()
},true)
$('#undo').onclick=()=>{
 const action=getResetAction()
 if(!readyForReset(action))return
 if(action.key==='pose'){undoPose();return}
 const entry=currentResetUndo(action)
 if(!entry){syncResetActions();return}
 resetUndo.delete(action.key);action.restore(entry.before);ui()
}
$('#reset').onclick=()=>{
 const action=getResetAction()
 if(!readyForReset(action))return
 if(action.key==='pose'){
  if(!Object.keys(cleanAdjustments(angles)).length)return
  const before={resetPose:JSON.stringify(angles),photo,matchView:frame==='Match'}
  undo.push(before);if(undo.length>40)undo.shift()
  angles={};refresh()
  if(before.matchView)before.afterView=perspectiveResetState()
  return
 }
 const before=action.read()
 action.reset(before)
 const after=action.read()
 if(!equalResetState(before,after)){action.commit?.(before,after);resetUndo.set(action.key,{before,after})}
 ui()
}
// Guard against applying an old reset undo after live sliders or camera edits.
document.addEventListener('input',()=>{if(resetUndo.size||tab==='Pose')syncResetActions()})
ctrl.addEventListener('change',()=>{if(tab==='Perspective'&&resetUndo.has('perspective'))syncResetActions()})

let url,file,capturing=false
const copyButton=$('#copy-image'),saveButton=$('#save')
let copyFeedbackTimer
function captureNotice(message){
 msg.textContent=message
 setTimeout(()=>{if(msg.textContent===message)msg.textContent=''},3200)
}
function canvasPNG(surface){
 return new Promise((resolve,reject)=>surface.toBlob(blob=>{
  if(blob)resolve(blob)
  else reject(Error('Could not create PNG. Try again.'))
 },'image/png'))
}
// Re-render at up to twice the CSS resolution (bounded by GPU limits and
// 4096 pixels), then immediately restore the interactive renderer. The
// higher resolution is never left active during normal use.
async function captureScene(maxSide=4096,requireDetail=true){
 if(ready!==subject||!model)throw Error('Wait for the model to load.')
 const exporting=model,revision=request
 syncStudio(true)
 await Promise.all([studioReady,refineMesh()])
 if(exporting!==model||revision!==request||ready!==subject)throw Error('The model changed. Try again.')
 if(tab!=='Perspective'&&canRefineBody()){
  if(!detailView.rows(model.geometry)){
   detailView.schedule(subject)
   await Promise.race([detailView.finish(),new Promise(resolve=>setTimeout(resolve,5000))])
   if(exporting!==model||revision!==request||ready!==subject||queued||drag)throw Error('Finish adjusting the pose, then try again.')
  }
 }else pose()
 if(requireDetail&&full?.userData.preview)throw Error('Full detail is not ready. Retry after the model loads.')
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h||surfaceLost)throw Error('The canvas is not available.')
 const previous=r.getPixelRatio(),gl=r.getContext()
 const dimensions=gl.getParameter(gl.MAX_VIEWPORT_DIMS)
 const limit=Math.min(maxSide,r.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
 const ratio=Math.min(Math.max(2,previous),limit/Math.max(w,h),dimensions[0]/w,dimensions[1]/h)
 const snapshot=document.createElement('canvas')
 try{
  if(ratio!==previous)r.setPixelRatio(ratio)
  renderStudio()
  const source=tab==='Perspective'?lab.exportCanvas():canvas
  snapshot.width=source.width;snapshot.height=source.height
  const context=snapshot.getContext('2d')
  if(!context)throw Error('PNG capture is unavailable.')
  context.drawImage(source,0,0)
 }finally{
  if(r.getPixelRatio()!==previous)r.setPixelRatio(previous)
  dirty=true
 }
 return snapshot
}
async function capturePNG(requireDetail=true){
 const peer=independent,stack=shell.classList.contains('stacked')
 if(peer&&(!peer.workspace?.capture||peer.style.visibility!=='visible'))throw Error('Wait for the other view to load.')
 const [right,left]=await Promise.all([captureScene(peer?2048:4096,requireDetail),peer?.workspace.capture(2048,requireDetail)])
 if(peer!==independent)throw Error('The study layout changed. Try again.')
 if(!left)return canvasPNG(right)
 const joined=document.createElement('canvas')
 const w=right.width,h=right.height
 joined.width=stack?w:2*w;joined.height=stack?2*h:h
 const context=joined.getContext('2d')
 if(!context)throw Error('PNG capture is unavailable.')
 context.drawImage(left,0,0,w,h);context.drawImage(right,stack?0:w,stack?h:0,w,h)
 return canvasPNG(joined)
}
function showPNG(blob,feedback=''){
 if(url)URL.revokeObjectURL(url)
 url=URL.createObjectURL(blob);file=new File([blob],'Luma-'+subject+'.png',{type:'image/png'})
 $('#out').src=url;$('#dl').href=url;$('#dl').download=file.name;$('#share').hidden=!navigator.canShare?.({files:[file]})
 $('#export-feedback').textContent=feedback;$('#export-feedback').hidden=!feedback
 $('#export').showModal()
}
function captureBusy(busy){
 capturing=busy
 saveButton.disabled=copyButton.disabled=busy
 copyButton.setAttribute('aria-busy',String(busy))
}
function copied(){
 clearTimeout(copyFeedbackTimer)
 copyButton.dataset.tip=copyButton.title='Copied PNG'
 copyButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4 10-10"/></svg>'
 captureNotice('Image copied to clipboard.')
 copyFeedbackTimer=setTimeout(()=>{
  copyButton.dataset.tip=copyButton.title='Copy PNG'
  copyButton.innerHTML='<svg aria-hidden="true"><use href="#i-copy"/></svg>'
 },2200)
}
saveButton.onclick=async()=>{
 if(capturing)return
 captureBusy(true)
 try{showPNG(await capturePNG(false))}
 catch(error){captureNotice(error.message||'PNG unavailable. Try again.')}
 finally{captureBusy(false)}
}
copyButton.onclick=async()=>{
 if(capturing)return
 captureBusy(true)
 const png=capturePNG()
 try{
  // Request clipboard access synchronously inside the click, even when the
  // full-detail image still needs to render. Safari requires user activation.
  if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error('Clipboard unavailable')
  await Promise.all([navigator.clipboard.write([new ClipboardItem({'image/png':png})]),png])
  copied()
 }catch(error){
  try{showPNG(await png,'Clipboard access is unavailable. Download the high-quality PNG instead.')}
  catch(captureError){captureNotice(captureError.message||'PNG unavailable. Try again.')}
 }finally{captureBusy(false)}
}
$('#share').onclick=async()=>{try{await navigator.share({files:[file]})}catch{}}
$('#close').onclick=()=>$('#export').close()
// Damped least-squares fit with bounded joint angles, multiple starting poses,
// perspective projection and per-landmark confidence.
function solveNormal(J,r,lambda){
 const n=J.length, dot=(a,b)=>{let q=0;for(let i=0;i<a.length;i++)q+=a[i]*b[i];return q}
 const A=J.map((a,i)=>[...J.map((b,j)=>dot(a,b)+(i==j?lambda:0)),-dot(a,r)])
 for(let k=0;k<n;k++){
  let row=A[k],pivot=row[k]
  for(let j=k;j<=n;j++)row[j]/=pivot
  for(let i=0;i<n;i++)if(i!=k){
   let h=A[i][k];if(h)for(let j=k;j<=n;j++)A[i][j]-=row[j]*h
  }
 }
 return A.map(row=>row[n])
}
const jointKeys=['L shoulder','R shoulder','L elbow','R elbow','L hand','R hand','L hip','R hip','L knee','R knee','L foot','R foot','Head']
const fitIds=[11,12,13,14,15,16,23,24,25,26,27,28,0]
let lastPose,variants=[],compareAmount=0
let fitMode='Hybrid',fitQuality=null,referenceSubject=''
// Each figure keeps its own pre-fit shape for the lifetime of this image.
const photoBuilds=new Map()
const refitFacing=()=>facing==='Auto'?0:facing==='Back'?-1:1
async function refitPhoto(p=lastPose){
 if(!p||poseLocked()||detecting||!human())return
 const ticket=++task,target=subject
 detecting=ticket
 msg.textContent='Refitting pose…'
 try{
  // Let the dialog close and the progress message paint before solving.
  await new Promise(resolve=>setTimeout(resolve,35))
  if(ticket!==task||subject!==target||poseLocked())return
  fitPhoto(p,p.flatPose,refitFacing())
  msg.textContent=''
 }catch(e){console.warn('Refit failed',e);msg.textContent='Could not refit. Check the reference points.'}
 finally{
  if(detecting===ticket)detecting=0
  if(ticket===task){
   if(!saveData&&canRefineBody())detailView.schedule(subject)
   ui()
  }
 }
}

function uprightPose(p){
 const q=p.image
 // A missing point is editable, but has no influence until placed.
 for(const id of fitIds){
  const v=q[id]
  if(Number.isFinite(v?.x)&&Number.isFinite(v?.y))continue
  const near=q[id===0?11:id>=23&&id<25?id-12:id<13?0:id-2]
  q[id]={x:near?.x||0,y:(near?.y||0)+(id===0?-.09:.09),visibility:0,missing:true}
 }
 if(p.inverted||[11,12,23,24].some(i=>q[i].missing)||q[11].y+q[12].y-q[23].y-q[24].y<.14)return p
 const flip=v=>v&&({...v,x:-v.x,y:-v.y})
 const out={...p,inverted:true,image:q.map(flip)}
 for(let i=0;i<q.length;i++)if(p[i])out[i]=flip(p[i])
 if(p.mask)out.mask={...p.mask,bits:p.mask.bits.slice().reverse()}
 if(p.contour)out.contour=p.contour.slice().reverse().map(row=>row&&[-row[1],-row[0]])
 return out
}
function classify(p){
 const q=p.image,w=Math.min(1,p.aspect)/2,h=Math.min(1,1/p.aspect)/2
 const inside=(id,margin=0)=>q[id]&&Math.abs(q[id].x)<w-margin&&Math.abs(q[id].y)<h-margin&&q[id].visibility>.27
 const hipLine=(q[23].y+q[24].y)/2
 const shoulders=(q[11].y+q[12].y)/2
 const hipVisible=inside(23,.012)&&inside(24,.012)&&hipLine<h*.91
 const enoughLeg=[25,26,27,28].filter(id=>inside(id,.012)).length>=3
 const cropped=!hipVisible||!enoughLeg
 return {hipVisible,inside,cropped}
}
// Project a small three-point palm frame through the actual animated arm.
// Compare knuckle direction and palm width to the detected hand in the photo.
function orientHands(p){
 for(let i=0;i<2;i++){
  const s=i?'R':'L',k=s+' ',a=s==='L'?1:-1,hand=p.hands?.[i],q=p.image
  const wrist=hand?.[0]||q[15+i],index=hand?.[5]||q[19+i],little=hand?.[17]||q[17+i]
  if(!index||!wrist||Math.abs(wrist.x)>Math.min(1,p.aspect)/2||Math.abs(wrist.y)>Math.min(1,1/p.aspect)/2||(!hand&&(wrist.visibility<.36||index.visibility<.35)))continue
  const paired=little&&(hand||little.visibility>.35)
  const mid=hand?.[9]||(paired?{x:(index.x+little.x)/2,y:(index.y+little.y)/2,z:0}:index)
  const size=Math.hypot(mid.x-wrist.x,mid.y-wrist.y)
  if(size<.008)continue
  const down=point((mid.x-wrist.x)/size,(mid.y-wrist.y)/size,0)
  const cross=paired?point(index.x-little.x,index.y-little.y,0).multiplyScalar(1/size):null
  let male=subject==='Male'
  function projected(x,y,z){
   let B=bind(s),v=point(a*x,y,z)
   arm(v,B,s,1,1,1,1);clavicle(v,B,s,1);torso(v);pelvic(v)
   v.y-=.5;v.applyAxisAngle(Y,-angles.Yaw*rad).applyAxisAngle(X,angles.Camera*rad)
   const f=angles.D/(angles.D-v.z)
   return point(v.x*f,-v.y*f,-v.z)
  }
  const origin=bind(s).wrist,pivot=projected(Math.abs(origin.x),origin.y,origin.z)
  const loss=()=>{
   let z=male?.063:.044,x=male?.247:.238
   let m=projected(x,.463,z).sub(pivot),len=Math.max(.002,Math.hypot(m.x,m.y))
   let err=(m.x/len-down.x)**2+(m.y/len-down.y)**2
   if(paired){
    let v=projected(x,.463,z+.019).sub(projected(x-.003,.469,z-.019))
    err+=(hand?.55:.14)*Math.min(2,(v.x/len-cross.x)**2+(v.y/len-cross.y)**2)
    if(hand)err+=.24*(v.z/len-clamp((index.z-little.z)/size,-1,1))**2
   }
   return err+.000009*(val(k+'wrist')**2+val(k+'side')**2)+.000003*val(k+'palm')**2
  }
  const keys=['wrist','side','palm'].map(t=>k+t)
  let best=Infinity,values
  for(let roll of [0,-95,95]){
   keys.forEach((key,j)=>angles[key]=j==2?roll:0)
   for(let step of [45,25,14,8,4,2,1])for(let [j,key] of keys.entries()){
    let max=[65,48,135][j],v=val(key),b=v,m=loss()
    for(let dir of [-1,1]){angles[key]=clamp(v+step*dir,-max,max);let d=loss();if(d<m){b=angles[key];m=d}}
    angles[key]=b
   }
   let err=loss();if(err<best){best=err;values=keys.map(val)}
  }
  keys.forEach((key,j)=>angles[key]=values[j])
 }
}

let cropMode='Auto'
// Head-space landmarks measured in the neutral mesh, with image constraints in
// the same coordinate system as the body fit. Keep identity and expression fixed.
function faceResidual(face,res,yaw,elev,D,scale,dx,dy){
 const male=subject==='Male',z=male?-.004:0
 const deformFace=activeBuild()?makeBodyField():null
 const transform=v=>{
  const restY=v.y
  pelvic(torso(head(v)))
  // Only points on the head take the build deformation. The other vectors
  // describe the rotation basis of the face detector.
  if(restY>.8&&deformFace)deformFace(v,0,restY,0)
  v.y-=.5
  return v.applyAxisAngle(Y,yaw).applyAxisAngle(X,elev)
 }
 const project=v=>{let a=transform(v),f=D/(D-a.z);return [a.x*f*scale+dx,-a.y*f*scale+dy]}
 const landmarks=[[1,0,.916,.101,1.25],[33,-.027,.935,.081,1],[263,.027,.935,.081,1],[152,0,.873,.088,.6],[61,-.015,.895,.092,.35],[291,.015,.895,.092,.35]]
 let eye=[]
 for(let [id,x,y,d,w] of landmarks){
  let a=project(point(x,y,d+z)),b=face.pts[id]
  if(id==33||id==263)eye.push(a)
  res.push(w*(a[0]-b[0]),w*(a[1]-b[1]))
 }
 const unit=([a,b])=>{let x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y)||1;return [x/l,y/l]}
 const target=unit([face.pts[33],face.pts[263]]),seen=unit(eye)
 res.push(.16*(seen[0]-target[0]),.16*(seen[1]-target[1]))
 if(face.matrix){
  const origin=transform(point())
  for(let i of [0,2]){
   let v=transform(i==0?point(1,0,0):point(0,0,1)).sub(origin)
   let w=i==2?.16:.1
   res.push(w*(v.x-face.matrix[0][i]),w*(v.y-face.matrix[1][i]),w*(v.z-face.matrix[2][i]))
  }
 }
}

// Estimate the direction of the foot independently of its placement.
// Heel-to-toe deltas are insensitive to body proportions. Project the same
// pivots and rotations as the displayed mesh, including the camera.
function footFrame(s,yaw,elev,D,scale){
 const b=bind(s),male=subject==='Male'
 const projected=(x,y,z)=>{
  const v=point(b.a*x,y,z)
  leg(v,b,s,1,1,1)
  shiftTrunk(v,y);pelvic(v);v.y-=.5
  v.applyAxisAngle(Y,yaw).applyAxisAngle(X,elev)
  const f=scale*D/(D-v.z)
  return [v.x*f,-v.y*f,v.z]
 }
 const heel=male?projected(.105,.016,-.054):projected(.074,.019,-.049)
 const toe=male?projected(.131,.01,.078):projected(.087,.012,.087)
 return toe.map((v,i)=>v-heel[i])
}
function footTargets(p,inside){
 return ['L','R'].map((s,i)=>{
  const h=29+i,t=31+i,q=p.image
  if(![27+i,h,t].every(k=>inside(k)&&q[k].visibility>.38))return null
  const x=q[t].x-q[h].x,y=q[t].y-q[h].y
  const depth=p[h]?.z-p[t]?.z
  if(Math.hypot(x,y)>.28||!Number.isFinite(depth))return null
  return {s,x,y,z:clamp(depth/1.66,-.14,.14),w:Math.min(q[t].visibility,q[h].visibility,q[27+i].visibility)}
 }).filter(Boolean)
}
function fitPhoto(p,flat=false,force=0){
 if(poseLocked())return
 const prior={angles,variants,lastPose,outlineResult,fitQuality,undo:undo.slice(),build:builds[subject]}
 let baseline
 try{
  if(human()){
   rememberBuild()
   const last=photoBuilds.get(subject)
   const same=last&&builds[subject].every((v,i)=>v===last.applied[i])
   baseline=same?last.baseline:builds[subject].slice()
   builds[subject]=baseline.slice()
  }else remember()
  fitReference(p,flat,force)
  if(baseline)photoBuilds.set(subject,{baseline,applied:builds[subject].slice()})
  referenceSubject=subject
 }catch(error){
  if(human())builds[subject]=prior.build
  ;({angles,variants,lastPose,outlineResult,fitQuality,undo}=prior)
  pose();throw error
 }
}
function fitReference(p,flat,force){
 p=uprightPose(p);lastPose=p
 let q=p.image
 const {cropped,hipVisible}=classify(p)
 const partial=cropMode=='Upper body'||(cropMode=='Auto'&&cropped)
 const hips=hipVisible||!partial,face=p.face||null
 const reversed=q[11].x<q[12].x
 if((reversed&&force===1)||(!reversed&&force===-1)){
  const copy=src=>{const a={...src};for(let i=11;i<=31;i+=2){a[i]=src[i+1];a[i+1]=src[i]}return a}
  q=copy(q);p={...copy(p),image:q,hands:p.hands?[p.hands[1],p.hands[0]]:undefined}
 }
 const {inside}=classify(p)
 const eyeFallback=!face&&q[2]?.visibility>.55&&q[5]?.visibility>.55&&q[2].x>q[5].x&&Math.hypot(q[2].x-q[5].x,q[2].y-q[5].y)>.018
 const confidence=i=>{
  if(!q[i]?.visibility)return 0
  if(partial&&((i>=25&&i<=32)||(!hips&&(i==23||i==24))||!inside(i)))return 0
  const outside=Math.abs(q[i].x)>Math.min(1,p.aspect)/2||Math.abs(q[i].y)>Math.min(1,1/p.aspect)/2
  return outside?0:clamp((q[i].visibility-.13)/.58,.015,1)
 }
 if(partial&&[0,11,12,13,14,15,16].filter(i=>confidence(i)>.1).length<3)throw Error('No pose detected. Include the shoulders and at least one arm.')
 const side=(q[11].x-q[12].x)*.55+(hips?(q[23].x-q[24].x)*.45:0)
 const rear=force?force<0:(side<-.012||side<0&&!face&&!eyeFallback),center=rear?180:0,sign=rear?-1:1
 let params=[['Yaw',center-96,center+96,75,center],['Camera',-38,38,22],['Lens',14,48,16,28],['Pelvic tilt',-34,34,21],['Pelvic pitch',-25,25,18],['Lean',-38,38,25],['Twist',-55,55,40],['Bow',-38,60,30],['Curve',-30,30,19],['Arch',-26,26,19],['Turn',-75,75,44],['Nod',-42,42,24],['Tilt',-38,38,24]]
 for(let s of ['L','R'])for(let j of (partial?[' hand']:[' hand',' foot']))for(let [k,l,h] of controls(s+j))if(!/wrist|palm|side|ankle|toe turn/.test(k))params.push([k,l,h, k.endsWith('shrug')?12:k.endsWith('roll')?50:85])
 if(face){
  params.push(['Neck',-24,24,18],['Forward',-15,35,18])
  for(let param of params)if(param[0]=='Tilt'){param[1]=-48;param[2]=48}
 }
 if(partial&&!hips)params=params.filter(([k])=>!k.startsWith('Pelvic'))
 const feet=partial||flat?[]:footTargets(p,inside)
 for(const {s} of feet)params.push([s+' ankle',-40,60,38],[s+' toe turn',-25,25,14])
 const targets=fitIds.map(i=>q[i]||{x:0,y:0})
 const weights=fitIds.map(i=>confidence(i)*(q[i]?.locked?4:q[i]?.edited?2:i==0?(face?.18:.5):1))
 // If both wrists collapse onto one visible hand, trust the better observed arm.
 for(const [i,j] of [[2,3],[4,5]]){
  if(Math.hypot(targets[i].x-targets[j].x,targets[i].y-targets[j].y)<.03){
   const weak=weights[i]<weights[j]?i:j
   // Similar confidence can indicate a real two-handed grip.
   if(weights[weak]<.7&&Math.abs(weights[i]-weights[j])>.12)weights[weak]*=.12
  }
 }
 // Keep the head anchor. Its lower weight is anatomical, not detection uncertainty.
 // A bent arm can project to the same pixels on either side of the skull.
 // Use relative depths, independent of camera distance and body translation.
 const overhead=!flat&&[0,1].every(i=>{
  const sh=q[11+i],el=q[13+i],wr=q[15+i],nose=q[0]
  return nose&&el.y<sh.y&&wr.y<sh.y&&wr.visibility>.27&&
   Math.hypot(wr.x-nose.x,wr.y-nose.y)<1.3*Math.hypot(sh.x-el.x,sh.y-el.y)&&
   [11,13,15].every(j=>Number.isFinite(p[j+i]?.z))
 })
 if(overhead)for(const limit of params)if(limit[0].endsWith(' roll')){limit[1]=-95;limit[2]=95}
 const cameraWeights=weights.map((w,i)=>Math.min(3,fitIds[i]===0?w:w*w))
 let fit
 function residual(){
  const sk=positions(),yaw=-angles.Yaw*rad,elev=angles.Camera*rad,D=.6/Math.tan(angles.Lens*rad/2)
  let u=0,v=0,x=0,y=0,total=0
  const pts=jointKeys.map((k,j)=>{
   let a=sk[k];a.y-=.5;a.applyAxisAngle(Y,yaw).applyAxisAngle(X,elev)
   let f=D/(D-a.z),h=a.x*f,l=-a.y*f,w=cameraWeights[j],t=targets[j]
   u+=h*w;v+=l*w;x+=t.x*w;y+=t.y*w;total+=w
   return [h,l,a.z]
  })
  if(total<1e-8)throw Error("No pose detected. Include the shoulders and hips.");u/=total;v/=total;x/=total;y/=total
  let a=0,b=0
  pts.forEach(([h,l],i)=>{let t=targets[i],w=cameraWeights[i];a+=w*((t.x-x)*(h-u)+(t.y-y)*(l-v));b+=w*((h-u)**2+(l-v)**2)})
  let scale=clamp(a/Math.max(1e-8,b),.3,partial?5.8:1.65),dx=x-u*scale,dy=y-v*scale
  fit={scale,dx,dy,D,partial}
  let res=[]
  // Compare projected bone directions independently of segment length.
  // Suppress foreshortened and poorly observed segments.
  for(const [i,j] of [[0,2],[1,3],[2,4],[3,5],[6,8],[7,9],[8,10],[9,11]]){
   const x=targets[j].x-targets[i].x,y=targets[j].y-targets[i].y
   const length=Math.hypot(x,y)
   if(length<.035||Math.min(weights[i],weights[j])<.2)continue
   const u=pts[j][0]-pts[i][0],v=pts[j][1]-pts[i][1]
   const n=Math.max(.02,Math.hypot(u,v))
   const w=.42*Math.min(.16,length)*Math.min(weights[i],weights[j])
   res.push(w*(u/n-x/length),w*(v/n-y/length))
  }
  for(const foot of feet){
   const [x,y,z]=footFrame(foot.s,yaw,elev,D,scale)
   res.push(.62*foot.w*(x-foot.x),.62*foot.w*(y-foot.y),.34*foot.w*(z-foot.z))
  }
  if(face){
   const facial=[]
   faceResidual(face,facial,yaw,elev,D,scale,dx,dy)
   // A face seen over a shoulder must not rotate the entire figure.
   const influence=partial?1:rear?.24:.58
   for(const v of facial)res.push(influence*v)
  }
  else if(eyeFallback){
   const eye=a=>{let v=pelvic(torso(head(point(a*.018,.935,.082))));v.y-=.5;v.applyAxisAngle(Y,yaw).applyAxisAngle(X,elev);return v.multiplyScalar(D/(D-v.z))}
   let v=eye(1).sub(eye(-1)),t=point(q[2].x-q[5].x,q[5].y-q[2].y,0).normalize();v.z=0;v.normalize()
   if(!rear)res.push(.065*(v.x-t.x),.065*(v.y-t.y))
  }
  if(!face&&q[7]&&q[8]&&q[0]&&confidence(0)>.35&&Math.min(q[7].visibility,q[8].visibility)>.28){
   const separation=Math.hypot(q[7].x-q[8].x,q[7].y-q[8].y)
   if(separation>.018){
    const gaze=Math.atan2(q[0].x-(q[7].x+q[8].x)/2,separation*.68)
    const forward=pelvic(torso(head(point(0,0,1)))).sub(pelvic(torso(head(point()))))
    forward.applyAxisAngle(Y,yaw).applyAxisAngle(X,elev)
    const weight=rear?.035:.053
    res.push(weight*(forward.x-Math.sin(gaze)),weight*(forward.z-Math.cos(gaze)))
   }
  }
  pts.forEach(([h,l,z],i)=>{
   let t=targets[i],w=weights[i],k=fitIds[i]
   const anchor=flat?1.7*w:w;res.push(anchor*(scale*h+dx-t.x),anchor*(scale*l+dy-t.y))
   if(!flat&&Number.isFinite(p[k]?.z))res.push(.17*confidence(k)*(t.edited?.25:1)*(z+p[k].z/1.66))
  })
  if(overhead){
   for(const [i,j,w] of [[0,1,.72],[2,0,.44],[3,1,.44],[6,7,.4],[2,3,.34]]){
    if(!Number.isFinite(p[fitIds[j]]?.z)||!Number.isFinite(p[fitIds[i]]?.z))continue
    const depth=(p[fitIds[j]].z-p[fitIds[i]].z)/1.66
    res.push(w*Math.min(weights[i],weights[j])*(pts[i][2]-pts[j][2]-depth))
   }
   res.push(.00065*angles.Twist)
  }
  for(let [k,,,range,zero=0] of params)res.push(.009*(angles[k]-zero)/range)
  for(let s of ['L ','R ']){
   let sideIdx=s=='L '?0:1
   const legTop=q[23+sideIdx],knee=q[25+sideIdx],foot=q[27+sideIdx],arm=q[11+sideIdx],el=q[13+sideIdx],wr=q[15+sideIdx]
   function straight(a,b,c){
    const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-b.x,ey=c.y-b.y
    return clamp(((dx*ex+dy*ey)/(Math.hypot(dx,dy)*Math.hypot(ex,ey)+1e-8)-.82)/.18)
   }
   if((face||overhead)&&Math.min(el.visibility,wr.visibility)>.27&&el.y<arm.y&&wr.y<arm.y&&Math.hypot(wr.x-(face?.pts[1][0]??q[0].x),wr.y-(face?.pts[1][1]??q[0].y))<.18){
    res.push(.9*Math.max(0,pts[4+sideIdx][2]-pts[12][2]+.086))
    res.push(.45*Math.max(0,pts[12][2]-pts[4+sideIdx][2]-.17))
    res.push(.0015*Math.max(0,75-Math.hypot(angles[s+'bend'],angles[s+'cross'])))
   }
   if(!partial&&[23,25,27].every(i=>confidence(i+sideIdx)>.2))res.push(.0028*straight(legTop,knee,foot)*angles[s+'knee'])
   if([11,13,15].every(i=>confidence(i+sideIdx)>.2))res.push(.001*straight(arm,el,wr)*Math.hypot(angles[s+'bend'],angles[s+'cross']))
   if(!partial&&knee.y<legTop.y-.06&&!rear&&knee.visibility>.3)res.push(.8*Math.max(0,.095+pts[6+sideIdx][2]-pts[8+sideIdx][2]))
   if(!partial&&knee.y<legTop.y-.06&&!rear&&knee.visibility>.3)res.push(.75*Math.max(0,.05+pts[6+sideIdx][2]-pts[10+sideIdx][2]))
   res.push(.0007*(angles[s+'shrug']-Math.max(0,angles[s+'lift']-60)*.1))
   res.push(.001*Math.max(0,Math.hypot(angles[s+'cross'],angles[s+'bend'])-140))
  }
  return res
 }
 const norm=r=>r.reduce((a,b)=>a+b*b,0)
 let results=[]
 const folded=!partial&&[0,1].some(i=>q[27+i].y-q[25+i].y<.09&&q[25+i].visibility>.5)
 if(folded)for(const limit of params){
  if(limit[0].endsWith(' knee'))limit[2]=154
  if(limit[0].endsWith(' hip'))limit[2]=135
 }
 for(let seed of (overhead?[0,-38,38,-68,68,46,-46,27,-27]:folded?[0,-38,38,-68,68,-84,84]:[0,-38,38,-68,68])){
  angles=Object.fromEntries(params.map(([k,,,range,zero])=>[k,zero||0]))
  angles.Yaw=center+seed
  angles['Pelvic tilt']=clamp(Math.atan2(sign*(q[24].y-q[23].y),Math.abs(q[23].x-q[24].x))/rad,-28,28)
  const lean=Math.atan2(sign*(q[23].x+q[24].x-q[11].x-q[12].x),q[23].y+q[24].y-q[11].y-q[12].y)/rad
  angles.Lean=clamp(lean-angles['Pelvic tilt'],-30,30)
  if(!hips){angles['Pelvic tilt']=0;angles.Lean=0}
  if(rear&&!face)angles.Turn=seed<=0?70:-70
  if(face){
   const L=face.pts[33],R=face.pts[263]
   angles.Tilt=clamp(Math.atan2(L[1]-R[1],R[0]-L[0])/rad-angles.Lean,-46,46)
   const gaze=Math.asin(clamp(face.matrix?.[0]?.[2]||0,-1,1))/rad
   angles.Turn=rear?(seed<=0?74:-74):clamp(seed+gaze,-70,70)
   angles.Bow=seed<0?18:-10
  }
  for(let i=0;i<2;i++){
   let s=i?'R ':'L ',a=sign*(i?-1:1),dir=(j,k)=>Math.atan2(a*(q[k+i].x-q[j+i].x),q[k+i].y-q[j+i].y)/rad
   let up=dir(11,13),legAngle=dir(23,25)
   angles[s+'lift']=clamp((up<-110?180:up)-19,-15,155)
   angles[s+'bend']=seed>0?65:10
   angles[s+'open']=clamp(legAngle-6,-22,68)
   angles[s+'hip']=legAngle>60||q[25+i].y<q[23+i].y?90:10
   angles[s+'turnout']=legAngle>30?42:0
   angles[s+'knee']=clamp(Math.abs(legAngle-dir(25,27)),5,122)
   if(Math.abs(seed)===84){
    angles[s+'hip']=105;angles[s+'knee']=145;angles[s+'open']=6;angles[s+'turnout']=0
   }
   if(partial){
    for(let key of ['hip','knee','open','turnout','ankle'])angles[s+key]=0
    if(!confidence(13+i)&&!confidence(15+i))angles[s+'lift']=0
   }
   if(angles[s+'lift']>100)angles[s+'shrug']=10
   if(seed<0)angles[s+'cross']=40
   if(face&&q[13+i].y<q[11+i].y&&q[15+i].y<q[11+i].y){
    angles[s+'cross']=seed<0?90:50;angles[s+'roll']=seed>0?-60:50;angles[s+'bend']=seed>0?82:45
   }
   if(overhead&&[27,46].includes(Math.abs(seed))){
    angles[s+'lift']=clamp(up-17,45,162)
    angles[s+'reach']=i?-20:25
    angles[s+'roll']=Math.abs(seed)===46?68:-65
    angles[s+'cross']=95
    angles[s+'bend']=92
   }
  }
  relax(24)
  let error=norm(residual())
  results.push({error,pose:{...angles,matched:1,inverted:!!p.inverted,...fit,aspect:p.aspect||.7}})
 }
 function relax(n){
  let lambda=.00001
  for(let iteration=0;iteration<n;iteration++){
   let r=residual(),cost=norm(r),orig={...angles}
   let J=params.map(([key])=>{angles[key]+=.25;let z=residual();angles[key]=orig[key];return z.map((x,i)=>(x-r[i])*4)})
   const step=solveNormal(J,r,lambda)
   params.forEach(([k,l,h],i)=>angles[k]=clamp(orig[k]+clamp(step[i],-21,21),l,h))
   let next=norm(residual())
   if(next>=cost){angles=orig;lambda*=5}else{lambda=Math.max(1e-7,lambda*.55);if(cost-next<1e-9)break}
  }
 }
 results.sort((a,b)=>a.error-b.error)
 if(human()&&fitMode!=='Pose only'){
  angles={...results[0].pose}
  const measure=()=>{residual();return projectJoints(positions(),jointKeys,{...angles,...fit})}
  const headSpan=()=>{
   const deform=makeBodyField()
   const v=(y,z)=>deform(pelvic(torso(head(point(0,y,z)))),0,y,0)
   const [a,b]=projectJoints({a:v(.979,.069),b:v(.873,.088)},['a','b'],{...angles,...fit})
   return Math.hypot(a.x-b.x,a.y-b.y)
  }
  fitBuild({body:builds[subject],measure,solve:solveNormal,target:targets,weights,partial,face,headSpan})
  for(const row of results){
   angles={...row.pose};relax(6);row.error=norm(residual());row.pose={...angles,...fit}
  }
  results.sort((a,b)=>a.error-b.error)
 }
 variants=results.map(r=>r.pose)
 angles={...variants[0]}
 // Infer gaze, ankle and wrist orientation only where distal points are visible.
 for(let i=0;i<2;i++){
  let s=i?'R ':'L '
  if(!partial&&!feet.some(f=>f.s===s[0])&&p[31+i]&&confidence(31+i)>.4){
   let t=p[31+i],a=p[27+i]
   let toe=q[31+i],ank=q[27+i]
   let slope=Math.atan2(toe.y-ank.y,Math.abs(toe.x-ank.x)+.012)/rad
   angles[s+'ankle']=clamp((slope-29)*.85,-22,50)
  }
 }
 variants[0]={...angles}
 for(let solution of variants){angles=solution;orientHands(p)}
 angles={...variants[0]}
 variants[0]={...angles};pose();alignTrunk(p)
 const first={...angles}
 outlineResult=null
 if(p.mask&&!flat&&!subject.startsWith('rig-')){
  try{
   const outlineParams=params.filter(([key])=>key!=='Lens'&&!/ankle|toe turn/.test(key)&&(!face||!['Turn','Tilt','Nod','Forward','Neck'].includes(key)))
   for(const range of [...controls('Waist'),...controls('Chest')])if(trunkKeys.includes(range[0])&&(!partial||hips||range[0].startsWith('Rib')))outlineParams.push(range)
   outlineParams.push(['scale',.3,partial?5.8:1.65],['dx',-2,2],['dy',-2,2])
   for(const side of ['L ','R ']){
    if(!partial&&!feet.some(f=>f.s===side[0]))outlineParams.push([side+'ankle',-40,60])
    if(!p.hands?.[side==='L '?0:1])outlineParams.push([side+'wrist',-65,65])
   }
   if(fitMode==='Match reference'&&human()){
    const adjustable=[3,4,10]
    if(hips)adjustable.push(5)
    for(const i of adjustable)outlineParams.push(['build:'+i,-100,100])
   }
   outlineResult=fitMask(p.mask,outlineParams,weights)
  }catch(error){
   angles=first;pose();console.warn('Outline unavailable. Retaining landmark fit.',error)
  }
 }
 variants[0]={...angles}
 const overlap=outlineResult?.after??(p.mask&&human()?raster(full.attributes.position.array,full.index.array,angles,p.mask).score:null)
 fitQuality=quality(projectJoints(positions(),jointKeys,angles),targets,weights,fitIds.map(i=>q[i]?.detected??q[i]?.visibility??0),overlap)
 view('Match')
}
let outlineResult=null
function fitMask(mask,params,weights){
 const original={...angles},surface=full.attributes.position.array,index=full.index.array
 const before=raster(surface,index,angles,mask).score
 if(before<.23||before>.997)return {before,after:before,original,subject}
 const working={...original},prior=builds[subject]?.slice()
 const shapeKeys=params.filter(([k])=>k.startsWith('build:')).map(([k])=>[k,+k.slice(6)])
 for(const [k] of params)working[k]??=0
 for(const [k,i] of shapeKeys)working[k]=prior[i]
 const sync=()=>{for(const [k,i] of shapeKeys)builds[subject][i]=working[k]}
 angles=working
 const ids=lite?subset:null,tri=lite?lite.index.array:index
 const buffer=new Float32Array((ids?ids.length:surface.length/3)*3)
 function shaped(out,indices){
  sync()
  writePoseVertices(out,indices)
  if(human())shapeSkin(out,base,indices)
  return out
 }
 const mesh=()=>({xyz:shaped(buffer,ids),index:tri})
 const sample=list=>shaped(new Float32Array(list.length*3),ids?list.map(i=>ids[i]):list)
 const joints=()=>{
  sync()
  const sk=positions()
  return jointKeys.flatMap(k=>sk[k].toArray())
 }
 try{
  refineOutline({mask,a:working,params,weights,joints,solve:solveNormal,mesh,sample})
  sync()
  for(const [k,i] of shapeKeys){builds[subject][i]=Math.round(builds[subject][i]);delete working[k]}
  pose()
  const after=raster(surface,index,working,mask).score
  if(after>before+.001)return {before,after,original,originalBuild:prior,finalBuild:builds[subject]?.slice(),subject}
 }catch(e){if(prior)builds[subject]=prior;throw e}
 if(prior)builds[subject]=prior
 angles=original;pose()
 return {before,after:before,original,subject}
}

function matchCamera(){
 const a=angles
 if(!a.matched||!figure()||frame!='Match')return
 const fraction=Math.max(1,a.aspect)*Math.min(1,stageAspect/a.aspect),W=panes.w,H=panes.h
 cam.fov=2*Math.atan(1/(2*a.D*a.scale*fraction))/rad
 const sign=a.inverted?-1:1
 cam.up.set(0,sign,0)
 cam.setViewOffset(W,H,-sign*a.dx*H*fraction,-sign*a.dy*H*fraction,W,H)
 const rot=point(0,0,a.D).applyAxisAngle(X,-a.Camera*rad).applyAxisAngle(Y,a.Yaw*rad)
 ctrl.target.set(0,.5,0);cam.position.copy(ctrl.target).add(rot);ctrl.update()
 cam.updateProjectionMatrix();dirty=true
}
function overlay(){
 let o=$('#reference')
 o.hidden=!!study||!(photo&&compareAmount&&figure()&&frame=='Match')
 if(!o.hidden){if(o.src!=photo)o.src=photo;o.style.opacity=compareAmount/100}
 else o.removeAttribute('src')
}
function modePicker(parent,refit){
 const group=el(parent,'div','','fitPicker')
 el(group,'strong','Photo fit')
 const menu=el(group,'select')
 menu.setAttribute('aria-label','Photo fit')
 const descriptions=['Match skeletal proportions and keep your physique.','Keep your model’s proportions and match the pose.','Match proportions and camera. Use the silhouette for body thickness when available.']
 const hint=el(group,'small')
 for(const m of modes)el(menu,'option',m)
 menu.value=fitMode
 const explain=()=>hint.textContent=descriptions[menu.selectedIndex]
 explain()
 menu.disabled=!!detecting||poseLocked()
 menu.onchange=()=>{
  if(detecting){menu.value=fitMode;return}
  fitMode=menu.value;explain()
  if(refit)refitPhoto()
 }
}
function editLandmarks(){
 if(!lastPose||poseLocked()||detecting)return
 const dialog=el(document.body,'dialog','','pointEditor')
 dialog.setAttribute('aria-label','Edit landmarks')
 const draft=structuredClone(lastPose),q=draft.image,sign=draft.inverted?-1:1
 const W=Math.min(1,draft.aspect),H=Math.min(1,1/draft.aspect)
 const top=el(dialog,'div','','editBar')
 el(top,'strong','Edit landmarks')
 btn(top,'Cancel',()=>dialog.close())
 const view=el(dialog,'div','','fitCanvas')
 view.style.aspectRatio=String(draft.aspect)
 view.style.width='min(100%, '+(draft.aspect*55)+'dvh)'
 const img=el(view,'img');img.src=photo;img.draggable=false;img.alt='Pose reference'
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 view.append(svg)
 const edges=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]]
 const lines=edges.map(()=>{const l=document.createElementNS(svg.namespaceURI,'line');svg.append(l);return l})
 const legend=el(dialog,'div','','fitLegend')
 for(const [text,color] of [['Reliable','#67e2ac'],['Uncertain','#ffcc62'],['Missing / obscured','#ff7373']])el(legend,'span',text).style.color=color
 const bar=el(dialog,'div','','editBar')
 const picker=el(bar,'select');picker.setAttribute('aria-label','Selected landmark')
 let selected=11
 const lock=btn(bar,'Lock',()=>{q[selected].locked=!q[selected].locked;draw()})
 const undoPoint=btn(bar,'Reset point',()=>{q[selected]={...(q[selected].original??lastPose.image[selected]),locked:false};draw()})
 el(dialog,'small','Drag a point or select it and tap the image. Locked points stay fixed as targets during refitting.')
 const footer=el(dialog,'div','','editBar')
 el(footer,'span','')
 btn(footer,'Refit pose',()=>{
  for(const i of fitIds)if(q[i].edited&&[15,16].includes(i)&&draft.hands)draft.hands[i-15]=null
  dialog.close();refitPhoto(draft)
 },true)
 const dots=new Map()
 const px=i=>clamp(.5+sign*q[i].x/W,.012,.988)*100+'%'
 const py=i=>clamp(.5+sign*q[i].y/H,.012,.988)*100+'%'
 function draw(){
  picker.value=String(selected)
  lock.textContent=q[selected].locked?'Unlock':'Lock'
  lock.setAttribute('aria-pressed',String(!!q[selected].locked))
  undoPoint.disabled=!!q[selected].locked
  for(const [i,b] of dots){
   const a=q[i],score=Math.abs(a.x)>W/2||Math.abs(a.y)>H/2?0:a.visibility
   b.style.left=px(i);b.style.top=py(i)
   b.style.backgroundColor=score>=.72?'#67e2ac':score>=.33?'#ffcc62':'#ff7373'
   b.classList.toggle('picked',i===selected)
   b.classList.toggle('fixed',!!a.locked)
  }
  edges.forEach(([a,b],i)=>{
   const line=lines[i]
   line.setAttribute('x1',px(a));line.setAttribute('y1',py(a))
   line.setAttribute('x2',px(b));line.setAttribute('y2',py(b))
   line.style.opacity=Math.min(q[a].visibility,q[b].visibility)>.33?1:.26
  })
 }
 function edit(x,y){
  const a=q[selected];if(a.locked)return
  a.original??={...a,locked:false}
  a.detected??=a.visibility
  a.x=sign*(clamp(x)-.5)*W;a.y=sign*(clamp(y)-.5)*H
  a.edited=true;a.missing=false;a.visibility=1;draw()
 }
 function move(e){
  const rect=view.getBoundingClientRect()
  edit((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height)
 }
 fitIds.forEach((i,j)=>{
  const name=jointKeys[j].replace('L ','Left ').replace('R ','Right ').replace('hand','wrist').replace('foot','ankle').replace('Head','Nose')
  el(picker,'option',name).value=i
  const b=btn(view,'',()=>{selected=i;draw()},false,name)
  b.setAttribute('aria-label',name);b.className='fitDot';dots.set(i,b)
  b.onpointerdown=e=>{e.stopPropagation();selected=i;b.setPointerCapture(e.pointerId);draw()}
  b.onpointermove=e=>{if(b.hasPointerCapture(e.pointerId))move(e)}
  b.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return
   e.preventDefault();selected=i
   edit(.5+sign*q[i].x/W+((e.key==='ArrowRight')-(e.key==='ArrowLeft'))/view.clientWidth,.5+sign*q[i].y/H+((e.key==='ArrowDown')-(e.key==='ArrowUp'))/view.clientHeight)
  }
 })
 view.onpointerdown=move
 picker.onchange=()=>{selected=Number(picker.value);draw()}
 dialog.onclose=()=>dialog.remove()
 draw();dialog.showModal()
}

function fittingControls(){
 if(!photo||!lastPose||!human()||poseLocked())return
 section('Reference match');box.id='reference-fit'
 {
  modePicker(box,true)
  const edits=row()
  btn(edits,'Edit landmarks',editLandmarks)
  btn(edits,'Refit pose',()=>refitPhoto())
  if(subject!==referenceSubject){
   el(box,'small','Refit to use the same landmarks on this figure.')
   return
  }
  if(fitQuality){
   const stats=el(box,'div','','fitStats')
   el(stats,'strong','Last fit')
   for(const [label,value] of fitQuality){el(stats,'span',label);el(stats,'b',value)}
   el(stats,'small','Joint error uses the long side of the image. Segment error compares visible lengths. Confidence averages all 13 original detections.')
  }
 }
 let line=row()
 btn(line,'Match view',()=>{if(!angles.matched){remember();angles={...variants[0]};pose()}view('Match')},frame=='Match')
 btn(line,'Alternate fit',()=>{if(variants.length){remember();let n=variants.findIndex(a=>a.Yaw===angles.Yaw);angles={...variants[(n+1)%variants.length]};refresh();view('Match')}})
 slider('Overlay',compareAmount,0,90,x=>{compareAmount=x;if(!angles.matched){angles={...variants[0]};pose()}view('Match')})
 options(['Auto view','Front','Back'],facing=='Auto'?'Auto view':facing,n=>{facing=n=='Auto view'?'Auto':n;refitPhoto()})
 const advanced=el(box,'details')
 el(advanced,'summary','Fit options')
 box=el(advanced,'div','','fine')
 const result=outlineResult
 if(result&&result.subject===subject){
  const pct=n=>(100*n).toFixed(1)+'%'
  const improved=result.after>result.before
  el(box,'small','Initial mask overlap · '+pct(result.before)+(improved?' → '+pct(result.after):' · Original fit retained'))
  if(improved){
   const buttons=row()
   for(const [title,fit] of [['Before outline',result.original],['Refined fit',variants[0]]]){
    btn(buttons,title,()=>{
     if(poseLocked())return
     if(human()){rememberBuild();builds[subject]=(title==='Before outline'?result.originalBuild:result.finalBuild).slice()}else remember()
     angles={...fit};pose();view('Match');ui()
    })
   }
  }
 }else if(!lastPose.mask)el(box,'small','No usable outline. Using joint landmarks.')
 options(['Auto','Upper body','Full body'],cropMode,n=>{cropMode=n;refitPhoto()})
 if(lastPose.face)el(box,'small','Face tracked · Tap the head to refine turn, chin angle and tilt.')
 const count=lastPose.hands?.filter(Boolean).length||0
 el(box,'small',(angles.partial?'Upper body · Legs at rest':'Full body')+' · '+(count?count+' hand'+(count==1?'':'s')+' tracked':'Wrist estimates only'))
 el(box,'small','Compare against the photo in Match view. Alternate fit cycles through five fitted solutions.')
}
let facing='Auto'
let task=0
// An explicit cancel owns the busy guard now; a late fit owns only its ticket.
function cancelPhotoFit(){const active=!!detecting;task++;detecting=0;return active}
document.addEventListener('paste',e=>{if((poseLocked()&&!comparing)||!['Pose','Studio'].includes(tab)||!figure())return;let f=Array.from(e.clipboardData?.files||[]).find(x=>x.type.startsWith('image/'));if(f){acceptPhoto(f);$('#upload')?.scrollIntoView({block:'start'})}})
const arrow=$('#beam'),caption=$('#bearing'),lamps=[],moves=new Map(),clothLightSides=[]
function sourceDirection(i){
 const v=sourceWorldDirection(i).applyQuaternion(cam.quaternion.clone().invert())
 if(isClothStudio()&&Math.abs(v.z)>1e-6)clothLightSides[i]=Math.sign(v.z)
 return v
}
const otherLamps=[]
function makeLamp(i,second=false){
 const lamp=!second&&i===0?$('#lamp'):$('#lamp').cloneNode(false)
 if(i||second){lamp.id=(second?'linked-lamp':'lamp')+i;main.append(lamp)}
 lamp.className='lamp';lamp.textContent=i+1
 lamp.onpointerdown=e=>{
  e.preventDefault();e.stopPropagation();lamp.setPointerCapture(e.pointerId)
  const v=sourceDirection(i)
  moves.set(e.pointerId,{d:lights[i],x:e.clientX,y:e.clientY,v,sign:isClothStudio()?clothLightSides[i]??1:v.z<0?-1:1})
  selected=i;ui()
 }
 lamp.onpointermove=e=>{
  const m=moves.get(e.pointerId);if(!m||m.d!==lights[i])return
  let d=m.d,radius=.355*Math.min(panes.w,panes.h)
  let x=m.v.x+(e.clientX-m.x)/radius,y=m.v.y-(e.clientY-m.y)/radius
  const len=Math.max(1,Math.hypot(x,y));x/=len;y/=len
  const v=point(x,y,m.sign*Math.sqrt(Math.max(0,1-x*x-y*y))).applyQuaternion(cam.quaternion)
  setLightDirection(d,v,isClothStudio());if(!isClothStudio())d.el=clamp(d.el,-89.9,89.9)
  adjustLight(d,i)
  if(i===selected)for(let field of panel.querySelectorAll('[data-light]')){field.value=d[field.dataset.light];field.nextElementSibling.value=field.value}
 }
 lamp.onlostpointercapture=lamp.onpointercancel=lamp.onpointerup=e=>moves.delete(e.pointerId)
 lamp.oncontextmenu=e=>e.preventDefault()
 lamp.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault();selected=i;let d=lights[i]
  const ax=e.key=='ArrowLeft'?-5:e.key=='ArrowRight'?5:0, ay=e.key=='ArrowUp'?5:e.key=='ArrowDown'?-5:0
  if(isClothStudio()){
   const a=labInputAngles(sourceDirection(i))
   const v=clothDirection(wrapLabAzimuth(a.az+ax),clamp(a.el+ay,-90,90)).applyQuaternion(cam.quaternion)
   setLightDirection(d,v,true)
  }else{
   d.az=((d.az+ax+540)%360)-180
   d.el=clamp(d.el+ay,-89,89)
  }
  adjustLight(d,i);ui()
 }
 return lamp
}
function lightHandle(){
 let active=tab=='Lights',w=panes.w,h=panes.h,R=Math.min(w,h)*.355
 caption.hidden=!active;arrow.style.display=active?'block':'none'
 let paths='',placed=[]
 for(let i=0;i<Math.max(lights.length,lamps.length);i++){
  let lamp=lamps[i]??=makeLamp(i),d=lights[i]
  lamp.hidden=!active||!d?.on
  const second=panes.dx||panes.dy
  if(otherLamps[i])otherLamps[i].hidden=lamp.hidden||!second
  if(lamp.hidden)continue
  let dir=sourceDirection(i),px=w/2+dir.x*R,py=h/2-dir.y*R,x=px,y=py
  for(let k=0;k<60&&placed.some(([a,b])=>Math.hypot(x-a,y-b)<43);k++){
   let dist=46+Math.floor(k/12)*43;x=clamp(px+Math.cos(k*2.4)*dist,24,w-24);y=clamp(py+Math.sin(k*2.4)*dist,45,h-50)
  }
  placed.push([x,y]);let dx=w/2-px,dy=h/2-py,len=Math.hypot(dx,dy)
  lamp.title='Light '+(i+1)+' · '+d.type;lamp.setAttribute('aria-label',lamp.title)
  lamp.style.cssText='left:'+x+'px;top:'+y+'px;--bulb:'+d.color+';outline:'+(selected===i?'2px solid white':'none')
  if(second){
   const other=otherLamps[i]??=makeLamp(i,true)
   other.hidden=false;other.title=lamp.title;other.setAttribute('aria-label',lamp.title)
   other.style.cssText=lamp.style.cssText
   other.style.left=(x+panes.dx)+'px';other.style.top=(y+panes.dy)+'px'
  }
  paths+='<g fill="none" stroke="'+d.color+'" stroke-width="'+(i===selected?2.5:1.5)+'"><path d="M'+x+' '+y+' L'+px+' '+py+'" stroke-dasharray="2 3"/><g transform="translate('+px+' '+py+') rotate('+Math.atan2(dy,dx)/rad+')"><path stroke-dasharray="'+(dir.z<0?'4 5':'10 3')+'" d="M0 0H'+len+'"/>'+(len>34?'<path d="M'+(len*.72-9)+' -6l10 6 -10 6"/>':'')+'</g></g>'
 }
 arrow.innerHTML=paths+((panes.dx||panes.dy)?'<g transform="translate('+panes.dx+' '+panes.dy+')">'+paths+'</g>':'')
 if(active){let d=lights[selected];caption.textContent='#'+(selected+1)+' '+d.type+' · '+(d.on?Math.round(d.az)+'° / '+Math.round(d.el)+'° · '+(sourceDirection(selected).z>=0?'Near':'Far'):'Off')}
}
function adjustLight(d,i=selected){
 if(renderLights()!==lights){dirty=true;return}
 const key=studioShadowsOff()?-1:lights.findIndex(l=>l.on&&l.power>0&&l.type!=='Point')
 if(key!==sources.findIndex(l=>l.castShadow)){relight();return}
 let l=sources[i]
 positionLight(l,d)
 l.color.set(d.color);l.intensity=lightIntensity(l,d)
 aimLight(l,d)
 if(useClothRoom())shade()
 else syncStudio()
 dirty=true;r.shadowMap.needsUpdate=true
}
const sessionKey=embedded?'luma-independent-reference':'luma-current-reference-v6'
let latestFile
function clearReference(){
 photoBuilds.clear()
 latestFile=null
 try{sessionStorage.removeItem(sessionKey)}catch{}
}
function keep(img){
 let c=document.createElement('canvas'),scale=Math.min(1,1440/Math.max(img.width,img.height))
 c.width=img.width*scale;c.height=img.height*scale;c.getContext('2d').drawImage(img,0,0,c.width,c.height)
 try{sessionStorage.setItem(sessionKey,JSON.stringify({subject,src:c.toDataURL('image/jpeg',.92)}));return true}catch{return false}
}
async function restore(){
 let item
 try{item=JSON.parse(sessionStorage.getItem(sessionKey))}catch{}
 if(item&&['Female','Male'].includes(item.subject))subject=item.subject
 await load()
 if(!photoSelection&&item?.src&&human()&&ready===subject){
  const raw=atob(item.src.split(',')[1])
  await estimate(new Blob([Uint8Array.from(raw,x=>x.charCodeAt(0))],{type:'image/jpeg'}),true)
 }
}

if(!embedded){
 const body=document.body,dock=$('#tabs'),head=inspector.querySelector('.inspector-head'),poseTab=toolButtons[0]
 body.classList.add('atelier')
 const symbols={
 Move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
 Rotate:'M3 10a9 9 0 1 1 2 8M3 4v6h6M9 12h6M12 9v6',
 Mirror:'M12 2v20M8 6 2 17h6zM16 6l6 11h-6z',
 Rig:'M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 9l9 1 9-1M12 10v5l-5 6m5-6 5 6',
 Grid:'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
 Focus:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 Anatomy:'M3 17q1-6 4-11l3-2 3 3-2 2-2-1-1 6q3-3 6 0c4-6 9-1 7 3q-6 6-18 0Z',
 Library:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
 Search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'}
 function icon(k){return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" aria-hidden="true"><path d="'+symbols[k]+'"/></svg>'}
 function action(parent,k,title,fn,label=false){let b=btn(parent,'',fn,false,title);b.innerHTML=icon(k)+(label?k:'');b.setAttribute('aria-label',title);return b}
 const grid=new T.GridHelper(5,50,0x929bb5,0x929bb5)
 grid.position.y=-.004;grid.material.transparent=true;grid.material.opacity=.16;grid.material.depthWrite=false;scene.add(grid)
 symbols.Environment='M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z'
 const rail=el(body,'div','','rail glass'),env=el(body,'div','','envTools glass')
 rail.setAttribute('role','toolbar');rail.setAttribute('aria-label','Figure tools')
 env.hidden=true;env.id='envTools';env.setAttribute('role','region');env.setAttribute('aria-label','Environment')
 const keys={}
 let showGrid=true,libraryOpen=false,priorHandles=false
 const perspectiveGrid=()=>tab==='Perspective'&&[...panel.querySelectorAll('button')].find(b=>b.textContent==='Grid')
 function environment(open){
  env.hidden=!open
  keys.Environment.classList.toggle('on',open)
  keys.Environment.setAttribute('aria-expanded',String(open))
  if(!open)return
  const original=box
  try{
   env.replaceChildren()
   const title=el(env,'div','','envHeading')
   el(title,'strong','Environment')
   btn(title,'×',()=>{environment(false);keys.Environment.focus()},false,'Close environment')
   box=env
   environmentFields()
   env.oninput=()=>{
    if(tab!=='Studio')return
    const other=panel.querySelector('.swatch')?.closest('section')
    if(!other)return
    const fields=other.querySelectorAll('input')
    env.querySelectorAll('input').forEach((input,i)=>{
     if(fields[i])fields[i].value=input.value
    })
    const values=other.querySelectorAll('code,output')
    env.querySelectorAll('code,output').forEach((output,i)=>{
     if(values[i])values[i].textContent=output.textContent
    })
   }
  }finally{box=original}
 }
 function focusStudio(){
  environment(false)
  if(body.classList.toggle('focused')){priorHandles=handles;handles=false}else handles=priorHandles
  ui();resize()
 }
 for(const k of ['Move','Rotate','Mirror','Rig','Grid','Environment','Focus']){
  const label=({Mirror:'Mirror pose',Rig:'Toggle joint handles',Focus:'Focus mode (Tab)',Grid:'Floor grid'})[k]||k
  keys[k]=action(rail,k,label,()=>{
   if(k==='Focus')return focusStudio()
   if(k==='Environment')return environment(env.hidden)
   if(k==='Grid'){
    const native=perspectiveGrid()
    if(native)native.click()
    else showGrid=!showGrid
    refreshTools();dirty=true;return
   }
   if(k==='Mirror')return mirrorPose()
   mainJoints.cancel()
   if(k==='Rig')handles=!handles
   else{modeTool=k;handles=true}
   const top=inspector.scrollTop
   ui();inspector.scrollTop=top
  })
 }
 keys.Environment.setAttribute('aria-controls',env.id)
 environment(false)
 document.addEventListener('pointerdown',e=>{
  if(!env.hidden&&!env.contains(e.target)&&!keys.Environment.contains(e.target))environment(false)
 },true)
 const exit=btn(body,'Exit focus',focusStudio);exit.className='exitFocus'
 document.addEventListener('keydown',e=>{
  if($('dialog[open]'))return
  if(e.key==='Escape'&&!env.hidden){e.stopImmediatePropagation();environment(false);keys.Environment.focus();return}
  if(e.key==='Escape'&&body.classList.contains('focused')){e.stopImmediatePropagation();focusStudio();return}
  if(e.key==='Tab'&&!e.shiftKey&&(body.classList.contains('focused')||e.target===body||e.target===canvas||e.target.matches('button:focus:not(:focus-visible)'))){e.preventDefault();focusStudio()}
 },true)
 const anat=toolButtons.find(b=>b.dataset.tool==='Anatomy')
 anat.innerHTML=icon('Anatomy')+'Anatomy'
 poseTab.after(anat)
 const lib=action(dock,'Library','Library',()=>{
  if(tab!=='Pose'||inspector.hidden)poseTab.click()
  libraryOpen=!libraryOpen
  showInspector(true);ui();inspector.scrollTop=0
 },true)
 for(const b of toolButtons)b.addEventListener('click',()=>{
  if(libraryOpen&&b===poseTab)showInspector(true)
  libraryOpen=false
  refreshTools()
 })
 const help=el(body,'div','','helpLine')
 help.innerHTML='<b>Drag</b> Orbit &nbsp; · &nbsp; <b>Scroll</b> Zoom &nbsp; · &nbsp; <b>Tab</b> Focus'
 refreshTools=()=>{
  if(tab!=='Pose'||comparing)libraryOpen=false
  const enabled=canPoseHere()&&(figure()||part())&&ready===subject&&!poseEditBlocked()&&!detecting
  const native=perspectiveGrid()
  grid.visible=showGrid&&!native&&!comparing&&!body.classList.contains('focused')&&!studyHead()
  for(const [k,b] of Object.entries(keys)){
   if(['Rig','Rotate','Move','Mirror'].includes(k))b.disabled=!enabled||(k==='Mirror'&&!figure())
   if(['Grid','Rig','Move','Rotate'].includes(k)){
    const on=k==='Grid'?(native?native.classList.contains('active'):grid.visible):enabled&&handles&&(k==='Rig'||k===modeTool)
    b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
   }
  }
  if(!env.hidden)environment(true)
  lib.classList.toggle('chosen',libraryOpen)
  for(const b of toolButtons)b.classList.toggle('chosen',!libraryOpen&&(b.dataset.tool===tab||b===toolButtons[1]&&tab==='Expression'))
  if(libraryOpen){
   $('#tool-title').textContent='Library'
   poseTab.setAttribute('aria-expanded','false')
   poseTab.removeAttribute('aria-current')
  }
  lib.setAttribute('aria-pressed',String(libraryOpen))
  for(const sec of panel.children){
   const name=sec.dataset.label||sec.querySelector('h3')?.textContent
   sec.classList.toggle('filtered',libraryOpen&&!['Subject','Saved on this device'].includes(name))
   if(libraryOpen&&sec.classList.contains('folded')&&!sec.classList.contains('filtered'))sec.querySelector('.disclosure')?.click()
  }

 }
 new ResizeObserver(resize).observe(canvas.parentNode)
}

preset(studioPreset)
if(embedded)initSurface().catch(error=>{console.error(error);msg.textContent='Surface could not load. Relink and try again.';window.frameElement?.studyReady?.()})
else{ui();restore()}
