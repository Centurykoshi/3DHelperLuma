import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {ArmClearance,buildDressForm,buildLegForm,bindLegs,PosedLegs} from '../src/torso/dressForm';
import {BodyShape} from '../src/torso/bodyShape';
import {FIGURES} from '../src/torso/figures';
import {createTorsoPose,torsoPoseFromAngles, jointDofs} from '../src/torso/joints';
import {torsoAnglesById} from '../src/torso/presets';
import {createFrames,torsoForwardKinematics,torsoJoint} from '../src/torso/skeleton';

const file = readFileSync('skirt-public/models/legs.glb');
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer,'');
const form=buildLegForm(scene);
const figure=FIGURES.lower;
const skin=bindLegs(form,figure);
const rest=Float32Array.from(form.attributes.position.array);
const raw=new Float32Array(rest.length);
const legs=new PosedLegs(form,figure);
for (const id of ['upright','squat','kneesTogether','seiza','wSit','sit','split']) {
  const angles=torsoAnglesById(id==='split'?'upright':id).slice();
  if(id==='split'){
    const dof=jointDofs(torsoJoint('hip-right')).find(d=>d.key==='sideways');
    assert(dof); angles[dof.index]=70*Math.PI/180;
  }
  const pose=torsoPoseFromAngles(angles,createTorsoPose());
  const frames=torsoForwardKinematics(pose,createFrames(figure));
  const body=new BodyShape(figure,.005);
  legs.update(body,frames);
  skin.setPose(frames);
  for(let i=0;i<raw.length;i+=3)skin.apply(i/3,rest[i],rest[i+1],rest[i+2],false,raw,i);
  body.compressThighs(rest,raw);
  const corrected=legs.geometry.attributes.position.array;
  function outside(points:ArrayLike<number>){
    let count=0; const sample={mask:0,distance:0};
    for(let i=0;i<rest.length;i+=3){
      assert(Number.isFinite(points[i]+points[i+1]+points[i+2]));
      body.sample(points[i],points[i+1],points[i+2],.04,sample);
      if(rest[i+1]>.53 && sample.mask && sample.distance>.0015) count++;
    }
    return count;
  }
  const before=outside(raw),after=outside(corrected);
  console.log(id,before,after);
  assert(after<before);
  if(id==="split") assert.equal(after,0);
}

// Test the actual rendered torso pieces against the articulated collision surface.

for (const figure of Object.values(FIGURES.upper)) {
  const meshes=buildDressForm(figure);
  const arms=new ArmClearance(figure,.007,meshes);
  for(const id of ['stand','raise','akimbo','reach','twist','hold']){
    const pose=torsoPoseFromAngles(torsoAnglesById(id),createTorsoPose());
    const frames=torsoForwardKinematics(pose,createFrames(figure));
    arms.update(frames);
    const body=new BodyShape(figure,.007).setPose(frames);
    const point=new Vector3(), sample={mask:0,distance:0};
    let count=0, total=0;
    for(const {joint,geometry} of meshes){
      const pos=geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyQuaternion(frames.q[joint]).add(frames.p[joint]);
        body.sample(point.x,point.y,point.z,.04,sample);
        total++;
        if(sample.mask && sample.distance>.0015) {
          count++;
        }
      }
    }
    console.log(id,count,'outside out of',total);
    assert(count<total*.0005);
    if(id==='raise'||id==='reach') assert.equal(count,0);
  }
}
