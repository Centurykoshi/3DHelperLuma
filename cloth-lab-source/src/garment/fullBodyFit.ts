import {continuousBodyFit,strongerAlineFit,strongerMaxiFit,ALINE_PROFILE_VERSION,MAXI_PROFILE_VERSION} from './danPhysicalFit';
/** Verified sampled Fit control. Unsupported styles retain exact native legacy cuts. */
import type { DRESS_KINDS, GarmentKind, TopSpec } from './garments';
import type { UpperFigure } from '../torso/figures';
export const FIT_ANCHORS = {tight:30,default:50,relaxed:70} as const;
export type LegacyFullBodyFit = keyof typeof FIT_ANCHORS;
export type FullBodyFit = number;
export type DressKind = typeof DRESS_KINDS[number];
export type FullBodyFitChoices = Partial<Record<DressKind, Partial<Record<UpperFigure,FullBodyFit>>>>;
export const FIT_TRIAL_ENABLED = true;
export const FIT_RECIPE_VERSION = 'dan-aline-v2-829fe282';
export const MAXI_FIT_RECIPE_VERSION = 'dan-maxi-v2-829fe282';
export const MIDI_FIT_RECIPE_VERSION = 'dan-midi-v2-829fe282';
export interface ApprovedFitRange { readonly values:readonly number[]; readonly version:string; readonly relativeInheritedStrain?:boolean; readonly versioned70?:boolean }
type RangeRegistry = Partial<Record<DressKind,Partial<Record<UpperFigure,ApprovedFitRange>>>>;
/** Exact nine CPU-tested settings per eligible garment/body pair. No untested interpolation.
 * Midi female clears the body but inherits pre-existing paper strain: Fit study; motion is not independently verified. */
const TESTED_STOPS=[0,15,30,40,50,60,70,85,100] as const;
const aline={values:TESTED_STOPS,version:FIT_RECIPE_VERSION};
const maxi={values:TESTED_STOPS,version:MAXI_FIT_RECIPE_VERSION};
const midiFemale={values:TESTED_STOPS,version:MIDI_FIT_RECIPE_VERSION,relativeInheritedStrain:true};
const fineStops=Array.from({length:21},(_,i)=>5*i);
const strongAline={values:fineStops,version:ALINE_PROFILE_VERSION,versioned70:true};
const strongMaxi={values:fineStops,version:MAXI_PROFILE_VERSION,versioned70:true};
const APPROVED_FIT_RANGES:RangeRegistry = {aline:{female:aline,male:aline},maxi:{female:maxi,male:maxi},midi:{female:midiFemale},'aline-profile-v3':{female:strongAline,male:strongAline},'maxi-profile-v3':{female:strongMaxi,male:strongMaxi}};
export const versioned70=(kind:GarmentKind)=>kind==='aline-profile-v3'||kind==='maxi-profile-v3';
export interface FitResolution { requested:number; effective:number; min:number; max:number; supported:boolean; nativeParameter:number; validationVersion:string|null; relativeInheritedStrain?:boolean; values:readonly number[] }
export function isFullBodyFit(value:unknown):value is FullBodyFit{return typeof value==='number'&&Number.isFinite(value)&&Number.isInteger(value)&&value>=0&&value<=100}
export function approvedFitRange(kind:GarmentKind,figure:UpperFigure):ApprovedFitRange|undefined{
 const range=(APPROVED_FIT_RANGES as Partial<Record<GarmentKind,Partial<Record<UpperFigure,ApprovedFitRange>>>>)[kind]?.[figure];
 return FIT_TRIAL_ENABLED&&range&&[30,50,70].every(v=>range.values.includes(v))?range:undefined;
}
export function supportsDressFit(kind:GarmentKind,figure:UpperFigure):kind is DressKind{return approvedFitRange(kind,figure)!==undefined}
export function resolveFitValue(kind:GarmentKind,figure:UpperFigure,value:number):FitResolution{
 const requested=Number.isFinite(value)?Math.round(Math.min(100,Math.max(0,value))):70;
 const range=approvedFitRange(kind,figure);
 if(!range)return {requested,effective:70,min:70,max:70,supported:false,nativeParameter:70,validationVersion:null,values:[70]};
 // nearest genuinely accepted sample; tie goes toward original relaxed value.
 const values=[...range.values].sort((a,b)=>a-b);let effective=values[0];
 for(const n of values){const gap=Math.abs(n-requested),best=Math.abs(effective-requested);if(gap<best||(gap===best&&Math.abs(n-70)<Math.abs(effective-70)))effective=n}
 return {requested,effective,min:values[0],max:values.at(-1)!,supported:true,nativeParameter:figure==='female'&&(kind==='aline'||kind==='maxi'||kind==='aline-profile-v3'||kind==='maxi-profile-v3')&&effective>70?70+(effective-70)*.5:effective,validationVersion:range.version,relativeInheritedStrain:range.relativeInheritedStrain,values};
}
export function selectedDressFit(choices:FullBodyFitChoices,kind:GarmentKind,figure:UpperFigure):FullBodyFit{
 if(!supportsDressFit(kind,figure))return 70;
 return resolveFitValue(kind,figure,choices[kind]?.[figure]??50).effective;
}
export function setDressFit(choices:FullBodyFitChoices,kind:GarmentKind,figure:UpperFigure,fit:FullBodyFit):boolean{
 if(!supportsDressFit(kind,figure)||!isFullBodyFit(fit))return false;
 (choices[kind]??={})[figure]=resolveFitValue(kind,figure,fit).effective;return true;
}
export function legacyFitValue(fit:unknown):number|null {
 if(fit===undefined)return 70;
 return typeof fit==='string'&&Object.prototype.hasOwnProperty.call(FIT_ANCHORS,fit)?FIT_ANCHORS[fit as LegacyFullBodyFit]:null;
}
/** Explicit old private trial strings normalize to anchors. A saved physical
 * value unsupported by the current validated lattice is incompatible, not
 * silently reassigned to a different native cut. */
export function recordDressFit(kind:GarmentKind,figure:UpperFigure,fit:unknown,legacy?:unknown,version?:unknown):FullBodyFit|null{
 if(versioned70(kind)&&(fit===undefined||legacy!==undefined))return null;
 const old=legacyFitValue(legacy);if(old===null)return null;
 if(fit!==undefined&&(!isFullBodyFit(fit)||(legacy!==undefined&&old!==fit)))return null;
 const n=fit===undefined?old:fit as number;
 const range=approvedFitRange(kind,figure);
 if(n===70&&!versioned70(kind))return version===undefined||version===range?.version?70:null;
 if(!range||version!==range.version)return null;
 const resolved=resolveFitValue(kind,figure,n);return resolved.supported&&resolved.effective===n?n:null;
}
// Exact Dan recipe and original at70. Only approved style/body samples are enabled.
export function fullBodyFitSpec(base:TopSpec,kind:GarmentKind,figure:UpperFigure,requested:number=70):TopSpec {
 const value=resolveFitValue(kind,figure,requested).effective;
 if(!supportsDressFit(kind,figure))return base;
 if(kind==='aline-profile-v3')return strongerAlineFit(figure,value);
 if(kind==='maxi-profile-v3')return strongerMaxiFit(figure,value);
 return value===70||(kind!=='aline'&&kind!=='maxi'&&kind!=='midi')?base:continuousBodyFit(kind,figure,value);
}
