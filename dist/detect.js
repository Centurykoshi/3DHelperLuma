import {personMask} from './silhouette.js'
let pending
async function start(){
 const {PoseLandmarker}=await import('./vision/vision.js')
 const url=name=>new URL('./vision/'+name,import.meta.url).href
 const model=await fetch(url('full.task'))
 if(!model.ok)throw Error('Model file unavailable')
 return PoseLandmarker.createFromOptions({wasmLoaderPath:url('vision_wasm_internal.js'),wasmBinaryPath:url('vision_wasm_internal.wasm')},{baseOptions:{modelAssetBuffer:new Uint8Array(await model.arrayBuffer()),delegate:'CPU'},runningMode:'IMAGE',outputSegmentationMasks:true,minPoseDetectionConfidence:.36,minPosePresenceConfidence:.36})
}
let alternate
async function build(){
 await new Promise((resolve,reject)=>{let s=document.createElement('script');s.src='./move/tf.js';s.onload=resolve;s.onerror=reject;document.head.append(s)})
 await tf.setBackend('cpu');return tf.loadGraphModel('./move/model.json')
}
const ids=[11,12,13,14,15,16,23,24,25,26,27,28]
function frame(img,pad,mirror,flat){
 let c=document.createElement('canvas'),r=flat?192:Math.min(1280,Math.max(img.width,img.height)),f=r/(Math.max(img.width,img.height)*(1+pad*2))
 let w=img.width*f,h=img.height*f
 c.width=flat?r:Math.round(w*(1+pad*2));c.height=flat?r:Math.round(h*(1+pad*2))
 let ctx=c.getContext('2d');ctx.fillStyle=flat?'#000':'#888';ctx.fillRect(0,0,c.width,c.height)
 if(mirror){ctx.translate(c.width,0);ctx.scale(-1,1)}
 ctx.drawImage(img,(c.width-w)/2,(c.height-h)/2,w,h)
 return {c,u:c.width/f/Math.max(img.width,img.height),v:c.height/f/Math.max(img.width,img.height)}
}
function unpack(points,world,flip,u,v){
 let result=[],screen=[]
 for(let i of [...ids,0,2,5,7,8,17,18,19,20,21,22,29,30,31,32]){
  let j=flip&&i!==0?(i==2||i==5?7-i:i+(i%2?1:-1)):i,b=points[j],a=world?.[j];if(!b)continue;let visibility=b.visibility??1
  screen[i]={x:(b.x-.5)*u*(flip?-1:1),y:(b.y-.5)*v,z:0,visibility}
  result[i]=a?{x:a.x*(flip?-1:1),y:a.y,z:a.z,visibility}:screen[i]
 }
 result.image=screen;result.flatPose=!world
 return result
}
function consensus(candidates){
 if(!candidates.length)throw Error('No pose detected. Try a clearer photo showing the torso.')
 let p=[],screen=[]
 for(let i of [...ids,0,2,5,7,8,17,18,19,20,21,22,29,30,31,32]){
  const valid=candidates.filter(c=>c.image[i]&&Number.isFinite(c.image[i].x))
  if(!valid.length)continue
  let best=-1,winner
  for(let a of valid){
   const b=a.image[i]
   let score=b.visibility**1.4*valid.reduce((sum,c)=>sum+c.image[i].visibility*Math.exp(-16*Math.hypot(b.x-c.image[i].x,b.y-c.image[i].y)),0)
   if(score>best){winner=a;best=score}
  }
  let anchor=winner.image[i],x=0,y=0,sum=0,conf=0
  for(let c of valid){
   let q=c.image[i],r=Math.hypot(anchor.x-q.x,anchor.y-q.y)
   let weight=q.visibility*q.visibility*Math.exp(-36*r)
   x+=weight*q.x;y+=weight*q.y;sum+=weight;conf+=weight*q.visibility
  }
  let visibility=sum?conf/sum:0
  if(valid.length>1&&valid.every(c=>c===winner||Math.hypot(c.image[i].x-anchor.x,c.image[i].y-anchor.y)>.09))visibility*=.58
  screen[i]={x:sum?x/sum:anchor.x,y:sum?y/sum:anchor.y,visibility,z:0}
  p[i]=winner.flatPose?screen[i]:{...winner[i],visibility}
 }
 p.image=screen;p.flatPose=candidates[0].flatPose;p.passes=candidates.length
 return p
}
function edges(mask,w,h){
 const contour=[]
 for(let y=0;y<h;y++){
  let a=0,b=w-1
  while(a<w&&mask[y*w+a]<.5)a++
  while(b>a&&mask[y*w+b]<.5)b--
  contour.push(b-a<.06*w?null:[(a-w/2)/Math.max(w,h),(b-w/2)/Math.max(w,h)])
 }
 return contour
}

