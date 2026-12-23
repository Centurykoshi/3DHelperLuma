import {buildPoseTarget} from './pose-target.js';
self.onmessage=e=>{
 const {ticket,state}=e.data;
 try{
  const t=performance.now(),parts=buildPoseTarget(state);
  self.postMessage({ticket,parts,ms:performance.now()-t},parts.flatMap(p=>[p.position.buffer,p.normal.buffer]));
 }catch{self.postMessage({ticket,error:'unavailable'});}
};
