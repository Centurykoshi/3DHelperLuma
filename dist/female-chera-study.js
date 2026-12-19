// The accepted neutral CheRa regions. The right versions are reflected from
// the authored left, not independently sourced. The figure remains in place.
const r=' (mirrored from CheRa left)'
const spec=(id,name,cue,color,n,t,asset='female-chera-'+id+'.bin')=>({id,name,cue,color,n,t,asset})
export const cheraSpecs=[
 spec(40,'Left posterior upper-arm muscle','Separate muscle volume from the CheRa sculpt.','#df7770',1320,2636,'female-chera-neutral.bin'),
 spec(41,'Right posterior upper-arm muscle'+r,'Reflected from the same left muscle volume.','#df7770',1320,2636),
 spec(44,'Left front-shoulder muscle','Separate muscle volume at the front of the shoulder.','#e58163',934,1864),
 spec(45,'Right front-shoulder muscle'+r,'Reflected from the left front-shoulder volume.','#e58163',934,1864),
 spec(52,'Left forearm study','Separate forearm muscle volume from the CheRa sculpt.','#d89766',577,1150),
 spec(53,'Right forearm study'+r,'Reflected from the left forearm muscle volume.','#d89766',577,1150),
 spec(56,'Left side-neck muscle','Muscle volume along the left side of the neck.','#bd7a9b',1337,2670),
 spec(57,'Right side-neck muscle'+r,'Reflected from the left side-neck volume.','#bd7a9b',1337,2670),
]
export const neutralCheRaPose=angles=>!angles.matched&&Object.values(angles).every(v=>v===0||v===false||v==null)
export function readCheRaPart(buffer,spec){
 const {id,n,t}=spec,d=new DataView(buffer)
 if(d.byteLength!==16+n*12+t*6||d.getUint32(0)!==0x43485231||d.getUint32(4,true)!==id||
  d.getUint32(8,true)!==n||d.getUint32(12,true)!==t)throw Error('Invalid CheRa muscle asset')
 const rest=new Float32Array(n*4),index=new Uint16Array(buffer,16+n*12,t*3),side=id%2?-1:1
 for(let i=0;i<n;i++){
  const o=16+12*i,x=d.getFloat32(o,true),y=d.getFloat32(o+4,true),z=d.getFloat32(o+8,true)
  if(!(x*side>0&&x*side<.26&&y>.44&&y<.96&&Math.abs(z)<.13))throw Error('Invalid CheRa muscle coordinates')
  rest[4*i]=x;rest[4*i+1]=y;rest[4*i+2]=z
 }
 if(!index.every(i=>i<n))throw Error('Invalid CheRa muscle triangle')
 return [{id,rest,index}]
}
