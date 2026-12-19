// Female authored-left CheRa 26/p0/c2. Exact neutral skin only here.
// The volume, not the rig's degrees of freedom or existing other labels,
// is gated. This intentionally does not name an unlabelled masseter.
import {neutralCheRaPose} from './female-chera-study.js?v=1'
export const staticLeftJaw=Object.freeze({
 id:58,n:1722,t:3440,asset:'female-chera-58.bin',name:'Left side-jaw muscle',
 cue:'Authored CheRa muscle volume at the left side of the jaw, shown at Rest.',
 color:'#cf8e8a',
})
export function canShowStaticLeftJaw(subject,angles,fullSettled,match){
 return subject==='Female'&&fullSettled&&!match&&neutralCheRaPose(angles)
}