export async function detect(img,progress=()=>{}){
 let passes=[],engine,contour=null,maskData=null
 try{
  const init=pending??=start().catch(e=>{if(pending===init)pending=null;throw e})
  let startup
  try{
   engine=await Promise.race([init,new Promise((_,reject)=>{
    startup=setTimeout(()=>reject(Error('3D startup timed out')),15000)
   })])
  }finally{clearTimeout(startup)}
  let attempt=0;for(let [pad,flip] of [[0,false],[.17,false],[.04,true],[0,true],[.12,true],[.07,false]]){
   progress("3D",++attempt)
   await new Promise(r=>setTimeout(r,12))
   let {c,u,v}=frame(img,pad,flip,false),a=engine.detect(c)
   if(a.segmentationMasks?.length){
    try{let mask=a.segmentationMasks[0];if(attempt===1&&a.worldLandmarks?.length){
     const data=mask.getAsFloat32Array()
     contour=edges(data,mask.width,mask.height)
     maskData=personMask(data,mask.width,mask.height)
    }}
    catch(e){console.warn('Outline unavailable',e)}finally{a.segmentationMasks.forEach(m=>m.close())}
   }
   if(a.worldLandmarks?.length)passes.push(unpack(a.landmarks[0],a.worldLandmarks[0],flip,u,v))
  }
  if(passes.length&&Math.max(...passes.map(a=>ids.reduce((n,i)=>n+a[i].visibility,0)))>2.6){let p=consensus(passes);p.contour=contour;p.mask=maskData;return p}
 }catch(error){console.warn(error);if(engine){try{engine.close()}catch{}pending=null}}
 passes=[]
 const model=await(alternate??=build().catch(e=>{alternate=null;throw e}))
 for(let [pad,flip] of [[0,false],[.08,true],[.16,false]]){
  progress('2D',passes.length+1)
  await new Promise(r=>setTimeout(r,12))
  let {c,u,v}=frame(img,pad,flip,true)
  let tensor=tf.tidy(()=>model.predict(tf.browser.fromPixels(c).expandDims(0)))
  let rows=(await tensor.array())[0];tensor.dispose();if(rows.length==1)rows=rows[0]
  if(rows.filter(a=>a[2]>.24).length<5)continue
  let pts=[]
  for(let i=5;i<=16;i++){let [y,x,visibility]=rows[i];pts[i<11?i+6:i+12]={x,y,visibility}}
  for(let [i,id] of [[0,0],[1,2],[2,5],[3,7],[4,8]]){let [y,x,visibility]=rows[i];pts[id]={x,y,visibility}}
  passes.push(unpack(pts,null,flip,u,v))
 }
 return consensus(passes)
}

