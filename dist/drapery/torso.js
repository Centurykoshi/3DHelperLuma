// Original, unitless adult tailoring forms. No borrowed geometry, morph targets or textures.
// +Y up / +Z front. "Projection" is measured from the chest wall at the same (x,y),
// not computed from a bust minus underbust circumference. Forms are examples, not sizing standards.
const Y=[-.66,-.53,-.42,-.29,-.15,-.02,.10,.205,.32,.455,.555,.625,.685,.72,.755,.795,.835,.865,.897,.96,1.055,1.09];
const forms={
 straight:shape('straight',.470,.613,.004,.455,.183,.045,
  [.360,.388,.397,.375,.338,.345,.361,.386,.404,.418,.426,.443,.456,.423,.351,.263,.190,.153,.129,.124,.122,.121],
  [.159,.169,.179,.180,.166,.163,.170,.180,.192,.196,.188,.176,.159,.149,.142,.138,.129,.126,.121,.118,.115,.114],
  [.168,.186,.199,.202,.188,.181,.178,.177,.187,.199,.207,.206,.198,.192,.181,.166,.148,.137,.130,.123,.116,.115]),
 fuller:shape('fuller',.441,.608,.002,.435,.162,.140,
  [.374,.411,.419,.388,.302,.309,.334,.353,.370,.380,.394,.415,.426,.395,.333,.253,.181,.147,.125,.121,.119,.118],
  [.165,.178,.190,.184,.160,.151,.152,.156,.166,.172,.170,.165,.154,.145,.138,.131,.125,.122,.118,.115,.112,.111],
  [.176,.204,.217,.205,.178,.168,.165,.169,.176,.190,.199,.197,.191,.183,.172,.158,.141,.133,.125,.117,.111,.110])};
