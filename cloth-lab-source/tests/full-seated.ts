import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FIGURES, UPPER_FIGURES } from '../src/torso/figures';
import { FULL_PRESETS, TORSO_PRESETS, presetSeat, torsoAnglesById } from '../src/torso/presets';
import { torsoFrames } from '../src/torso/reach';
import { BodyShape } from '../src/torso/bodyShape';
import { nearestClearance, directlyClear } from '../src/torso/limbRoom';
import { copyFrames, createFrames, interpolateFrames, torsoJoint, torsoForwardKinematics, LEG_JOINTS, baseName, type TorsoFrames } from '../src/torso/skeleton';
import { FLOOR, standInFront } from '../src/torso/stool';
import { createTorsoPose, torsoPoseFromAngles } from '../src/torso/joints';
import { skinPoint } from '../src/torso/skinning';
import { applyTorsoPreset, createInitialState, resetClothPose, selectClothingTab, setUpperFigure } from '../src/state';

// Independently measure rounded leg/heel/toe points, not patched supportFloorY.
let minFloor=Infinity,maxRadius=0;
function assertSupported(frames:TorsoFrames,label:string):void {
 const {figure,p,q}=frames;
 const contacts:Vector3[]=figure.support.map(pt=>skinPoint(frames,pt,new Vector3()));
 for(const {joint,shape} of figure.primitives){
   if(shape.kind!=='cone'||!(LEG_JOINTS as readonly string[]).includes(baseName(joint)))continue;
   for(const [c,r] of [[shape.a,shape.r1],[shape.b,shape.r2]] as const)
     contacts.push(c.clone().sub(figure.rest[joint]).applyQuaternion(q[joint]).add(p[joint]).add(new Vector3(0,-r,0)));
 }
 const lowest=Math.min(...contacts.map(v=>v.y));minFloor=Math.min(minFloor,lowest);
 assert.ok(lowest>=-.001,label+' floor penetration '+lowest);
 for(const v of contacts)if(v.y<.005){const radial=Math.hypot(v.x,v.z-FLOOR.z);
   maxRadius=Math.max(maxRadius,radial);assert.ok(radial<=FLOOR.radius,label+' contact outside platform '+radial);}
}

const seating = ['fullSit','fullKneesTogether','fullSquat','fullWSit','fullSeiza','fullChairWide','fullKneel'] as const;
assert.deepEqual(FULL_PRESETS.slice(-7).map(p => p.labelId), ['sit','kneesTogether','squat','wSit','seiza','chairWide','uprightKneel']);
assert.deepEqual(TORSO_PRESETS.lower.map(p => p.id), ['upright','sit','kneesTogether','squat','wSit','seiza']);
assert.deepEqual(TORSO_PRESETS.upper.map(p => p.id), ['stand','akimbo','hold','reach','raise','twist']);

const state = createInitialState('en');
selectClothingTab(state, 'lower');
applyTorsoPreset(state, 'lower', 'sit');
const originalSeat = state.garment.lower.seat;
selectClothingTab(state, 'full');
applyTorsoPreset(state, 'upper', 'fullSit');
const male = state.garment.upper.seat!;
assert.equal(male.id, 'fullSit');
setUpperFigure(state, 'female');
assert.equal(state.garment.upper.seat!.id, 'fullSit');
assert.notEqual(state.garment.upper.seat!.stool, male.stool);
assert.equal(state.garment.lower.seat, originalSeat);
selectClothingTab(state, 'upper');
assert.equal(state.garment.upper.seat, null);
setUpperFigure(state, 'male');
selectClothingTab(state, 'full');
assert.equal(state.garment.upper.seat, male);
resetClothPose(state);
assert.equal(state.garment.upper.seat, null);
assert.deepEqual(state.garment.upper.angles, torsoAnglesById('stand'));

