/** Renderer-only color settings for Cloth Lab. No garment/material physics changes. */
import { Color, MathUtils } from 'three';

export type HexColor = `#${string}`;
export const STUDIO_BACKGROUND = '#5a3030';
export const BACKDROP_PRESETS = [
  {label:'Studio', color:STUDIO_BACKGROUND},
  {label:'White', color:'#ffffff'},
  {label:'Gray', color:'#787878'},
  {label:'Dark', color:'#171717'},
  {label:'Sand', color:'#bcb6aa'},
  {label:'Blue', color:'#445f87'},
] as const;
export const STUDIO_COLORS_DEFAULTS = {key:'#fff6ec',ambient:'#f2f4ff',rim:'#dfe8ff',bounce:55} as const;
export interface StudioColors { key:HexColor; ambient:HexColor; rim:HexColor; bounce:number }
export interface StudioPreferences { background:HexColor; colors:StudioColors; followLight?:boolean }
const GROUND = '#3a3430';

export function parseHex(value: unknown): HexColor | null {
  if(typeof value !== 'string') return null;
  const s=value.trim().toLowerCase();
  const hex=s[0]==='#'?s:'#'+s;
  return /^#[0-9a-f]{6}$/.test(hex)?hex as HexColor:null;
}

/** Real hemisphere feedback in linear light. Preserve the old neutral room for
 * the Studio backdrop exactly, and vary only approximate indirect diffuse fill.
 * A neutral room PMREM still supplies specular highlights; this is not GI. */
export function studioLightColors(background:HexColor, colors:StudioColors) {
  const key=new Color(colors.key), rim=new Color(colors.rim);
  const sky=new Color(STUDIO_COLORS_DEFAULTS.ambient), ground=new Color(GROUND);
  const base=new Color(STUDIO_COLORS_DEFAULTS.ambient);
  const ambient=new Color(colors.ambient);
  // Studio uses the original environment. All other backgrounds influence the fill.
  const f=background==='#f2f3f5'?0:MathUtils.clamp(colors.bounce,0,100)/100;
  const bounced=new Color(background);
  sky.lerp(bounced,f*.65);
  ground.lerp(bounced,f*.90);
  const tint=new Color(ambient.r/base.r,ambient.g/base.g,ambient.b/base.b);
  sky.multiply(tint);ground.multiply(tint);
  // A dedicated diffuse fill is necessary in the existing bright studio: merely
  // tinting the weak hemisphere changes the shadow hue too little. Keep the room
  // bounce at exactly zero for the original neutral gray and for the disabled setting. Limit extra
  // energy from neutral bright backgrounds; colored surfaces can add a stronger
  // reflected hue, weighted toward surfaces facing the lower hemisphere.
  const peak=Math.max(bounced.r,bounced.g,bounced.b), low=Math.min(bounced.r,bounced.g,bounced.b);
  const saturation=peak>0?(peak-low)/peak:0;
  // Luma uses additive linear-light environment fill, with a much stronger
  // ground contribution than sky. Compensate for Cloth Lab’s subdued ambient
  // (0.46 by default); keep the enhancement on colored backgrounds only.
  // A luminance shoulder softens bright saturated greens/yellows, rather than
  // pushing those channels into the tone mapper's clipping region.
  const luminance=.2126*bounced.r+.7152*bounced.g+.0722*bounced.b;
  const bounceScale=f*(.55+10.5*saturation/(1+.35*luminance));
  const bounceSky=bounced.clone().multiplyScalar(.44);
  const bounceGround=bounced.clone();
  return {key,rim,sky,ground,bounceScale,bounceSky,bounceGround};
}

export function darkBackdrop(background:HexColor) {
  const c=new Color(background);
  return .2126*c.r+.7152*c.g+.0722*c.b<.23;
}

export function sanitizeStudio(value:unknown):StudioPreferences|null {
  if(!value||typeof value!=='object') return null;
  const v=value as {background?:unknown;colors?:Partial<StudioColors>;followLight?:unknown};
  const background=parseHex(v.background);
  if(!background||!v.colors||typeof v.colors!=='object') return null;
  const {key,ambient,rim,bounce}=v.colors;
  return {
    background,
    ...(typeof v.followLight==='boolean'?{followLight:v.followLight}:{}),
    colors:{
      key:parseHex(key)??STUDIO_COLORS_DEFAULTS.key,
      ambient:parseHex(ambient)??STUDIO_COLORS_DEFAULTS.ambient,
      rim:parseHex(rim)??STUDIO_COLORS_DEFAULTS.rim,
      bounce:typeof bounce==='number'&&Number.isFinite(bounce)?MathUtils.clamp(bounce,0,100):STUDIO_COLORS_DEFAULTS.bounce,
    },
  };
}

const storageKey=()=>window.parent!==window?'luma-cloth-lab:studio-colors:v1':'cloth-lab:studio-colors:v1';
export function readStudioPreferences():StudioPreferences|null {
  try { const raw=localStorage.getItem(storageKey()); return raw?sanitizeStudio(JSON.parse(raw)):null; }
  catch { return null; }
}
export function saveStudioPreferences(value:StudioPreferences):void {
  try { localStorage.setItem(storageKey(),JSON.stringify(value)); }
  catch { /* blocked/full storage leaves the live color controls usable */ }
}
