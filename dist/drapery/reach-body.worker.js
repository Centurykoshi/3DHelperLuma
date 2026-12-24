// Rebuilds the two caps and body motion from the existing original asset.
import {BufferGeometry,BufferAttribute} from './three.module.min.js';
import {decodeFemale,prepareFemaleReach} from './reach-stock.js';
import {prepareFemaleDisplay} from './reach-crop.js';
const expected='9faf62a59ab240b846fb175fa8aeaa3a85e1293bdd924cc836055eb0e0c344f3';
self.onmessage=async({data})=>{
 try{
  const ts=data.points;if(!Array.isArray(ts)||ts.length<2||ts.length>49||ts[0]!==0||ts.at(-1)!==1||ts.some((t,i)=>!Number.isFinite(t)||i>0&&ts[i-1]>=t))throw Error('Unsupported body sampling path');
  const start=performance.now(),r=await fetch('/female.body',{mode:'same-origin',credentials:'same-origin'});if(!r.ok)throw Error('Existing stock could not be loaded');
  const buffer=await r.arrayBuffer(),sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('');
  if(sha!==expected)throw Error('Unexpected current Stock Female');
  const input=decodeFemale(buffer),e=prepareFemaleReach(input),crop=prepareFemaleDisplay(input,e.pose(0));
  let index=null;const frames=[];
  for(const t of ts){
   const body=crop.render(e.pose(t),t);
   if(index&&index!==body.indices)throw Error('Unexpected changing display topology');
   index=body.indices;const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(body.positions,3));g.setIndex(new BufferAttribute(index,1));g.computeVertexNormals();
   frames.push({positions:body.positions,normal:g.attributes.normal.array});
  }
  self.postMessage({source:'/female.body',ms:performance.now()-start,frames,index},[index.buffer,...frames.flatMap(f=>[f.positions.buffer,f.normal.buffer])]);
 }catch(e){self.postMessage({error:e?.message||String(e)})}
};
