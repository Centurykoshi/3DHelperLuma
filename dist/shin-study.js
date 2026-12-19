// Paired DU right tibialis anterior, independent region. SHN2 package is lazy-loaded only on opt-in.
export const extraInfo=[
 {name:'Right tibialis anterior',cue:'The long muscle alongside the front of the shin lifts the foot.',color:'#b77365'}
];
export function readShin(buffer){
 const d=new DataView(buffer),limit=d.byteLength;
 if(limit<8||d.getUint32(0)!==0x53484e32||d.getUint32(4,true)!==extraInfo.length)throw Error('Invalid right-shin data');
 let p=8;const parts=[];
 for(let j=0;j<extraInfo.length;j++){
  if(p+32>limit)throw Error('Incomplete right-shin object');
  const n=d.getUint32(p,true),t=d.getUint32(p+4,true),lo=[],span=[];p+=8;
  for(let k=0;k<3;k++)lo.push(d.getFloat32(p+k*4,true));
  for(let k=0;k<3;k++)span.push(d.getFloat32(p+12+k*4,true));p+=24;
  if(!n||n>65535||!t||t>180000||!lo.every(x=>Number.isFinite(x)&&Math.abs(x)<2)||!span.every(x=>Number.isFinite(x)&&x>0&&x<1)||p+6*n+6*t>limit)throw Error('Invalid shin bounds or topology');
  const rest=new Float32Array(4*n),ix=new Uint16Array(t*3);
  for(let i=0;i<n;i++){
   for(let k=0;k<3;k++)rest[i*4+k]=lo[k]+span[k]*d.getUint16(p+i*6+k*2,true)/65535;
   rest[i*4+3]=0;
  }
  p+=6*n;for(let i=0;i<ix.length;i++){const v=d.getUint16(p+2*i,true);if(v>=n)throw Error('Invalid right-shin index');ix[i]=v}p+=2*ix.length;
  parts.push({id:7+j,rest,index:ix});
 }
 if(p!==limit)throw Error('Unexpected right-shin data');return parts;
}