// Run a local hand detector on wrist-centred crops, keeping image coordinates in
// the same scale as the body model. Reject detections belonging to the other arm.
let handEngine
async function createHands(){
 const {HandLandmarker}=await import('./vision/vision.js')
 const url=file=>new URL('vision/'+file,import.meta.url).href
 const response=await fetch(url('hand.task'))
 if(!response.ok)throw Error('Hand model unavailable')
 return HandLandmarker.createFromOptions({wasmLoaderPath:url('vision_wasm_internal.js'),wasmBinaryPath:url('vision_wasm_internal.wasm')},{baseOptions:{modelAssetBuffer:new Uint8Array(await response.arrayBuffer()),delegate:'CPU'},numHands:2,minHandDetectionConfidence:.3,minHandPresenceConfidence:.3,runningMode:'IMAGE'})
}
export function associate(p,hands){
 p.hands=[null,null]
 const candidates=[]
 for(let i=0;i<2;i++){
  let w=p.image[15+i],e=p.image[13+i]
  if(!w||!e||w.visibility<.2)continue
  let reach=Math.hypot(w.x-e.x,w.y-e.y)
  for(let h of hands){
   let error=Math.hypot(h[0].x-w.x,h[0].y-w.y)
   if(error<Math.max(.036,reach*.46))candidates.push({i,h,error})
  }
 }
 for(let {i,h} of candidates.sort((a,b)=>a.error-b.error)){
  if(p.hands[i]||p.hands.some(b=>b&&Math.hypot(b[0].x-h[0].x,b[0].y-h[0].y)<.017))continue
  p.hands[i]=h
  const wrist=p.image[15+i]
  wrist.x=.2*wrist.x+.8*h[0].x;wrist.y=.2*wrist.y+.8*h[0].y;wrist.visibility=Math.max(.85,wrist.visibility)
 }
 return p
}
export async function detectHands(img,p){
 const output=[],size=Math.max(img.width,img.height)
 try{
  const detector=await (handEngine??=createHands().catch(e=>{handEngine=null;throw e}))
  let canvas=document.createElement('canvas');canvas.width=canvas.height=384
  let ctx=canvas.getContext('2d')
  for(let i=0;i<2;i++){
   const w=p.image[15+i],e=p.image[13+i]
   if(w.visibility<.18)continue
   const x=w.x*size+img.width/2,y=w.y*size+img.height/2,vx=(w.x-e.x)*size,vy=(w.y-e.y)*size
   if(x<0||y<0||x>img.width||y>img.height)continue
   for(let extra of [1,1.52]){
    let side=Math.min(size,Math.max(.125*size,Math.min(.65*size,Math.hypot(vx,vy)*2.1))*extra)
    let left=x+vx*.2-side/2,top=y+vy*.2-side/2
    ctx.fillStyle='#444';ctx.fillRect(0,0,384,384);ctx.drawImage(img,left,top,side,side,0,0,384,384)
    let result=detector.detect(canvas)
    for(let marks of result.landmarks)output.push(marks.map(b=>({x:(left+b.x*side-img.width/2)/size,y:(top+b.y*side-img.height/2)/size,z:b.z*side/size})))
    if(result.landmarks.length)break
   }
  }
 }catch(e){console.warn('Using body hand points',e)}
 return associate(p,output)
}
let faceEngine
async function createFace(){
 const {FaceLandmarker}=await import('./vision/vision.js')
 const url=f=>new URL('vision/'+f,import.meta.url).href
 const res=await fetch(url('face.task'))
 if(!res.ok)throw Error('Face asset missing')
 return FaceLandmarker.createFromOptions({wasmLoaderPath:url('vision_wasm_internal.js'),wasmBinaryPath:url('vision_wasm_internal.wasm')},{baseOptions:{modelAssetBuffer:new Uint8Array(await res.arrayBuffer()),delegate:'CPU'},runningMode:'IMAGE',outputFacialTransformationMatrixes:true,numFaces:1,minFaceDetectionConfidence:.4})
}
export async function detectFace(img,p){
 try{
  const detector=await(faceEngine??=createFace().catch(e=>{faceEngine=null;throw e}))
  // Full-length references often leave the face too small for a whole-frame
  // detection. Try a native-resolution crop around the predicted nose first.
  const q=p.image,nose=q[0],size=Math.max(img.width,img.height)
  const distance=(a,b)=>q[a]&&q[b]?Math.hypot(q[a].x-q[b].x,q[a].y-q[b].y):0
  const radius=clampSize(Math.max(distance(2,5)*7,distance(7,8)*3,distance(11,12)*1.15))
  function clampSize(n){return Math.min(.8,Math.max(.14,n))}
  const frames=[]
  if(nose?.visibility>.3&&radius<.76){
   const c=document.createElement('canvas');c.width=c.height=512
   const ctx=c.getContext('2d'),side=radius*size
   ctx.fillStyle='#888';ctx.fillRect(0,0,512,512)
   ctx.drawImage(img,img.width/2+nose.x*size-side/2,img.height/2+nose.y*size-side/2,side,side,0,0,512,512)
   frames.push({c,u:radius,v:radius,x:nose.x,y:nose.y})
  }
  frames.push(frame(img,0,false,false))
  for(const {c,u,v,x=0,y=0} of frames){
   const result=detector.detect(c),landmarks=result.faceLandmarks?.[0]
   if(!landmarks)continue
   const pts={}
   for(let k of [1,10,33,263,61,291,152,234,454]){
    const b=landmarks[k];pts[k]=[(b.x-.5)*u+x,(b.y-.5)*v+y]
   }
   if(nose?.visibility>.3&&Math.hypot(pts[1][0]-nose.x,pts[1][1]-nose.y)>Math.min(.135,.32*radius))continue
   const m=result.facialTransformationMatrixes?.[0]?.data
   let matrix=null
   if(m?.length===16&&Array.from(m).every(Number.isFinite)){
    const col=Math.abs(m[14])>Math.abs(m[11])
    matrix=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>m[col?4*j+i:4*i+j]))
   }
   p.face={pts,matrix}
   return
  }
 }catch(e){console.warn('Using pose landmarks for head orientation',e)}
}