function shape(id,shoulderX,shoulderY,shoulderZ,bustY,apexX,project,width,front,back){
 const slopes=a=>a.map((_,i)=>{
  if(!i)return(a[1]-a[0])/(Y[1]-Y[0]);if(i===a.length-1)return(a[i]-a[i-1])/(Y[i]-Y[i-1]);
  const h=Y[i]-Y[i-1],k=Y[i+1]-Y[i],m=(a[i]-a[i-1])/h,n=(a[i+1]-a[i])/k;
  return m*n<=0?0:3*(h+k)/((2*k+h)/m+(k+2*h)/n)});
 return Object.freeze({id,shoulderX,shoulderY,shoulderZ,project,
  landmarks:Object.freeze({bustY,apexX,underbustY:.205,waistY:-.15,hipY:-.42,shoulderY,neckY:.897}),
  curves:[width,front,back].map(a=>[a,slopes(a)])})
}
export function getBodyForm(id='fuller'){return id===0||String(id?.id??id).toLowerCase()==='straight'?forms.straight:forms.fuller}
const exp=Math.exp,sq=x=>x*x,clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function g(x){return exp(-x*x)}
function centre(f,y){return -.013*g((y-.61)/.29)+.009*g((y+.14)/.29)-.005*g((y+.55)/.19)}
// halfWidth/radii are the ribcage/pelvis base. torsoDepth/torsoPoint include regional sculpt.
export function torsoSection(id,y){
 const f=getBodyForm(id);y=clamp(y,Y[0],Y.at(-1));let lo=0,hi=Y.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(Y[mid]<=y)lo=mid;else hi=mid}
 const h=Y[hi]-Y[lo],t=(y-Y[lo])/h,t2=t*t,t3=t*t2, a=2*t3-3*t2+1,b=t3-2*t2+t,c=1-a,d=t3-t2;
 const out=f.curves.map(([v,m])=>a*v[lo]+b*h*m[lo]+c*v[hi]+d*h*m[hi]);
 return {halfWidth:out[0],frontDepth:out[1],backDepth:out[2],centerZ:centre(f,y)}
}
function depth(f,s,y,x,front,wall=false){
 const q=clamp(Math.abs(x)/s.halfWidth,0,1), taper=Math.max(0,1-q*q);
 // Use safe nonnegative lateral taper; broad thoracic section changes to a rounded neck.
 const p=2+.22*g((y-.37)/.42)+.10*g((y+.44)/.22),cross=(Math.max(0,1-q**p))**(1/p);
 if(!front){
  // Paired shoulder blade planes and much shallower lumbar groove.
  return s.centerZ-s.backDepth*cross-taper*(.013*g((Math.abs(x)-.202)/.115)*g((y-.472)/.205)-.008*g(x/.052)*g((y-.20)/.40))
 }
 let z=s.centerZ+s.frontDepth*cross;
 if(wall)return z;
 const L=f.landmarks,full=f.id==='fuller', u=x/L.apexX, dy=y-L.bustY-(full?.022:.014)*Math.tanh((u*u-1)*.95);
 // Breast/pectoral footprint is a continuous chest surface: a longer upper slope and a
 // rounded outer root, somewhat stronger lower turn. Medial roots blend into the sternum.
 const narrow=full?.122:.155,broad=full?.195:.255;
 const vwidth=(full?.203:.140)+(full?.039:.045)*Math.tanh(dy/.098), vy=dy/vwidth;
 const lobe=(off,w)=>g((x-off)/w)+g((x+off)/w);
 const blend=full?.46:.31, lateral=blend*lobe(L.apexX,narrow)+(1-blend)*lobe(L.apexX,broad);
 const norm=blend*(1+g(2*L.apexX/narrow))+(1-blend)*(1+g(2*L.apexX/broad));
 const apexTaper=1-(L.apexX/s.halfWidth)**2;
 z+=f.project*lateral/norm*g(vy)*taper/Math.max(.65,apexTaper);
 // Very soft clavicular shelf and upper abdomen; both meet the profile continuously.
 z+=taper*(.006*g((y-.675-.050*Math.abs(u))/.040)*g((Math.abs(x)-.161)/.12)
   +.009*g(x/.21)*g((y+.035)/.19));
 return z
}
export function torsoDepth(id,y,x,front=true,section=null){
 if(y<Y[0]-1e-8||y>Y.at(-1)+1e-8)return null;
 const f=getBodyForm(id),s=section??torsoSection(f,y);
 if(Math.abs(x)>s.halfWidth+1e-8)return null;return depth(f,s,y,x,front)
}
export function torsoPoint(id,y,a){
 const f=getBodyForm(id),s=torsoSection(f,y),x=s.halfWidth*Math.sin(a);
 return {x,y,z:depth(f,s,y,x,Math.cos(a)>=0),halfWidth:s.halfWidth}
}
export function measureTorso(id){
 const f=getBodyForm(id),L=f.landmarks,s=torsoSection(f,L.bustY);
 function loop(y){let n=360,len=0,p=torsoPoint(f,y,0);for(let i=1;i<=n;i++){let q=torsoPoint(f,y,2*Math.PI*i/n);len+=Math.hypot(q.x-p.x,q.z-p.z);p=q}return len}
 return {id:f.id,shoulderSpan:2*f.shoulderX,apexHalfSpacing:L.apexX,apexHeight:L.bustY,
  apexFrontZ:torsoDepth(f,L.bustY,L.apexX),apexProjection:torsoDepth(f,L.bustY,L.apexX)-depth(f,s,L.bustY,L.apexX,true,true),
  fullBustGirth:loop(L.bustY),underbustGirth:loop(L.underbustY),waistGirth:loop(L.waistY),hipGirth:loop(L.hipY)}
}
const formGeometry=new WeakMap(); // one immutable surface per fit form and renderer module
function fitFormGeometry(T,f){
 let cores=formGeometry.get(T);
 if(!cores){cores=new Map();formGeometry.set(T,cores);}
 if(cores.has(f.id))return cores.get(f.id);
 const g=new T.BufferGeometry(),p=[],ix=[],M=72;
 const heights=Y.flatMap((y,i)=>i===Y.length-1?[y]:Array.from({length:Math.ceil((Y[i+1]-y)/.030)},(_,j)=>y+j*(Y[i+1]-y)/Math.ceil((Y[i+1]-y)/.030)));
 for(let i=0;i<heights.length;i++){
  const y=heights[i],s=torsoSection(f,y);
  for(let j=0;j<M;j++){let a=2*Math.PI*j/M,x=s.halfWidth*Math.sin(a);p.push(x,y,depth(f,s,y,x,Math.cos(a)>=0));
   const n=i*M+j,k=i*M+(j+1)%M;if(i+1<heights.length)ix.push(n,k,n+M,k,k+M,n+M)}
 }
 for(let t of [0,1]){const i=t?heights.length-1:0, start=p.length/3,ring=p.slice(3*M*i,3*M*(i+1));
  p.push(...ring,0,heights[i],centre(f,heights[i]));for(let j=0;j<M;j++){const a=start+j,b=start+(j+1)%M,c=start+M;ix.push(...(t?[c,a,b]:[c,b,a]))}}
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingBox();
 g.userData.sharedFitForm=true;cores.set(f.id,g);
 return g;
}
export function buildTorso(ctx,id){
 const f=getBodyForm(id),g=fitFormGeometry(ctx.T,f);
 const m=ctx.mesh(g,1,true);if(m){m.userData??={};m.userData.fitForm=f.id}return m
}
