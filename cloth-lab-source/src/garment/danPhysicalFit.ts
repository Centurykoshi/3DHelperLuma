import {garmentSpec,type TopSpec} from './garments';
export const DAN_FIT_KINDS=['aline','midi','maxi','photo-kameez-gore-front-ease-test'] as const;
export type DanFitKind=typeof DAN_FIT_KINDS[number];export type Sex='female'|'male';
type Pair=[number,number];
type Knot={ease:number;top:Pair;waist:Pair;hip:Pair;hem:Pair;goreHem?:number;bicep:number;end:number;cuffEase:number;chestSpread?:number;photoFront?:number;photoBack?:number;photoWaist?:number;photoHip?:number;waistEase?:Pair};
const cache=new Map<string,TopSpec>();
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const pair=(a:Pair,b:Pair,t:number):Pair=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const offset=(a:Pair,x:number,y:number):Pair=>[a[0]+x,a[1]+y];
const clamp=(x:number)=>Math.min(100,Math.max(0,Math.round(Number.isFinite(x)?x:70)));
/** Candidate pure native pattern parameters, not a release gate. Interpolate
 * physical ease and paper dimensions; actual source original returned at 70.
 * Native geometry must be checked per chosen range before exposing to users.
 */
export function fitKnots(kind:DanFitKind,sex:Sex):{knots:Record<number,Knot>;hipY:number}{
 const o=garmentSpec(kind,'regular',sex),F=sex==='female',w=o.drape.waist!;
 const hipY=o.photoHip?.height??.90;
 const hip=o.photoHip?.radii??pair(w.radii,o.drape.hem,(w.height-hipY)/(w.height-o.hem));
 const base:Knot={ease:o.ease,top:[...o.drape.top],waist:[...w.radii],hip:[...hip],hem:[...o.drape.hem],goreHem:o.photoLongGores?.hemGirth,bicep:o.sleeve.bicep,end:o.sleeve.end,cuffEase:o.sleeve.cuffEase,
  chestSpread:o.spread?.chest,photoFront:o.photoTailoring?.front,photoBack:o.photoTailoring?.back,photoWaist:o.photoTailoring?.waist,photoHip:o.photoTailoring?.hip,waistEase:o.photoSilhouette?.waistEase};
 const top=(x:number,y:number):Pair=>[x,y],k=(delta:Partial<Knot>):Knot=>({...base,...delta});
 let z:Knot,t:Knot,d:Knot,l:Knot;
 if(kind==='aline'){
  // Exact prior measured safe tight female; male hip eased out beyond previous
  // narrow trial. At zero, tighten chest/waist only, protect thigh clearance.
  z=F?k({ease:.0095,top:top(.136,.089),waist:top(.103,.079),hip:top(.178,.124),bicep:.051,end:.054}):k({ease:.0105,top:top(.155,.108),waist:top(.130,.087),hip:top(.184,.134),bicep:.056,end:.059});
  t=F?k({ease:.009,top:top(.143,.092),waist:top(.111,.083),hip:top(.180,.125),bicep:.052,end:.055}):k({ease:.010,top:top(.160,.112),waist:top(.135,.091),hip:top(.184,.134),bicep:.058,end:.061});
  d=F?k({ease:.0115,top:top(.153,.096),waist:top(.119,.088),hip:top(.188,.130),bicep:.055,end:.063}):k({ease:.0115,top:top(.177,.122),waist:top(.146,.104),hip:top(.188,.136),bicep:.062,end:.070});
  z.hem=top(.245,.183);t.hem=top(.270,.200);d.hem=top(.290,.212);
  l=k({ease:o.ease+.008,top:offset(base.top,.020,.014),waist:offset(base.waist,.025,.017),hip:offset(base.hip,.018,.012),hem:offset(base.hem,.020,.014),bicep:base.bicep+.009,end:base.end+.010});
 }else if(kind==='midi'){
  // Keep actual belt, gathered skirt hem and length; reduce bodice paper
  // spread + physical waist/hip contours, preserve elbow longitudinal fabric.
  z=F?k({ease:.012,top:top(.145,.094),waist:top(.132,.094),hip:top(.190,.136),bicep:.060,end:.033,cuffEase:.046,chestSpread:.003}):k({ease:.014,top:top(.164,.110),waist:top(.150,.108),hip:top(.193,.140),bicep:.069,end:.038,cuffEase:.048,chestSpread:.003});
  t=F?k({ease:.0135,top:top(.151,.096),waist:top(.138,.098),hip:top(.190,.136),bicep:.062,end:.034,cuffEase:.051,chestSpread:.005}):k({ease:.015,top:top(.171,.116),waist:top(.159,.115),hip:top(.196,.142),bicep:.070,end:.039,cuffEase:.053,chestSpread:.005});
  d=F?k({ease:.017,top:top(.163,.100),waist:top(.155,.103),hip:top(.206,.146),bicep:.064,end:.035,cuffEase:.058,chestSpread:.009}):k({ease:.018,top:top(.185,.126),waist:top(.178,.126),hip:top(.210,.151),bicep:.073,end:.040,cuffEase:.060,chestSpread:.009});
  z.hem=top(.250,.185);t.hem=top(.275,.200);d.hem=top(.298,.217);
  // Fixed belt cannot absorb arbitrary torso paper enlargement. Preserve
  // original chest spread and almost all belt seat circumference; add bounded
  // upper/hip/sleeve/hem room rather than forcing oversize belted waist.
  l=k({ease:o.ease+.002,top:offset(base.top,.006,.004),waist:offset(base.waist,.001,.001),hip:offset(base.hip,.007,.005),hem:offset(base.hem,.011,.010),
      bicep:base.bicep+.003,end:base.end+.002,cuffEase:base.cuffEase+.005,chestSpread:base.chestSpread});
 }else if(kind==='maxi'){
  // Native wide elbow-length sleeve is intentional, so do not shrink it.
  // Preserve full-length skirt and skirt hem paper spread exactly.
  z=F?k({ease:.010,top:top(.139,.090),waist:top(.108,.081),hip:top(.188,.135)}):k({ease:.011,top:top(.158,.110),waist:top(.131,.092),hip:top(.192,.140)});
  t=F?k({ease:.010,top:top(.145,.094),waist:top(.115,.084),hip:top(.190,.136)}):k({ease:.011,top:top(.166,.114),waist:top(.137,.096),hip:top(.194,.141)});
  d=F?k({ease:.012,top:top(.157,.100),waist:top(.125,.093),hip:top(.205,.151)}):k({ease:.013,top:top(.180,.125),waist:top(.148,.108),hip:top(.208,.152)});
  // Tighter hem remains truly flared and preserves original broad sleeve.
  z.hem=top(.340,.265);t.hem=top(.365,.280);d.hem=top(.388,.302);
  l=k({ease:o.ease+.007,top:offset(base.top,.018,.014),waist:offset(base.waist,.024,.016),hip:offset(base.hip,.018,.012),hem:offset(base.hem,.009,.007)});
 }else{
  // Ivory begins more tailored than A-line. Preserve the proven lower/hip
  // clearance and real square neck/darts. Modest physical paper waist
  // reductions and narrower free wrist cut, not an unsupported negative
  // chest circumference. Keep actual elbow length and fabric.
  const c=(v:number,shrink:number)=>v-shrink;
  const torso=(a:number,b:number,f:number,back:number,pw:number,sleeve:Partial<Knot>):Knot=>k({
    top:offset(base.top,-a,-b),waist:offset(base.waist,-a*.65,-b*.65),
    photoFront:c(base.photoFront!,f),photoBack:c(base.photoBack!,back),photoWaist:c(base.photoWaist!,pw),
    waistEase:base.waistEase?offset(base.waistEase,-Math.min(a,base.waistEase[0]*.55),-Math.min(b,base.waistEase[1]*.55)):undefined,...sleeve});
  // The approved gore base preserves front allowance at all settings;
  // reduce actual lower annular paper target, not a scaled mesh. Female
  // hip starts with 4mm local envelope margin at the tighter settings to
  // avoid prior exact thigh clearance failure, never shrink the body.
  const safeHip=F?offset(base.hip,.004,.003):base.hip;
  z=torso(F?.008:.010,F?.004:.006,.005,.004,.014,{hip:safeHip,goreHem:F?1.42:1.55,bicep:F?.055:.064,end:F?.031:.036,cuffEase:.037});
  t=torso(F?.006:.008,F?.003:.004,.004,.003,.010,{hip:safeHip,goreHem:F?1.56:1.68,bicep:F?.056:.065,end:F?.032:.037,cuffEase:.040});
  d=torso(F?.003:.004,F?.002:.003,.002,.0015,.005,{hip:F?offset(base.hip,.003,.002):base.hip,goreHem:F?1.72:1.84,bicep:F?.059:.068,end:F?.033:.038,cuffEase:.045});
  l=k({ease:o.ease+.004,top:offset(base.top,.009,.006),waist:offset(base.waist,.012,.008),hip:offset(base.hip,.004,.003),
   photoFront:base.photoFront!+.006,photoBack:base.photoBack!+.005,photoWaist:base.photoWaist!+.010,photoHip:base.photoHip!+.004,goreHem:F?2.04:2.18,
   bicep:base.bicep+.004,end:base.end+.003,cuffEase:base.cuffEase+.009,
   waistEase:base.waistEase?offset(base.waistEase,.004,.003):undefined});
 }
 return {hipY,knots:{0:z,30:t,50:d,70:base,100:l}};
}
export function continuousBodyFit(kind:DanFitKind,sex:Sex,value:number):TopSpec{
 const requested=clamp(value),o=garmentSpec(kind,'regular',sex);
 // The complete visible 70–100 span reaches the maximum proven native
 // looseness for female A-line/Maxi, never an unsafe or flat-clamped plateau.
 const fit=sex==='female'&&(kind==='aline'||kind==='maxi')&&requested>70
   ? 70+(requested-70)*.5 : sex==='male'&&kind==='midi'&&requested>70 ? 70+(requested-70)/6 : requested;
 if(fit===70)return o;
 const key=kind+':'+sex+':'+fit,prior=cache.get(key);if(prior)return prior;
 const {knots,hipY}=fitKnots(kind,sex),levels=[0,30,50,70,100];
 const upper=levels.findIndex(x=>x>=fit),hi=levels[upper],lo=levels[Math.max(0,upper-1)],t=lo===hi?0:(fit-lo)/(hi-lo);
 const a=knots[lo],b=knots[hi];
 const p=(k:'top'|'waist'|'hip'|'hem')=>pair(a[k],b[k],t);
 const n=(k:keyof Knot)=>mix(a[k] as number,b[k] as number,t);
 const spec:TopSpec={...o,ease:n('ease'),drape:{...o.drape,top:p('top'),hem:p('hem'),waist:{...o.drape.waist!,radii:p('waist')}},
 photoHip:{height:hipY,radii:p('hip')},sleeve:{...o.sleeve,bicep:n('bicep'),end:n('end'),cuffEase:n('cuffEase')}};
 if(o.spread)spec.spread={...o.spread,chest:n('chestSpread')};
 if(o.photoTailoring)spec.photoTailoring={...o.photoTailoring,front:n('photoFront'),back:n('photoBack'),waist:n('photoWaist'),hip:n('photoHip')};
 if(o.photoLongGores)spec.photoLongGores={...o.photoLongGores,hemGirth:n('goreHem')};
 if(o.photoSilhouette)spec.photoSilhouette={...o.photoSilhouette,waistEase:pair(a.waistEase!,b.waistEase!,t)};
 cache.set(key,spec);return spec;
}

