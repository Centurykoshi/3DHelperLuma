// Run with Node from repo root. Orthographic depth samples estimate local
// occlusion once, without adding a screen-space pass or runtime ray casts.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from '../dist/three.js'
const size=1024,samples=192,scale=1500
for(const name of ['asaro-original','asaro-idonkorch','asaro-original-lite','asaro-idonkorch-lite']){
 const raw=gunzipSync(readFileSync('dist/progressive/'+name+'.mesh'))
 const data=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)
 const [n,t]=new Uint32Array(data,0,2)
 const p=new Float32Array(data,8,3*n),index=new Uint32Array(data,8+12*n,3*t)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(p,3))
 g.setIndex(new T.BufferAttribute(index,1))
 g.computeVertexNormals()
 const normals=g.attributes.normal.array
 const depth=new Float32Array(size*size),x=new Float32Array(n),y=new Float32Array(n),z=new Float32Array(n)
 const blocked=new Float32Array(n),total=new Float32Array(n)
 for(let s=0;s<samples;s++){
  depth.fill(-1)
  const a=s*2.399963229728653,h=(s+.5)*2/samples-1,r=Math.sqrt(1-h*h),c=Math.cos(a),d=Math.sin(a)
  for(let i=0;i<n;i++){
   const u=p[i*3],v=p[i*3+1],w=p[i*3+2],radial=c*u+d*w
   x[i]=(d*u-c*w)*scale+size/2
   y[i]=(r*v-h*radial)*scale+size/2
   z[i]=r*radial+h*v
  }
  for(let k=0;k<index.length;k+=3){
   const i=index[k],j=index[k+1],l=index[k+2]
   const ax=x[i],ay=y[i],bx=x[j],by=y[j],cx=x[l],cy=y[l]
   const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay,det=ux*vy-uy*vx
   if(Math.abs(det)<1e-7)continue
   const left=Math.ceil(Math.min(ax,bx,cx)),right=Math.max(ax,bx,cx)
   const bottom=Math.max(ay,by,cy)
   for(let row=Math.ceil(Math.min(ay,by,cy));row<=bottom;row++)for(let col=left;col<=right;col++){
    const u=((col-ax)*vy-(row-ay)*vx)/det,v=((row-ay)*ux-(col-ax)*uy)/det
    if(u<0||v<0||u+v>1)continue
    const o=row*size+col
    depth[o]=Math.max(depth[o],z[i]+u*(z[j]-z[i])+v*(z[l]-z[i]))
   }
  }
  for(let i=0;i<n;i++){
   const dot=r*(c*normals[i*3]+d*normals[i*3+2])+h*normals[i*3+1]
   if(dot<=0)continue
   const delta=depth[Math.round(y[i])*size+Math.round(x[i])]-z[i]
   total[i]+=dot
   if(delta>.0008/Math.max(.2,dot))blocked[i]+=dot*Math.min(1,.045/delta)
  }
 }
 const values=Buffer.from(blocked.map((b,i)=>Math.round(255*Math.max(.34,1-1.05*b/(total[i]||1)))))
 writeFileSync('dist/progressive/'+name+'.ao.txt',values.toString('base64')+'\n')
 console.log(name,n,Math.min(...values),Math.max(...values))
}
