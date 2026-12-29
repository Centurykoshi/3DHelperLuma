import * as T from '../three.js'
import {createHand,gestures} from './luma.js'
const V=()=>new T.Vector3()
const links=()=>new Map()
function edge(map,a,b){
 if(!map.delete(b*1000000+a))map.set(a*1000000+b,[a,b])
}
function triangle(map,a,b,c){edge(map,a,b);edge(map,b,c);edge(map,c,a)}
function loop(edges){
 const next=new Map(edges.values()),ids=[]
 let key=next.keys().next().value
 while(next.has(key)){ids.push(key);const n=next.get(key);next.delete(key);key=n}
 if(ids.length!==edges.size||ids.length<3||key!==ids[0])throw Error('Unexpected wrist topology')
 return ids
}
function mean(ids,p){
 const v=V(),t=V()
 for(const i of ids)v.add(t.fromArray(p,i*3))
 return v.divideScalar(ids.length)
}
// Join two closed borders with opposite winding. Walk by actual length
// so the high-resolution forearm and the lighter hand can share a seam.
function bridge(a,b,p,indices){
 const v=V(),u=V(),dist=(i,j)=>v.fromArray(p,i*3).distanceTo(u.fromArray(p,j*3))
 let first=0
 for(let i=1;i<b.length;i++)if(dist(a[0],b[i])<dist(a[0],b[first]))first=i
 b=b.slice(first).concat(b.slice(0,first))
 function arc(ids){
  const d=[0]
  ids.forEach((id,i)=>d.push(d[i]+dist(id,ids[(i+1)%ids.length])))
  return d.map(s=>s/d.at(-1))
 }
 const x=arc(a),y=arc(b)
 let i=0,j=0
 while(i<a.length||j<b.length){
  const l=a[i%a.length],r=b[j%b.length]
  if(j===b.length||i<a.length&&x[i+1]<y[j+1])indices.push(l,a[++i%a.length],r)
  else indices.push(l,b[++j%b.length],r)
 }
}
export function fitHands(body,rows,asset,subject){
 const index=body.index.array,n=body.attributes.position.count
 const borders=[links(),links()],faces=[],seams=[]
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2]
  const value=k=>rows[a*5+k]+rows[b*5+k]+rows[c*5+k]
  const x=value(0)
  if(Math.abs(x)>.435&&value(1)<(x<0&&subject==='Female'&&n===29700?1.575:1.569)&&value(3)>1.5)triangle(borders[+(x>0)],a,b,c)
  else faces.push(a,b,c)
 }
 const size=asset.geometry.attributes.position.count
 const geom=new T.BufferGeometry(),p=new Float32Array(3*(n+2*size))
 geom.setAttribute('position',new T.BufferAttribute(p,3))
 const rest=new Float32Array(p.length)
 for(let i=0;i<n;i++)for(let k=0;k<3;k++)rest[3*i+k]=rows[5*i+k]
 const sides=borders.map((edges,i)=>{
  const sign=i?1:-1,offset=n+i*size,side=i?'L':'R'
  const ring=loop(edges),hand=createHand(asset),hb=links()
  hand.update({},false)
  const source=hand.g.attributes.position.array,ix=hand.g.index.array
  for(let k=0;k<ix.length;k+=3){
   const a=ix[k],b=ix[k+(i?2:1)],c=ix[k+(i?1:2)]
   if(source[3*a+1]+source[3*b+1]+source[3*c+1]>-.009)continue
   triangle(hb,a,b,c);faces.push(a+offset,b+offset,c+offset)
  }
  const cuff=loop(hb),center=mean(cuff,source),width=subject==='Male'?.57:.54
  const direction=new T.Vector3(sign*.32,-1,.25).normalize()
  const radial=new T.Vector3(0,0,1).addScaledVector(direction,-direction.z).normalize()
  const dorsal=radial.clone().cross(direction).multiplyScalar(sign)
  const basis=new T.Matrix4().makeBasis(dorsal,direction.clone().negate(),radial.negate())
  const v=V()
  function place(out,origin,frame,scale){
   for(let k=0;k<size;k++){
    v.fromArray(source,3*k).sub(center).multiplyScalar(scale)
    v.y-=.012*scale/width
    v.applyMatrix4(basis).applyQuaternion(frame).add(origin).toArray(out,3*(offset+k))
   }
  }
  place(rest,mean(ring,rest),new T.Quaternion(),width)
  seams.push(...ring,...cuff.map(k=>k+offset))
  bridge(ring,cuff.map(k=>k+offset),rest,faces)
  let last=-1
  return (params,frame,scale)=>{
   const id=params[side+' gesture']??0
   if(last!==id){hand.update((gestures[id]||gestures[0])[1],false);last=id}
   place(p,mean(ring,p),frame,width*scale)
  }
 })
 const relax=smoothJoin(faces,seams,rest)
 geom.setIndex(faces)
 geom.setAttribute('paintRest',new T.BufferAttribute(rest,3))
 let version=-1,key=''
 function update(params,frame,scale){
  const pos=body.attributes.position
  const id=[params['L gesture'],params['R gesture'],scale].join('/')
  if(version===pos.version&&key===id)return geom
  p.set(pos.array)
  sides.forEach((apply,i)=>apply(params,frame(i?'L':'R'),scale))
  relax(p)
  geom.attributes.position.needsUpdate=true
  geom.computeVertexNormals();geom.computeBoundingSphere();geom.computeBoundingBox()
  version=pos.version;key=id
  return geom
 }
 body.addEventListener('dispose',()=>geom.dispose())
 return update
}
// Relax the joined ring and its two adjacent loops. Only the presentation
// mesh is touched, never the native skin anchors used for anatomy or paint.
function smoothJoin(all,border,rest){
 const faces=[]
 for(let i=0;i<all.length;i+=3){
  const k=all[i]*3
  if(Math.abs(rest[k])>.13&&Math.abs(rest[k+1]-.52)<.08)faces.push(all[i],all[i+1],all[i+2])
 }
 const levels=new Map(border.map(i=>[i,0])),neighbors=new Map()
 for(let step=0;step<3;step++){
  for(let i=0;i<faces.length;i+=3)for(let j=0;j<3;j++){
   const a=faces[i+j]
   if(levels.get(a)!==step)continue
   if(!neighbors.has(a))neighbors.set(a,new Set())
   for(let k=1;k<=2;k++){
    const b=faces[i+(j+k)%3]
    neighbors.get(a).add(b)
    if(!levels.has(b))levels.set(b,step+1)
   }
  }
 }
 const entries=[...neighbors].map(([i,ids])=>[3*i,[...ids].map(v=>3*v),[.58,.32,.12][levels.get(i)]])
 const buf=new Float32Array(entries.length*3)
 return p=>{
  for(let pass=0;pass<5;pass++){
   let k=0
   for(const [a,ids,w] of entries)for(let j=0;j<3;j++){
    let sum=0
    for(const b of ids)sum+=p[b+j]
    buf[k++]=p[a+j]+w*(sum/ids.length-p[a+j])
   }
   k=0
   for(const [a] of entries)for(let j=0;j<3;j++)p[a+j]=buf[k++]
  }
 }
}
