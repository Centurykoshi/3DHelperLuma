/** Actual original native A40 pattern-bind → original Full Body Stand.
 * Uses the exact original local-quaternion slerp path; lower/pelvis fixed
 * because the approved Swing bind has the same stationary lower source.
 * No A40 alias for Stand or arbitrary lower pose.
 */
import {FIGURES} from '../torso/figures';
import {torsoAnglesFromSpec,standingAngles} from '../torso/presets';
import {createTorsoPose,torsoPoseFromAngles} from '../torso/joints';
import {articulate,createFrames,type TorsoFrames} from '../torso/skeleton';
import {Quaternion} from 'three';
export const SWING_STAND_PREP_ROUTE_ID='native-joined-swing-A40-to-original-Stand-007-v1';
export const STAND_PREP_DT=.02,STAND_PREP_STEPS=80;
const bindLocal=torsoPoseFromAngles(torsoAnglesFromSpec({both:{shoulder:{sideways:40}}}),createTorsoPose());
const standLocal=torsoPoseFromAngles(standingAngles(FIGURES.dress.female),createTorsoPose());
export function originalNativeStandFrame(step:number):TorsoFrames{
 if(!Number.isInteger(step)||step<0||step>STAND_PREP_STEPS)throw Error('Unverified original Stand prep step');
 const share=step/STAND_PREP_STEPS;
 const local=bindLocal.map((q,i)=>new Quaternion().slerpQuaternions(q,standLocal[i],share));
 return articulate(local,createFrames(FIGURES.lower));
}
