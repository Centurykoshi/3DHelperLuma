/** Optional source-aware native cloth body contract. Legacy BodyShape remains
 * the default implementation. Joined tokens are opaque source-mask tuples, not
 * native old 31-bit primitive masks. This contract is structural, not a
 * replacement for ClothSolver, ClothSimulation, ClothSurface or original UI. */
import type { BodyShape } from '../torso/bodyShape';
import type { TorsoFrames } from '../torso/skeleton';
export type NativeClothContactBody = Pick<BodyShape,'pose'|'stationary'|'crevice'|'sample'|'carry'|'distance'|'gradient'|'normal'|'moved'> & {
 mergeContactMasks?: (a:number,b:number)=>number;
 validContactMask?: (token:number)=>boolean;
};
export type NativeClothPoseBody = NativeClothContactBody & {
 setPose(frames:TorsoFrames):unknown;
 travelTo(frames:TorsoFrames):number;
};
export interface NativeClothBodyProvider {
 readonly id:string;
 readonly pattern:TorsoFrames;
 /** Exact approved original native garment anchor guards (not regenerated from
  * another body or from a raw display mesh). */
 readonly guards:{normals:Float32Array;slide:Float32Array;depth:Float32Array};
 createBody(crevice:number,thickness:number):NativeClothPoseBody;
 /** Original native arms-down Stand in the same provider rig, not A40. */
 standingFrames():TorsoFrames;
 /** Source-verified route gate; never call old 44-primitive BodyShape. */
 directlyClear(from:TorsoFrames,to:TorsoFrames):boolean;
 /** Original native quaternion/FK interpolation with matching verified source
  * support. Caller retains original dt/body speed/travel limit. */
 interpolate(from:TorsoFrames,to:TorsoFrames,share:number,out:TorsoFrames):TorsoFrames;
}
