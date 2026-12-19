// Labels and feathering are encoded against the full body vertex order.
export const muscleInfo=[
 null,
 {name:'Left deltoid',cue:'Shoulder cap. Follow it from the collarbone and shoulder blade to the outside of the upper arm.',color:'#c46775'},
 {name:'Right deltoid',cue:'Shoulder cap. Follow it from the collarbone and shoulder blade to the outside of the upper arm.',color:'#c46775'},
 {name:'Left biceps brachii',cue:'Front upper-arm belly. It bends the elbow and helps turn the palm up.',color:'#c68d51'},
 {name:'Right biceps brachii',cue:'Front upper-arm belly. It bends the elbow and helps turn the palm up.',color:'#c68d51'},
 {name:'Left triceps brachii',cue:'Back upper-arm belly. It straightens the elbow.',color:'#a34d57'},
 {name:'Right triceps brachii',cue:'Back upper-arm belly. It straightens the elbow.',color:'#a34d57'},
 {name:'Left quadriceps',cue:'Front thigh. The visible quadriceps work together to straighten the knee.',color:'#c4965c'},
 {name:'Right quadriceps',cue:'Front thigh. The visible quadriceps work together to straighten the knee.',color:'#c4965c'},
 {name:'Left hamstrings',cue:'Back of the thigh. They bend the knee and help extend the hip.',color:'#92536e'},
 {name:'Right hamstrings',cue:'Back of the thigh. They bend the knee and help extend the hip.',color:'#92536e'},
 {name:'Left gastrocnemius',cue:'Upper calf. Its two heads help raise your heel and bend the knee.',color:'#8166a3'},
 {name:'Right gastrocnemius',cue:'Upper calf. Its two heads help raise your heel and bend the knee.',color:'#8166a3'},
 {name:'Left tibialis anterior',cue:'Front-outside of the shin. It lifts the forefoot toward the shin.',color:'#64899a'},
 {name:'Right tibialis anterior',cue:'Front-outside of the shin. It lifts the forefoot toward the shin.',color:'#64899a'},
 {name:'Left trapezius',cue:'Broad upper-back muscle that helps move and steady the shoulder blade.',color:'#a9785e'},
 {name:'Right trapezius',cue:'Broad upper-back muscle that helps move and steady the shoulder blade.',color:'#a9785e'},
 {name:'Left external oblique',cue:'Side of the abdomen. It helps rotate and bend the trunk.',color:'#ba7e73'},
 {name:'Right external oblique',cue:'Side of the abdomen. It helps rotate and bend the trunk.',color:'#ba7e73'},
 {name:'Left gluteus maximus',cue:'Back of the hip. It drives hip extension, for example when you rise from a squat.',color:'#aa718b'},
 {name:'Right gluteus maximus',cue:'Back of the hip. It drives hip extension, for example when you rise from a squat.',color:'#aa718b'},
 {name:'Left pectoralis major',cue:'Front of the upper chest. It draws the upper arm inward and across the torso.',color:'#c0766d'},
 {name:'Right pectoralis major',cue:'Front of the upper chest. It draws the upper arm inward and across the torso.',color:'#c0766d'},
 {'name': 'Left sternocleidomastoid', 'cue': 'Runs from below the ear to the upper chest. It helps turn and tilt the head.', 'color': '#ab7887'},
 {'name': 'Right sternocleidomastoid', 'cue': 'Runs from below the ear to the upper chest. It helps turn and tilt the head.', 'color': '#ab7887'},
 {'name': 'Left brachioradialis', 'cue': 'Thumb side of the forearm. It bends the elbow.', 'color': '#d19357'},
 {'name': 'Right brachioradialis', 'cue': 'Thumb side of the forearm. It bends the elbow.', 'color': '#d19357'},
 {'name': 'Left flexor carpi radialis', 'cue': 'Front of the forearm. It bends the wrist toward the palm and thumb side.', 'color': '#bf8e80'},
 {'name': 'Right flexor carpi radialis', 'cue': 'Front of the forearm. It bends the wrist toward the palm and thumb side.', 'color': '#bf8e80'},
 {'name': 'Left extensor digitorum', 'cue': 'Back of the forearm. It helps straighten the four fingers.', 'color': '#846184'},
 {'name': 'Right extensor digitorum', 'cue': 'Back of the forearm. It helps straighten the four fingers.', 'color': '#846184'},
 {'name': 'Left rectus abdominis', 'cue': 'Vertical front of the abdomen. It bends the trunk forward.', 'color': '#ac715d'},
 {'name': 'Right rectus abdominis', 'cue': 'Vertical front of the abdomen. It bends the trunk forward.', 'color': '#ac715d'},
 {'name': 'Left latissimus dorsi', 'cue': 'Broad side of the back. It draws the upper arm down and back.', 'color': '#956c87'},
 {'name': 'Right latissimus dorsi', 'cue': 'Broad side of the back. It draws the upper arm down and back.', 'color': '#956c87'}
]
export function readMuscleMap(buffer,count){
 if(!(buffer instanceof ArrayBuffer)||!Number.isSafeInteger(count)||count<=0||
   buffer.byteLength!==8+count*2)return
 const view=new DataView(buffer)
 if(view.getUint32(0)!==0x4c4d5331||view.getUint32(4,true)!==count)return
 const marks=new Uint8Array(buffer,8)
 const totals=new Uint32Array(muscleInfo.length)
 for(let i=0;i<marks.length;i+=2){
  const id=marks[i],a=marks[i+1]
  if(id>=muscleInfo.length||(id===0)!==(a===0))return
  if(a>=104)totals[id]++
 }
 if(totals.subarray(1).some(n=>n<24))return
 return marks
}
export function paintMuscles(T,geometry,marks,selected=0){
 const count=geometry.attributes.position.count
 if(!marks||marks.length!==count*2)return false
 const cool=new T.Color('#a4a7aa'),base=muscleInfo.map(info=>new T.Color(info?.color||'#a4a7aa'))
 const chosen=new T.Color('#ffe2a0'),c=new T.Color()
 let a=geometry.getAttribute('color')
 if(!a||a.count!==count){
  a=new T.BufferAttribute(new Float32Array(count*3),3);geometry.setAttribute('color',a)
 }
 const out=a.array
 for(let i=0;i<count;i++){
  const id=marks[i*2],op=marks[i*2+1]/255
  c.copy(cool)
  if(id)c.lerp(selected===id?chosen:base[id],op)
  c.toArray(out,i*3)
 }
 a.needsUpdate=true
 return true
}
function opaqueVisible(obj){
 if(!obj.material)return true
 return [obj.material].flat().some(m=>m.visible!==false&&(!m.transparent||m.opacity>=.95))
}
function renderableBranches(root,out,depth=0){
 if(!root?.visible||depth>16)return
 if(root.isMesh&&opaqueVisible(root))out.push(root)
 for(const child of root.children)renderableBranches(child,out,depth+1)
}
export function pickStudyLocation(T,raycaster,body,marks){
 if(!body||!marks||!body.geometry?.attributes.position)return null
 const candidates=[]
 renderableBranches(body,candidates)
 const hit=raycaster.intersectObjects(candidates,false).find(h=>h.face)
 if(hit?.object!==body||!hit.face||!opaqueVisible(body))return null
 const {a,b,c}=hit.face,p=body.geometry.attributes.position
 const local=body.worldToLocal(hit.point.clone()),v=new T.Vector3()
 const bary=T.Triangle.getBarycoord(local,new T.Vector3().fromBufferAttribute(p,a),
  new T.Vector3().fromBufferAttribute(p,b),new T.Vector3().fromBufferAttribute(p,c),v)
 if(!bary||!Number.isFinite(v.x)||v.x<-.01||v.y<-.01||v.z<-.01)return null
 const scores=new Float32Array(muscleInfo.length)
 for(const [i,w] of [[a,v.x],[b,v.y],[c,v.z]]){
  const id=marks[i*2],alpha=marks[i*2+1]
  if(id)scores[id]+=Math.max(0,w)*alpha/255
 }
 let id=0,top=.37,runner=0
 for(let i=1;i<scores.length;i++){
  const value=scores[i]
  if(value>top){if(id)runner=Math.max(runner,top);top=value;id=i}
  else runner=Math.max(runner,value)
 }
 const vertex=v.x>=v.y&&v.x>=v.z?a:v.y>=v.z?b:c
 return {id:id&&top-runner>=.13?id:0,vertex}
}
export function pickMuscle(T,raycaster,body,marks){
 return pickStudyLocation(T,raycaster,body,marks)?.id??0
}
export function studyBodyPart(body,vertex,bind){
 const stride=vertex*5
 if(!Number.isInteger(vertex)||vertex<0||body.length<stride+5)return ''
 const [x,y,z,arm]=body.subarray(stride,stride+4),side=x>0?'Left ':'Right '
 // Classify unmarked hits from the original vertex and its own‐figure bind
 // stations. A posed hand may overlap another limb in height or projection.
 const station=(a,b)=>{
  if(!a||!b)return undefined
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  return ((x-a.x)*dx+(y-a.y)*dy+(z-a.z)*dz)/Math.max(1e-9,dx*dx+dy*dy+dz*dz)
 }
 if(y>=.898)return 'Head'
 if(y>=.816&&Math.abs(x)<.066)return 'Neck'
 if(arm>.44&&Math.abs(x)>.08){
  const f=station(bind?.elbow,bind?.wrist),u=station(bind?.shoulder,bind?.elbow)
  if(f!==undefined){
   if(f>1.10)return side+'hand'
   if(f>=.91)return side+'wrist'
   if(f>.10)return side+'forearm'
   if(f>=-.10)return side+'elbow'
   return side+(u!==undefined&&u<.22?'shoulder':'upper arm')
  }
  return side+(y<.504?'hand':y<.529?'wrist':y<.625?'forearm':y<.745?'upper arm':'shoulder')
 }
 if(y<.113){
  const f=station(bind?.knee,bind?.ankle)
  return side+(f!==undefined&&f>=.87&&f<=1.12?'ankle':y<.075?'foot':'lower leg')
 }
 if(y<.240)return side+'lower leg'
 if(y<.293)return side+'knee'
 if(y<.469)return side+'thigh'
 if(y<.536)return 'Pelvis'
 if(y<.674)return z>0?'Abdomen':'Lower back'
 return z>0?'Chest':'Upper back'
}
export function studyTap(radius=7){
 let session
 const coords=e=>({x:e.clientX,y:e.clientY})
 const moved=(e,s)=>Math.hypot(e.clientX-s.x,e.clientY-s.y)>radius
 return {
  from(e,eligible=true){
   if(session)session=undefined
   if(eligible&&e.isPrimary&&e.button===0)session={id:e.pointerId,...coords(e)}
  },
  update(e){
   if(session&&(session.id!==e.pointerId||moved(e,session)))session=undefined
  },
  cancel(){session=undefined},
  finish(e,eligible=true){
   const s=session;session=undefined
   return !!(s&&eligible&&e.isPrimary&&e.pointerId===s.id&&!moved(e,s))
  }
 }
}

