import { Color, MathUtils, ShaderChunk, Vector3, CustomToneMapping } from './three.js'

// Main renderer adapter for Cloth Lab src/render/{Lighting,studioColors}.ts (Apache-2.0).
// Existing license and attribution: /cloth-lab/credits/LICENSE and /cloth-lab/credits/NOTICE.
// Keep source units, limited incident energy and color mixing in linear light.
export const CLOTH_STUDIO='Cloth Lab Studio', CLOTH_BACKDROP='#f2f3f5'
export const studioRoomDefaults={ambient:46,bounce:55,follow:true,shadows:true}
export const studioSources=[
 {type:'Sun',color:'#fff6ec',power:280,az:4,el:69,angle:30,on:true},
 {type:'Sun',color:'#dfe8ff',power:125,az:-176.806,el:24.98,angle:30,on:true}
]
// Source: three.js r187 NeutralToneMapping (MIT); see /cloth-lab/credits/THREE-LICENSE.txt.
// Only the host's unused Custom slot is defined. Main's original ACES is untouched.
const emptyCustom='vec3 CustomToneMapping( vec3 color ) { return color; }'
const labNeutral=`vec3 CustomToneMapping( vec3 color ) {
 const float StartCompression = 0.8 - 0.04;
 const float Desaturation = 0.15;
 color *= toneMappingExposure;
 float x = min( color.r, min( color.g, color.b ) );
 float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
 color -= offset;
 float peak = max( color.r, max( color.g, color.b ) );
 if ( peak < StartCompression ) return color;
 float d = 1. - StartCompression;
 float newPeak = 1. - d * d / ( peak + d - StartCompression );
 color *= newPeak / peak;
 float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
 return mix( color, vec3( newPeak ), g );
}`
export function nativeLabToneMapping(){
 const current=ShaderChunk.tonemapping_pars_fragment
 if(current.includes(emptyCustom))ShaderChunk.tonemapping_pars_fragment=current.replace(emptyCustom,labNeutral)
 else if(!current.includes(labNeutral))throw new Error('Cloth Lab Neutral tone slot is unavailable')
 return CustomToneMapping
}
const key=new Color('#fff6ec').multiplyScalar(2.8)
const rim=new Color('#dfe8ff').multiplyScalar(1.25)
const reference=key.add(rim)
const channels=['r','g','b']
const rgbY=c=>.2126*c.r+.7152*c.g+.0722*c.b
const clamp=MathUtils.clamp
export const direction=(az,el,out=new Vector3())=>{
 const a=MathUtils.degToRad(az),e=MathUtils.degToRad(el)
 return out.set(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e))
}
export const directionAngles=v=>({
 az:MathUtils.radToDeg(Math.atan2(v.x,v.z)),
 el:MathUtils.radToDeg(Math.asin(clamp(v.y,-1,1)))
})
export const wrapLabAzimuth=degrees=>180-((((180-degrees)%360)+360)%360)
export function labInputAngles(v){
 const {az,el}=directionAngles(v.clone().normalize())
 return {az:wrapLabAzimuth(Math.round(az)),el:Math.round(el)}
}
export function studioRoomSettings(input){
 const n=(key,max)=>typeof input?.[key]==='number'&&Number.isFinite(input[key])
   ?clamp(input[key],0,max):studioRoomDefaults[key]
 const b=key=>typeof input?.[key]==='boolean'?input[key]:studioRoomDefaults[key]
 return {ambient:n('ambient',200),bounce:n('bounce',100),follow:b('follow'),shadows:b('shadows')}
}
export function clothLightingFill(background, state, sources){
 const normal=studioRoomSettings(state),ambient=normal.ambient/100
 const f=String(background).toLowerCase()===CLOTH_BACKDROP?0:normal.bounce/100
 const tint=new Color(background)
 const sky=new Color('#f2f4ff').lerp(tint,f*.65)
 const ground=new Color('#3a3430').lerp(tint,f*.90)
 const max=Math.max(tint.r,tint.g,tint.b),min=Math.min(tint.r,tint.g,tint.b)
 const saturation=max>0?(max-min)/max:0
 const gain=f*(.55+10.5*saturation/(1+.35*rgbY(tint)))
 const energy=new Color(0,0,0)
 for(const d of sources)if(d.on&&d.power>0)energy.add(new Color(d.color).multiplyScalar(d.power/100))
 for(const c of channels)energy[c]=Math.min(2,energy[c]/reference[c])
 const bounceSky=tint.clone().multiplyScalar(.44).multiply(energy)
 const bounceGround=tint.clone().multiply(energy)
 const bounceIntensity=Math.min(7,ambient*gain)
 return {
  sky,ground,hemisphereIntensity:ambient*.8,roomIntensity:ambient*.7,
  bounceSky,bounceGround,bounceIntensity,
  bounceVisible:bounceIntensity>0&&energy.getHex()!==0
 }
}
