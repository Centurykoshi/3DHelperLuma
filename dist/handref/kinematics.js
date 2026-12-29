// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
import { JOINT_COUNT, PARENT } from './skeleton.js';
export function forwardKinematics(rig, pose, worldQ, worldP) {
    for(let i = 0; i < JOINT_COUNT; i++){
        const p = PARENT[i];
        if (p < 0) {
            worldQ[i].copy(pose[i]);
            worldP[i].copy(rig.localOffsets[i]);
        } else {
            worldQ[i].multiplyQuaternions(worldQ[p], pose[i]);
            worldP[i].copy(rig.localOffsets[i]).applyQuaternion(worldQ[p]).add(worldP[p]);
        }
    }
}
