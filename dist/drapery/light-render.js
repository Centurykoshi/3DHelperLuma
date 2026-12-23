import {MAX_LIGHTS,sourceDirection,getShadowSource} from './light-rig.js';

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const rad=Math.PI/180;
const rgb=(s,fallback)=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s)?
 [1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255):fallback;
const white=[1,1,1];
const zero=[0,0,0];
const neutralFabric=[230/255,216/255,196/255];
export const garmentRole=(i,domain)=>domain!=='Hands'&&[0,2,3,4,5,7].includes(i);
export function fabricTint(s){
 const c=rgb(s.fabricColor,null);
 return c?c.map((x,i)=>clamp(x/neutralFabric[i],.04,1.30)):white;
}
export function prepareLighting(T,s,model,cam,defaultBg,defaultSun){
 const rig=s.lightRig;
 const background=rgb(rig?.background,defaultBg.map(x=>x/255));
 const bounds=model.userData.worldBounds?.isBox3?model.userData.worldBounds:new T.Box3().setFromObject(model);
 const center=bounds.getCenter(new T.Vector3()).applyMatrix4(cam.matrixWorldInverse);
 const extent=Math.max(.4,bounds.getSize(new T.Vector3()).length()*.51);
 const inverse=cam.quaternion.clone().invert();
 const up=new T.Vector3(0,1,0).applyQuaternion(inverse);
 const configured=Array.isArray(rig?.lights);
 const source=configured?rig.lights.filter(l=>l?.on&&l.power>0&&l.color!=='#000000').slice(0,MAX_LIGHTS):[];
 // A black source emits nothing: let the first remaining caster take the key.
 const shadowSource=configured?getShadowSource({lights:source}):null;
 const keySource=shadowSource||source[0];
 const lights=source.map(l=>{
  const dir=new T.Vector3(...sourceDirection(l)).applyQuaternion(inverse).normalize();
  const broad=l.type==='Direct'&&l.manualKind==='Direct', spot=l.type==='Spot'||broad;
  const finite=spot||l.type==='Point';
  const distance=finite?Math.max(extent*1.45,(broad?1.36:l.mount??1.5)*extent):0;
  const angle=broad?55:clamp(l.angle??25,5,80),soft=broad?.6:l.penumbra??.45;
  const p=distance?dir.clone().multiplyScalar(distance).add(center):dir.clone();
  const rgbColor=rgb(l.color,white),value=Math.max(...rgbColor);
  // Factor value out once. Scaling power dims the ramp; unit-value hue
  // keeps the existing chroma term linear rather than attenuating it twice.
  const color=value===1?rgbColor:rgbColor.map(c=>c/value);
  return {dir,p,distance,angle,inner:spot?Math.cos(angle*(1-soft)*rad):0,
   outer:spot?Math.cos(angle*rad):-2,power:value*1.55*l.power/(l.power+55),value,color,source:l};
 });
 if(!configured){
  const dir=defaultSun.clone().normalize();
  lights.push({dir,p:dir,distance:0,angle:45,inner:0,outer:-2,power:1,value:1,color:white});
 }
 const key=configured?lights.findIndex(l=>l.source===keySource):0;
 const shadow=configured?lights.find(l=>l.source===shadowSource):lights[0];
 const ambient=configured?clamp(rig.ambient??.44,0,2):0;
 const exposure=configured?clamp((rig.exposure??100)/100,.1,2.5):1;
 // Like Luma's hemisphere fill, the backdrop is independent of the direct lamps.
 const bounce=configured?clamp((rig.bounce??0)/100,0,1):0;
 const bgLuma=.21*background[0]+.72*background[1]+.07*background[2];
 const bounceTint=bounce?background.map(x=>x-bgLuma):zero;
 // Neutral fill otherwise disappears in Line art's darkest flat band when
 // direct light is weak. Fade the lift out as direct light returns.
 const directPower=lights.reduce((n,l)=>n+l.power,0);
 const lineFill=s.shade===2?.22*bounce*bgLuma*Math.sqrt(exposure)*(1-Math.min(1,directPower)):0;
 const colorized=lineFill>0||bounceTint.some(x=>Math.abs(x)>.005)||lights.some(l=>Math.max(...l.color)-Math.min(...l.color)>.005);
 const radius=clamp(shadowSource?.manualKind==='Sun'?.72:shadowSource?.manualKind==='Direct'?4.4:rig?.shadowRadius??3,.65,12);
 // Ease into the established all-off base instead of jumping at #010101.
 const lightFloor=-.52*(1-Math.max(0,...lights.map(l=>l.value)));
 return {background,lights,key,shadow,up,ambient,exposure,bounce,bounceTint,bgLuma,colorized,radius,lightFloor,lineFill};
}

