// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
import { BufferAttribute, BufferGeometry, Matrix4, Object3D, Quaternion, SkinnedMesh, Uint16BufferAttribute, Vector3 } from '../three.js';
import { GLTFLoader } from '../GLTFLoader.js';
import { JOINT_COUNT, JOINTS, PARENT } from './skeleton.js';
import { refine, subdivision } from './subdivide.js';
const SUBDIVISION_LEVELS = 2;
const WELD_PRECISION = 1e5;
const INFLUENCES = 4;
export async function loadHandAsset(url) {
    const gltf = await new GLTFLoader().loadAsync(url);
    return buildHandAsset(gltf.scene);
}
export function buildHandAsset(scene, levels = SUBDIVISION_LEVELS) {
    let mesh;
    scene.traverse((o)=>{
        if (o.isSkinnedMesh) mesh = o;
    });
    if (!mesh) throw new Error('手部模型中没有蒙皮网格');
    const assetBones = mesh.skeleton.bones;
    const toJoint = assetBones.map((b)=>JOINTS.indexOf(b.name));
    if (toJoint.some((j)=>j < 0) || assetBones.length !== JOINT_COUNT) {
        throw new Error('手部模型骨骼与 WebXR 手部关节定义不匹配');
    }
    const byJoint = JOINTS.map((name)=>assetBones.findIndex((b)=>b.name === name));
    return {
        rig: buildRestRig(byJoint.map((i)=>assetBones[i].position.clone()), byJoint.map((i)=>assetBones[i].quaternion.clone()), byJoint.map((i)=>mesh.skeleton.boneInverses[i].clone())),
        geometry: buildSmoothGeometry(mesh.geometry, toJoint, levels)
    };
}
export function buildRestRig(positions, quaternions, boneInverses) {
    const localQuaternions = quaternions.map((q, i)=>{
        const p = PARENT[i];
        return p < 0 ? q.clone() : quaternions[p].clone().invert().multiply(q);
    });
    const localOffsets = positions.map((pos, i)=>{
        const p = PARENT[i];
        if (p < 0) return pos.clone();
        const inv = quaternions[p].clone().invert();
        return pos.clone().sub(positions[p]).applyQuaternion(inv);
    });
    return {
        positions,
        quaternions,
        localQuaternions,
        localOffsets,
        boneInverses
    };
}
function buildSmoothGeometry(source, toJoint, levels) {
    const pos = source.getAttribute('position');
    const skinIndex = source.getAttribute('skinIndex');
    const skinWeight = source.getAttribute('skinWeight');
    const dim = 3 + JOINT_COUNT;
    const weld = new Map();
    const remap = new Uint32Array(pos.count);
    const welded = [];
    for(let v = 0; v < pos.count; v++){
        const key = [
            pos.getX(v),
            pos.getY(v),
            pos.getZ(v)
        ].map((c)=>Math.round(c * WELD_PRECISION)).join(',');
        let id = weld.get(key);
        if (id === undefined) {
            id = weld.size;
            weld.set(key, id);
            const row = new Array(dim).fill(0);
            row[0] = pos.getX(v);
            row[1] = pos.getY(v);
            row[2] = pos.getZ(v);
            for(let k = 0; k < INFLUENCES; k++){
                row[3 + toJoint[skinIndex.getComponent(v, k)]] += skinWeight.getComponent(v, k);
            }
            welded.push(...row);
        }
        remap[v] = id;
    }
    const srcIndex = source.getIndex();
    let index = Uint32Array.from({
        length: srcIndex.count
    }, (_, i)=>remap[srcIndex.getX(i)]);
    let data = Float32Array.from(welded);
    for(let l = 0; l < levels; l++){
        const finer = subdivision(index, data.length / dim);
        data = refine(finer, data, dim);
        index = finer.index;
    }
    return toSkinnedGeometry(index, data, dim);
}
function toSkinnedGeometry(index, data, dim) {
    const count = data.length / dim;
    const positions = new Float32Array(count * 3);
    const joints = new Uint16Array(count * INFLUENCES);
    const weights = new Float32Array(count * INFLUENCES);
    const order = Array.from({
        length: JOINT_COUNT
    }, (_, j)=>j);
    for(let v = 0; v < count; v++){
        const base = v * dim;
        positions.set(data.subarray(base, base + 3), v * 3);
        const w = data.subarray(base + 3, base + dim);
        const top = order.slice().sort((a, b)=>w[b] - w[a]).slice(0, INFLUENCES);
        const sum = top.reduce((s, j)=>s + w[j], 0);
        top.forEach((j, k)=>{
            joints[v * INFLUENCES + k] = j;
            weights[v * INFLUENCES + k] = w[j] / sum;
        });
    }
    const geometry = new BufferGeometry();
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, INFLUENCES));
    geometry.setAttribute('skinWeight', new BufferAttribute(weights, INFLUENCES));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
}
