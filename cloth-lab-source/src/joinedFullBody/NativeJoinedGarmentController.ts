/** Native joined garment controller: the ordinary ClothClient dress/step/
 * restart lifecycle and existing private Scene/Studio controls. The injected
 * worker is the original native ClothSimulation with actual joined provider;
 * this class has no standalone init/run/diagnostic solver or shader. */
import type {ClothClient,ClothListener} from '../garment/ClothClient';
import type {ClothFailure,DressOptions,PoseArrays} from '../garment/clothProtocol';
import type {GarmentMaterials} from '../garment/DressedForm';
import {CALM,type WindState} from '../garment/Wind';
import {defaultTuning} from '../garment/garments';
import {activeClothWind,type AppState,type Store} from '../state';
import {NativeJoinedDisplay,type JoinedDressedFrame,type JoinedDressedGarment} from './NativeJoinedDisplay';
import {JOINED_PACKETS,type JoinedNativeKind} from './recipePackets';
type JoinedClothClient=ClothClient&{stepPose(pose:PoseArrays,wind:WindState,dt:number):void};
export interface ActualJoinedRunner {
 createClient(listener:ClothListener):JoinedClothClient;
 supports(kind:JoinedNativeKind):boolean;
 wind(kind:JoinedNativeKind):boolean;
 lift(kind:JoinedNativeKind):boolean;
}
export interface NativeJoinedEvents {changed():void;failure(failure:ClothFailure|null):void}
export class NativeJoinedGarmentController {
 readonly model=new NativeJoinedDisplay();
 private readonly cloth:JoinedClothClient;
 private desired:JoinedNativeKind|null=null;private worn:JoinedNativeKind|null=null;
 private pending=false;private suspendedValue=true;private failed=false;
 private latest:JoinedDressedFrame|null=null;
 private lastFullyAudited:JoinedDressedFrame|null=null;
 private poseChoice='stand';
 recovery='';
 get armPreset(){return this.poseChoice}
 set armPreset(value:string){this.poseChoice=value;this.resume()}
 private resume(){if(this.recovery){this.recovery='';this.cloth.held=false}}