const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function lightingAt(r,x,y,z,nx,ny,nz,shadow,out){
 const {lights,up,key,ambient,exposure,bounce,bounceTint,bgLuma,lineFill}=r;
 const floor=.22+.78*Math.max(0,-(up.x*nx+up.y*ny+up.z*nz));
 let lum=r.lightFloor,red=0,green=0,blue=0;
 for(let i=0;i<lights.length;i++){
  const l=lights[i];
  let vx=l.p.x,vy=l.p.y,vz=l.p.z,attenuation=1;
  if(l.distance){
   vx-=x;vy-=y;vz-=z;
   const d2=Math.max(.0001,vx*vx+vy*vy+vz*vz),scale=1/Math.sqrt(d2);
   vx*=scale;vy*=scale;vz*=scale;
   attenuation=clamp(l.distance*l.distance/d2,.15,1.8);
   if(l.outer>-1)attenuation*=smooth(l.outer,l.inner+.0001,l.dir.x*vx+l.dir.y*vy+l.dir.z*vz);
  }
  const dot=nx*vx+ny*vy+nz*vz;
  const weight=l.power*attenuation*(i===key?1-shadow:1);
  lum+=l.power*attenuation*(i===key?dot-shadow*Math.max(0,dot):.44*Math.max(0,dot));
  if(r.colorized){
   const [a,b,c]=l.color,avg=.21*a+.72*b+.07*c,t=.36*weight*Math.max(0,dot);
   red+=(a-avg)*t;green+=(b-avg)*t;blue+=(c-avg)*t;
  }
 }
 lum+=.21*ambient+.46*bounce*floor*bgLuma;
 out[0]=lum+(Math.sqrt(exposure)-1)*(Math.max(0,lum+.9)+.22);
 const t=.28*bounce*floor,fill=lineFill*floor;
 out[1]=red+t*bounceTint[0]+fill;out[2]=green+t*bounceTint[1]+fill;out[3]=blue+t*bounceTint[2]+fill;
 return out;
}

export function lightingUniforms(T){
 return {lightVectors:{value:Array.from({length:MAX_LIGHTS},()=>new T.Vector4())},
  lightCones:{value:Array.from({length:MAX_LIGHTS},()=>new T.Vector4())},
  lightColors:{value:Array.from({length:MAX_LIGHTS},()=>new T.Vector4())},
  lightInner:{value:new Float32Array(MAX_LIGHTS)},lightCount:{value:0},lightKey:{value:-1},upView:{value:new T.Vector3()},
  lightFloor:{value:0},lineFill:{value:0},ambient:{value:0},exposure:{value:1},bounce:{value:0},bgLuma:{value:0},bounceTint:{value:new T.Vector3()},
  fabricTint:{value:new T.Vector3(1,1,1)},shadowsOn:{value:0},shadowStep:{value:.0025}};
}
export function applyLightingUniforms(mats,lighting,s){
 const {lights,key,ambient,exposure,bounce,bgLuma,bounceTint,up,shadow,radius}=lighting;
 const c=fabricTint(s);
 for(const [i,m] of mats.entries()){
  const u=m.uniforms;
  u.mode.value=s.shade;u.cut.value=s.shade===1?s.threshold/100:.46;u.tones.value=s.tones;
  u.lightCount.value=lights.length;u.lightKey.value=key;u.upView.value.copy(up);
  u.lightFloor.value=lighting.lightFloor;u.lineFill.value=lighting.lineFill;u.ambient.value=ambient;u.exposure.value=exposure;u.bounce.value=bounce;u.bgLuma.value=bgLuma;
  u.bounceTint.value.set(...bounceTint);u.fabricTint.value.set(...(garmentRole(i,s.domain)?c:white));
  u.shadowsOn.value=shadow?1:0;u.shadowStep.value=(.65+.28*radius)/512;
  for(const [j,l] of lights.entries()){
   u.lightVectors.value[j].set(l.p.x,l.p.y,l.p.z,l.distance);
   u.lightCones.value[j].set(l.dir.x,l.dir.y,l.dir.z,l.outer);
   u.lightColors.value[j].set(...l.color,l.power);
   u.lightInner.value[j]=l.inner;
  }
 }
}
export const lightingGLSL=`
 uniform vec4 lightVectors[${MAX_LIGHTS}],lightCones[${MAX_LIGHTS}],lightColors[${MAX_LIGHTS}];
 uniform float lightInner[${MAX_LIGHTS}],lightCount,lightKey,lightFloor,lineFill,ambient,exposure,bounce,bgLuma;
 uniform vec3 upView,bounceTint,fabricTint;
 vec4 lightingAt(vec3 p,vec3 n,float shadow){
  float lum=lightFloor;vec3 tint=vec3(0.);
  float floorWeight=.22+.78*max(0.,-dot(upView,n));
  for(int i=0;i<${MAX_LIGHTS};i++){
   if(float(i)>=lightCount)break;
   vec4 l=lightVectors[i],cone=lightCones[i],col=lightColors[i];
   vec3 v=l.xyz;float a=1.;
   if(l.w>0.){
    v-=p;float d=max(.0001,dot(v,v));v*=inversesqrt(d);
    a=clamp(l.w*l.w/d,.15,1.8);
    if(cone.w>-1.)a*=smoothstep(cone.w,lightInner[i]+.0001,dot(cone.xyz,v));
   }
   float dp=dot(n,v),positive=max(0.,dp);
   bool primary=float(i)==lightKey;
   float w=a*col.w*(primary?1.-shadow:1.);
   lum+=a*col.w*(primary?dp-shadow*positive:.44*positive);
   tint+=.36*w*positive*(col.rgb-vec3(dot(col.rgb,vec3(.21,.72,.07))));
  }
  lum+=.21*ambient+.46*bounce*floorWeight*bgLuma;
  lum+=(sqrt(exposure)-1.)*(max(0.,lum+.9)+.22);
  return vec4(tint+.28*bounce*floorWeight*bounceTint+vec3(lineFill*floorWeight),lum);
 }`;
