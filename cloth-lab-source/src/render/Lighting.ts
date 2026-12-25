/* Modified in Skirt Lab: optional skirt presentation controls. Apache-2.0, see NOTICE. */
import {
  DirectionalLight, SpotLight, PointLight, Color,
  HemisphereLight,
  MathUtils,
  PMREMGenerator,
  Vector3,
  type Camera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { LightState } from '../state';
import {studioLightColors, type StudioColors, type HexColor} from './studioColors';

/**
 * 主光方位角、高度角（度）→ 指向光源的单位向量，坐标为（右、上、朝镜头）：方位 0 为正对镜头方向打光，
 * 正值来自右侧；高度正值来自上方。光照与光照盒子控件共用
 */
export function lightDirection(azimuth: number, elevation: number, out: Vector3): Vector3 {
  const az = MathUtils.degToRad(azimuth);
  const el = MathUtils.degToRad(elevation);
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

/** 方位角归到 (-180, 180] */
export const wrapAzimuth = (degrees: number) => 180 - ((((180 - degrees) % 360) + 360) % 360);

/** lightDirection 的逆：指向光源的方向 → 方位角（归到 (-180, 180]）、高度角（度，取整） */
export function lightAngles(direction: Vector3): { azimuth: number; elevation: number } {
  const d = v0.copy(direction).normalize();
  return {
    azimuth: wrapAzimuth(Math.round(MathUtils.radToDeg(Math.atan2(d.x, d.z)))),
    elevation: Math.round(MathUtils.radToDeg(Math.asin(MathUtils.clamp(d.y, -1, 1)))),
  };
}

const v0 = new Vector3();
type Lamp = DirectionalLight | PointLight | SpotLight;

function createLamp(type: string): Lamp {
  const lamp = type === 'Sun' ? new DirectionalLight() :
    type === 'Point' ? new PointLight() : new SpotLight();
  if (lamp instanceof PointLight) return lamp;
  const shadow = lamp.shadow;
  shadow.mapSize.set(2048,2048);
  Object.assign(shadow.camera, {near:.05, far:2});
  if (lamp instanceof DirectionalLight) {
    Object.assign(shadow.camera, {left:-.32, right:.32, top:.32, bottom:-.32});
  }
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -.0002;
  shadow.normalBias = .0015;
  shadow.radius = 3;
  return lamp;
}

export class Lighting {
  private readonly lamps: Lamp[] = [];
  private readonly hemi = new HemisphereLight();
  private readonly reflectedFill = new HemisphereLight();
  private state!: LightState;
  private readonly energy = new Color();

  constructor(private readonly scene: Scene, renderer: WebGLRenderer) {
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    pmrem.dispose();
    scene.add(this.hemi, this.reflectedFill);
  }

  private removeLast() {
    const lamp = this.lamps.pop()!;
    lamp.removeFromParent();
    if (!(lamp instanceof PointLight)) lamp.target.removeFromParent();
    lamp.dispose();
  }

  apply(state: LightState, background:HexColor, colors:StudioColors): void {
    this.state = state;
    // Preserve scene order for the shadow caster. Reuse lights throughout drags.
    const mismatch = this.lamps.findIndex((lamp,i) => {
      const type = state.sources[i]?.type;
      return !type || (type === 'Sun') !== (lamp instanceof DirectionalLight)
        || (type === 'Point') !== (lamp instanceof PointLight);
    });
    if (mismatch >= 0) while (this.lamps.length > mismatch) this.removeLast();
    this.energy.setRGB(0,0,0);
    state.sources.forEach((source,i) => {
      if (!this.lamps[i]) {
        const lamp = createLamp(source.type);
        this.lamps.push(lamp);
        this.scene.add(lamp);
        if (!(lamp instanceof PointLight)) this.scene.add(lamp.target);
      }
      const lamp = this.lamps[i];
      lamp.visible = source.on && source.intensity > 0;
      lamp.color.set(source.color);
      lamp.intensity = source.intensity;
      if (lamp instanceof SpotLight) {
        lamp.angle = MathUtils.degToRad(source.type === 'Direct' ? 55 : source.cone);
        lamp.penumbra = source.type === 'Direct' ? .6 : .45;
      }
      if (lamp.visible) this.energy.add(lamp.color.clone().multiplyScalar(lamp.intensity));
    });
    const tint = studioLightColors(background,colors);
    this.hemi.color.copy(tint.sky);
    this.hemi.groundColor.copy(tint.ground);
    // Approximate incident RGB energy relative to the original two-light studio.
    const base = new Color('#fff6ec').multiplyScalar(2.8).add(new Color('#dfe8ff').multiplyScalar(1.25));
    for (const c of ['r','g','b'] as const) this.energy[c] = Math.min(2,this.energy[c]/base[c]);
    this.reflectedFill.color.copy(tint.bounceSky).multiply(this.energy);
    this.reflectedFill.groundColor.copy(tint.bounceGround).multiply(this.energy);
    this.reflectedFill.intensity=Math.min(7,state.ambient*tint.bounceScale);
    this.reflectedFill.visible=this.reflectedFill.intensity>0 && this.energy.getHex()!==0;
    this.hemi.intensity = state.ambient * .8;
    this.scene.environmentIntensity = state.ambient * .7;
  }

  colorDiagnostics(){
    return {sources:this.lamps.map((l,i)=>({type:this.state.sources[i].type,color:'#'+l.color.getHexString(),
      intensity:l.intensity,enabled:l.visible,shadow:l.castShadow,position:l.position.toArray()})),
      bounceSky:'#'+this.reflectedFill.color.getHexString(),bounceGround:'#'+this.reflectedFill.groundColor.getHexString(),
      bounceIntensity:this.reflectedFill.intensity,bounceActive:this.reflectedFill.visible};
  }

  update(camera: Camera, target: Vector3, followView = false, castShadows = true): void {
    let available = castShadows;
    this.lamps.forEach((lamp,i) => {
      const s = this.state.sources[i];
      lamp.castShadow = available && lamp.visible && !(lamp instanceof PointLight);
      if (lamp.castShadow) available = false;
      const dir = lightDirection(s.azimuth,s.elevation,v0);
      if (followView) dir.applyQuaternion(camera.quaternion);
      lamp.position.copy(target).add(dir);
      if (!(lamp instanceof PointLight)) {
        lamp.target.position.copy(target);
        lamp.target.updateMatrixWorld();
      }
    });
  }
}
