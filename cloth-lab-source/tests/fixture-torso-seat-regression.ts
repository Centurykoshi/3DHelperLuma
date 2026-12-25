import assert from 'node:assert/strict';
import {MathUtils,Vector3} from 'three';
import {createInitialState,selectClothingTab,setFineTuning,setTorsoAngles,resetClothPose,applyTorsoPreset,setUpperFigure} from '../src/state';
import {FULL_PELVIS_HANDLE,HANDLES,reach,torsoFrames,visibleHandleScope} from '../src/torso/reach';
import {FIGURES,UPPER_FIGURES} from '../src/torso/figures';
import {PELVIS,TORSO_PARENT,torsoJoint,copyFrames,createFrames,interpolateFrames,LEG_JOINTS,baseName,type TorsoFrames} from '../src/torso/skeleton';
import {TORSO_LOWER,TORSO_UPPER,TORSO_DOFS} from '../src/torso/joints';
import {torsoAnglesById,presetSeat} from '../src/torso/presets';
import {jointFrames,nearestClearance} from '../src/torso/limbRoom';
import {handleAxes} from '../src/torso/arcs';
import {skinPoint} from '../src/torso/skinning';
import {FLOOR} from '../src/torso/stool';
const pelvis=FULL_PELVIS_HANDLE,chest=HANDLES.upper.find(h=>h.joint===torsoJoint('chest'))!;
function supported(frames:TorsoFrames){const {figure,p,q}=frames;
 const points:Vector3[]=figure.support.map(pt=>skinPoint(frames,pt,new Vector3()));
 for(const {joint,shape} of figure.primitives){if(shape.kind!=='cone'||!(LEG_JOINTS as readonly string[]).includes(baseName(joint)))continue;for(const [c,r] of [[shape.a,shape.r1],[shape.b,shape.r2]] as const)points.push(c.clone().sub(figure.rest[joint]).applyQuaternion(q[joint]).add(p[joint]).add(new Vector3(0,-r,0)))}
 return {floor:Math.min(...points.map(v=>v.y)),rad:Math.max(0,...points.filter(v=>v.y<.005).map(v=>Math.hypot(v.x,v.z-FLOOR.z)))};
}
const ids=['stand','fullSit','fullKneesTogether','fullSquat','fullWSit','fullSeiza','fullChairWide','fullKneel'],res:any[]=[],drags:any[]=[];
for(const sex of UPPER_FIGURES){
 const figure=FIGURES.dress[sex],s=createInitialState('en');selectClothingTab(s,'full');setUpperFigure(s,sex);setFineTuning(s,true);
 const top=structuredClone(s.garment.inactiveUpper),lower=structuredClone(s.garment.lower);
 assert.equal(s.garment.upper.editing,PELVIS);
 for(const id of ids)for(const handle of [pelvis,chest])for(const dof of handleAxes(handle))for(const sign of [-1,1]){
  applyTorsoPreset(s,'upper',id);const before=s.garment.upper.angles.slice(),seat=s.garment.upper.seat;
  const base=copyFrames(torsoFrames(figure,before,seat),createFrames(figure)),goal=before.slice();
  goal[dof.index]=MathUtils.clamp(before[dof.index]+sign*MathUtils.degToRad(12),TORSO_LOWER[dof.index],TORSO_UPPER[dof.index]);setTorsoAngles(s,'upper',goal);
  const angles=s.garment.upper.angles,after=copyFrames(torsoFrames(figure,angles,seat),createFrames(figure));
  const actual= MathUtils.radToDeg(angles[dof.index]-before[dof.index]),other=angles.filter((a,i)=>i!==dof.index&&a!==before[i]).length;
  assert.equal(s.garment.upper.presetId,null);assert.equal(other,0);assert.ok(angles.every(Number.isFinite));assert.deepEqual(s.garment.inactiveUpper,top);assert.deepEqual(s.garment.lower,lower);
  let floor=Infinity,rad=0,gap=Infinity;
  for(let i=0;i<=16;i++){const f=interpolateFrames(base,after,i/16,createFrames(figure)),v=supported(f);floor=Math.min(floor,v.floor);rad=Math.max(rad,v.rad);gap=Math.min(gap,...nearestClearance(f));assert.ok(f.q.every(q=>q.toArray().every(Number.isFinite)));for(let j=1;j<f.p.length;j++)assert.ok(Math.abs(f.p[j].distanceTo(f.p[TORSO_PARENT[j]])-figure.offsets[j].length())<1e-7)}
  res.push({sex,id,handle:handle===pelvis?'pelvis':'chest',axis:dof.key,sign,actual,other,floor:floor*1000,rad,gap:gap*1000,stool:after.stool,fixed:after.fixedSeat});
 }
 for(const id of ids)for(const handle of [pelvis,chest]){
  applyTorsoPreset(s,'upper',id);const before=s.garment.upper.angles.slice(),seat=s.garment.upper.seat,base=copyFrames(torsoFrames(figure,before,seat),createFrames(figure));const desired=before.slice();
  for(const i of handle.dofs)desired[i]=MathUtils.clamp(desired[i]+MathUtils.degToRad(i===handle.dofs[0]?8:5),TORSO_LOWER[i],TORSO_UPPER[i]);
  const local=jointFrames(figure,desired);const target=local.p[handle.end].clone();target.y+=base.p[PELVIS].y-figure.offsets[PELVIS].y;
  const actual=reach(figure,handle,before,before,target,seat);assert.ok(actual.every(Number.isFinite));assert.equal(actual.filter((a,i)=>!handle.dofs.includes(i)&&a!==before[i]).length,0);
  setTorsoAngles(s,'upper',actual);const after=copyFrames(torsoFrames(figure,s.garment.upper.angles,seat),createFrames(figure));const support=supported(after);drags.push({id,sex,handle:handle===pelvis?'pelvis':'chest',delta:handle.dofs.map(i=>MathUtils.radToDeg(actual[i]-before[i])),endpointDistance:after.p[handle.end].distanceTo(base.p[handle.end]),floor:support.floor*1000,rad:support.rad});
 }
 resetClothPose(s);assert.equal(s.garment.fineTuning,false);assert.equal(s.garment.upper.editing,null);assert.deepEqual(s.garment.upper.angles,torsoAnglesById('stand'));assert.equal(s.garment.upper.seat,null);
}
console.log(JSON.stringify({count:res.length,res,drags,floorBad:res.filter(r=>r.floor< -1),radiusBad:res.filter(r=>r.rad>FLOOR.radius),limbBad:res.filter(r=>r.gap< -.001),smallStandAngles:res.filter(r=>r.id==='stand'&&Math.abs(r.actual)<8),dragFloorBad:drags.filter(r=>r.floor< -1),dragRadiusBad:drags.filter(r=>r.rad>FLOOR.radius)},null,2))
