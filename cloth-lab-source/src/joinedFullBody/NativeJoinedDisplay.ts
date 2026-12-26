/** Original native dress/step display adapter, not another simulator.
 * The common ClothSimulation/ClothClient supplies actual DressedGarment and
 * DressedFrame, plus the matching raw joined body geometry. No old-body
 * skinning or separate procedural wrinkle renderer. */
import {Box3,BufferAttribute,BufferGeometry,Color,CylinderGeometry,Group,Mesh,MeshStandardMaterial,Vector3} from 'three';
import {SeamTexture} from '../garment/SeamTexture';
import {FABRIC_ID,type DressedFrame,type DressedGarment} from '../garment/clothProtocol';
import {scenePoint,TORSO_SCALE,type GarmentMaterials} from '../garment/DressedForm';
import {PART_ATTRIBUTE} from '../render/LineArtPass';
import {DRESS_FORM_COLOR} from '../torso/dressForm';
import {FIGURES} from '../torso/figures';
import {FLOOR} from '../torso/stool';
import {UPPER_FABRIC_COLOR} from '../render/fabricColors';
import {JOINED_PACKETS,type JoinedNativeKind} from './recipePackets';
import {JOINED_CONTACT_BODY_ID,JOINED_BODY_SHA256} from './session';
export type JoinedDressedGarment=DressedGarment&{joinedBody:{bodyId:string;recipeId:string;bodySHA256:string;bodyIndex:Uint32Array;upperIndices:Uint32Array[];upperVertexCounts:number[]}};
export type JoinedDressedFrame=DressedFrame&{joinedBody:{bodyId:string;recipeId:string;bodySHA256:string;positions:Float32Array<ArrayBuffer>;upper:Float32Array<ArrayBuffer>[];nativePoseToken:string;audit:{passed:boolean;full:boolean;actualGpuReadback:boolean}}};
const finite=(a:unknown,n:number):a is Float32Array<ArrayBuffer>=>a instanceof Float32Array&&a.length===n&&a.every(Number.isFinite);
const validIndex=(a:unknown,n:number,count:number):a is Uint32Array=>a instanceof Uint32Array&&a.length===n&&!a.some(i=>i>=count);
export function verifyJoinedDressedGarment(g:JoinedDressedGarment,kind:JoinedNativeKind){
 const packet=JOINED_PACKETS[kind],meta=g.joinedBody,n=g.uv.length/2;
 if(!packet||!meta||meta.bodyId!==JOINED_CONTACT_BODY_ID||meta.bodySHA256!==JOINED_BODY_SHA256||meta.recipeId!==packet.recipeId||
  !validIndex(meta.bodyIndex,21280*3,10642)||meta.upperIndices.length!==5||meta.upperVertexCounts.length!==5||meta.upperIndices.some((a,i)=>!Number.isSafeInteger(meta.upperVertexCounts[i])||meta.upperVertexCounts[i]<1||a.length%3!==0||!validIndex(a,a.length,meta.upperVertexCounts[i]))||
  !Number.isSafeInteger(n)||n<packet.vertices||!finite(g.uv,n*2)||!validIndex(g.index,packet.triangles*12,n)||g.crevice!==.007||g.parts.length!==1||g.parts[0].material!=='cloth'||g.parts[0].start!==0||g.parts[0].count!==g.index.length||g.sheet.outlines.length!==packet.panels||
  (g.lineIds.length!==0&&!finite(g.lineIds,n))||g.trims.collar!==null||g.trims.buttons.length!==0||g.trims.anchors.length!==0)throw Error('Wrong actual joined dress/display topology');
 return n;
}
export function joinedNativePoseToken(bodyId:string,recipeId:string,pose:DressedFrame['pose']){return JSON.stringify([bodyId,recipeId,Array.from(pose.q),Array.from(pose.p),pose.stool,pose.board,pose.fixedSeat])}
export function verifyJoinedDressedFrame(g:JoinedDressedGarment,f:JoinedDressedFrame,kind:JoinedNativeKind){
 const packet=JOINED_PACKETS[kind],meta=f.joinedBody,n=g.uv.length/2;
 if(!meta||meta.bodyId!==JOINED_CONTACT_BODY_ID||meta.recipeId!==packet.recipeId||meta.bodySHA256!==JOINED_BODY_SHA256||
 !finite(meta.positions,10642*3)||meta.upper.length!==5||meta.upper.some((p,i)=>!finite(p,g.joinedBody.upperVertexCounts[i]*3))||
 !finite(f.positions,n*3)||!finite(f.normals,n*3)||!finite(f.particles,packet.vertices*3)||!finite(f.pose.p,51)||!finite(f.pose.q,68)||f.pose.stool!==0||f.pose.board||f.pose.fixedSeat||
 meta.nativePoseToken!==joinedNativePoseToken(meta.bodyId,meta.recipeId,f.pose)||meta.audit.passed!==true||meta.audit.actualGpuReadback!==true||typeof meta.audit.full!=='boolean')throw Error('Invalid completed actual joined dress/pose frame');
 return true;
}
function paint(g:BufferGeometry,value:string){const c=new Color(value),n=g.getAttribute('position').count,colors=new Float32Array(n*3);for(let i=0;i<n;i++)c.toArray(colors,i*3);g.setAttribute('color',new BufferAttribute(colors,3))}
function bodyGeometry(p:Float32Array,index:Uint32Array){const g=new BufferGeometry().setAttribute('position',new BufferAttribute(p.slice(),3)).setIndex(new BufferAttribute(index.slice(),1));g.computeVertexNormals();g.computeBoundingSphere();paint(g,DRESS_FORM_COLOR);g.setAttribute(PART_ATTRIBUTE,new BufferAttribute(new Float32Array(p.length/3),1));return g;}
function clothGeometry(g:DressedGarment,f:DressedFrame,color:string){const m=new BufferGeometry().setAttribute('position',new BufferAttribute(f.positions.slice(),3)).setAttribute('normal',new BufferAttribute(f.normals.slice(),3)).setAttribute('uv',new BufferAttribute(g.uv.slice(),2)).setIndex(new BufferAttribute(g.index.slice(),1));m.addGroup(0,g.index.length,0);m.setAttribute(PART_ATTRIBUTE,new BufferAttribute(g.lineIds.length?g.lineIds.slice():new Float32Array(f.positions.length/3).fill(FABRIC_ID),1));paint(m,color);m.computeBoundingSphere();return m;}
function mesh(g:BufferGeometry,material:Mesh['material']){const m=new Mesh(g,material);m.castShadow=m.receiveShadow=true;return m}
function setPositions(m:Mesh,p:Float32Array,n?:Float32Array){const a=m.geometry.getAttribute('position') as BufferAttribute;(a.array as Float32Array).set(p);a.needsUpdate=true;if(n){const b=m.geometry.getAttribute('normal') as BufferAttribute;(b.array as Float32Array).set(n);b.needsUpdate=true}else m.geometry.computeVertexNormals();m.geometry.computeBoundingSphere()}
export class NativeJoinedDisplay {
 readonly root=new Group();
 readonly seams=new SeamTexture();
 private readonly fallback=new MeshStandardMaterial({vertexColors:true});
 private readonly platform:Mesh;
 private form:Mesh[]=[];
 private cloth:Mesh|null=null;
 private dressedGarment:JoinedDressedGarment|null=null;
 private kind:JoinedNativeKind|null=null;
 private materials:GarmentMaterials|null=null;
 private color=UPPER_FABRIC_COLOR;
 private current:JoinedDressedFrame|null=null;
 constructor(){
  this.root.visible=false;this.root.scale.setScalar(TORSO_SCALE);scenePoint(FIGURES.dress.female,new Vector3(),this.root.position); // original scene transform only.
  const g=new CylinderGeometry(.47,.47,FLOOR.height,96);paint(g,'#ebd8bd');g.setAttribute(PART_ATTRIBUTE,new BufferAttribute(new Float32Array(g.getAttribute('position').count),1));this.platform=mesh(g,this.fallback);this.platform.position.set(0,-FLOOR.height/2,FLOOR.z);this.root.add(this.platform);
 }
 get dressed(){return this.cloth!==null}
 get shownFrame(){return this.current}
 set visible(x:boolean){this.root.visible=x}
 set platformShown(x:boolean){this.platform.visible=x}
 get captureReady(){return this.current?.joinedBody.audit.full===true}
 setMaterials(m:GarmentMaterials){this.materials=m;this.platform.material=m.form;for(const part of this.form)part.material=m.form;if(this.cloth)this.cloth.material=m.cloth}
 setFabricColor(c:string|null){const next=c??UPPER_FABRIC_COLOR;if(next===this.color)return;this.color=next;if(this.cloth)paint(this.cloth.geometry,this.color)}
 wear(g:JoinedDressedGarment,f:JoinedDressedFrame,kind:JoinedNativeKind){
  verifyJoinedDressedGarment(g,kind);verifyJoinedDressedFrame(g,f,kind);
  // Actual original native seam paper texture, no fake geometric folds.
  const forms=[mesh(bodyGeometry(f.joinedBody.positions,g.joinedBody.bodyIndex),this.materials?.form??this.fallback),...f.joinedBody.upper.map((p,i)=>mesh(bodyGeometry(p,g.joinedBody.upperIndices[i]),this.materials?.form??this.fallback))];
  const cloth=mesh(clothGeometry(g,f,this.color),this.materials?.cloth??this.fallback);
  try{this.seams.draw(g.sheet)}catch(e){for(const m of [...forms,cloth])m.geometry.dispose();throw e}
  this.clear();this.form=forms;this.cloth=cloth;this.root.add(...forms,cloth);this.dressedGarment=g;this.kind=kind;this.current=f;
 }
 show(f:JoinedDressedFrame){
  if(!this.dressedGarment||!this.kind||!this.cloth||this.form.length!==6)throw Error('No prepared joined native garment');
  verifyJoinedDressedFrame(this.dressedGarment,f,this.kind);
  // Atomic same actual source body and cloth geometry, no interpolation with a
  // different pose or legacy display. All lengths checked before mutation.
  setPositions(this.form[0],f.joinedBody.positions);
  for(let i=0;i<5;i++)setPositions(this.form[i+1],f.joinedBody.upper[i]);
  setPositions(this.cloth,f.positions,f.normals);this.current=f;
 }
 clear(){for(const m of [...this.form,...(this.cloth?[this.cloth]:[])]){this.root.remove(m);m.geometry.dispose()}this.form=[];this.cloth=null;this.dressedGarment=null;this.kind=null;this.current=null}
 framingPoints():Vector3[]{const b=new Box3().setFromObject(this.root);if(b.isEmpty()||!this.dressed)return [scenePoint(FIGURES.dress.female,new Vector3(-.4,0,0),new Vector3()),scenePoint(FIGURES.dress.female,new Vector3(.4,1.7,.2),new Vector3())];const a=b.min,c=b.max;return [new Vector3(a.x,a.y,a.z),new Vector3(a.x,a.y,c.z),new Vector3(a.x,c.y,a.z),new Vector3(a.x,c.y,c.z),new Vector3(c.x,a.y,a.z),new Vector3(c.x,a.y,c.z),new Vector3(c.x,c.y,a.z),new Vector3(c.x,c.y,c.z)]}
 dispose(){this.clear();this.platform.geometry.dispose();this.fallback.dispose();this.seams.dispose();this.root.removeFromParent()}
}
