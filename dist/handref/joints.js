// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
import { MathUtils, Quaternion, Vector3 } from '../three.js';
import { JOINT_CONSTRAINTS } from './anatomy.js';
import { FINGER_CHAINS, JOINT_COUNT, jointIndex } from './skeleton.js';
export const DOF_SIZE = {
    hinge: 1,
    saddle: 2,
    opposition: 3
};
function buildDofs() {
    const dofs = [];
    const lower = [];
    const upper = [];
    const range = ([min, max])=>{
        lower.push(MathUtils.degToRad(min));
        upper.push(MathUtils.degToRad(max));
    };
    for(let joint = 0; joint < JOINT_COUNT; joint++){
        const c = JOINT_CONSTRAINTS[joint];
        if (c.kind === 'root' || c.kind === 'fixed') continue;
        dofs.push({
            joint,
            kind: c.kind,
            offset: lower.length
        });
        if (c.kind === 'opposition') [
            c.lift,
            c.across,
            c.twist
        ].forEach(range);
        else range(c.flex);
        if (c.kind === 'saddle') range(c.spread);
    }
    return {
        dofs,
        lower,
        upper
    };
}
const built = buildDofs();
export const JOINT_DOFS = built.dofs;
export const ANGLE_LOWER = built.lower;
export const ANGLE_UPPER = built.upper;
export const ANGLE_COUNT = ANGLE_LOWER.length;
export function angleOffset(joint) {
    const d = JOINT_DOFS.find((x)=>x.joint === joint);
    if (!d) throw new Error(`关节 ${joint} 没有自由度`);
    return d.offset;
}
export function fingerAngles(finger) {
    const joints = FINGER_CHAINS[finger].map(jointIndex);
    return JOINT_DOFS.filter((d)=>joints.includes(d.joint)).flatMap((d)=>Array.from({
            length: DOF_SIZE[d.kind]
        }, (_, i)=>d.offset + i));
}
export const restAngles = ()=>new Array(ANGLE_COUNT).fill(0);
export function averageAngles(list) {
    return restAngles().map((_, i)=>list.reduce((sum, angles)=>sum + angles[i], 0) / list.length);
}
export function thumbBaseRotation(out, lift, across, twist) {
    const pronation = -(lift + across) * THUMB_PRONATION + twist;
    return out.setFromAxisAngle(AXIS_Y, lift).multiply(q.setFromAxisAngle(AXIS_X, -across)).multiply(q.setFromAxisAngle(AXIS_Z, pronation));
}
export function poseFromAngles(rig, angles, out, start = 0) {
    const rest = rig.localQuaternions;
    for(let j = 0; j < JOINT_COUNT; j++)out[j].copy(rest[j]);
    for (const { joint, kind, offset } of JOINT_DOFS){
        const a = start + offset;
        const r = out[joint];
        if (kind === 'hinge') r.multiply(q.setFromAxisAngle(AXIS_X, -angles[a]));
        else if (kind === 'saddle') r.multiply(q.setFromAxisAngle(AXIS_Y, angles[a + 1])).multiply(q.setFromAxisAngle(AXIS_X, -angles[a]));
        else r.multiply(thumbBaseRotation(q2, angles[a], angles[a + 1], angles[a + 2]));
    }
    return out;
}
const THUMB_PRONATION = 1.2;
const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);
const q = new Quaternion();
const q2 = new Quaternion();