/** Separate versioned body-measured A-line trial. Never retarget current saved
 * cuts: old route continuousBodyFit and absent fit archive stay unchanged.
 */
export const ALINE_PROFILE_VERSION='dan-aline-body-profile-v3';
const alineProfileCache=new Map<string,TopSpec>();
export function strongerAlineFit(sex:Sex,value:number):TopSpec{
 const v=clamp(value),key=sex+':'+v,prior=alineProfileCache.get(key);if(prior)return prior;
 const o=garmentSpec('aline','regular',sex),before=continuousBodyFit('aline',sex,v);
 if(v===70)return o;
 let s:TopSpec=before;
 if(v<70)s={...before,measuredTorsoFit:{strength:1-v/70,gap:.0085}};
 else if(sex==='female'){
  // Old unremapped high100 failed axilla clearance. Keep source-proven
  // upper physical70→85 while independently enlarging lower actual paper
  // waist/hip/hem at full physical70→100 (same shoulder and sleeve).
  const {knots,hipY}=fitKnots('aline',sex),t=(v-70)/30,a=knots[70],b=knots[100];
  s={...before,drape:{...before.drape,waist:{...before.drape.waist!,radii:pair(a.waist,b.waist,t)},hem:pair(a.hem,b.hem,t)},photoHip:{height:hipY,radii:pair(a.hip,b.hip,t)}};
 }
 alineProfileCache.set(key,s);return s;
}

