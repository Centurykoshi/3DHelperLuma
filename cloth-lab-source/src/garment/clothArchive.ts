import { refitUpperFigure, type AppState } from '../state';
import { presetSeat } from '../torso/presets';
import type { ClothShape, DressOptions } from './clothProtocol';
import { isDress, type GarmentKind } from './garments';
import { legacyFitValue, recordDressFit, setDressFit, supportsDressFit, versioned70 } from './fullBodyFit';
import { IVORY, LEGACY_IVORY_KINDS, isIvoryFamily, isLegacyIvory } from './garmentVisibility';
import { CALM, type WindState } from './Wind';

/** 同款一份自动记录，手动存档按名称区分。两者都只保存求解顶点，不保存显示网格和速度。 */
export interface ClothRecord {
  options: DressOptions;
  angles: number[];
  presetId: string | null;
  seat?: string;
  wind: WindState;
  /** Older Full Body studies always load calm, regardless of legacy wind. */
  fullBodyWind?: WindState;
  shape: ClothShape;
}

export function clothRecordWind(record: ClothRecord): Readonly<WindState> {
  return isDress(record.options.kind) ? record.fullBodyWind ?? CALM : record.wind;
}

export type ArchiveAction = 'save' | 'load';
export type ArchiveStatus = 'saved' | 'loaded' | 'empty' | 'busy' | 'failed' | 'incompatible';

export function canApplyDressFitRecord(options: DressOptions): boolean {
  return isDress(options.kind) ? recordDressFit(options.kind,options.upperFigure,options.fullBodyFit,options.dressFit,options.fullBodyFitVersion)!==null : options.dressFit===undefined&&options.fullBodyFit===undefined&&options.fullBodyFitVersion===undefined;
}
export function applyRecord(s: AppState, record: ClothRecord): void {
  const { garment: g, subject } = s;
  const { options, angles, presetId, seat, wind } = record;
  if (subject === 'hands' || !canApplyDressFitRecord(options)) return;
  if (subject === 'upper') {
    refitUpperFigure(g, options.upperFigure);
    if(isDress(options.kind)) {
      // Explicitly loading a study restores its wind only in Full Body.
      g.fullBodyWind = { ...clothRecordWind(record) };
      const fit=recordDressFit(options.kind,options.upperFigure,options.fullBodyFit,options.dressFit,options.fullBodyFitVersion);
      if(fit!==null)setDressFit(g.dressFits,options.kind,options.upperFigure,fit);
    }
    if (options.kind === 'shirt') {
      g.fit = options.fit;
      g.sleeve = options.sleeve;
      g.unbuttoned = options.unbuttoned;
    } else if (options.kind === 'photo-red-top') {
      g.sleeve = options.sleeve;
      g.unbuttoned = options.unbuttoned;
    }
  } else {
    if (options.kind === 'pleated') g.pleatedLength = options.pleatedLength;
    g.wind = { ...wind };
  }
  g.tuning[options.kind] = { ...options.tuning };
  Object.assign(g[subject], { angles: angles.slice(), presetId, seat: seat ? presetSeat(seat, g.upperFigure) : null });
  g.held = false;
  g.pulling = false;
}

const TABLE = 'folds';
let connection: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(typeof window !== 'undefined' && window.parent !== window ? 'luma-cloth-lab' : 'handref', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      db.onclose = () => { connection = undefined; };
      resolve(db);
    };
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
}

// 自动记录不在命名空间内，即使用户把存档取名为 draft 也不会冲突。
export type DraftFit = Pick<DressOptions,'upperFigure'|'dressFit'|'fullBodyFit'|'fullBodyFitVersion'>;
export function recordKey(kind: GarmentKind, name?: string, fit?: DraftFit): string[] {
  if(name !== undefined)return [kind,'manual',name];
  const value=fit?.fullBodyFit??legacyFitValue(fit?.dressFit);
  if(versioned70(kind)&&(!fit||recordDressFit(kind,fit.upperFigure,fit.fullBodyFit,fit.dressFit,fit.fullBodyFitVersion)===null))throw new Error('Exact versioned fit is required for the new garment autosave');
  if(isDress(kind)&&fit&&value!==null&&(value!==70||versioned70(kind))){
    if(!fit.fullBodyFitVersion)throw new Error('Legacy alternate fit stays in its original archive');
    return [kind,'draft-fit-version',fit.upperFigure,fit.fullBodyFitVersion,String(value)];
  }
  return [kind,'draft'];
}

