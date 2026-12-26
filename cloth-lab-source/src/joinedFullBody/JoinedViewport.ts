/** Actual joined Swing + bounded native 8° twist/return integrated into the original Cloth Lab scene. No iframe, old collider, or simulated fallback. */
import {Box3,BufferAttribute,BufferGeometry,Color,CylinderGeometry,DataTexture,Group,Mesh,MeshStandardMaterial,Vector3} from 'three';
import {DRESS_FORM_COLOR} from '../torso/dressForm';
import {FLOOR} from '../torso/stool';
import {FIGURES} from '../torso/figures';
import {FABRIC_ID} from '../garment/clothProtocol';
import {PART_ATTRIBUTE} from '../render/LineArtPass';
import {scenePoint,TORSO_SCALE,type GarmentMaterials} from '../garment/DressedForm';
import {UPPER_FABRIC_COLOR} from '../render/fabricColors';
import type {Part} from '../joinedSwing/protocol';
import {DT,LIMIT} from '../joinedSwing/assets';
import type {AtomicSwingFrame} from '../experiment/movingSwingContinuity';
import {JoinedSession,MOVING_SWING,type NativeFrame} from './session';
import {verifiedMovingPacket,sameFloat} from './movingAdapter';
type WorkerRequest={id:number;seq:number;type:'init';base:string;legGlb:string}|{id:number;seq:number;type:'run'|'static-step'|'start-motion'|'motion-step'|'dispose'};
type WorkerReply={id:number;seq:number;type:'seed';body:Part;cloth:Part;upper:Part[]}|{id:number;seq:number;type:'ready'|'motion-ready'}|{id:number;seq:number;type:'frame';packet:AtomicSwingFrame;status:unknown}|{id:number;seq:number;type:'held';detail:string};