/** Separate full length Maxi version; preserve broad native sleeve and flare,
 * true lower garment cut; original v2 and all old archives stay unchanged.
 * Actual A-line measured torso proof gives native-safe trunk-fitting method
 * and conservative measured high-hip starting radii.
 */
export const MAXI_PROFILE_VERSION='dan-maxi-body-profile-v3';
const maxiProfileCache=new Map<string,TopSpec>();
export function strongerMaxiFit(sex:Sex,value:number):TopSpec{
 const v=clamp(value),key=sex+':'+v,prior=maxiProfileCache.get(key);if(prior)return prior;
 const o=garmentSpec('maxi','regular',sex),before=continuousBodyFit('maxi',sex,v);
 if(v===70)return o;
 let s:TopSpec=before;
 if(v<70){
   const q=1-v/70,hip=before.photoHip!;
   // F measured tighter-profile A-line0 passes radii .178/.124;
   // M .184/.134. Start slightly outside those envelope values for
   // Maxi's longer thigh/hem geometry; old long skirt spread and hem retained.
   s={...before,measuredTorsoFit:{strength:q,gap:.0085},
      photoHip:{...hip,radii:offset(hip.radii,-(sex==='female'?.008:.007)*q,-(sex==='female'?.009:.005)*q)}};
 }else if(sex==='female'){
  const {knots,hipY}=fitKnots('maxi',sex),t=(v-70)/30,a=knots[70],b=knots[100];
  s={...before,drape:{...before.drape,waist:{...before.drape.waist!,radii:pair(a.waist,b.waist,t)},hem:pair(a.hem,b.hem,t)},photoHip:{height:hipY,radii:pair(a.hip,b.hip,t)}};
 }
 maxiProfileCache.set(key,s);return s;
}
