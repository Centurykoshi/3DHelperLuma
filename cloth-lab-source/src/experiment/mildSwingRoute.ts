/** One bounded native route for the approved A40 Swing seed. Not a general pose selector. */
import {FIGURES} from '../torso/figures';
import {torsoAnglesFromSpec} from '../torso/presets';
import {createTorsoPose,torsoPoseFromAngles} from '../torso/joints';
import {articulate,createFrames,type TorsoFrames} from '../torso/skeleton';
export const SWING_ROUTE_ID='native-joined-swing-a40-twist8-return-007-v1';
export const SWING_ROUTE_DT=.02;
export const SWING_ROUTE_STEPS=80;
export function routeShare(step:number){if(!Number.isInteger(step)||step<0||step>SWING_ROUTE_STEPS)throw Error('Unverified native Swing route step');return step<=40?step/40:(80-step)/40;}
export function mildSwingFrame(step:number):TorsoFrames{
 const t=routeShare(step),smooth=t*t*(3-2*t);
 // Exactly same native authored shoulder bind as frozen A40. Only chest twist changes.
 const angles=torsoAnglesFromSpec({central:{chest:{twist:8*smooth}},both:{shoulder:{sideways:40}}});
 return articulate(torsoPoseFromAngles(angles,createTorsoPose()),createFrames(FIGURES.lower));
}
