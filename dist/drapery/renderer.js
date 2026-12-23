import {castsKeyShadow,makeShadowView,softwareShadows} from './light.js';
import {applyLightingUniforms,fabricTint,garmentRole,lightingAt,lightingGLSL,lightingUniforms,prepareLighting} from './light-render.js';
// Studio materials share their sRGB ramps and thresholds with the canvas fallback.
export const roles = [
 [[124,120,117],[244,234,218],[113,111,107],[192,181,166],[230,216,196]], // shell
 [[107,105,101],[167,161,151],[108,106,102],[158,148,135],[200,187,167]], // dress form
 [[145,138,128],[207,197,183],[109,103,94],[151,141,126],[197,182,161]], // buttons, piping
 [[128,124,117],[249,239,222],[115,111,105],[198,187,169],[235,221,199]], // collar, facing
 [[69,65,60],[117,111,101],[70,67,62],[96,91,84],[127,119,107]],     // dark details
 [[102,97,90],[168,156,139],[86,81,74],[126,116,101],[164,151,132]], // underside
 [[153,146,134],[218,208,188],[108,104,96],[170,158,138],[214,201,178]], // stand
 [[155,149,138],[216,207,192],[116,109,99],[169,156,137],[202,188,166]], // stitch
 [[112,107,99],[223,214,194],[96,91,82],[156,145,127],[224,210,183]],  // metal details
 [[121,117,115],[231,223,214],[121,117,115],[165,160,154],[222,215,204]], // plaster hand
 [[130,126,122],[232,225,215],[126,122,119],[172,166,160],[225,218,208]] // nail
];
const smooth=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
export const BACKGROUNDS=[[241,242,245],[241,242,245],[244,240,234]];
export function createStudioMaterials(T){
 const vertexShader=`varying vec3 nv,viewPos;varying vec4 shadowPos;uniform mat4 shadowMatrix;
 void main(){nv=normalMatrix*normal;shadowPos=shadowMatrix*modelMatrix*vec4(position,1.);vec4 p=modelViewMatrix*vec4(position,1.);viewPos=p.xyz;gl_Position=projectionMatrix*p;}`;
 const fragmentShader=`varying vec3 nv,viewPos;varying vec4 shadowPos;uniform sampler2D shadeMap;
 uniform float shadowBias,role,mode,cut,tones,shadowsOn,shadowStep;
 uniform vec3 softD,softL,toonD,toonM,toonL,sun;
 ${lightingGLSL}
 void main(){
  vec3 n=normalize(nv)*(gl_FrontFacing?1.:-1.),sc=shadowPos.xyz/shadowPos.w*.5+.5;
  float sd=0.;
  if(shadowsOn>.5&&min(sc.x,sc.y)>0.&&max(sc.x,sc.y)<1.&&sc.z<1.&&sc.z>0.&&
     (abs(role-1./12.)<.02||abs(role-2./12.)<.02)){
   float d0=sc.z-shadowBias*(1.45-.55*abs(dot(n,sun)));
   for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    vec2 offset=(vec2(float(i),float(j))-.5)*shadowStep;
    sd+=step(texture2D(shadeMap,sc.xy+offset).r,d0)*.25;
   }
  }
  vec4 lit=lightingAt(viewPos,n,sd*(mode<.5?.38:.57));
  float l=lit.w,a=smoothstep(cut-.092,cut-.062,l),b=smoothstep(cut+.172,cut+.203,l);
  float d=smoothstep(-.54,.84,l+.10*max(0.,n.z));d-=.30*d*(1.-d);
  vec3 c=mix(softD,softL,d);
  if(mode>.5&&mode<1.5)c=mix(vec3(.357,.351,.325),vec3(.962,.955,.94),smoothstep(cut-.013,cut+.013,l));
  else{
   if(mode>1.5)c=tones>2.5?mix(mix(toonD,toonM,a),toonL,b):mix(toonD,toonL,smoothstep(cut-.012,cut+.015,l));
   c=clamp(c*fabricTint+lit.rgb,0.,1.);
  }
  gl_FragColor=vec4(c,role);
 }`;
 const mats=roles.map((r,i)=>{
 const col=i=>new T.Vector3(...r[i].map(x=>x/255));
 return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{...lightingUniforms(T),role:{value:(i+1)/12},shadeMap:{value:null},shadowMatrix:{value:new T.Matrix4()},shadowBias:{value:.0025},softD:{value:col(0)},softL:{value:col(1)},toonD:{value:col(2)},toonM:{value:col(3)},toonL:{value:col(4)},sun:{value:new T.Vector3()},mode:{value:0},cut:{value:.43},tones:{value:3}},vertexShader,fragmentShader});
 });
 return mats;
}
const byte=x=>Math.max(0,Math.min(255,(x+.5)|0));
const pack=(r,g,b)=>(0xff000000|byte(b)<<16|byte(g)<<8|byte(r))>>>0;
const mixRGB=(a,b,t,f=[1,1,1])=>pack((a[0]+(b[0]-a[0])*t)*f[0],(a[1]+(b[1]-a[1])*t)*f[1],(a[2]+(b[2]-a[2])*t)*f[2]);
export function createRenderer({T,s,mats,model,ink}){
 const makeCanvas=()=>{const c=document.createElement('canvas');c.setAttribute('aria-label','Interactive three-dimensional drawing reference');c.style.width=c.style.height='100%';return c};let canvas=makeCanvas();
 try{
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
 if(gl){
 const r=new T.WebGLRenderer({canvas,context:gl,antialias:true,preserveDrawingBuffer:true,alpha:false}),pr=Math.min(devicePixelRatio||1,1.75);r.setPixelRatio(pr);
 const rt=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter}),st=new T.WebGLRenderTarget(512,512,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
 rt.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);st.depthTexture=new T.DepthTexture(512,512,T.UnsignedIntType);
 const dp=new T.MeshDepthMaterial({side:T.DoubleSide}),ps=new T.Scene(),pc=new T.OrthographicCamera(-1,1,1,-1,0,1),pu={colorMap:{value:rt.texture},depthMap:{value:rt.depthTexture},inv:{value:new T.Vector2()},line:{value:0},outlineCut:{value:8},mode:{value:0}};
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:pu,vertexShader:'varying vec2 uvv;void main(){uvv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 uvv;uniform sampler2D colorMap,depthMap;uniform vec2 inv;uniform float line,mode,outlineCut;bool seam(float a,float b){float x=min(a,b),y=max(a,b);return ((abs(x-1./12.)<.023&&abs(y-4./12.)<.023)||(abs(x-1./12.)<.023&&abs(y-2./12.)<.023));}
 void main(){vec4 c=texture2D(colorMap,uvv);float z=texture2D(depthMap,uvv).x;float ink=0.;if(mode>1.5&&line>.0&&z<.999){for(int k=0;k<4;k++){vec2 v= k==0?vec2(inv.x,0.):k==1?vec2(-inv.x,0.):k==2?vec2(0.,inv.y):vec2(0.,-inv.y);v*=.42+line*.016;float b=texture2D(depthMap,uvv+v).x,a=texture2D(colorMap,uvv+v).a;if(b-z>(.00095+outlineCut*.000035))ink=1.;else if(outlineCut<80.&&seam(c.a,a)&&c.a>a)ink=max(ink,.63);}}gl_FragColor=vec4(mix(c.rgb,vec3(.268,.248,.222),ink*.86),1.);}` }));quad.frustumCulled=false;ps.add(quad);
 return {post:true,domElement:canvas,setSize(w,h){r.setSize(w,h,false);let width=Math.max(1,Math.round(w*pr)),height=Math.max(1,Math.round(h*pr));rt.setSize(width,height);pu.inv.value.set(pr/width,pr/height);},render(scene,cam){
 scene.updateMatrixWorld(true);cam.updateMatrixWorld();
 const lit=prepareLighting(T,s,model,cam,BACKGROUNDS[s.shade]??BACKGROUNDS[0],mats[0].uniforms.sun.value);
 applyLightingUniforms(mats,lit,s);
 const save=scene.background;scene.background=null;
 if(lit.shadow){
  const sun=lit.shadow.dir,{cl,matrix,radius}=makeShadowView(T,model,cam,sun,lit.shadow);
  r.setRenderTarget(st);r.setClearColor(0xffffff,1);
  const occ=model.children.map(o=>o.visible);
  for(const o of model.children)o.visible=o.visible&&castsKeyShadow(o,s.domain);
  scene.overrideMaterial=dp;r.clear();r.render(scene,cl);
  scene.overrideMaterial=null;model.children.forEach((o,i)=>{o.visible=occ[i]});
  for(const m of mats){m.uniforms.shadowMatrix.value.copy(matrix);m.uniforms.sun.value.copy(sun);m.uniforms.shadowBias.value=.011/(radius*4+.22)}
 }
 for(const m of mats)m.uniforms.shadeMap.value=st.depthTexture;
 const bg=lit.background;r.setRenderTarget(rt);r.setClearColor(new T.Color().setRGB(...bg),1);r.clear();r.render(scene,cam);pu.line.value=s.line;pu.outlineCut.value=s.lineThreshold??8;pu.mode.value=s.shade;r.setRenderTarget(null);r.render(ps,pc);scene.background=save;}};
 }
 }catch(e){console.warn('Using the canvas renderer:',e.message);canvas=makeCanvas();}
 const ctx=canvas.getContext('2d',{alpha:false}), roleIndex=new Map(mats.map((m,i)=>[m,i]));let W=0,H=0,pixRatio=1,img,pixels,depth,feature,shadeLUT,tableKey='',shadowKey='',oldShadow=null,fast=false,shirtFast=false,cssW=0,cssH=0;
 const roleTable=(step,role,shade,tones,cut,f)=>{
   const l=step/350-1,r=roles[role];
   if(shade===0){const d=smooth(-.54,.84,l);return mixRGB(r[0],r[1],d-.30*d*(1-d),f)}
   if(shade===1) return mixRGB([91,90,83],[245,244,240],smooth(cut-.013,cut+.013,l));
   if(tones===2)return mixRGB(r[2],r[4],smooth(cut-.012,cut+.015,l),f);
   if(l<cut+.172)return mixRGB(r[2],r[3],smooth(cut-.092,cut-.062,l),f);
   return mixRGB(r[3],r[4],smooth(cut+.172,cut+.203,l),f);
 };
 function setSize(w,h){
  cssW=w;cssH=h;const max=Math.max(w,h,1);
  // During shirt motion use a bounded raster budget; restore exactly the original
  // export/rest raster immediately when interaction settles. No WebGL assumption.
  pixRatio=fast?(shirtFast?Math.min(1.08,960/max,Math.sqrt(585000/Math.max(1,w*h))):Math.min(1,760/max)):Math.min(1.5,Math.max(1,1450/max));
  const nextW=Math.max(1,Math.round(w*pixRatio)),nextH=Math.max(1,Math.round(h*pixRatio));
  if(img&&W===nextW&&H===nextH)return;
  W=nextW;H=nextH;canvas.width=W;canvas.height=H;img=ctx.createImageData(W,H);
  pixels=new Uint32Array(img.data.buffer);depth=new Float32Array(W*H);feature=new Uint8Array(W*H);
 }
 function render(scene,cam){
 if(!W||!H)return;scene.updateMatrixWorld();cam.updateMatrixWorld();
 const lit=prepareLighting(T,s,model,cam,BACKGROUNDS[s.shade]??BACKGROUNDS[0],mats[0].uniforms.sun.value);
 const cut=s.shade===1?s.threshold/100:.46,baseTint=fabricTint(s),key=[s.shade,s.tones,cut,s.domain,...baseTint].join('/');
 if(key!==tableKey){tableKey=key;shadeLUT=roles.map((_,i)=>Uint32Array.from({length:742},(_,j)=>roleTable(j,i,s.shade,s.tones,cut,garmentRole(i,s.domain)?baseTint:undefined)));}
 pixels.fill(pack(...lit.background.map(x=>x*255)));depth.fill(Infinity);feature.fill(0);
 const movingShirt=fast&&shirtFast,shadowDim=fast?(movingShirt?144:200):360;
 const sun=lit.shadow?.dir,shadowScale=s.shade===0?.38:.57;
 const sig=sun?[model.userData.revision,...sun.toArray(),...cam.quaternion.toArray(),lit.shadow.distance,lit.shadow.angle,lit.radius,s.domain,shadowDim].join('/'):'off';
 if(sig!==shadowKey){oldShadow=sun?softwareShadows(T,model,cam,sun,ink,shadowDim,lit.shadow,s.domain,lit.radius):null;shadowKey=sig}
 const shadow=oldShadow,vp=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),mv=new T.Matrix4(),mvp=new T.Matrix4(),mn=new T.Matrix3();
 const sample=[0,0,0,0],tinted=lit.colorized&&s.shade!==1,gloss=s.shade===0?.10:0;
 const stride=tinted?11:5,faceStride=tinted?4:1;
 for(const o of model.children){
  if(o.material===ink||!o.visible)continue;const g=o.geometry,role=roleIndex.get(o.material)??0,p=g.attributes.position,no=g.attributes.normal,ids=g.index?.array;
  if(!p||!no)continue;
  const M=mv.multiplyMatrices(cam.matrixWorldInverse,o.matrixWorld).elements;
  const b=mvp.multiplyMatrices(vp,o.matrixWorld).elements,N=mn.getNormalMatrix(mv).elements;
  let cache=g.userData.screen;if(!cache||cache.length!==p.count*stride)g.userData.screen=cache=new Float32Array(p.count*stride);
  const xyz=p.array,nn=no.array;
  for(let i=0,j=0,k=0;i<p.count;i++,j+=3,k+=stride){
   const x=xyz[j],y=xyz[j+1],z=xyz[j+2],w=1/(b[3]*x+b[7]*y+b[11]*z+b[15]);
   cache[k]=((b[0]*x+b[4]*y+b[8]*z+b[12])*w+1)*W*.5;cache[k+1]=(1-(b[1]*x+b[5]*y+b[9]*z+b[13])*w)*H*.5;cache[k+2]=(b[2]*x+b[6]*y+b[10]*z+b[14])*w;
   const u=nn[j],v=nn[j+1],wz=nn[j+2];let nx=N[0]*u+N[3]*v+N[6]*wz,ny=N[1]*u+N[4]*v+N[7]*wz,nz=N[2]*u+N[5]*v+N[8]*wz;
   const size=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;nx/=size;ny/=size;nz/=size;
   const px=M[0]*x+M[4]*y+M[8]*z+M[12],py=M[1]*x+M[5]*y+M[9]*z+M[13],pz=M[2]*x+M[6]*y+M[10]*z+M[14];
   const occ=shadow&&(role===0||role===1)?shadow(g,i,nx*sun.x+ny*sun.y+nz*sun.z)*shadowScale:0;
   for(let f=0;f<2;f++){
    const sign=f?-1:1,off=k+3+f*faceStride;
    lightingAt(lit,px,py,pz,nx*sign,ny*sign,nz*sign,occ,sample);
    cache[off]=sample[0]+gloss*Math.max(0,nz*sign);
    if(tinted){cache[off+1]=sample[1]*255;cache[off+2]=sample[2]*255;cache[off+3]=sample[3]*255}
   }
  }
  const len=ids?ids.length:p.count,cols=shadeLUT[role],marks=o.userData.outline!==false?1:0;
  for(let j=0;j<len;j+=3){
    const a=stride*(ids?ids[j]:j),b=stride*(ids?ids[j+1]:j+1),c=stride*(ids?ids[j+2]:j+2),ax=cache[a],ay=cache[a+1],
    bx=cache[b]-ax,by=cache[b+1]-ay,cx=cache[c]-ax,cy=cache[c+1]-ay,det=bx*cy-by*cx;
    if(Math.abs(det)<.0001)continue;
    const loX=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx)-.5)),hiX=Math.min(W-1,Math.floor(ax+Math.max(0,bx,cx)-.5)),loY=Math.max(0,Math.ceil(ay+Math.min(0,by,cy)-.5)),hiY=Math.min(H-1,Math.floor(ay+Math.max(0,by,cy)-.5));
    const uX=cy/det, uY=-cx/det,vX=-by/det,vY=bx/det;
    const z0=cache[a+2],zu=cache[b+2]-z0,zv=cache[c+2]-z0,face=3+(det<0?0:faceStride);
    const l0=cache[a+face],lu=cache[b+face]-l0,lv=cache[c+face]-l0;
    let r0=0,ru=0,rv=0,g0=0,gu=0,gv=0,b0=0,bu=0,bv=0;
    if(tinted){
     r0=cache[a+face+1];ru=cache[b+face+1]-r0;rv=cache[c+face+1]-r0;
     g0=cache[a+face+2];gu=cache[b+face+2]-g0;gv=cache[c+face+2]-g0;
     b0=cache[a+face+3];bu=cache[b+face+3]-b0;bv=cache[c+face+3]-b0;
    }
    for(let y=loY;y<=hiY;y++){
     let u=(loX+.5-ax)*uX+(y+.5-ay)*uY,v=(loX+.5-ax)*vX+(y+.5-ay)*vY,k=y*W+loX;
     for(let x=loX;x<=hiX;x++,k++,u+=uX,v+=vX){
      if(u<-.00001||v<-.00001||u+v>1.00001)continue;const z=z0+zu*u+zv*v;if(z>=depth[k])continue;depth[k]=z;const value=(l0+lu*u+lv*v+1)*350;const color=cols[Math.max(0,Math.min(741,Math.round(value)))];
      pixels[k]=tinted?pack((color&255)+r0+ru*u+rv*v,(color>>>8&255)+g0+gu*u+gv*v,(color>>>16&255)+b0+bu*u+bv*v):color;
      feature[k]=role+1;
     }
    }
  }
 }
 if(s.shade===2 && s.line>0){const off=Math.max(1,Math.round(pixRatio*(.28+s.line*.019))),col=pack(76,69,61),step=.00135+(s.lineThreshold??8)*.000035+(100-s.line)*.000005;
 for(let y=off;y<H-off;y++)for(let x=off,k=y*W+x;x<W-off;x++,k++){if(!feature[k])continue;if(Math.min(depth[k]-depth[k-off],depth[k]-depth[k+off],depth[k]-depth[k-off*W],depth[k]-depth[k+off*W]) < -step) pixels[k]=col;else if((s.lineThreshold??8)<80&&feature[k]===4&&(feature[k-off]===1||feature[k+off]===1||feature[k-off*W]===1||feature[k+off*W]===1))pixels[k]=col;}}
 ctx.putImageData(img,0,0);
 }
 return {soft:true,domElement:canvas,setSize,render,setFast(v){
  const isShirt=s.domain==='Tops';
  if(fast===!!v&&(!v||shirtFast===isShirt))return;
  fast=!!v;shirtFast=isShirt;
  if(cssW&&cssH)setSize(cssW,cssH);
 }};
}