 fullerSwing=true;
 private neutral:PoseArrays|null=null;
 private preparation?:{cacheHit?:boolean;advances?:number};
 setFullness(full:boolean){
  if(this.fullerSwing===full)return;
  this.fullerSwing=full;this.lastFullyAudited=null;
  if(this.desired==='swing')this.retry();
 }
 private wind:WindState={...CALM};
 constructor(private readonly store:Store<AppState>,private readonly runner:ActualJoinedRunner,private readonly events:NativeJoinedEvents){
  this.cloth=runner.createClient({
   grab:()=>null, // actual joined grip awaits verified native surface picking
   dressed:(garment,frame,restored)=>{
    if(!this.desired||restored){this.reject('Unsupported joined native restore');return}
    try{
     const native=frame as JoinedDressedFrame;
     if(native.joinedBody?.audit.full!==true)throw Error("Joined initial native preparation must pass full audit");
     this.model.wear(garment as JoinedDressedGarment,native,this.desired);
     this.neutral=native.pose;
     const {cacheHit,advances}=native.joinedBody as {cacheHit?:boolean;advances?:number};
     this.preparation={cacheHit,advances};
     this.worn=this.desired;this.pending=false;this.failed=false;this.latest=native;this.lastFullyAudited=structuredClone(native);
     this.events.failure(null);this.events.changed();
    }catch(e){this.reject(String(e))}
   },
   stepped:(frame)=>{
    if(!frame||this.failed||this.pending)return;
    try{const before=this.captureReady;this.model.show(frame as JoinedDressedFrame);this.latest=frame as JoinedDressedFrame;
    const recovery=(this.latest.joinedBody as {recovery?:string}).recovery;
    if(recovery){
     this.poseChoice='stand';this.recovery=recovery;
     this.cloth.restart('standing');this.cloth.held=true;
     this.lastFullyAudited=structuredClone(this.latest);this.events.changed();return;
    }
    if(this.latest.joinedBody.audit.full)this.lastFullyAudited=structuredClone(this.latest);if(before!==this.captureReady)this.events.changed()}catch(e){this.reject(String(e))}
   },
   unavailable:failure=>this.reject(failure.detail,failure),
   lost:()=>{this.rollback();if(!this.suspendedValue)this.retry()},
  });
  this.cloth.suspended=true;
 }
 private reject(detail:string,failure:ClothFailure={reason:'simulation',detail}){
  if(this.failed)return;
  this.cloth.held=true; // invalid actual frame must not flush queued steps
  this.pending=false;this.failed=true;this.latest=null;
  if(this.worn!==this.desired)this.model.clear();else this.rollback();
  this.events.failure(failure);this.events.changed();
 }
 private rollback(){if(this.lastFullyAudited&&this.worn===this.desired){try{this.model.show(this.lastFullyAudited)}catch{this.model.clear()}}}
 get preparing(){return this.pending}
 get captureReady(){return !this.failed&&!this.pending&&this.model.captureReady}
 get available(){return this.model.dressed&&!this.failed&&!this.pending}
 get kind(){return this.desired}
 get suspended(){return this.suspendedValue}
 set suspended(v:boolean){if(v===this.suspendedValue)return;this.suspendedValue=v;this.model.visible=!v;this.cloth.suspended=v;}
 supports(k:unknown):k is JoinedNativeKind{return typeof k==='string'&&Object.prototype.hasOwnProperty.call(JOINED_PACKETS,k)&&this.runner.supports(k as JoinedNativeKind)}
 windReady(){return !!this.desired&&this.runner.wind(this.desired)}
 sync(s:Readonly<AppState>){
  const k=s.garment.upper.kind;
  if(!this.supports(k)||s.garment.upperFigure!=='female'){this.reject('Joined native garment recipe is not approved');return}
  this.model.setFabricColor(s.shading.mode==='skin'?s.fabricColors[k]??null:null);
  const oldWind=this.wind;
  this.wind=this.runner.wind(k)?{...activeClothWind(s)}:{...CALM};
  if(oldWind.speed!==this.wind.speed||oldWind.azimuth!==this.wind.azimuth)this.resume();
  this.cloth.setPendingWind(this.wind);
  // Actual ordinary dress workflow. This is not a legacy garmentSpec call:
  // the injected joined worker maps the exact approved recipe identity.
  if(k!==this.desired){this.desired=k;this.dress(s,k);}
 }
 private dress(s:Readonly<AppState>,k:JoinedNativeKind){
  this.recovery='';this.cloth.held=false;this.pending=true;this.failed=false;this.latest=null;if(k!==this.worn)this.lastFullyAudited=null;
  const options:DressOptions={kind:k,fullerSwing:this.fullerSwing&&k==='swing',upperFigure:'female',fit:s.garment.fit,sleeve:s.garment.sleeve,pleatedLength:null,tuning:defaultTuning(k),unbuttoned:0};
  void this.cloth.dress(options,Promise.resolve(undefined)); // joined archive restore has its own future identity; never read legacy autosave
  this.events.changed();
 }
 retry(){if(this.desired)this.dress(this.store.get(),this.desired)}
 redress(){
  this.resume();
  if(!this.desired)return;
  if(this.failed||!this.available){this.retry();return;}
  if(this.runner.lift(this.desired)){this.cloth.restart('lift');return;}
  this.retry(); // actual native auto dress until joined native lift is independently enabled
 }
 resetPose(){
  this.armPreset='stand';
  if(this.failed||!this.available)return;
  const frame=this.cloth.restart('standing');
  if(frame)try{const before=this.captureReady;this.model.show(frame as JoinedDressedFrame);this.latest=frame as JoinedDressedFrame;
    if(this.latest.joinedBody.audit.full)this.lastFullyAudited=structuredClone(this.latest);if(before!==this.captureReady)this.events.changed()}catch(e){this.reject(String(e))}
 }
 update(dt:number){
  if(this.recovery||this.suspendedValue||this.pending||this.failed||!this.latest)return;
  // First approved true native Stand workflow: actual worker pose from the
  // prepared frame, not old FIGURES.dress or reconstructed UI pose. The
  // original ClothClient queue/flush handles one in-flight and pending Wind.
  if(this.neutral)this.cloth.stepPose({...this.neutral,armPreset:this.armPreset},this.wind,dt);
 }
 setMaterials(m:GarmentMaterials){this.model.setMaterials(m)}
 framingPoints(){return this.model.framingPoints()}
 release(){} // no direct joined grip until real provider route is approved
 dispose(){this.cloth.dispose();this.model.dispose()}
 diagnostics(){return {joined:true,ready:this.available,preparing:this.preparing,recipe:this.desired,recovery:this.recovery,armPreset:this.armPreset,fullerSwing:this.fullerSwing,preparation:this.preparation,worker:this.cloth.diagnostics()}}
}
