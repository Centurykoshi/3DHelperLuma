// Coordinate system shared with detect.unpack: origin at the image center,
// longest side = 1. Retain holes, disconnected limbs and cropped boundaries.
const size=224
export function personMask(data,w,h){
 const width=Math.round(size*w/Math.max(w,h)),height=Math.round(size*h/Math.max(w,h))
 if(Math.min(width,height)<30)return null
 const bits=new Uint8Array(width*height)
 let area=0
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const value=data[Math.floor((y+.5)*h/height)*w+Math.floor((x+.5)*w/width)]
  if(value>=.5){bits[y*width+x]=1;area++}
 }
 if(area<300||area>.93*bits.length)return null
 return {bits,width,height,area}
}
function project(xyz,a,mask){
 const yaw=-a.Yaw*Math.PI/180,el=a.Camera*Math.PI/180
 const cy=Math.cos(yaw),sy=Math.sin(yaw),ce=Math.cos(el),se=Math.sin(el)
 const out=new Float64Array(xyz.length/3*2)
 for(let i=0,j=0;i<xyz.length;i+=3){
  const x=xyz[i],y=xyz[i+1]-.5,z=xyz[i+2],r=z*cy-x*sy
  const f=size*a.scale*a.D/(a.D-y*se-r*ce)
  out[j++]=mask.width*.5+size*a.dx+(x*cy+z*sy)*f
  out[j++]=mask.height*.5+size*a.dy+(r*se-y*ce)*f
 }
 return out
}
// Union of projected triangles. Retain the nearest corner of each covered
// triangle for a local motion estimate on the visible boundary.
export function raster(xyz,index,a,mask){
 const {width:w,height:h,bits}=mask,xy=project(xyz,a,mask)
 const owner=new Int32Array(w*h).fill(-1)
 for(let i=0;i<index.length;i+=3){
  const A=index[i],B=index[i+1],C=index[i+2]
  const x=xy[2*A],y=xy[2*A+1],bx=xy[2*B],by=xy[2*B+1],cx=xy[2*C],cy=xy[2*C+1]
  const u=bx-x,v=by-y,s=cx-x,t=cy-y,d=u*t-v*s
  if(Math.abs(d)<1e-8)continue
  const left=Math.max(0,Math.ceil(Math.min(x,bx,cx)-.5)),right=Math.min(w-1,Math.max(x,bx,cx)-.5)
  const top=Math.max(0,Math.ceil(Math.min(y,by,cy)-.5)),bottom=Math.min(h-1,Math.max(y,by,cy)-.5)
  for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
   const dx=col+.5-x,dy=row+.5-y,b=(dx*t-dy*s)/d,c=(dy*u-dx*v)/d
   if(b>=0&&c>=0&&b+c<=1)owner[row*w+col]=1-b-c>Math.max(b,c)?A:b>c?B:C
  }
 }
 let union=0,both=0
 for(let i=0;i<bits.length;i++){
  if(owner[i]>=0||bits[i])union++
  if(owner[i]>=0&&bits[i])both++
 }
 return {owner,xy,score:both/Math.max(1,union)}
}
function border(pixels,w,h,threshold){
 const points=[]
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
  const i=y*w+x
  if(pixels[i]<threshold)continue
  const inside=j=>+(pixels[j]>=threshold)
  if(inside(i-1)+inside(i+1)+inside(i-w)+inside(i+w)===4)continue
  let nx=0,ny=0
  for(let j=-1;j<=1;j++){
   nx+=inside(i+w*j-2)-inside(i+w*j+2)
   ny+=inside(i+j-2*w)-inside(i+j+2*w)
  }
  const length=Math.hypot(nx,ny)
  if(length>=2)points.push({x,y,nx:nx/length,ny:ny/length,id:pixels[i]})
 }
 return points
}
function pairs(image,mask,target){
 const source=border(image.owner,mask.width,mask.height,0),matches=[]
 for(let i=0;i<source.length;i+=Math.max(1,Math.ceil(source.length/460))){
  const p=source[i]
  let best=225,dist=0
  for(const q of target){
   const x=q.x-p.x,y=q.y-p.y,d=x*x+y*y
   if(d>=best||p.nx*q.nx+p.ny*q.ny<.55)continue
   const along=x*p.nx+y*p.ny,cost=d+2*(d-along*along)
   if(cost<best){best=cost;dist=along}
  }
  if(best<225)matches.push({...p,dist,weight:1/Math.sqrt(1+best/36)})
 }
 return matches
}
// Bounded point-to-plane registration. Sample only boundary vertices when
// differentiating the pose. Every accepted step is checked on a whole mesh.
export function refineOutline({mask,a,params,joints,weights,solve,mesh,sample}){
 const {width,height,bits}=mask
 const target=border(bits,width,height,1)
 if(target.length<45)return
 const start={...a},original=project(joints(),a,mask)
 const render=()=>{const {xyz,index}=mesh();return raster(xyz,index,a,mask)}
 let image=render()
 if(image.score<.23||image.score>.997)return
 const keys=params.map(([k,min,max])=>{
  const radius=k.startsWith('build:')?48:k==='dx'||k==='dy'?.022:k==='scale'?a.scale*.045:/Yaw|Camera/.test(k)?5:/bend|knee|lift|reach|open|hip|cross/.test(k)?14:8
  return {k,min:Math.max(min,start[k]-radius),max:Math.min(max,start[k]+radius),radius}
 })
 const anchor=()=>Array.from(project(joints(),a,mask),(v,j)=>(v-original[j])*weights[j>>1])
 const penalty=()=>anchor().reduce((s,d)=>s+d*d,0)*.000023
 for(let round=0;round<5;round++){
  const match=pairs(image,mask,target)
  if(match.length<35)break
  const ids=match.map(p=>p.id),base=project(sample(ids),a,mask)
  function residual(){
   const xy=project(sample(ids),a,mask)
   const r=match.map((p,i)=>p.weight*((xy[2*i]-base[2*i])*p.nx+(xy[2*i+1]-base[2*i+1])*p.ny-p.dist))
   for(const d of anchor())r.push(2*d)
   for(const {k,radius} of keys)r.push(2*(a[k]-start[k])/radius)
   return r
  }
  const r=residual(),J=keys.map(({k,radius})=>{
   const value=a[k];a[k]+=radius*.02
   const q=residual();a[k]=value
   return q.map((v,i)=>(v-r[i])/.02)
  })
  const step=solve(J,r,2),saved={...a},cost=image.score-penalty()
  let accepted=false
  for(const rate of [1,.42]){
   keys.forEach(({k,min,max,radius},i)=>{
    a[k]=Math.min(max,Math.max(min,saved[k]+rate*radius*Math.min(.65,Math.max(-.65,step[i]))))
   })
   if(!anchor().every(d=>Math.abs(d)<6))continue
   const next=render()
   if(next.score>image.score&&next.score-penalty()>cost+.00035){
    image=next;accepted=true;break
   }
  }
  if(!accepted){Object.assign(a,saved);break}
 }
}
