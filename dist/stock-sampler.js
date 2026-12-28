// The binding indexes canonical vertices. During interactive edits interpolate
// DISPLACEMENTS, never positions, so the atlas keeps its own rest shape.
const maps=new WeakMap()
export function stockSampler(rows,stockIds,anchors,rest,key=anchors){
 const cached=maps.get(rows)
 if(cached?.key===key)return cached.sample
 const cells=new Map(),lookup=new Map()
 const cell=(x,y,z)=>x*1048576+y*1024+z
 const bin=x=>Math.floor(x*64)
 for(let i=0;i<stockIds.length;i++){
  const j=i*5,k=cell(bin(rows[j]),bin(rows[j+1]),bin(rows[j+2]))
  if(!cells.has(k))cells.set(k,[])
  cells.get(k).push(i)
  lookup.set(stockIds[i],i)
 }
 const offsets=new Uint32Array(anchors.length*3),weights=new Float32Array(offsets.length)
 for(let i=0;i<anchors.length;i++){
  const known=lookup.get(anchors[i]),q=i*3
  if(known!==undefined){offsets[q]=known*3;weights[q]=1;continue}
  const j=i*5,x=rest[j],y=rest[j+1],z=rest[j+2],arm=rest[j+3]
  const a=bin(x),b=bin(y),c=bin(z)
  let d0=Infinity,d1=Infinity,d2=Infinity,m0=0,m1=0,m2=0
  // Penalize crossing from torso to arm at the armpit.
  for(let radius=1;radius<=4;radius++){
   for(let u=-radius;u<=radius;u++)for(let v=-radius;v<=radius;v++)for(let w=-radius;w<=radius;w++){
    if(radius>1&&Math.max(Math.abs(u),Math.abs(v),Math.abs(w))<radius)continue
    const bucket=cells.get(cell(a+u,b+v,c+w))
    if(!bucket)continue
    for(const m of bucket){
     const k=m*5,d=(rows[k]-x)**2+(rows[k+1]-y)**2+(rows[k+2]-z)**2+(.04*(rows[k+3]-arm))**2
     if(d>=d2)continue
     d2=d;m2=m
     if(d2<d1){[d2,d1]=[d1,d2];[m2,m1]=[m1,m2]}
     if(d1<d0){[d1,d0]=[d0,d1];[m1,m0]=[m0,m1]}
    }
   }
   if(d2<=(radius/64)**2)break
  }
  if(!Number.isFinite(d0))throw Error('Missing stock surface near muscle anchor')
  const p=1/(d0+1e-14),t=1/(d1+1e-14),r=1/(d2+1e-14),sum=p+t+r
  offsets[q]=3*m0;offsets[q+1]=3*m1;offsets[q+2]=3*m2
  weights[q]=p/sum;weights[q+1]=t/sum;weights[q+2]=r/sum
 }
 const delta=new Float32Array(stockIds.length*3)
 function sample(pos,out){
  for(let i=0,j=0;i<delta.length;i+=3,j+=5){
   delta[i]=pos[i]-rows[j];delta[i+1]=pos[i+1]-rows[j+1];delta[i+2]=pos[i+2]-rows[j+2]
  }
  for(let i=0;i<offsets.length;i+=3){
   const a=offsets[i],b=offsets[i+1],c=offsets[i+2]
   for(let j=0;j<3;j++)out[i+j]=weights[i]*delta[a+j]+weights[i+1]*delta[b+j]+weights[i+2]*delta[c+j]
  }
 }
 maps.set(rows,{key,sample})
 return sample
}
