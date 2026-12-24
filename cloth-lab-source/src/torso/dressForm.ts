import { Quaternion, Vector3, BufferAttribute, BufferGeometry, Color, Mesh, type Object3D } from 'three';
import { clipMesh } from '../math/clip';
import { surfaceNets } from '../math/surfaceNets';
import type { FabricFinish } from '../render/materials';
import { BodyShape, jointShape } from './bodyShape';
import type { Figure } from './figures';
import { baseName, TORSO_JOINT_COUNT, restFrames, type TorsoFrames } from './skeleton';
import { LinearBlendSkin } from './skinning';

/** 人台的颜色与质感：浅灰的亚麻布 */
export const DRESS_FORM_COLOR = '#b9b4ab';
export const DRESS_FORM_FINISH: FabricFinish = { roughness: 0.9, sheen: 0.35, sheenRoughness: 0.7, specularIntensity: 0.2, clearcoat: 0, clearcoatRoughness: 0 };
/** 人台网格的采样间距（米）：人台大多被衣服盖住，露出的颈、腕、腰臀不需要更细 */
const CELL = 0.008;

/**
 * 下半身人台的网格（人体空间，静止姿态），按蒙皮跟随骨骼。形体取自真实人体（bench/legs.ts）：腿、脚常露在裙摆下面，要经得起看；
 * 布料碰撞用的是拟合它的基本形，深屈膝时还要同步处理脚跟对臀部的挤压。
 */
export type LegForm = BufferGeometry;

export function buildLegForm(scene: Object3D): LegForm {
  const { geometry } = scene.getObjectByName('legs') as Mesh;
  return tint(geometry);
}

export function bindLegs(legs: LegForm, figure: Figure): LinearBlendSkin {
  const { skinWeight, skinIndex } = legs.attributes;
  // legs.glb 的权重为归一化字节，直接读底层数组时需还原为 0～1。
  const weights = Float32Array.from(skinWeight.array, (w) => w / 255);
  return new LinearBlendSkin(restFrames(figure), skinIndex.array, weights);
}

/** 绑定网格保持不变，只在姿态变化时重新蒙皮，避免在上一帧被压缩的表面上累积形变。 */
export class PosedLegs {
  readonly geometry: BufferGeometry;
  private readonly skin: LinearBlendSkin;
  private readonly rest: Float32Array;
  private readonly posed: Float32Array;

  constructor(legs: LegForm, figure: Figure) {
    this.skin = bindLegs(legs, figure);
    this.rest = Float32Array.from(legs.attributes.position.array);
    this.posed = new Float32Array(this.rest.length);
    this.geometry = new BufferGeometry().setIndex(legs.index)
      .setAttribute('color', legs.attributes.color)
      .setAttribute('position', new BufferAttribute(this.posed, 3));
  }