for (const sex of UPPER_FIGURES) {
  const figure = FIGURES.dress[sex];
  for (const id of seating) {
    const seat = presetSeat(id, sex);
    const target = copyFrames(torsoFrames(figure, torsoAnglesById(id), seat), createFrames(figure));
    const start = copyFrames(torsoFrames(figure, torsoAnglesById('stand')), createFrames(figure));
    assert.equal(Boolean(seat), id === 'fullSit' || id === 'fullKneesTogether' || id === 'fullChairWide');
    if (seat) {
      assert.equal(target.fixedSeat, true);
      assert.ok(seat.stool > 0.30 && seat.stool < 0.52);
      assert.equal(seat.board, id === 'fullSit');
      if(seat.board) standInFront(start, target);
    } else assert.equal(target.stool, 0);
    assert.ok(directlyClear(start, target), sex + ' ' + id);
    for (let i = 0; i <= 32; i++) {
      const frame = interpolateFrames(start, target, i / 32, createFrames(figure));
      assert.ok(nearestClearance(frame).every(gap => gap > 0.005), 'limb overlap ' + sex + ' ' + id);
      assertSupported(frame,sex+' '+id+' board/dynamic '+i);
    }
    if (id === 'fullWSit' || id === 'fullSeiza' || id === 'fullKneel') {
      for (const side of ['left', 'right']) assert.ok(Math.abs(target.p[torsoJoint('knee-' + side)].y - 0.049) < 1e-6);
    }
    if (id === 'fullChairWide') {
      const kneeGap = Math.abs(target.p[torsoJoint('knee-left')].x - target.p[torsoJoint('knee-right')].x);
      const narrow = torsoFrames(figure, torsoAnglesById('fullKneesTogether'), presetSeat('fullKneesTogether', sex));
      assert.ok(kneeGap > .35 && kneeGap > Math.abs(narrow.p[torsoJoint('knee-left')].x - narrow.p[torsoJoint('knee-right')].x) + .15);
    }
    if (id === 'fullKneel') {
      const seiza = torsoFrames(figure, torsoAnglesById('fullSeiza'));
      assert.ok(target.p[torsoJoint('pelvis')].y > seiza.p[torsoJoint('pelvis')].y + .08);
    }
    const body = new BodyShape(figure).setPose(target);
    // Coarse signed-distance cross-section just below floor. Analytic rounded
    // cone support is covered above; verify the combined body mesh volume too.
    for (let x = -0.5; x <= 0.5; x += 0.02) {
      for (let z = -0.48; z <= 0.65; z += 0.02) {
        assert.ok(body.distance(x, -0.005, z) >= 0, 'floor penetration ' + sex + ' ' + id);
        if (body.distance(x, 0.005, z) < 0) {
          assert.ok(Math.hypot(x, z - FLOOR.z) < FLOOR.radius, 'off platform ' + sex + ' ' + id);
        }
      }
    }
  }
}
// All directed transitions among Stand and the seven new endpoints.
for (const sex of UPPER_FIGURES) {
  const figure = FIGURES.dress[sex];
  const poses = ['stand', ...seating];
  for (const fromId of poses) for (const toId of poses) {
    if (fromId === toId) continue;
    const from = copyFrames(torsoFrames(figure, torsoAnglesById(fromId), presetSeat(fromId, sex)), createFrames(figure));
    const target = copyFrames(torsoFrames(figure, torsoAnglesById(toId), presetSeat(toId, sex)), createFrames(figure));
    assert.ok(directlyClear(from, target), sex + ' transition ' + fromId + ' → ' + toId);
    for (let i = 0; i <= 32; i++) {
      const frame = interpolateFrames(from, target, i / 32, createFrames(figure));
      assert.ok(nearestClearance(frame).every(gap => gap > 0.005), sex + ' transition overlap ' + fromId + ' → ' + toId);
      assertSupported(frame,sex+' fixed '+fromId+' → '+toId+' '+i);
    }
  }
  const dynamic=(id:string)=>torsoForwardKinematics(torsoPoseFromAngles(torsoAnglesById(id),createTorsoPose()),createFrames(figure),id==='fullSit'?'board':Boolean(presetSeat(id,sex)));
  for(const fromId of poses)for(const toId of poses){
    if(fromId===toId)continue;const from=dynamic(fromId),target=dynamic(toId);
    for(let i=0;i<=32;i++)assertSupported(interpolateFrames(from,target,i/32,createFrames(figure)),sex+' dynamic '+fromId+' → '+toId+' '+i);
  }
}
console.log('PASS 112 directed pairs in both fixed and dynamic support, each 33 samples. Floor min '+(minFloor*1000).toFixed(6)+'mm, max support radius '+maxRadius.toFixed(6)+'m.');
console.log('PASS 7 seated/grounded presets x 2 forms; 33 transition samples each; per-form seats, contact, separate top/bottom state, reset.');
