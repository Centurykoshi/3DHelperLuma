// Only intact authored-left CheRa source pieces given honest regional names.
// The existing left/right necks, all other muscle poses and the native rig
// are unchanged. These optional pieces share the established Rest gate.
import {staticLeftJaw,canShowStaticLeftJaw} from './chera-static-left-jaw.js?v=1'

export const staticFaceSpecs=Object.freeze([
 staticLeftJaw,
 Object.freeze({id:60,n:2213,t:4422,asset:'female-chera-60.bin',
  name:'Left upper side-head muscle',cue:'Authored CheRa volume on the upper left side of the head, shown at Rest.',color:'#b789aa'}),
 Object.freeze({id:62,n:1230,t:2456,asset:'female-chera-62.bin',
  name:'Left lower side-head muscle',cue:'Separate authored CheRa volume lower on the left side of the head, shown at Rest.',color:'#c79570'}),
])
export const canShowStaticFace=canShowStaticLeftJaw
