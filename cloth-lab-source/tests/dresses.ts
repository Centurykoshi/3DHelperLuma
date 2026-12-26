import assert from 'node:assert/strict';
import { garmentSpec } from '../src/garment/garments';
import { buildGarment } from '../src/garment/pattern';
import { FIGURES } from '../src/torso/figures';
import { createInitialState, selectClothingTab, clothingTab, applyTorsoPreset, poseFigure, resetClothPose } from '../src/state';
import { FULL_PRESETS, torsoAnglesById } from '../src/torso/presets';
import { HANDLES, reach, torsoFrames } from '../src/torso/reach';
import { limbClearance, roomSamples } from '../src/torso/limbRoom';
import { torsoJoint } from '../src/torso/skeleton';
import { BodyShape } from '../src/torso/bodyShape';

const s = createInitialState('en');
selectClothingTab(s, 'upper');
applyTorsoPreset(s, 'upper', 'raise');
selectClothingTab(s, 'full');
assert.equal(clothingTab(s), 'full');
assert.equal(s.garment.upper.kind, 'maxi-profile-v3');
applyTorsoPreset(s, 'upper', 'stepUp');
selectClothingTab(s, 'lower');
assert.equal(clothingTab(s), 'lower');
selectClothingTab(s, 'upper');
assert.equal(s.garment.upper.kind, 'shirt');
assert.equal(s.garment.upper.presetId, 'raise');
selectClothingTab(s, 'full');
assert.equal(s.garment.upper.presetId, 'stepUp');
assert.equal(poseFigure(s, 'upper'), FIGURES.dress[s.garment.upperFigure]);
resetClothPose(s);
assert.deepEqual(s.garment.upper.angles, torsoAnglesById('stand'));

for (const figure of Object.values(FIGURES.dress)) {
  const stand = torsoAnglesById('stand');
  const knee = torsoJoint('knee-right');
  const neutral = torsoFrames(figure, stand).p[knee].clone();
  const handle = HANDLES.lower.find(h => h.end === knee)!;
  const target = neutral.clone();
  target.x -= 0.14;
  const moved = reach(figure, handle, stand, stand, target);
  assert.ok(torsoFrames(figure, moved).p[knee].x < neutral.x - 0.1);
  for (const { id } of FULL_PRESETS) {
    const frames = torsoFrames(figure, torsoAnglesById(id));
    const gap = limbClearance(frames, new Float64Array(roomSamples(figure)).fill(NaN));
    assert.ok(gap.every(Number.isFinite), id);
    if (id === 'stepUp') {
      const { x, y, z } = frames.p[knee];
      assert.ok(z > neutral.z + 0.25 && y > neutral.y + 0.1);
      const body = new BodyShape(figure).setPose(frames);
      assert.ok(body.distance(x, y, z, body.parts.leg.right) < -0.04);
      assert.ok(body.distance(neutral.x, neutral.y, neutral.z, body.parts.leg.right) > 0.05);
    }
  }
}
console.log('PASS tab pose retention, reset, direct leg reach and moving collision volumes on both forms');

for (const figure of ['female', 'male'] as const) {
  let previousHem = 0.74;
  for (const kind of ['aline', 'midi', 'maxi'] as const) {
    const spec = garmentSpec(kind, 'regular', figure);
    assert.equal(spec, garmentSpec(kind, 'loose', figure, 'short'));
    const mesh = buildGarment(spec);
    assert.equal(mesh.figure, FIGURES.dress[figure]);
    assert.ok(mesh.figure.primitives.length < 32);
    assert.equal(Boolean(mesh.belt), kind === 'midi');
    for (const data of [mesh.positions, mesh.cut.uv, mesh.weights, mesh.clearance]) assert.ok(data.every(Number.isFinite));
    const heights = mesh.positions.filter((_, i) => i % 3 === 1);
    const bottom = Math.min(...heights);
    assert.ok(Math.abs(bottom - spec.hem) < 0.01 && bottom < previousHem);
    previousHem = bottom;
    assert.ok(Math.max(...heights) > 1.4);
    let hem = 0, waist = 0;
    heights.forEach((y, i) => {
      const x = Math.abs(mesh.positions[i * 3]);
      if (y < bottom + 0.02) {
        hem = Math.max(hem, x);
        assert.ok(mesh.leash[i] > 0.2);
      }
      if (Math.abs(y - spec.drape.waist!.height) < 0.015 && x < 0.25) waist = Math.max(waist, x);
    });
    console.log(figure, kind, heights.length, { bottom, hem, waist });
    assert.ok(hem > waist + 0.05 && waist > 0.1);
    assert.ok(mesh.index.every(i => i < heights.length));
  }
  assert.equal(buildGarment(garmentSpec('shirt', 'regular', figure)).figure, FIGURES.upper[figure]);
}
