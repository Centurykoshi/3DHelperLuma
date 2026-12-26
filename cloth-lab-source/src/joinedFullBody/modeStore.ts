/** Experiment uses Full Body with independent garment and pose settings. */
import {Store,createInitialState,clothingTab,selectClothingTab,type AppState,type ClothingTab} from '../state';
import {JOINED_SWING_WIND_DEFAULT} from '../joinedSwing/joined_swing_wind';
export type IntegratedClothingMode=ClothingTab|'experiment';
type Observer=(s:AppState,prev:AppState)=>void;
const copyShared=(to:AppState,from:Readonly<AppState>)=>{
 to.locale=from.locale;to.view=structuredClone(from.view);to.light=structuredClone(from.light);
 to.shading=structuredClone(from.shading);to.studioColors=structuredClone(from.studioColors);to.skirtDisplay=structuredClone(from.skirtDisplay);
};
export function freshJoinedControlState(legacy:Readonly<AppState>):AppState{
 const out=createInitialState(legacy.locale);copyShared(out,legacy);selectClothingTab(out,'full');
 out.garment.upperFigure='female';out.garment.upper.kind='swing';
 out.garment.tuning.swing={stiffness:.72,sharpness:.58};
 out.garment.fineTuning=false;out.garment.held=false;out.garment.pulling=false;out.pullFabricEnabled=false;
 out.garment.fullBodyWind={...JOINED_SWING_WIND_DEFAULT};out.fabricColors={};return out;
}
/** Uses actual original Store semantics. Common UI components receive this
 * single active Store; old normal GarmentController always owns legacyStore.
 * Only Studio appearance/preferences are shared on mode switch; native clothes
 * and old saved state remain in their original owner. */
export class IntegratedModeStore extends Store<AppState>{
 private readonly observers=new Set<Observer>();
 private transition=false;private joined=false;
 readonly joinedStore:Store<AppState>;
 private disposeCallbacks:(()=>void)[]=[];
 constructor(readonly legacyStore:Store<AppState>,private readonly modeReady:()=>boolean,private readonly activate:(mode:'experiment'|'normal')=>boolean){
  super(structuredClone(legacyStore.get()) as AppState);
  this.joinedStore=new Store(freshJoinedControlState(legacyStore.get()));
  for(const [target,joined] of [[legacyStore,false],[this.joinedStore,true]] as const){
   this.disposeCallbacks.push(target.subscribe((s,prev)=>{if(!this.transition&&this.joined===joined)this.observers.forEach(fn=>fn(s,prev))}));
  }
 }
 get isJoined(){return this.joined}
 get mode():IntegratedClothingMode{return this.joined?'experiment':clothingTab(this.legacyStore.get())}
 get ready(){return this.modeReady()}
 get():Readonly<AppState>{return (this.joined?this.joinedStore:this.legacyStore).get()}
 update(mutate:(s:AppState)=>void){
  (this.joined?this.joinedStore:this.legacyStore).update(mutate);
 }
 subscribe(fn:Observer):()=>void{this.observers.add(fn);return ()=>this.observers.delete(fn)}
 choose(mode:IntegratedClothingMode):boolean{
  if(mode===this.mode)return true;
  if(mode==='experiment'&&!this.ready)return false;
  const prior=structuredClone(this.get()) as AppState;
  // Actual adapter must first suspend the old owner and attach the new one.
  if((mode==='experiment'||this.joined)&&!this.activate(mode==='experiment'?'experiment':'normal'))return false;
  this.transition=true;
  try{
   if(mode==='experiment'){
    this.joinedStore.update(s=>copyShared(s,this.legacyStore.get()));
    this.joined=true;
   }else{
    const shared=this.joined?this.joinedStore.get():null;
    this.joined=false;
    this.legacyStore.update(s=>{if(shared)copyShared(s,shared);selectClothingTab(s,mode)});
   }
  }finally{this.transition=false}
  this.observers.forEach(fn=>fn(this.get() as AppState,prior));return true;
 }
 dispose(){for(const f of this.disposeCallbacks)f();this.disposeCallbacks=[];this.observers.clear()}
}