  update(body: BodyShape, frames: TorsoFrames): void {
    body.setPose(frames);
    if (body.stationary) return;
    const { skin, rest, posed, geometry } = this;
    skin.setPose(frames);
    for (let i = 0; i < rest.length; i += 3) skin.apply(i / 3, rest[i], rest[i + 1], rest[i + 2], false, posed, i);
    body.compressThighs(rest, posed);
    // The skinned leg mesh and the solver's fitted thigh shapes diverge
    // in flexion. Correct only the protruding hip/thigh vertices, from rest.
    const sample = {mask:0,distance:0}, slope = new Vector3();
    for (let i=0;i<posed.length;i+=3) {
      const weight = Math.min(1,Math.max(0,(rest[i+1]-.43)/.10));
      if (!weight) continue;
      // Re-evaluate near curved joints. Limit displacement to avoid pulling
      // exposed anatomy into a different limb in a compressed pose.
      let budget=.026;
      for (let pass=0;pass<3 && budget>0;pass++) {
        const x=posed[i], y=posed[i+1], z=posed[i+2];
        body.sample(x,y,z,.04,sample);
        if (!sample.mask || sample.distance <= -.0008) break;
        body.gradient(x,y,z,sample.mask,slope);
        const norm = slope.length();
        if (norm < .3) break;
        const shift=weight*Math.min(budget,(sample.distance+.0008)/norm);
        budget-=shift;
        slope.multiplyScalar(shift/norm);
        posed[i]-=slope.x;
        posed[i+1]-=slope.y;
        posed[i+2]-=slope.z;
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.boundingSphere = null;
  }
}

function tint(geometry: BufferGeometry): BufferGeometry {
  const { r, g, b } = new Color(DRESS_FORM_COLOR);
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

/** 上半身人台跟随一根骨骼的一块：几何体在骨骼的局部坐标中（静止姿态下以关节为原点） */
export interface DressFormPart {
  joint: number;
  geometry: BufferGeometry;
}

/**
 * 上半身人台的网格：按骨骼分块，每块是那根骨骼上的基本形（bodyShape.ts）网格化，刚性跟随骨骼。
 * 各块的并集总在布料碰撞的形体（各骨骼之间也平滑合并）里面或表面上，任何姿态下人台都不会从衣服里露出来；
 * 若整体网格化再蒙皮，关节处（腋下、肘）的蒙皮与平滑合并的形体差出一两厘米，超过衬衫的厚度。
 * 代价是骨骼之间（颈根、肩、肘、腰）是两块的硬交线，像关节人台；这些地方大多在衣服里面。
 */
export function buildDressForm(figure: Figure): DressFormPart[] {
  const parts: DressFormPart[] = [];
  for (let joint = 0; joint < TORSO_JOINT_COUNT; joint++) {
    const shape = jointShape(figure, joint);
    if (!shape) continue;
    const whole = surfaceNets((x, y, z) => shape.distance(x, y, z) + .001, shape.bounds, CELL);
    const { positions, normals, index } = shape.cut ? clipMesh(whole, shape.cut) : whole;
    const origin = figure.rest[joint];
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] -= origin.x;
      positions[i + 1] -= origin.y;
      positions[i + 2] -= origin.z;
    }
    const geometry = new BufferGeometry();
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    parts.push({ joint, geometry: tint(geometry) });
  }
  return parts;
}

/** The solver makes narrow spaces for folded sleeves between touching limbs.
 * Apply the same compression to visible arms, always starting from rest. */
export class ArmClearance {
  private readonly pieces;
  private readonly body: BodyShape;
  constructor(figure:Figure, crevice:number, parts:DressFormPart[]) {
    this.body = new BodyShape(figure,crevice);
    this.pieces = parts.filter(({joint})=>['shoulder','elbow'].includes(baseName(joint)))
      .map(({joint,geometry})=>({joint,geometry,rest:Float32Array.from(geometry.attributes.position.array)}));
  }
  reset() {
    for(const {geometry,rest} of this.pieces) geometry.attributes.position.array.set(rest);
  }
  update(frames:TorsoFrames) {
    const body=this.body.setPose(frames);
    if (body.stationary) return;
    const point=new Vector3(), slope=new Vector3(), inverse=new Quaternion();
    const sample={mask:0,distance:0};
    for (const {joint,geometry,rest} of this.pieces) {
      const attribute=geometry.attributes.position;
      const q=frames.q[joint], origin=frames.p[joint];
      inverse.copy(q).invert();
      attribute.array.set(rest);
      for(let i=0;i<rest.length;i+=3){
        point.fromArray(rest,i).applyQuaternion(q).add(origin);
        body.sample(point.x,point.y,point.z,.04,sample);
        if(!sample.mask || sample.distance<=0) continue;
        let remaining=.014;
        for(let pass=0;pass<3 && remaining>0 && sample.distance>0;pass++){
          body.gradient(point.x,point.y,point.z,sample.mask,slope);
          const norm=slope.length();
          if(norm<.2) break;
          const shift=Math.min(remaining,(sample.distance+.0005)/norm);
          slope.multiplyScalar(shift/norm);
          point.sub(slope);
          const previous=sample.distance;
          body.sample(point.x,point.y,point.z,.04,sample);
          if(!sample.mask || sample.distance>=previous) {
            point.add(slope);
            break;
          }
          remaining-=shift;
        }
        point.sub(origin).applyQuaternion(inverse);
        attribute.setXYZ(i/3,point.x,point.y,point.z);
      }
      attribute.needsUpdate=true;
      geometry.boundingSphere=null;
    }
  }
}