// Raw linear, unsigned-byte color source, independent from Three's default
// vertex-color shader hook. Native WebGL 2 reads it by indexed vertex ID.
export function updateStudyRGB(T,out,channels,marks,selected=0){
 if(!(out instanceof Uint8Array)||!marks||out.length<marks.length/2*channels||
  channels!==3&&channels!==4)return false
 const base=new T.Color('#a4a7aa')
 const colors=muscleInfo.map(info=>new T.Color(info?.color||'#a4a7aa'))
 const focus=new T.Color('#ffe2a0')
 for(let i=0,j=0;i<marks.length;i+=2,j+=channels){
  const id=marks[i],alpha=marks[i+1]/255,c=id===selected&&id?focus:colors[id]
  if(!c)return false
  out[j]=Math.round(255*(base.r+(c.r-base.r)*alpha))
  out[j+1]=Math.round(255*(base.g+(c.g-base.g)*alpha))
  out[j+2]=Math.round(255*(base.b+(c.b-base.b)*alpha))
  if(channels===4)out[j+3]=255
 }
 return true
}
export function studyProbeFaces(T,geometry,marks){
 const ids=geometry.index?.array,p=geometry.attributes.position
 if(!ids||!p||marks.length!==p.count*2)return []
 const anchors=[1,3,7,11,15,25],hits=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 const edge=new T.Vector3(),normal=new T.Vector3(),origin=new T.Vector3()
 for(let offset=0;offset+2<ids.length;offset+=3){
  const i=ids[offset],j=ids[offset+1],k=ids[offset+2],id=marks[2*i]
  if(!anchors.includes(id)||id!==marks[2*j]||id!==marks[2*k]||
   Math.min(marks[2*i+1],marks[2*j+1],marks[2*k+1])<194)continue
  a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,j);c.fromBufferAttribute(p,k)
  normal.subVectors(b,a).cross(edge.subVectors(c,a))
  const score=normal.lengthSq()
  if(!Number.isFinite(score)||score<=1e-15||score<=(hits.get(id)?.score??0))continue
  origin.copy(a).add(b).add(c).multiplyScalar(1/3)
  const radius=Math.max(a.distanceTo(origin),b.distanceTo(origin),c.distanceTo(origin))
  hits.set(id,{id,offset,score,radius,center:origin.clone(),normal:normal.clone().normalize()})
 }
 return anchors.map(id=>hits.get(id)).filter(Boolean)
}
export function studyPixelsHaveColor(bytes,id){
 const info=muscleInfo[id]
 if(!info||!bytes||bytes.length<4)return false
 const rgb=[1,3,5].map(i=>Number.parseInt(info.color.slice(i,i+2),16))
 const max=rgb.indexOf(Math.max(...rgb)),min=rgb.indexOf(Math.min(...rgb))
 let colored=0
 for(let p=0;p+3<bytes.length;p+=4){
  const values=[bytes[p],bytes[p+1],bytes[p+2]]
  if(values[max]>=38&&values[max]-values[min]>=20&&++colored>=3)return true
 }
 return false
}
