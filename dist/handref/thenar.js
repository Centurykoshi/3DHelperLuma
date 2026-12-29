// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
import { Bone, Quaternion, Vector3 } from '../three.js';
import { FINGER_CHAINS, JOINT_COUNT, WRIST, jointIndex } from './skeleton.js';
const mcp = jointIndex(FINGER_CHAINS.thumb[1]);
export class Thenar extends Bone {
    static index = JOINT_COUNT;
    wristDelta = new Quaternion();
    rest = new Vector3();
    posed = new Vector3();
    bindInverses(rig) {
        return [
            ...rig.boneInverses,
            rig.boneInverses[mcp]
        ];
    }
    follow(rig, wrist, points) {
        this.wristDelta.copy(rig.quaternions[WRIST]).invert().premultiply(wrist);
        this.rest.subVectors(rig.positions[mcp], rig.positions[WRIST]).applyQuaternion(this.wristDelta).normalize();
        this.posed.subVectors(points[mcp], points[WRIST]).normalize();
        this.position.copy(points[mcp]);
        this.quaternion.setFromUnitVectors(this.rest, this.posed).multiply(this.wristDelta).multiply(rig.quaternions[mcp]);
    }
}
