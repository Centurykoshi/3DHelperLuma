// Isolated geometry asset, not registered in the app. Label 21 reserved.
// Per-figure independent left Denver donor. No synthesized or mirrored side.
export const leftShinInfo = Object.freeze({
 id:21, name:"Left tibialis anterior",
 cue:"The muscle along the front of the left shin helps lift the foot.",
 side:"left",
 color:"#b77365"
});
export function readLeftShin(buffer){
 const d=new DataView(buffer),size=d.byteLength;
 if(size<16||d.getUint32(0)!==0x4c534831||
    d.getUint16(4,true)!==1||d.getUint16(6,true)!==leftShinInfo.id) throw Error("Invalid left shin file");
 const n=d.getUint32(8,true),t=d.getUint32(12,true);
 if(n<4||n>65535||t<4||t>130000||size!==16+12*n+6*t) throw Error("Invalid left shin size");
 const rest=new Float32Array(n*3),index=new Uint16Array(t*3);
 for(let i=0;i<n;i++){
  const x=d.getFloat32(16+12*i,true),y=d.getFloat32(20+12*i,true),z=d.getFloat32(24+12*i,true);
  if(!Number.isFinite(x)||x<.02||x>.2||!Number.isFinite(y)||y<.035||y>.274||
     !Number.isFinite(z)||Math.abs(z)>.1) throw Error("Invalid left shin position");
  rest[3*i]=x;rest[3*i+1]=y;rest[3*i+2]=z;
 }
 let at=16+12*n;
 for(let i=0;i<t;i++){
  const a=d.getUint16(at,true),b=d.getUint16(at+2,true),c=d.getUint16(at+4,true);at+=6;
  if(a>=n||b>=n||c>=n||a===b||a===c||b===c)throw Error("Invalid left shin triangle");
  index[3*i]=a;index[3*i+1]=b;index[3*i+2]=c;
 }
 return {info:leftShinInfo,rest,index};
}
// Keep adoption local to the left add-on. The core ecórché writer uses a
// four-float indexed rest shape; this rigid shank needs no per-vertex bend.
export function readLeftShinAddon(buffer){
 const {rest,index}=readLeftShin(buffer),weighted=new Float32Array(rest.length/3*4);
 for(let i=0,j=0;i<rest.length;i+=3,j+=4){
  weighted[j]=rest[i];weighted[j+1]=rest[i+1];weighted[j+2]=rest[i+2];
 }
 return [{id:leftShinInfo.id,rest:weighted,index}];
}
export function leftShinHold(figure,angles,photoMatch=false){
 if(photoMatch)return "Left shin isn’t supported in Photo Match.";
 const knee=angles['L knee']??0,hip=angles['L hip']??0,
       open=angles['L open']??0,turn=angles['L turnout']??0;
 if(figure==='Male'&&knee>90)return "Left shin is hidden past 90° of knee bend on Male, where it doesn’t clear the thigh.";
 if(![knee,hip,open,turn].every(Number.isFinite)||knee<0||knee>135||
    hip<0||hip>90||Math.abs(open)>20||Math.abs(turn)>12)
  return "Left shin isn’t verified at this leg angle.";
 return "";
}