import type {AppState} from '../state';
export interface JoinedViewportEvents {changed():void;failed(detail:string):void}
export class JoinedViewport {
 readonly root=new Group();
 readonly seams=new DataTexture(new Uint8Array([255,255,255,255]),1,1);
 readonly materialSeed=new MeshStandardMaterial({color:'#ffffff',vertexColors:true});
 private floor:Mesh;
 private form:Mesh[]=[];
 private cloth:Mesh|null=null;
 private worker:Worker|null=null;
 private gate:JoinedSession|null=null;private seedBody:Float32Array|null=null;private seedUpper:Float32Array[]=[];private last:NativeFrame|null=null;
 private generation=0;private active=false;private pending=false;private started=false;private held=false;private failed=false;
 private wireSeq=0;private request:WorkerRequest|null=null;private motionReady=false;private observed=false;
 private materials:GarmentMaterials|null=null;private fabricColor=UPPER_FABRIC_COLOR;
 constructor(private readonly events:JoinedViewportEvents){
  this.seams.needsUpdate=true;this.root.visible=false;
  this.root.scale.setScalar(TORSO_SCALE);scenePoint(FIGURES.dress.female,new Vector3(),this.root.position); // coordinate scale/center only, no old body/collision.
  const geometry=new CylinderGeometry(.47,.47,FLOOR.height,96);
  this.floor=new Mesh(geometry,this.materialSeed);this.floor.position.set(0,-FLOOR.height/2,FLOOR.z);this.paint(geometry,'#ebd8bd');this.floor.receiveShadow=true;this.root.add(this.floor);
 }
 get preparing(){return this.active&&!this.gate&&!this.failed}
 get canCapture(){return !this.failed&&!!this.last&&this.last.audit.full&&this.observed&&!this.pending}
 get selectedPose(){return this.request?.type==='start-motion'||this.motionReady&&(this.last?.nativeMotionFrame??0)<80?'twist':'stand'}
 get canMove(){return !this.failed&&!this.pending&&this.started&&!this.motionReady&&!!this.last&&this.last.phase==='static'&&this.last.staticFrame===60&&this.last.audit.full&&this.observed}
 get status(){
  if(this.failed)return this.last?'Native simulation held · last audited GPU frame':'Native simulation unavailable · seed only, no readback';
  if(!this.gate)return 'Preparing joined Swing…';
  if(!this.started)return 'Verified sewn Swing seed · not simulated';
  const f=this.last;if(!f)return 'Opening native WebGPU…';
  const n=f.staticFrame+f.nativeMotionFrame;
  if(this.request?.type==='start-motion'||this.motionReady&&f.nativeMotionFrame===0)return 'Swing · continuing same native solver · Twist 8°';
  return 'Swing · '+(n*DT).toFixed(2)+' s actual physics'+(f.nativeMotionFrame===80?' · bounded return complete':f.phase==='static'&&f.staticFrame===LIMIT?(this.canMove?' · Twist 8° ready':' · bounded static trial'):f.audit.full?' · audited':' · audit pending');

 }
 activate(value:boolean){this.active=value;this.root.visible=value;if(value&&!this.worker&&!this.failed)this.reset();}
 sync(s:Readonly<AppState>){this.setFabricColor(s.fabricColors.swing??UPPER_FABRIC_COLOR);this.floor.visible=s.skirtDisplay?.platform??true}
 setMaterials(m:GarmentMaterials){this.materials=m;for(const form of this.form)form.material=m.form;this.floor.material=m.form;if(this.cloth)this.cloth.material=m.cloth;}
 private paint(g:BufferGeometry,value:string){
  const count=g.getAttribute('position').count,color=new Color(value),old=g.getAttribute('color') as BufferAttribute|undefined;
  const a=old??new BufferAttribute(new Float32Array(count*3),3);for(let i=0;i<count;i++)a.setXYZ(i,color.r,color.g,color.b);a.needsUpdate=true;if(!old)g.setAttribute('color',a);
 }
 private setFabricColor(value:string){if(value===this.fabricColor)return;this.fabricColor=value;if(this.cloth)this.paint(this.cloth.geometry,value)}
 private part(p:Part,cloth=false){
  if(!(p.positions instanceof Float32Array)||!(p.index instanceof Uint32Array)||p.positions.length%3||p.index.length%3||!p.positions.every(Number.isFinite)||p.index.some(i=>i>=p.positions.length/3))throw Error('Native joined geometry packet invalid');
  const g=new BufferGeometry().setAttribute('position',new BufferAttribute(p.positions.slice(),3)).setIndex(new BufferAttribute(p.index.slice(),1));
  g.computeVertexNormals();g.computeBoundingSphere();const count=p.positions.length/3;
  g.setAttribute('uv',new BufferAttribute(new Float32Array(count*2),2)); // uniform white visual texture, not fabricated seam pattern.
  g.setAttribute(PART_ATTRIBUTE,new BufferAttribute(new Float32Array(count).fill(cloth?FABRIC_ID+1:1),1));
  this.paint(g,cloth?this.fabricColor:DRESS_FORM_COLOR);
  const m=new Mesh(g,cloth?(this.materials?.cloth??this.materialSeed):(this.materials?.form??this.materialSeed));m.castShadow=m.receiveShadow=true;this.root.add(m);return m;
 }
 private clear(){for(const m of [...this.form,...(this.cloth?[this.cloth]:[])]){this.root.remove(m);m.geometry.dispose()}this.form=[];this.cloth=null;}
 private updateMesh(mesh:Mesh,p:Float32Array){const a=mesh.geometry.getAttribute('position') as BufferAttribute;if(a.array.length!==p.length)throw Error('Wrong native joined readback length');(a.array as Float32Array).set(p);a.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();}
 private present(f:NativeFrame){if(!this.cloth||this.form.length!==6)throw Error('No actual joined cloth and body');
  // JS turn commits one matched body and cloth frame. Static body stays bit-exact.
  if(f.phase!=='static'||this.last?.phase!=='static'){this.updateMesh(this.form[0],f.body);for(let i=0;i<5;i++)this.updateMesh(this.form[i+1],f.upper[i]);}
  this.updateMesh(this.cloth,f.cloth);this.last=f;
 }
 private send(type:WorkerRequest['type']){
  if(!this.worker||this.pending)throw Error('Joined native worker request outstanding');
  const id=this.generation,seq=++this.wireSeq;
  const r:WorkerRequest=type==='init'?{id,seq,type,base:new URL('./joined/native/',location.href).href,legGlb:new URL('./models/legs.glb',location.href).href}:{id,seq,type};
  this.request=r;this.pending=true;this.worker.postMessage(r);
 }
 private fail(message:string){
  if(this.gate&&this.cloth){const f=this.gate.hold();if(f){this.last=null;this.present(f)}}
  this.failed=true;this.pending=false;this.worker?.terminate();this.worker=null;this.events.failed(message);this.events.changed();
 }
 reset(){
  this.worker?.terminate();this.clear();this.generation++;this.wireSeq=0;this.request=null;this.gate=null;this.last=null;this.seedBody=null;this.seedUpper=[];this.failed=this.started=this.pending=this.held=this.motionReady=this.observed=false;
  const w=new Worker(new URL('../experiment/movingSwing.worker.ts',import.meta.url),{type:'module'});this.worker=w;
  w.onmessage=({data:r}:MessageEvent<WorkerReply>)=>{if(w!==this.worker||r.id!==this.generation)return;try{
   if(r.type==='held'){this.fail(r.detail);return}
   if(!this.request||r.seq!==this.request.seq||!this.pending)throw Error('Unexpected native joined transport sequence');
   const requested=this.request.type;this.pending=false;this.request=null;
   if(r.type==='seed'){
    if(requested!=='init'||r.body.positions.length!==10642*3||r.body.index.length!==21280*3||r.cloth.positions.length!==4070*3||r.cloth.index.length!==7880*3||r.upper.length!==5)throw Error('Wrong joined model/cloth counts');
    this.form=[this.part(r.body),...r.upper.map(x=>this.part(x))];this.cloth=this.part(r.cloth,true);this.seedBody=r.body.positions.slice();this.seedUpper=r.upper.map(x=>x.positions.slice());
    this.gate=new JoinedSession(this.generation,MOVING_SWING,{body:r.body.index,cloth:r.cloth.index,upper:r.upper.map(x=>x.index),upperVertexCounts:r.upper.map(x=>x.positions.length/3)});
    this.send('run');this.events.changed();return;
   }
   if(r.type==='ready'){if(requested!=='run'||this.started)throw Error('Unexpected native joined ready');this.started=true;this.events.changed();return;}
   if(r.type==='motion-ready'){if(requested!=='start-motion'||this.motionReady||!this.last||this.last.staticFrame!==60||!this.last.audit.full)throw Error('Unexpected actual moving authorization');this.motionReady=true;this.events.changed();return}
   if(r.type!=='frame'||!this.gate||!this.started||!['static-step','motion-step'].includes(requested))throw Error('Unexpected actual native joined frame');
   const raw=r.packet,sequence=(this.last?this.last.sequence:0)+1;
   const f=verifiedMovingPacket(raw,this.generation,sequence);
   if(f.phase==='static'&&(!this.seedBody||!sameFloat(f.body,this.seedBody)||f.upper.some((x,i)=>!sameFloat(x,this.seedUpper[i]))))throw Error('Static body changed from verified seed');
   if(!this.gate.accept(f))throw Error('Native joined frame not accepted by active route');
   if(raw.phase==='static'&&typeof raw.audit.observedFreeMovement==='number'&&raw.audit.observedFreeMovement>.001)this.observed=true;
   this.present(f);if(f.audit.full)this.events.changed();
  }catch(e){this.fail(String(e))}};
  w.onerror=e=>{if(w===this.worker)this.fail(e.message||'Native joined worker failed')};
  this.send('init');this.events.changed();
 }
 startMotion(){if(!this.canMove||!this.worker)return false;this.send('start-motion');this.events.changed();return true;}
 update(){
  if(!this.active||this.failed||this.held||this.pending||!this.started||!this.gate)return;
  try{
   if(!this.last||this.last.staticFrame<60){this.gate.begin('step-static');this.send('static-step');return;}
   if(this.motionReady&&this.last.nativeMotionFrame<80){this.gate.begin(this.last.nativeMotionFrame===0?'start-mild-twist':'step-native-motion');this.send('motion-step');}
  }catch(e){this.fail(String(e))}
 }
 release(){} // no pulling capability until actual dynamic joined pointer contact is approved.
 resetPose(){this.reset()} // remains frozen A40, true native seed rebuild.
 // Native Freeze isn't exposed until same-frame held-state ownership passes.
 toggleHeld(){return false}
 framingPoints():Vector3[]{
  const box=new Box3().setFromObject(this.root);if(box.isEmpty()||!this.gate){return [scenePoint(FIGURES.dress.female,new Vector3(-.4,0,0),new Vector3()),scenePoint(FIGURES.dress.female,new Vector3(.4,1.7,.2),new Vector3())]}
  const a=box.min,b=box.max;return [new Vector3(a.x,a.y,a.z),new Vector3(a.x,a.y,b.z),new Vector3(a.x,b.y,a.z),new Vector3(a.x,b.y,b.z),new Vector3(b.x,a.y,a.z),new Vector3(b.x,a.y,b.z),new Vector3(b.x,b.y,a.z),new Vector3(b.x,b.y,b.z)];
 }
 diagnostics(){return {joined:true,ready:!!this.gate,preparing:this.preparing,frame:this.last?.staticFrame??0,motionFrame:this.last?.nativeMotionFrame??0,lastFull:this.last?.audit.full??false,actualGpuReadback:!!this.last,failed:this.failed,body:'experiment-native-female-join-v1',recipe:'joined-native-swing-female-a40-side-paper-v2'};}
 dispose(){this.worker?.terminate();this.worker=null;this.clear();this.floor.geometry.dispose();this.materialSeed.dispose();this.seams.dispose();this.root.removeFromParent();}
}
