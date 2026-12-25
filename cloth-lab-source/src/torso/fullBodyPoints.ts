/* Full Body-only anatomical point routing; native HandRef actions unchanged.
 * Apache-2.0, see NOTICE. Unlike the cropped mode's distal-only handles, every
 * physical point has one stable visible marker. A tap selects native joint
 * axes, a drag manipulates the existing native reachable child. */
import { Vector3 } from 'three';
import { FULL_PELVIS_HANDLE, HANDLES, type Handle } from './reach';
import { PELVIS, TORSO_PARENT, torsoJoint, limbName, SIDES, type TorsoFrames } from './skeleton';

export interface FullBodyPoint {
  id: string;
  label: string;
  hint: string;
  anchor: number;
  /** Optional alias on a real rigid native segment; never an independent bone. */
  segment?: { end: number; share: number };
  select: Handle;
  drag: Handle;
  /** One primary marker for each editable native articulation. */
  primary?: boolean;
}

const handles = [...HANDLES.upper, ...HANDLES.lower, FULL_PELVIS_HANDLE];
const byJoint = new Map(handles.map(h => [h.joint,h]));
export const fullBodyAction = (joint: number | null): Handle | undefined => joint === null ? undefined : byJoint.get(joint);
const handle = (i: number): Handle => {const h=fullBodyAction(i);if(!h)throw new Error('Missing native full-body handle '+i);return h};
const chest=torsoJoint('chest'),neck=torsoJoint('neck');
// "Chest" is a clearly labeled point on the same chest bone whose pivot is at the waist.
// Neck is a native endpoint, not a head/neck articulation.
export const FULL_BODY_POINTS: readonly FullBodyPoint[] = [
  {id:'pelvis',label:'Pelvis',hint:'Click for pelvic tilt; drag to tilt the grounded pelvis.',anchor:PELVIS,select:handle(PELVIS),drag:handle(PELVIS),primary:true},
  {id:'waist',label:'Waist',hint:'Same waist/chest articulation: bend, side bend or twist the torso.',anchor:chest,select:handle(chest),drag:handle(chest),primary:true},
  {id:'chest',label:'Chest',hint:'Chest point on the same waist/chest segment; not a separate stomach joint.',anchor:chest,segment:{end:neck,share:.52},select:handle(chest),drag:handle(chest)},
  {id:'neck',label:'Neck base',hint:'Native torso endpoint; click for torso axes or drag to bend the torso. No independent head or neck.',anchor:neck,select:handle(chest),drag:handle(chest)},
  ...SIDES.flatMap(side => {
    const name=side==='left'?'Left':'Right';
    const shoulder=torsoJoint(limbName('shoulder',side)),elbow=torsoJoint(limbName('elbow',side)),wrist=torsoJoint(limbName('wrist',side));
    const hip=torsoJoint(limbName('hip',side)),knee=torsoJoint(limbName('knee',side)),ankle=torsoJoint(limbName('ankle',side)),toe=torsoJoint(limbName('toe',side));
    return [
      {id:limbName('shoulder',side),label:name+' shoulder',hint:'Click shoulder axes; drag to swing the upper arm.',anchor:shoulder,select:handle(shoulder),drag:handle(shoulder),primary:true},
      {id:limbName('elbow',side),label:name+' elbow',hint:'Click elbow axes; drag to move the elbow using the shoulder.',anchor:elbow,select:handle(elbow),drag:handle(shoulder),primary:true},
      {id:limbName('wrist',side),label:name+' wrist',hint:'Forearm endpoint: click elbow axes or drag the native forearm target.',anchor:wrist,select:handle(elbow),drag:handle(elbow)},
      {id:limbName('hip',side),label:name+' hip',hint:'Click hip axes; drag to swing the thigh without translating the seated root.',anchor:hip,select:handle(hip),drag:handle(hip),primary:true},
      {id:limbName('knee',side),label:name+' knee',hint:'Click knee axes; drag to move the knee using the hip.',anchor:knee,select:handle(knee),drag:handle(hip),primary:true},
      {id:limbName('ankle',side),label:name+' ankle',hint:'Click ankle axes; drag to move the ankle using the native knee handle.',anchor:ankle,select:handle(ankle),drag:handle(knee),primary:true},
      {id:limbName('toe',side),label:name+' toe',hint:'Foot endpoint: click ankle axes or drag to angle the foot.',anchor:toe,select:handle(ankle),drag:handle(ankle)},
    ];
  }),
];

export function fullBodyPointPosition(point: FullBodyPoint, frames: TorsoFrames, out: Vector3): Vector3 {
  out.copy(frames.p[point.anchor]);
  if(point.segment)out.lerp(frames.p[point.segment.end],point.segment.share);
  return out;
}
export const fullBodyBoneParent = (point: FullBodyPoint) => point.segment ? -1 : TORSO_PARENT[point.anchor];
export interface ProjectedPosePoint<T>{value:T;x:number;y:number;depth:number;id:string}
/** Nearest physical point, stable front-most resolution for coincident projected anchors.
 * Leave the opposite-side point selectable by its explicit panel entry or another view. */
export function nearestFullBodyPoint<T>(points:readonly ProjectedPosePoint<T>[],x:number,y:number):T{
  if(!points.length)throw new Error('No active full body points');
  const d=(p:ProjectedPosePoint<T>)=>Math.hypot(p.x-x,p.y-y);
  return points.reduce((a,b)=>Math.abs(d(a)-d(b))<=.1 ? a.depth===b.depth ? (a.id<=b.id?a:b) : a.depth<b.depth?a:b : d(a)<d(b)?a:b).value;
}
export function activeFullBodyPoint(editing:number|null,picked:string|null):string|null {
  if(editing===null)return null;
  const chosen=FULL_BODY_POINTS.find(p=>p.id===picked&&p.select.joint===editing);
  return chosen?.id??FULL_BODY_POINTS.find(p=>p.primary&&p.select.joint===editing)?.id??null;
}
