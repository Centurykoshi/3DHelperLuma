// CheRa, CC BY 4.0. See female-chera-sources.txt for fit and mirror details.
export async function loadAtlas(info,figure="female"){
 const [manifest,data]=await Promise.all(['json','bin'].map(async ext=>{
  const response=await fetch('./'+(ext==='json'?'female':figure)+'-atlas.'+ext+'?v=1')
  if(!response.ok)throw Error('Anatomy study unavailable')
  return ext==='json'?response.json():response.arrayBuffer()
 }))
 let offset=0
 const parts=[]
 for(const [node,component,name,color,n,t] of manifest){
  const xyz=new Float32Array(data,offset,3*n);offset+=12*n
  const faces=new Uint16Array(data,offset,3*t);offset=(offset+6*t+3)&~3
  if(!xyz.every(Number.isFinite)||!faces.every(x=>x<n))throw Error('Invalid rest mesh')
  for(const sign of [1,-1]){
   const id=200+parts.length,rest=new Float32Array(n*4),index=faces.slice()
   for(let j=0;j<n;j++){
    rest[j*4]=xyz[j*3]*sign
    rest[j*4+1]=xyz[j*3+1]
    rest[j*4+2]=xyz[j*3+2]
   }
   if(sign<0)for(let j=0;j<index.length;j+=3){
    const a=index[j];index[j]=index[j+1];index[j+1]=a
   }
   info[id]={color,name:(sign>0?'Left ':'Right ')+name,cue:
    (node>=44?'Connective tissue':'Muscle study')+' · CheRa '+node+'.'+component+(sign<0?' · Mirrored':'')+' · Approximate pose fit'}
   parts.push({id,rest,index})
  }
 }
 if(offset!==data.byteLength||parts.length!==308)throw Error('Incomplete rest mesh')
 return parts
}
