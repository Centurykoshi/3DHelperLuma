import {asset,packed} from './progressive.js?v=2'
import * as T from './three.js'
// Paired channels are expanded to left/right unless a side is specified.
export const presets={
 Neutral:{},
 Smile:{mouthSmile:.88,cheekSquint:.36,eyeSquint:.14},
 Grin:{mouthSmile:1,jawOpen:.23,mouthUpperUp:.34,cheekSquint:.6},
 Laugh:{mouthSmile:.96,jawOpen:.68,eyeBlink:.48,cheekSquint:.76,mouthStretch:.18},
 Smirk:{mouthSmileLeft:.94,mouthDimpleLeft:.65,browOuterUpRight:.5,eyeSquintLeft:.3},
 Wink:{eyeBlinkLeft:1,cheekSquintLeft:.57,mouthSmileLeft:.7,browOuterUpRight:.46},
 Delight:{mouthSmile:.94,eyeWide:.5,browOuterUp:.58,jawOpen:.32},
 Sad:{mouthFrown:.95,browInnerUp:.96,browDown:.31,eyeBlink:.19},
 Worried:{browInnerUp:.92,browDown:.28,eyeWide:.23,mouthStretch:.39,mouthFrown:.44,jawOpen:.14},
 Crying:{browInnerUp:1,browDown:.52,eyeBlink:.92,cheekSquint:.46,mouthFrown:.98,jawOpen:.37},
 Angry:{browDown:1,eyeSquint:.54,mouthPress:.86,noseSneer:.44,mouthFrown:.32},
 Furious:{browDown:1,eyeWide:.47,noseSneer:.8,mouthUpperUp:.72,jawOpen:.48,mouthStretch:.56},
 Disgust:{browDown:.44,noseSneer:1,mouthUpperUp:.83,eyeSquint:.48,jawOpen:.18},
 Surprise:{browInnerUp:.9,browOuterUp:1,eyeWide:.95,jawOpen:.79,mouthFunnel:.38},
 Fear:{eyeWide:1,browInnerUp:1,browOuterUp:.57,mouthStretch:.89,jawOpen:.44,mouthLowerDown:.28},
 Shock:{jawOpen:1,eyeWide:1,browOuterUp:.67,browInnerUp:.72},
 Doubt:{browOuterUpLeft:1,browDownRight:.83,eyeSquintRight:.56,mouthRight:.52,mouthPress:.3},
 Confused:{browOuterUpRight:.86,browDownLeft:.66,eyeSquintLeft:.34,mouthFrownLeft:.62,jawOpen:.15},
 Focus:{browDown:.51,eyeSquint:.48,mouthPress:.36},
 Tired:{eyeBlink:.56,browInnerUp:.38,mouthFrown:.4,jawOpen:.17},
 Sleep:{eyeBlink:1,jawOpen:.09},
 Yawn:{eyeBlink:.87,browInnerUp:.43,jawOpen:1,mouthFunnel:.78},
 Pout:{mouthPucker:.86,mouthFrown:.42,browInnerUp:.51},
 Puff:{cheekPuff:.98,mouthClose:.7,mouthPucker:.21},
 Whistle:{mouthFunnel:.8,mouthPucker:.53,jawOpen:.22,browOuterUp:.34},
 Grimace:{mouthStretch:1,mouthUpperUp:.42,mouthLowerDown:.55,eyeSquint:.74,browDown:.73},
 Pain:{eyeBlink:.76,browInnerUp:.92,noseSneer:.74,mouthStretch:.5,jawOpen:.28},
 // More pronounced combinations for pose and expression studies.
 'Broad smile':{mouthSmile:1,mouthDimple:.6,cheekSquint:.7,eyeSquint:.38,browOuterUp:.25},
 'Big laugh':{mouthSmile:1,jawOpen:1,mouthUpperUp:.55,cheekSquint:.7,eyeBlink:.78},
 Shout:{browDown:.85,eyeWide:.74,jawOpen:.96,mouthStretch:.58,mouthUpperUp:.65},
 Scream:{jawOpen:1,mouthLowerDown:.66,mouthFunnel:.42,browInnerUp:1,browOuterUp:.95,eyeWide:1},
 Sob:{browInnerUp:1,browDown:.35,eyeBlink:.9,cheekSquint:.68,mouthFrown:1,jawOpen:.67,mouthLowerDown:.39},
 Snarl:{noseSneerLeft:1,mouthUpperUpLeft:1,browDown:.8,mouthFrownRight:.45,eyeSquintLeft:.7,jawOpen:.25},
 Sneer:{mouthSmileRight:.95,mouthDimpleRight:.7,browOuterUpLeft:.9,noseSneerRight:.8},
 'Side pout':{jawLeft:.42,mouthLeft:.72,mouthPucker:.79,eyeSquintRight:.67,browOuterUpLeft:.64},
 'Gasp':{browOuterUp:.9,eyeWide:.92,mouthPucker:.41,mouthFunnel:.78,jawOpen:.6},
 'Right wink':{eyeBlinkRight:1,cheekSquintRight:.54,mouthSmileRight:.78,browOuterUpLeft:.57},
 'Teeth clenched':{mouthStretch:.87,mouthUpperUp:.56,mouthLowerDown:.65,browDown:.86,eyeSquint:.65},
 'Kiss':{mouthPucker:1,mouthFunnel:.43,eyeBlink:1,cheekSquint:.17}

}
export const faceState={sex:'Female',style:'Clay',name:'Neutral',strength:145,extra:{},Turn:0,Nod:0,Tilt:0}
export function faceWeights(state){
 const weights={}
 for(const [key,value] of Object.entries(presets[state.name]))weights[key]=value
 for(const [key,value] of Object.entries(state.extra))weights[key]=(weights[key]||0)+value/100
 const raw=name=>Math.max(0,((weights[name]||0)+(/Left$|Right$/.test(name)?weights[name.replace(/Left$|Right$/,'')]||0:0))*state.strength/100)
 return name=>{
  const side=name.endsWith('Left')?'Left':'Right'
  let value=raw(name)
  if(name.startsWith('eyeBlink'))return Math.min(1,value)
  if(name.startsWith('eyeSquint'))return Math.min(value,(1-Math.min(1,raw('eyeBlink'+side)))*1.25)
  if(name.startsWith('eyeWide'))return Math.min(value,1.35)*(1-Math.min(1,raw('eyeBlink'+side)))
  if(name==='jawOpen')return Math.min(state.style==='Clay'?1.46:1.28,value)
  if(name.startsWith('brow'))return Math.min(value,1.52)
  return Math.min(value,state.style==='Clay'?1.6:1.7)
 }
}
export function decodeFace(raw){
 const bytes=new Uint8Array(raw),end=bytes.indexOf(10)
 const parts=JSON.parse(new TextDecoder().decode(bytes.subarray(0,end)))
 const buf=raw.slice(end+1)
 let offset=0,start=0
 function take(type,n){const a=new type(buf,offset,n);offset+=n*2;return a}
 const total=parts.reduce((n,p)=>n+p.n,0),geometry=new T.BufferGeometry()
 const xyz=new Float32Array(total*3),uv=new Float32Array(total*2),faces=[]
 for(const part of parts){
  const {n,count,material,keys}=part
  part.start=start;part.rest=take(Int16Array,n*3)
  const coords=take(Uint16Array,n*2)
  for(let i=0;i<coords.length;i++)uv[start*2+i]=coords[i]/65535
  geometry.addGroup(faces.length,count,material-1)
  for(const i of take(Uint16Array,count))faces.push(start+i)
  part.targets=keys.map(key=>[key,take(Int16Array,n*3)])
  start+=n
 }
 if(offset!==buf.byteLength||faces.some(i=>i>=total))throw Error('Invalid face mesh')
 geometry.setIndex(faces)
 geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
 geometry.setAttribute('position',new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage))
 const work=new Float32Array(total*3)
 geometry.userData.applyFace=state=>{
  const weight=faceWeights(state)
  for(const part of parts){
   work.set(part.rest,0)
   for(const [key,delta] of part.targets){
    const w=weight(key)
    if(w)for(let j=0;j<delta.length;j++)work[j]+=w*delta[j]
   }
   for(let i=0,j=3*part.start;i<part.rest.length;i+=3,j+=3){
    xyz[j]=work[i]*.000048
    xyz[j+1]=(work[i+2]-27100)*.000048
    xyz[j+2]=-work[i+1]*.000048
   }
  }
  geometry.attributes.position.needsUpdate=true
  geometry.computeVertexNormals();geometry.computeBoundingSphere()
 }
 geometry.userData.applyFace(faceState)
 return geometry
}
const cache=new Map()
async function loadHuman(sex){
 const file='./expression-'+sex.toLowerCase()
 if(!cache.has(sex)){
  const texture=async key=>{
   const map=await new T.TextureLoader().loadAsync(file+'-'+key+'.webp')
   map.flipY=false
   if(key!=='normal')map.colorSpace=T.SRGBColorSpace
   return map
  }
  cache.set(sex,Promise.all([
   asset('expression-'+sex.toLowerCase(),file+'.bin'),
   texture('color'),texture('normal'),texture('detail')
  ]).then(([raw,map,normalMap,detail])=>({raw,materials:[
   new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.68,.68),roughness:.72}),
   new T.MeshStandardMaterial({map:detail,alphaTest:.32,roughness:.85,side:T.DoubleSide})
  ]})).catch(error=>{cache.delete(sex);throw error}))
 }
 const {raw,materials}=await cache.get(sex)
 const g=decodeFace(raw)
 g.userData.faceMaterials=materials
 return g
}
// The native Pose heads use sparse displacement fields in the neutral head's
// coordinate frame. Always evaluate from rest so edits have no accumulated drift.
export function decodeClay(raw,sex){
 const bytes=new Uint8Array(raw),end=bytes.indexOf(10)
 const [n,count,fields]=JSON.parse(new TextDecoder().decode(bytes.subarray(0,end)))
 const data=raw.slice(end+1)
 let offset=0
 const take=(Type,length)=>{const a=new Type(data,offset,length);offset+=length*2;return a}
 const base=take(Int16Array,3*n),tri=take(Uint16Array,count)
 const channels=fields.map(([name,len])=>[name,take(Uint16Array,len),take(Int16Array,len*3)])
 if(offset!==data.byteLength||tri.some(i=>i>=n))throw Error('Incomplete clay geometry')
 const eye=new T.SphereGeometry(1,32,20),points=eye.attributes.position
 const xyz=new Float32Array((n+2*points.count)*3),index=Array.from(tri),unit=.00365
 for(let i=0;i<base.length;i++)xyz[i]=base[i]*unit/300
 for(let j=0;j<2;j++){
  const first=n+j*points.count
  for(const i of eye.index.array)index.push(i+first)
  for(let i=0;i<points.count;i++){
   const k=3*(first+i),male=sex==='Male'
   xyz[k]=unit*((j?-20:20)+7.65*points.getX(i))
   xyz[k+1]=unit*((male?15.5:16.9)+7.65*points.getY(i))
   xyz[k+2]=unit*((male?36.25:39.25)+7.65*points.getZ(i))
  }
 }
 eye.dispose()
 const g=new T.BufferGeometry(),rest=xyz.slice()
 g.setAttribute('position',new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage));g.setIndex(index)
 g.userData.applyFace=state=>{
  xyz.set(rest)
  const weight=faceWeights(state)
  for(const [name,ids,d] of channels){
   const strength=weight(name)*unit/1000
   if(!strength)continue
   for(let i=0,j=0;i<ids.length;i++){
    const k=ids[i]*3
    xyz[k]+=d[j++]*strength;xyz[k+1]+=d[j++]*strength;xyz[k+2]+=d[j++]*strength
   }
  }
  g.attributes.position.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
 }
 g.userData.applyFace(faceState);return g
}
const clays=new Map()
export async function loadFace(sex,style='Clay',{preview=false,signal}={}){
 if(style==='Human')return loadHuman(sex)
 const name='clay-'+sex.toLowerCase()
 const lite=preview&&!clays.has(name),key=lite?name+'-lite':name
 const raw=clays.get(key)??await (lite?packed(key,signal,'high'):asset(name,'./'+name+'.bin?v=41',signal))
 const g=decodeClay(raw,sex)
 g.userData.preview=lite
 clays.set(key,raw)
 if(!lite)clays.delete(name+'-lite')
 return g
}
