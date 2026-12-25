/** Renderer-only garment swatches. The pattern, physical fabric, maps and trim
 * materials remain native HandRef. Color is the fabric's diffuse vertex albedo,
 * not a light or a geometry deformation. */
import {Color,type BufferAttribute,type BufferGeometry} from 'three';
import {GARMENT_KINDS,BOTTOM_KINDS,type GarmentKind} from '../garment/garments';
import {parseHex,type HexColor} from './studioColors';

export const UPPER_FABRIC_COLOR='#d9d4ca';
export const LOWER_FABRIC_COLOR='#a8a197';
export type FabricColors=Partial<Record<GarmentKind,HexColor>>;
export function photoDefaultFabricColor(kind:GarmentKind):HexColor|null{
 if(kind==='photo-red-top')return '#c30c29';
 if(kind==='photo-kameez-natural-eased'||kind==='photo-kameez-gore-front-ease-test')return '#e6d8b6';
 return null;
}
export function defaultFabricColor(kind:GarmentKind):HexColor{
 const photo=photoDefaultFabricColor(kind);if(photo)return photo;
 return (BOTTOM_KINDS as readonly GarmentKind[]).includes(kind)?LOWER_FABRIC_COLOR:UPPER_FABRIC_COLOR;
}
export function fabricColor(colors:FabricColors,kind:GarmentKind):HexColor{
 return colors[kind]??defaultFabricColor(kind);
}
export function setFabricPreference(colors:FabricColors,kind:GarmentKind,value:HexColor):void{
 if(value===defaultFabricColor(kind))delete colors[kind];
 else colors[kind]=value;
}
export function sanitizeFabricColors(value:unknown):FabricColors{
 const result:FabricColors={};
 if(!value||typeof value!=='object')return result;
 for(const kind of GARMENT_KINDS){
  const color=parseHex((value as Record<string,unknown>)[kind]);
  if(color)setFabricPreference(result,kind,color);
 }
 return result;
}
const storageKey=()=>window.parent!==window?'luma-cloth-lab:fabric-colors:v1':'cloth-lab:fabric-colors:v1';
export function readFabricPreferences():FabricColors{
 try{const raw=localStorage.getItem(storageKey());return raw?sanitizeFabricColors(JSON.parse(raw)):{};}catch{return {};}
}
export function saveFabricPreferences(colors:FabricColors):void{
 try{localStorage.setItem(storageKey(),JSON.stringify(colors));}catch{/* optional local preference */}
}

/** Only triangles of material group 0 are fabric. The leather/horn groups are
 * untouched, including at any boundary with shared indices. */
export function paintFabricGroups(geometry:BufferGeometry,color:HexColor):void{
 const attr=geometry.getAttribute('color') as BufferAttribute|undefined,index=geometry.index;
 if(!attr||!index)return;
 const c=new Color(color);
 const jacketStart=geometry.userData.jacketStart ?? Infinity;
 const outer=c.clone().multiplyScalar(0.56);
 const hardware=new Set<number>();
 for(const group of geometry.groups)if(group.materialIndex!==0)
  for(let i=group.start;i<group.start+group.count;i++)hardware.add(index.getX(i));
 for(const group of geometry.groups)if(group.materialIndex===0)
  for(let i=group.start;i<group.start+group.count;i++){
   const v=index.getX(i);
   const tint=i>=jacketStart?outer:c;
   if(!hardware.has(v))attr.setXYZ(v,tint.r,tint.g,tint.b);
  }
 attr.needsUpdate=true;
}
export function paintFabricTrim(geometry:BufferGeometry,color:HexColor):void{
 const attr=geometry.getAttribute('color') as BufferAttribute|undefined;if(!attr)return;
 const c=new Color(color);for(let i=0;i<attr.count;i++)attr.setXYZ(i,c.r,c.g,c.b);attr.needsUpdate=true;
}
export function visibleMaterialColor(geometry:BufferGeometry,group:number):HexColor|null{
 const attr=geometry.getAttribute('color'),index=geometry.index,part=geometry.groups.find(g=>g.materialIndex===group);
 if(!attr||!index||!part||!part.count)return null;
 const v=index.getX(part.start);
 return ('#'+new Color().setRGB(attr.getX(v),attr.getY(v),attr.getZ(v)).getHexString()) as HexColor;
}
