import assert from 'node:assert/strict';
import { garmentSpec } from '../src/garment/garments';
import { buildGarment } from '../src/garment/pattern';
import { ClothSurface } from '../src/garment/ClothSurface';
for (const figure of ['female', 'male'] as const) {
  for (const kind of ['cascade','cropped','swing','ruched'] as const) {
    console.log(figure,kind);
    const spec = garmentSpec(kind,'regular',figure);
    const mesh = buildGarment(spec);
    const surf = new ClothSurface(mesh,spec.fabric.thickness);
    const trim = mesh.dressTrim!;
    assert.ok(trim.lift.length > 0 && trim.lift.every(Number.isFinite));
    assert.ok(trim.index.every(i => i < trim.lift.length));
    const rendered = new Set(surf.cut.vertex);
    assert.ok(trim.source.every(v => rendered.has(v)));
    for (let i = 0; i < trim.weights.length; i += 3) {
      const w = trim.weights;
      assert.ok(Math.abs(w[i]+w[i+1]+w[i+2]-1) < 1e-6);
    }
    const used = new Set(mesh.index);
    assert.equal(mesh.index.length % 3, 0);
    assert.ok(mesh.sheet.size.every(n => n > 0 && Number.isFinite(n)));
    assert.ok(mesh.index.every(v => v < mesh.positions.length / 3));
    assert.equal(used.size,mesh.positions.length/3);
    assert.ok(mesh.pinned.includes(1));
    for(const data of [mesh.positions,mesh.cut.uv,mesh.weights,mesh.clearance,surf.cut.uv]) assert.ok(data.every(Number.isFinite));
    if(kind==='cropped'){
      const offset = mesh.jacketStart! * 12;
      assert.ok(offset>0 && offset<surf.cut.index.length);
      const base = new Set(surf.cut.index.slice(0,offset));
      assert.ok(surf.cut.index.slice(offset).every(i=>!base.has(i)));
    } else assert.equal(mesh.jacketStart,undefined);
  }
}
