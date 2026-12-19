import {restGuardRegions,unchangedRegionMask} from './chera-rest-guard.js?v=1'
import {neutralCheRaBounds} from './chera-rest-bounds.js?v=1'
const support=restGuardRegions(neutralCheRaBounds)
export function computeRestGuard({rest,current,triangles,anchorMask,forearm}){
 // The frozen Female host has 169,362 vertices. Unknown topology cannot reuse
 // a previous fit. Inputs are private local copies; no host data are sent away.
 if(!(rest instanceof Float32Array)||!(current instanceof Float32Array)||
    !(triangles instanceof Uint32Array)||rest.length!==169362*5||
    current.length!==169362*3||triangles.length!==338720*3)return 0
 const mask=unchangedRegionMask(rest,current,triangles,support,anchorMask)
 if(!forearm)return mask
 const {reference,min,max}=forearm
 if(!(reference instanceof Float32Array)||reference.length!==current.length||
   [min,max].some(x=>!Array.isArray(x)||x.length!==3||!x.every(Number.isFinite)))return {mask,forearm:false}
 const region=restGuardRegions([{id:52,min,max}])
 return {mask,forearm:!!unchangedRegionMask(rest,current,triangles,region,1,reference,3e-7)}
}
if(typeof self!=='undefined')self.onmessage=e=>{
 let mask=0
 try{mask=computeRestGuard(e.data)}catch{}
 self.postMessage(mask)
}
