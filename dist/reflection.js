import {ShaderChunk,Color} from './three.js'
// Share the room's light level between Studio subjects and placed props.
// Direct highlights still use the actual Three lights and their directions.
const room={value:new Color(1,1,1)},tint=new Color()
export function lightRoom(lights){
 const sum=room.value.setRGB(0,0,0)
 for(const d of lights){
  if(!d.on||d.power<=0)continue
  sum.add(tint.set(d.color).multiplyScalar(d.power/100))
 }
 // Soft shoulder keeps bright multi-light setups from washing out metals.
 for(const k of ['r','g','b'])sum[k]=1.65*sum[k]/(sum[k]+4)
 return sum
}
export function studioReflection(shader,fill,weight=room){
 shader.uniforms.roomLight=weight
 let env=ShaderChunk.envmap_physical_pars_fragment
  .replace('return PI * envMapColor.rgb * envMapIntensity;',
   'return PI * envMapColor.rgb * envMapIntensity * roomLight;')
  .replace('return envMapColor.rgb * envMapIntensity;',
   'return envMapColor.rgb * envMapIntensity * roomLight;')
 // Retain multiple-scattering energy on rough metals. The hemisphere already
 // supplies diffuse fill, so limit only the extra diffuse studio contribution.
 const physical=ShaderChunk.lights_physical_pars_fragment.replace(
  'diffuse * cosineWeightedIrradiance','0.12 * diffuse * cosineWeightedIrradiance')
 if(fill){
  shader.uniforms.reflectedFill=fill
  shader.fragmentShader='uniform vec3 reflectedFill;\n'+shader.fragmentShader
  env=env.replace('return envMapColor.rgb * envMapIntensity * roomLight;',`
   float groundWeight=1.0-smoothstep(-0.8,0.32,reflectVec.y);
   vec3 fill=reflectedFill*(0.08+0.58*groundWeight);
   return (envMapColor.rgb+fill/(1.0+envMapColor.rgb))*envMapIntensity*roomLight;`)
 }
 shader.fragmentShader='uniform vec3 roomLight;\n'+shader.fragmentShader
  .replace('#include <envmap_physical_pars_fragment>',env)
  .replace('#include <lights_physical_pars_fragment>',physical)
}