/** Load related original Ivory cuts or a Fit garment's exact named/auto saves. */
export interface ArchiveLoadChoice { id:string; kind:GarmentKind; name?:string; fit?:DraftFit; original70?:boolean }
function archiveFamily(kind:GarmentKind):readonly GarmentKind[]|undefined{
  if(isIvoryFamily(kind))return [IVORY,...LEGACY_IVORY_KINDS];
  if(kind==='aline'||kind==='aline-profile-v3')return ['aline-profile-v3','aline'];
  if(kind==='maxi'||kind==='maxi-profile-v3')return ['maxi-profile-v3','maxi'];
  if(supportsDressFit(kind,'female')||supportsDressFit(kind,'male'))return [kind];
}
export async function garmentArchiveChoices(kind:GarmentKind):Promise<ArchiveLoadChoice[]|undefined>{
  const family=archiveFamily(kind);if(!family)return undefined;
  const db=await open();
  const keys=await new Promise<IDBValidKey[]>((resolve,reject)=>{
    const request=db.transaction(TABLE).objectStore(TABLE).getAllKeys();
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  const result:ArchiveLoadChoice[]=[];
  for(const k of family)for(const key of keys){
    if(!Array.isArray(key)||key[0]!==k)continue;
    const id='family-load-'+result.length;
    if(key.length===3&&key[1]==='manual'&&typeof key[2]==='string')result.push({id,kind:k,name:key[2]});
    else if(key.length===2&&key[1]==='draft'&&!versioned70(k)&&(isLegacyIvory(k)||!isIvoryFamily(k)))result.push({id,kind:k,original70:!isIvoryFamily(k)});
    else if(!isIvoryFamily(k)&&key.length===5&&key[1]==='draft-fit-version'&&(key[2]==='male'||key[2]==='female')&&typeof key[3]==='string'&&typeof key[4]==='string'&&String(Number(key[4]))===key[4]){
      const fit:DraftFit={upperFigure:key[2],fullBodyFit:Number(key[4]),fullBodyFitVersion:key[3]};
      if(recordDressFit(k,fit.upperFigure,fit.fullBodyFit,undefined,fit.fullBodyFitVersion)!==null)result.push({id,kind:k,fit});
    }
  }
  return result;
}
export const ivoryArchiveChoices=garmentArchiveChoices;
export function applyGarmentArchiveChoice(s:AppState,expected:GarmentKind,record:ClothRecord):boolean{
  const family=archiveFamily(s.garment.upper.kind);
  if(s.subject!=='upper'||!family?.includes(expected)||record.options.kind!==expected||!canApplyDressFitRecord(record.options)||!isDress(expected))return false;
  s.garment.upper.kind=expected;
  applyRecord(s,record);
  return true;
}
export const applyIvoryArchiveChoice=applyGarmentArchiveChoice;

/** 列表只读取键名，无需把所有布形都加载进内存。 */
export async function clothNames(kind: GarmentKind): Promise<string[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const keys = db.transaction(TABLE).objectStore(TABLE).getAllKeys();
    keys.onsuccess = () => resolve(keys.result.flatMap((key) =>
      Array.isArray(key) && key[0] === kind && key[1] === 'manual' && typeof key[2] === 'string' ? [key[2]] : []));
    keys.onerror = () => reject(keys.error);
  });
}

export async function readCloth(kind: GarmentKind, name?: string, fit?: DraftFit): Promise<ClothRecord | undefined> {
  const db = await open();
  const read=(key:string[])=>new Promise<ClothRecord|undefined>((resolve,reject)=>{
    const request=db.transaction(TABLE).objectStore(TABLE).get(key);
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  return read(recordKey(kind,name,fit));
}

/** 保存时同时更新自动记录，重铺仅清除自动记录。事务提交后才能提示保存成功。 */
export async function writeCloth(kind: GarmentKind, record: ClothRecord | null, name?: string, fit?: DraftFit): Promise<void> {
  if(record&&versioned70(kind)&&(record.options.kind!==kind||!canApplyDressFitRecord(record.options)))throw new Error('Incompatible versioned garment archive');
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, 'readwrite');
    const table = tx.objectStore(TABLE);
    if (record) {
      table.put(record, recordKey(kind, undefined, record.options));
      if (name !== undefined) table.put(record, recordKey(kind, name));
    } else table.delete(recordKey(kind, undefined, fit));
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
