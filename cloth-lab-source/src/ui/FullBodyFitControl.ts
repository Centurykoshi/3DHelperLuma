import { FIT_ANCHORS, resolveFitValue, type FitResolution } from '../garment/fullBodyFit';
import { activeFullBodyFit, hasFullBodyFit, selectFullBodyFit, clothingTab, type AppState, type Store } from '../state';
import { tr } from '../i18n';
import { h, text, watch } from './controls';

/** Numeric local draft, not Store state. Never calls solver/mesh during drag. */
export class FitCommitDraft {
  private key:string|null=null;private value:number|null=null;
  private timer:ReturnType<typeof setTimeout>|null=null;
  constructor(private readonly read:()=>{key:string;value:number;enabled:boolean;resolve:(n:number)=>FitResolution},
    private readonly preview:(n:FitResolution|null)=>void,private readonly commitValue:(value:number)=>void){}
  get pending(){return this.value!==null}
  begin(){const now=this.read();if(!now.enabled)return;this.key=now.key;this.cancelTimer()}
  input(n:number,pointer:boolean){const now=this.read();if(!now.enabled)return;this.key=now.key;this.value=n;this.preview(now.resolve(n));if(!pointer)this.schedule()}
  schedule(){this.cancelTimer();this.timer=setTimeout(()=>this.commit(),180)}
  private cancelTimer(){if(this.timer!==null)clearTimeout(this.timer);this.timer=null}
  commit(){this.cancelTimer();const now=this.read(),value=this.value,key=this.key;this.value=null;this.key=null;
    if(value!==null&&now.enabled&&key===now.key){const effective=now.resolve(value).effective;if(effective!==now.value)this.commitValue(effective)}
    this.preview(null);
  }
  cancel(){this.cancelTimer();this.value=null;this.key=null;this.preview(null)}
  sync(){const now=this.read();if(this.key!==null&&(!now.enabled||this.key!==now.key))this.cancel();else if(!this.pending)this.preview(null)}
}
export function createFullBodyFitControl(store:Store<AppState>,joined?:{active():boolean;fitValue():number|null}):HTMLElement{
  const input=h('input',{type:'range',class:'fit-range',min:'0',max:'100',step:'1','aria-label':'Fit','aria-describedby':'full-body-fit-caption'});
  const value=h('output',{class:'fit-value','aria-live':'polite'});
  const cap=h('p',{class:'fit-cap',id:'full-body-fit-caption'});
  // Three equally spaced readable labels, not long absolute-positioned
  // labels crammed into the 20% intervals between adjacent anchors.
  const ticks=h('div',{class:'fit-ticks','aria-hidden':'true'},
    ...Object.keys(FIT_ANCHORS).map(key=>h('span',{class:'fit-anchor'},text(store,tr(m=>m.garment.dressFits[key as keyof typeof FIT_ANCHORS])))));
  const label=h('label',{class:'fit-label'},text(store,tr(m=>m.garment.fit)),value);
  input.id='full-body-fit-range';label.htmlFor=input.id;
  const markers=h('div',{class:'fit-markers','aria-hidden':'true'},...Object.values(FIT_ANCHORS).map(n=>h('span',{style:'left:'+n+'%'},String(n))));
  const row=h('div',{class:'fullbody-fit-slider'},label,input,markers,ticks,cap);
  const read=()=>{const s=store.get(),g=s.garment;
    if(joined?.active()){
      const n=joined.fitValue()??50;return {key:'joined:'+g.upper.kind,value:n,visible:true,enabled:false,resolve:(requested:number):FitResolution=>({requested,effective:n,min:n,max:n,supported:false,nativeParameter:n,validationVersion:null,values:[n]})};
    }
    return{key:g.upper.kind+':'+g.upperFigure+':'+s.subject,value:activeFullBodyFit(s),visible:clothingTab(s)==='full',enabled:hasFullBodyFit(s),resolve:(n:number)=>resolveFitValue(g.upper.kind,g.upperFigure,n)}};
  const format=(n:number)=>{const anchor=Object.entries(FIT_ANCHORS).find(([,v])=>v===n)?.[0] as keyof typeof FIT_ANCHORS|undefined;return anchor?n+' · '+tr(m=>m.garment.dressFits[anchor])(store.get()):String(n)};
  const render=(draft:FitResolution|null)=>{
    const now=read();row.hidden=!now.visible;input.disabled=!now.enabled;const r=draft??now.resolve(now.value);
    input.value=String(draft?r.requested:r.effective);
    const fixed=joined?.active()&&joined.fitValue()===null;
    input.setAttribute('data-fixed-cut',String(!!fixed));
    input.style.setProperty('--fit-progress',fixed?'0%':input.value+'%');
    value.textContent=fixed?'Fixed native cut':(joined?.active()?'Fixed '+r.effective:draft&&r.requested!==r.effective?r.requested+' → '+format(r.effective):format(r.effective));
    input.setAttribute('aria-valuetext',value.textContent);input.setAttribute('aria-label',tr(m=>m.garment.fit)(store.get()));
    cap.textContent=now.enabled?(r.relativeInheritedStrain?r.values.length+' tested stops · original seam strain':r.values.length+' tested stops · snaps on release'):'Fit testing pending';
    cap.setAttribute('title',now.enabled?'Tested stops: '+r.values.join(', ')+(r.relativeInheritedStrain?' — original seam strain remains; cloth motion not validated.':'. Cloth motion not yet validated.'):'This style/body does not have validated fit settings yet.');
    row.setAttribute('data-fit-enabled',String(now.enabled));
  };
  const driver=new FitCommitDraft(read,render,fit=>store.update(s=>selectFullBodyFit(s,fit)));
  let pointer=false;
  input.addEventListener('pointerdown',()=>{pointer=true;driver.begin()});
  input.addEventListener('input',()=>driver.input(Number(input.value),pointer));
  input.addEventListener('pointerup',()=>{pointer=false;driver.commit()});
  input.addEventListener('pointercancel',()=>{pointer=false;driver.cancel()});
  // Native change catches release outside input; keyboard changes are debounced.
  input.addEventListener('change',()=>{if(pointer){pointer=false;driver.commit()}else if(driver.pending)driver.schedule()});
  // Move by actual verified stops, so a single arrow press cannot get stuck
  // on a nearest-sample plateau. Preserve ordinary range Home/End behavior.
  input.addEventListener('keydown',event=>{
    const now=read();if(!now.enabled)return;
    const values=now.resolve(Number(input.value)).values;
    const current=Number(input.value);let next:number|undefined;
    if(event.key==='ArrowRight'||event.key==='ArrowUp'||event.key==='PageUp')next=values.find(v=>v>current)??values.at(-1);
    else if(event.key==='ArrowLeft'||event.key==='ArrowDown'||event.key==='PageDown')next=[...values].reverse().find(v=>v<current)??values[0];
    else if(event.key==='Home')next=values[0];
    else if(event.key==='End')next=values.at(-1);
    if(next===undefined)return;
    event.preventDefault();driver.input(next,false);
  });
  input.addEventListener('blur',()=>{pointer=false;driver.commit()});
  watch(store,()=>driver.sync());return row;
}
