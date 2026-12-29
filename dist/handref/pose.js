// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
import { MathUtils } from '../three.js';
import { angleOffset, poseFromAngles, restAngles } from './joints.js';
import { FINGER_CHAINS, JOINT_COUNT, LONG_FINGERS, jointIndex } from './skeleton.js';
export const createPose = (rig)=>rig.localQuaternions.map((q)=>q.clone());
export function copyPose(out, src) {
    for(let i = 0; i < JOINT_COUNT; i++)out[i].copy(src[i]);
    return out;
}
export function slerpPose(out, target, t) {
    for(let i = 0; i < JOINT_COUNT; i++)out[i].slerp(target[i], t);
    return out;
}
const DIP_COUPLING = 0.7;
const METACARPAL_CUPPING = {
    index: 0,
    middle: 0,
    ring: 0.08,
    pinky: 0.16
};
const SPREAD_SIGN = {
    index: 1,
    middle: 0.25,
    ring: -1,
    pinky: -1
};
const THUMB_MCP_SHARE = 0.55;
const deg = MathUtils.degToRad;
export function anglesFromParams(params) {
    const angles = restAngles();
    const set = (joint, k, degrees)=>angles[angleOffset(joint) + k] = deg(degrees);
    for (const f of LONG_FINGERS){
        const p = params[f];
        const [meta, prox, inter, distal] = FINGER_CHAINS[f].map(jointIndex);
        if (METACARPAL_CUPPING[f] > 0) set(meta, 0, p.base * METACARPAL_CUPPING[f]);
        set(prox, 0, p.base);
        set(prox, 1, p.spread * SPREAD_SIGN[f]);
        set(inter, 0, p.curl);
        set(distal, 0, p.curl * DIP_COUPLING);
    }
    const t = params.thumb;
    const [meta, prox, distal] = FINGER_CHAINS.thumb.map(jointIndex);
    set(meta, 0, t.lift);
    set(meta, 1, t.across);
    set(prox, 0, t.curl * THUMB_MCP_SHARE);
    set(distal, 0, t.curl);
    return angles;
}
export const poseFromParams = (rig, params, out)=>poseFromAngles(rig, anglesFromParams(params), out);
