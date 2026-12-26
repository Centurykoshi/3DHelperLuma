// @ts-nocheck
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hydrateJoinedRecipe,JOINED_PACKETS} from '../src/joinedFullBody/recipePackets';
import {ASSETS} from '../src/joinedSwing/assets';
import {clothTopology,vertexInverseMass} from '../src/garment/clothTopology';
import {ClothSurface} from '../src/garment/ClothSurface';
const raw=f=>{const b=readFileSync('skirt-public/joined/native/'+f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
for(const kind of Object.keys(JOINED_PACKETS)){
 const packet=JOINED_PACKETS[kind],r={seed:raw(packet.filename),body:raw(ASSETS.body[0]),index:raw(ASSETS.index[0]),weights:raw(ASSETS.weights[0])};
 const x=await hydrateJoinedRecipe(kind,r),j=JSON.parse(new TextDecoder().decode(r.seed));
 assert.equal(x.mesh.positions.length,packet.vertices*3);assert.equal(x.mesh.index.length,packet.triangles*3);assert.equal(x.mesh.figure,x.context.figure);assert.equal(x.pattern,x.context.frames);assert(x.mesh.figure.primitives.length>32);
 for(const [a,b] of [[x.mesh.positions,j.positions],[x.mesh.index,j.index],[x.mesh.cut.vertex,j.cut.vertex],[x.mesh.cut.index,j.cut.index],[x.mesh.cut.uv,j.cut.uv],[x.mesh.gather,j.gather],[x.mesh.stiffness,j.stiffness],[x.mesh.panel,j.panel],[x.mesh.pinned,j.pinned],[x.mesh.joints,j.joints],[x.mesh.weights,j.weights],[x.mesh.anchors,j.anchors],[x.mesh.leash,j.leash],[x.mesh.clearance,j.clearance],[x.guards.normals,j.anchorNormal],[x.guards.slide,j.slide],[x.guards.depth,j.backstop]])assert.deepEqual(Array.from(a),b);
 assert.deepEqual(x.fabric,j.fabric);assert.equal(x.mesh.sheet.outlines.length,packet.panels);
 for(let i=0;i<packet.panels;i++){assert.deepEqual(Array.from(x.mesh.sheet.outlines[i].points),j.sheet.outlines[i].points);assert.deepEqual(x.mesh.sheet.outlines[i].runs,j.sheet.outlines[i].runs);}
 const topo=clothTopology(x.input,x.input.positions,x.input.collarStart,x.fabric);
 const mass=vertexInverseMass(x.input,x.fabric.density,x.input.positions.length/3);
 assert.equal(mass.filter(v=>v===0).length,packet.pins);
 // Actual original ClothSurface topology/skin/UV construction only. Do NOT
 // call surface.update with opaque joined solver tokens until provider tests.
 const surface=new ClothSurface(x.mesh,x.fabric.thickness);
 assert.equal(surface.cut.index.length,packet.triangles*12);
 assert(surface.skin.joints.length>0&&surface.skin.weights.length===surface.skin.joints.length);
 const other=r.seed.slice(0);new Uint8Array(other)[0]^=1;await assert.rejects(()=>hydrateJoinedRecipe(kind,{...r,seed:other}),/identity mismatch/);
 console.log(JSON.stringify({kind,recipe:packet.recipeId,nativeVertices:packet.vertices,nativeTriangles:packet.triangles,exactNativePins:packet.pins,edges:topo.edges.length.length,actualOriginalClothSurfaceDisplayTriangles:surface.cut.index.length/3,actualNativePaperPreserved:true,geometryNotRebuilt:true,providersRequired:true,noGpuOrSurfaceUpdateClaim:true}));
}
