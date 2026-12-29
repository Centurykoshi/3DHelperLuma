// Extend the figure's actual posed surface displacements into the muscle volume.
// Both levels of detail use the same skin anchors and immutable rest coordinates.
import {stockSampler} from './stock-sampler.js?v=1'
export function bindFemale(buffer,base,items,stock){
 const [count,k,n,cells,total,scale]=new Uint32Array(buffer,0,6)
 let offset=24
 function take(Type,length){
  const a=new Type(buffer,offset,length)
  offset+=length*Type.BYTES_PER_ELEMENT
  return a
 }
 const ids=take(Uint32Array,n), weights=take(Float32Array,count*k), anchors=take(Uint16Array,count*k)
 const corners=take(Uint16Array,cells*8),cell=take(Uint16Array,total)
 const aligned=ids.every(i=>5*i<base.length)
 if(offset!==buffer.byteLength||!aligned||!anchors.every(i=>i<n)||
    !weights.every(Number.isFinite)||!cell.every(i=>i<cells)||!corners.every(i=>i<count))throw Error('Invalid muscle binding')
 const restPoints=new Float32Array(n*5)
 for(let i=0;i<n;i++)restPoints.set(base.subarray(5*ids[i],5*ids[i]+5),5*i)
 const sample=stockSampler(stock.rows,stock.ids,ids,restPoints,buffer)
 const delta=new Float32Array(n*3),nodes=new Float32Array(count*3)
 const rest=items.map(m=>m.geometry.attributes.position.array.slice())
 const guards=items.map((m,i)=>jointGuard(m.geometry,rest[i]))
 if(rest.reduce((sum,a)=>sum+a.length,0)!==3*total)throw Error('Muscle topology mismatch')
 const uvw=new Float32Array(total*3)
 let p=0
 for(const a of rest)for(const val of a)uvw[p++]=val*scale-Math.floor(val*scale)
 // Map each structure to its binding cells once. A local edit only needs
 // new vertices, normals and bounds on structures whose anchors moved.
 let cursor=0,first=true
 const affected=rest.map(a=>{
  const end=cursor+a.length/3
  const used=Uint16Array.from(new Set(cell.subarray(cursor,end)))
  cursor=end
  return used
 })
 const moved=new Uint8Array(count),changed=new Uint8Array(cells)
 return function deform(pos,preview){
  if(preview)sample(pos,delta)
  else for(let i=0;i<n;i++){
   const src=ids[i]*3,r=ids[i]*5
   for(let j=0;j<3;j++)delta[3*i+j]=pos[src+j]-base[r+j]
  }
  for(let i=0,q=0;i<count;i++){
   let x=0,y=0,z=0
   for(let j=0;j<k;j++,q++){
    const s=anchors[q]*3,w=weights[q]
    x+=delta[s]*w;y+=delta[s+1]*w;z+=delta[s+2]*w
   }
   moved[i]=nodes[3*i]!==Math.fround(x)||nodes[3*i+1]!==Math.fround(y)||nodes[3*i+2]!==Math.fround(z)
   nodes[3*i]=x;nodes[3*i+1]=y;nodes[3*i+2]=z
  }
  for(let i=0;i<cells;i++){
   let dirty=0
   for(let j=8*i;j<8*i+8;j++)dirty|=moved[corners[j]]
   changed[i]=dirty
  }
  let vertex=0
  for(let m=0;m<items.length;m++){
   const g=items[m].geometry,attr=g.attributes.position,out=attr.array,a=rest[m]
   if(!first){
    const used=affected[m]
    let i=0
    while(i<used.length&&!changed[used[i]])i++
    if(i===used.length){vertex+=a.length/3;continue}
   }
   for(let j=0;j<a.length;j+=3,vertex++){
    const u=uvw[vertex*3],v=uvw[vertex*3+1],w=uvw[vertex*3+2],c=8*cell[vertex]
    let x=0,y=0,z=0
    for(let h=0;h<8;h++){
     const s=corners[c+h]*3,f=(h&4?u:1-u)*(h&2?v:1-v)*(h&1?w:1-w)
     x+=nodes[s]*f;y+=nodes[s+1]*f;z+=nodes[s+2]*f
    }
    out[j]=a[j]+x;out[j+1]=a[j+1]+y;out[j+2]=a[j+2]+z
   }
   guards[m](out)
   attr.needsUpdate=true
   refreshNormals(g,out)
   g.computeBoundingSphere()
  }
  first=false
 }
}

// Reuse typed arrays on drag. Positions are already in model coordinates.
function refreshNormals(g,p){
 const idx=g.index.array,attr=g.attributes.normal,N=attr.array
 N.fill(0)
 for(let i=0;i<idx.length;i+=3){
  const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2]
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
  const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
  for(let j=i;j<i+3;j++){
   const h=idx[j]*3
   N[h]+=nx;N[h+1]+=ny;N[h+2]+=nz
  }
 }
 for(let i=0;i<N.length;i+=3){
  const x=N[i],y=N[i+1],z=N[i+2],f=1/(Math.sqrt(x*x+y*y+z*z)||1)
  N[i]*=f;N[i+1]*=f;N[i+2]*=f
 }
 attr.needsUpdate=true
}

// Limit isolated spikes where a bending joint spans rapidly rotating anchors.
function jointGuard(g,a){
 const idx=g.index.array,edges=[],limits=[]
 for(let i=0;i<idx.length;i++){
  const j=idx[i]*3,k=idx[i%3===2?i-2:i+1]*3,y=a[j+1]
  const hinge=(y>.57&&y<.69&&Math.abs(a[j])>.115)||(y>.2&&y<.34)
  if(j>=k||!(hinge||(y>.68&&y<.84&&Math.abs(a[j])>.055)||(y>.41&&y<.54&&Math.abs(a[j])<.12)))continue
  edges.push(j,k)
  limits.push((.0002+(hinge?1.4:1.45)*Math.hypot(a[j]-a[k],a[j+1]-a[k+1],a[j+2]-a[k+2]))**2)
 }
 const pairs=new Uint32Array(edges),max=new Float32Array(limits)
 return p=>{
  for(let pass=0;pass<9;pass++){
   let changed=false
   for(let i=0;i<max.length;i++){
    const j=pairs[i*2],k=pairs[i*2+1],x=p[j]-p[k],y=p[j+1]-p[k+1],z=p[j+2]-p[k+2]
    const d=x*x+y*y+z*z
    if(d<=max[i])continue
    const t=.48*(1-Math.sqrt(max[i]/d))
    p[j]-=x*t;p[j+1]-=y*t;p[j+2]-=z*t
    p[k]+=x*t;p[k+1]+=y*t;p[k+2]+=z*t
    changed=true
   }
   if(!changed)break
  }
 }
}
