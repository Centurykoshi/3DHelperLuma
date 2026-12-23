import {poseHand,poseLegs} from './anatomy.js'
import {legShapes,lowerRig,buildBottomClothing} from './lower-body.js'
export {lowerRig} from './lower-body.js'
// Projected interaction layer and articulated alternative drawing studies.
export const studyDefaults={legPose:'Knees together',legBasePose:'Knees together',legs:[[88,89],[88,89]],legSide:0,legPart:1,legSwing:[0,0],ankles:[0,0],bottom:'Long skirt',handCount:2,handSide:1,handPoses:['Open','Claw'],handPose:'Claw',fingers:[[36,6,7,8,12],[49,55,56,54,53]],spread:45,boniness:32,wind:42,windFrom:'Front',windFreeze:false,handStyle:'Realistic',jointPart:0}
const handShapes={Relaxed:[20,15,22,27,35],Open:[12,6,7,8,12],Flat:[9,0,0,0,0],Fist:[77,96,100,100,97],Point:[60,0,90,97,95],Victory:[62,0,3,94,96],OK:[68,72,10,16,22],Like:[0,98,98,98,96],Rock:[53,0,98,98,0],Gun:[4,0,98,98,92],'Call me':[2,97,98,98,2],Pinch:[78,63,47,40,40],Claw:[49,55,56,54,53],'Cup grip':[45,44,49,54,60],'Pen grip':[75,67,69,88,87],Blade:[29,1,2,4,7]}
export function setStudyPose(s,name){if(s.domain==='Hands'&&handShapes[name]){s.handPose=name;s.handPoses[s.handSide]=name;s.fingers[s.handSide]=[...handShapes[name]]}if(s.domain==='Bottoms'&&legShapes[name]){s.legPose=name;s.legBasePose=name;s.legs=structuredClone(legShapes[name]);s.legSwing=[0,0];s.ankles=[0,0]}}
export function buildStudy(c){const {s,T,V,tube,mesh,stroke,rig,handles,D}=c,pi=Math.PI,cs=Math.cos,sn=Math.sin;
const mark=(p,i,n)=>{if(!s.joints)return;let o=new T.Object3D();o.position.copy(p);rig.add(o);handles.push({o,i,n})};
// Lightweight position anchors survive both the software and WebGL render paths.
function axis(p,q){let d=q.clone().sub(p).normalize(),x=V(1,0,0);if(Math.abs(x.dot(d))>.89)x=V(0,0,1);x.addScaledVector(d,-d.dot(x)).normalize();return [d,x,d.clone().cross(x)]}
function limb(p,q,r0,r1,mat,segments=18,bulge=.06,depth=1){let [d,x,z]=axis(p,q);tube(8,segments,(t,a)=>{let r=(r0*(1-t)+r1*t)*(1+bulge*sn(pi*t));return p.clone().lerp(q,t).addScaledVector(x,r*sn(a)).addScaledVector(z,r*depth*cs(a))},mat)}
function oval(p,x,y,z,m=0,seg=22){let g=new T.SphereGeometry(1,seg,Math.max(6,Math.round(seg*.6))).scale(x,y,z).translate(p.x,p.y,p.z);mesh(g,m,false)}
if(s.domain==='Hands'){
 let flat=s.handStyle==='Planar',bjd=s.handStyle==='BJD',bone=(s.boniness??48)/100;
 for(let i=0;i<2;i++){if(s.handCount==1&&i!==s.handSide)continue;let sign=i?1:-1,scale=s.handCount==1?1.16:.72,baseX=s.handCount==1?.3:(i?.13:.02),baseY=s.handCount==1?-.33:(i?.005:-.69);
 let orient=new T.Euler(i?-.24:-.20,s.handPoses[i]==='OK'?-1.25:i?-.70:-.42,i?.56:.96,'ZXY');
 function wp(x,y,z){return V(x*sign,y,z).applyEuler(orient).multiplyScalar(scale).add(V(baseX,baseY,0))}
 if(!flat&&!bjd){poseHand(c,wp,mark,i);continue}
 // Oval dorsal pad, heel and thumb pad; cut wrist plane and graduated knuckles.
 const rim=[[-.021,.134,.079],[.014,.159,.095],[.077,.18,.106],[.18,.205,.124],[.31,.248,.137],[.46,.265,.127],[.575,.252,.117],[.64,.222,.087],[.669,.176,.061]];
 // Increasing-y rings use reversed angle so their outward winding is consistent.
 tube(32,flat?12:42,(t,a)=>{let j=Math.min(rim.length-2,Math.floor(t*(rim.length-1))),f=t*(rim.length-1)-j,R=rim[j].map((v,k)=>v*(1-f)+rim[j+1][k]*f);let x=-sign*sn(a),z=cs(a),pad=(.042*Math.exp(-(((x-.53)/.31)**2)-(((t-.47)/.23)**2))+.026*Math.exp(-(((x+.62)/.30)**2)-(((t-.45)/.25)**2))-.018*Math.exp(-((x/.46)**2)-(((t-.58)/.17)**2)))*Math.max(z,0);let kn=.009*Math.cos(12*x+.4)*Math.exp(-(((t-.78)/.25)**2))*(.3+.9*bone)*Math.max(-z,0);
 return wp(R[1]*x,R[0]+.042*x*t*t-.033*x*(1-t)**3,(R[2]+pad+kn)*z*(1+.07*cs(2*a)))},0);
 const pose=s.handPoses[i],fs=s.fingers[i],spread=(s.spread??45)/100*(pose==='Blade'||pose==='Flat'?.13:pose==='Victory'?1.8:1);
 for(let n=0;n<5;n++){
 let thumb=n===0,xi=[.18,.173,.048,-.083,-.197][n],yi=[.28,.59,.63,.605,.545][n],zi=thumb?.073:.005,dx=[.75,.18,.015,-.13,-.29][n]*spread,angle0=thumb?(i?.76:.48):Math.atan(dx),lengths=[[.24,.175,.14],[.269,.173,.142],[.3,.199,.152],[.272,.179,.14],[.205,.135,.119]][n],wid=[.093,.071,.075,.068,.055][n],curl=fs[n]/100;
 let p=wp(xi,yi,zi),xx=xi,yy=yi,zz=zi,knots=[p];mark(p,i,n*4);
 for(let k=0;k<3;k++){let ang=curl*([.83,2.06,3.22][k])+(thumb?.36:.025),yaw=angle0-(thumb?curl*(.5+.23*k):0);xx+=lengths[k]*(sn(yaw)*cs(ang)-(thumb?.46*sn(ang):0));yy+=lengths[k]*cs(yaw)*cs(ang);zz+=lengths[k]*sn(ang)*(thumb?.72:1);if(pose==='OK'&&fs[0]===68&&fs[1]===72&&n<2){
   [xx,yy,zz]=(thumb?[[.295,.414,.215],[.31,.55,.32],[.257,.67,.368]]:[[.212,.859,.073],[.233,.885,.244],[.25,.775,.353]])[k]
  }
  let q=wp(xx,yy,zz),r=wid*scale*(1-.13*k);if(bjd){limb(p,q,r*.93,r*.84,0,16,.065,.91);oval(p,r*1.12,r*1.08,r*.99,1,18)}knots.push(q);mark(q,i,n*4+k+1);p=q}
 let curve=new T.CatmullRomCurve3(knots,false,'catmullrom',.25);if(!bjd){let guide=V(sign,0,0).applyEuler(orient);tube(flat?13:27,flat?7:20,(t,a)=>{let rt=Math.min(t/.94,1),P=curve.getPoint(rt),d=curve.getTangent(rt),x=guide.clone().addScaledVector(d,-d.dot(guide)).normalize(),z=d.clone().cross(x),kn=(Math.exp(-(((rt-.34)/.075)**2))+.78*Math.exp(-(((rt-.67)/.075)**2))),r=wid*scale*(1-.27*rt+.11*bone*kn)*(t>.94?Math.cos((t-.94)/.06005*pi/2):1);if(t>.94)P.addScaledVector(d,wid*scale*.57*Math.sin((t-.94)/.06*pi/2));return P.addScaledVector(x,sn(a)*r).addScaledVector(z,cs(a)*r*.91)},0)}
 if(!flat){let d=curve.getTangent(.92),nrm=wp(0,0,-1).sub(wp(0,0,0)).normalize();nrm.addScaledVector(d,-nrm.dot(d)).normalize();let x=d.clone().cross(nrm).normalize(),center=curve.getPoint(.91).addScaledVector(nrm,wid*scale*.55),gw=wid*scale*.49,gl=wid*scale*.66,g=new T.SphereGeometry(1,14,8),pos=g.attributes.position;for(let v=0;v<pos.count;v++){let u=V().fromBufferAttribute(pos,v),w=center.clone().addScaledVector(x,u.x*gw).addScaledVector(d,u.y*gl).addScaledVector(nrm,u.z*.008*scale);pos.setXYZ(v,w.x,w.y,w.z)}g.computeVertexNormals();mesh(g,3,false)}

 }
 }return}
 if(s.domain!=='Bottoms')return;
 const moving=!s.windFreeze&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 if(moving||!Number.isFinite(s.windPhase))s.windPhase=performance.now()/1000;
 let wind=(s.wind??0)/100,from=({Front:[0,-1],Left:[1,0],Back:[0,1],Right:[-1,0]})[s.windFrom]||[0,-1];function breeze(t,a){let f=wind*t*t*(.12+.034*sn(4*a+s.windPhase*2.4)+.018*sn(8*a-3*t+s.windPhase*3));return V(from[0]*f,.024*wind*t*t*sn(3*a+s.windPhase),from[1]*f)}
 const lower=lowerRig(V,s),{legs,feet}=lower
 poseLegs(c,lower,s.bottom)
 for(let i=0;i<2;i++){
  const [hip,knee,ankle]=legs[i]
  ;[hip,knee,ankle,ankle.clone().add(feet[i].toe)].forEach((p,index)=>mark(p,i,index))
 }
 buildBottomClothing(c,lower,breeze)
}

export function installInteractions(c){
 const {T,V,camera,canvas,stage,rig,D}=c,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('aria-hidden','true');svg.classList.add('joint-overlay');svg.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden';canvas.after(svg);let dots=[],paths=[],drag=null,touches=new Map(),pinch=null;
 const state=()=>c.getState?.()??c.s;
 const el=(tag,attrs)=>{let e=document.createElementNS(ns,tag);for(let [k,v] of Object.entries(attrs))e.setAttribute(k,v);svg.append(e);return e};
 function screen(v){let p=v.clone().project(camera);return [(1+p.x)*canvas.clientWidth/2,(1-p.y)*canvas.clientHeight/2,p.z]}
 const pstr=p=>p.slice(0,2).map(x=>x.toFixed(2)).join(',');
 function seg(pts,col,width=1,more={}){el('polyline',{points:pts.map(pstr).join(' '),fill:'none',stroke:col,'stroke-width':width,'stroke-linejoin':'round','stroke-linecap':'round',...more})}
 function topPos(a,i,A){let sign=i?1:-1,[r,h,b,j]=a.map(x=>x*D),u=V(sign*Math.sin(r)*Math.cos(h),-Math.cos(r)*Math.cos(h),Math.sin(h)),x=V(Math.cos(r),sign*Math.sin(r),0),z=u.clone().cross(x),v=u.clone().multiplyScalar(Math.cos(b)).addScaledVector(z,Math.sin(b)*Math.cos(j)).addScaledVector(x,sign*Math.sin(b)*Math.sin(j)),B=A.clone().addScaledVector(u,.68);return [A,B,B.clone().addScaledVector(v,.604)]}
 const bounds=[[0,170],[-60,90],[0,145],[-110,110]];
 function sampleAction(s,h,index,value){let a=s.arms[h.i].slice();a[index]=value;let A=dots.find(d=>d.i===h.i&&d.n===0);if(!A)return h.p;let loc=rig.worldToLocal(A.world.clone()),n=h.n===0?1:h.n;return screen(rig.localToWorld(topPos(a,h.i,loc)[n]))}
 function arc(s,h,index,color,label,reach){let val=s.arms[h.i][index],pts=[];let center=sampleAction(s,h,index,val),lo=clamp(val-reach,...bounds[index]),hi=clamp(val+reach,...bounds[index]);if(hi-lo<4)return;let path=[];
 for(let j=0;j<=32;j++){let v=lo+(hi-lo)*j/32,p=sampleAction(s,h,index,v);p=[p[0]+h.p[0]-center[0],p[1]+h.p[1]-center[1]];path.push({p,v});pts.push(p)}
 let extent=Math.max(...pts.map(p=>Math.hypot(p[0]-h.p[0],p[1]-h.p[1])));if(extent<11)return;
 seg(pts,color,.95,{opacity:'.63'});let end=path[Math.floor(path.length*.82)].p,pre=path[Math.floor(path.length*.82)-1].p,ang=Math.atan2(end[1]-pre[1],end[0]-pre[0]);el('polygon',{points:[end,[end[0]-8*Math.cos(ang-.38),end[1]-8*Math.sin(ang-.38)],[end[0]-8*Math.cos(ang+.38),end[1]-8*Math.sin(ang+.38)]].map(pstr).join(' '),fill:color});if(canvas.clientWidth>450){let x=clamp(end[0]+(end[0]>h.p[0]?5:-5),40,canvas.clientWidth-40),y=clamp(end[1]+(end[1]>h.p[1]?12:-6),13,canvas.clientHeight-12);el('text',{x,y,'text-anchor':end[0]>h.p[0]?'start':'end','font-size':'9','font-family':'Arial,sans-serif','font-weight':'600',stroke:'#faf7f3','stroke-width':'2.3','paint-order':'stroke',fill:color}).textContent=label}paths.push({path,index,i:h.i,n:h.n})}
 function rollRing(i){
 let wrist=dots.find(d=>d.i===i&&d.n===2),elbow=dots.find(d=>d.i===i&&d.n===1);if(!wrist||!elbow)return;
 const axis=wrist.world.clone().sub(elbow.world).normalize(),center=wrist.world.clone().lerp(elbow.world,.15),
 v=V(0,1,0);if(Math.abs(v.dot(axis))>.83)v.set(1,0,0);v.addScaledVector(axis,-axis.dot(v)).normalize();
 const w=axis.clone().cross(v),path=Array.from({length:73},(_,k)=>{const angle=k*5-180,r=angle*D;
  return {p:screen(center.clone().addScaledVector(v,.166*Math.cos(r)).addScaledVector(w,.166*Math.sin(r))),v:angle};
 });
 seg(path.map(q=>q.p),'#419753',1.4,{opacity:'.82','data-axis':'pronation'});
 const a=path[22].p;if(canvas.clientWidth>460)el('text',{x:a[0]+5,y:a[1]-4,'font-size':'9',fill:'#346b43',stroke:'#f8f6ee','stroke-width':'2','paint-order':'stroke'}).textContent='Pronation';
 paths.push({i,n:2,index:4,path,roll:true});
 }
 function refresh(){let s=c.getPaintState?.()??state();svg.replaceChildren();paths=[];dots=[];if(!s.joints)return;let entries=c.handles;for(let {o,i,n} of entries){let world=o.getWorldPosition(V());dots.push({i,n,world,p:screen(world)})}
 for(let i of [0,1]){let chain=dots.filter(d=>d.i===i).sort((a,b)=>a.n-b.n);if(s.domain==='Hands'){for(let j=0;j<5;j++){let f=chain.filter(d=>Math.floor(d.n/4)===j);if(f.length)seg(f.map(d=>d.p),'#418bbc',1,{opacity:'.65'})}}else if(chain.length){for(let n=1;n<chain.length;n++){let back=(chain[n].p[2]+chain[n-1].p[2])/2>screen(V(0,0,0))[2]+.002;seg([chain[n-1].p,chain[n].p],'#2485c4',1.25,back?{'stroke-dasharray':'4 3',opacity:'.67'}:{opacity:'.87'})}}}
 if(s.domain==='Bottoms'&&s.legSide>=0){let i=s.legSide,n=(s.legPart??0)+1,h=dots.find(d=>d.i===i&&d.n===n),p=dots.find(d=>d.i===i&&d.n===n-1),hip=dots.find(d=>d.i===i&&d.n===0);
 if(h&&p&&hip){for(let [pivot,axis,index,col,label] of (n===3?[[p.world,V(-1,0,0),3,'#c74b63','Tilt']]:[[p.world,V(1,0,0),n-1,'#c74b63',n===2?'Bend':'Raise'],[hip.world,V(0,0,1),2,'#419753','Swing']])){let path=[],wide=index===2?23:index===3?35:49;if(index===3)axis.applyAxisAngle(V(0,1,0),lowerRig(V,s).feet[i].yaw);let ax=axis.applyQuaternion(rig.getWorldQuaternion(new T.Quaternion()));for(let k=0;k<=32;k++){let v=(k/16-1)*wide,wp=h.world.clone().sub(pivot).applyAxisAngle(ax,v*D).add(pivot);path.push({p:screen(wp),v})}seg(path.map(o=>o.p),col,.95,{opacity:'.60'});let at=path[23].p;el('text',{x:at[0]+3,y:at[1]-3,'font-size':'9','font-family':'Arial,sans-serif','font-weight':'600',stroke:'#fff','stroke-width':'2','paint-order':'stroke',fill:col}).textContent=label;paths.push({i,n,index,path,lower:true})}}
 }
 if(s.domain==='Tops'||!s.domain){let i=s.side,n=s.jointPart?2:1,h=dots.find(d=>d.i===i&&d.n===n);if(h){if(n===1){arc(s,h,0,'#2584be','Raise side',43);arc(s,h,1,'#d94f65','Raise front',46);let end=dots.find(d=>d.i===i&&d.n===2);if(end)arc(s,end,3,'#409b55','Inward turn',34)}else{arc(s,h,2,'#c7546a','Bend',38);rollRing(i)}}}
 for(let d of dots){let select=s.domain==='Hands'?s.handSide===d.i&&d.n%4===3:s.domain==='Bottoms'?d.i===s.legSide&&d.n===(s.legPart??0)+1:d.i===s.side&&d.n===(s.jointPart?2:1);el('circle',{cx:d.p[0],cy:d.p[1],r:s.domain==='Hands'?(d.n%4===3?3.4:2.4):4.8,fill:select?'#2281bc':'#fff',stroke:select?'#fff':'#167abe','stroke-width':select?1.8:1.65,'data-joint':d.i+'-'+d.n})}}
 const xy=e=>{let b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
 function hit(p,touch=false){let d=dots.map(h=>({h,dist:Math.hypot(h.p[0]-p[0],h.p[1]-p[1])})).sort((a,b)=>Math.abs(a.dist-b.dist)<.75?a.h.p[2]-b.h.p[2]:a.dist-b.dist)[0];if(d&&d.dist<(touch?19:12))return {h:d.h};let nearest=touch?14:8,ret=null;for(let a of paths)for(let q of a.path){let dist=Math.hypot(q.p[0]-p[0],q.p[1]-p[1]);if(dist<nearest){nearest=dist;ret={axis:a,index:a.index,startValue:q.v}}}return ret??{}}
 function redraw(full){if(full){c.update();c.syncControls?.()}else c.renderOnly()}
 function moved(s,d,dx,dy){let n=d.h?.n??d.axis.n,i=d.h?.i??d.axis.i;if(s.domain==='Hands'){let j=Math.floor(n/4);s.fingers[i][j]=clamp(s.fingers[i][j]+dy*.75+dx*(i?-.3:.3),0,100);s.handPoses[i]='';s.handPose='';return}
 if(s.domain==='Bottoms'){let key=n===2?1:0;if(d.axis?.lower){let g=d.axis.path,mid=16,xx=(g[mid+1].p[0]-g[mid-1].p[0])/(g[mid+1].v-g[mid-1].v),yy=(g[mid+1].p[1]-g[mid-1].p[1])/(g[mid+1].v-g[mid-1].v),delta=(xx*dx+yy*dy)/(xx*xx+yy*yy+.09);if(d.axis.index===3)s.ankles[i]=clamp(s.ankles[i]+delta,-45,45);else if(d.axis.index===2)s.legSwing[i]=clamp(s.legSwing[i]+delta,-40,40);else s.legs[i][key]=clamp(s.legs[i][key]+delta*(key?1:-1),...(key?[0,145]:[-45,110]));s.legPose='';return}if(n===3){const tip=dots.find(o=>o.i===i&&o.n===3),pivot=dots.find(o=>o.i===i&&o.n===2);if(tip&&pivot){let ax=V(-1,0,0).applyAxisAngle(V(0,1,0),lowerRig(V,s).feet[i].yaw).applyQuaternion(rig.getWorldQuaternion(new T.Quaternion())),next=screen(tip.world.clone().sub(pivot.world).applyAxisAngle(ax,D).add(pivot.world)),x=next[0]-tip.p[0],y=next[1]-tip.p[1],delta=(x*dx+y*dy)/(x*x+y*y+.08);s.ankles[i]=Math.round(clamp(s.ankles[i]+delta,-45,45)*10)/10;}s.legPose='';return}s.legs[i][key]=clamp(s.legs[i][key]-dy*.65+dx*(i?1:-1)*.4,...(key?[0,145]:[-45,110]));s.legPose='';return}
 if(d.axis?.roll){
  let span=d.axis.path,angle=d.rollAngle??d.startValue??0;
  let closest=span.reduce((best,q)=>Math.hypot(q.p[0]-d.p[0],q.p[1]-d.p[1])<Math.hypot(best.p[0]-d.p[0],best.p[1]-d.p[1])?q:best);
  let delta=(closest.v-angle+540)%360-180;d.rollAngle=closest.v;
  s.pronation[i]=clamp(s.pronation[i]+clamp(delta,-25,25)*(i?1:-1),-90,90);s.pose='';return;
 }
 let h=d.h??dots.find(o=>o.i===i&&o.n===n),a=s.arms[i],keys=d.axis?[d.axis.index]:n===2?[2,3]:[0,1];s.pose='';if(!h)return;
 let vv=keys.map(k=>{let neg=sampleAction(s,h,k,a[k]-.5),pos=sampleAction(s,h,k,a[k]+.5);return [pos[0]-neg[0],pos[1]-neg[1]]});let [[x,y],[u,v]=[0,0]]=vv;let g=x*x+y*y+.18,j=x*u+y*v,m=u*u+v*v+.18,det=g*m-j*j,e=x*dx+y*dy,f=u*dx+v*dy;let step=[(m*e-j*f)/det,(g*f-j*e)/det];if(Math.hypot(x,y,u,v)<.18)step[0]=(-dy+dx*(i?1:-1))*.53;for(let k=0;k<keys.length;k++){let z=keys[k];a[z]=Math.round(clamp(a[z]+clamp(step[k],-26,26),...bounds[z])*10)/10}}
 const midpoint=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const mouse=()=>!globalThis.matchMedia?.('(pointer: coarse)')?.matches;
 function startPinch(s){
  const [a,b]=[...touches.values()],w=canvas.clientWidth,h=canvas.clientHeight,scale=(camera.right-camera.left)/w;
  if(!scale||!w||!h)return;
  pinch={dist:Math.hypot(a[0]-b[0],a[1]-b[1]),mid:midpoint(a,b),zoom:s.zoom,x:s.x,y:s.y,scale,
   origin:[w/2-((camera.right+camera.left)/2-s.x)/scale,h/2+((camera.top+camera.bottom)/2-s.y)/scale]};
  drag=null;
 }
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onpointerdown=e=>{
  if(e.pointerType==='mouse'&&![0,1,2].includes(e.button))return;
  const p=xy(e),s=state(),touch=e.pointerType==='touch';
  if(touch)touches.set(e.pointerId,p);
  try{canvas.setPointerCapture(e.pointerId)}catch{}
  if(touches.size>=2){c.cancelPosePointers?.();if(touches.size===2)startPinch(s);return}
  const pan=e.shiftKey||(e.pointerType==='mouse'&&e.button!==0)||!!s.panTool;
  const h=(!pan&&s.joints)?hit(p,touch):{};
  drag={...h,p,id:e.pointerId,pan,touch};
  canvas.style.cursor=drag.h||drag.axis?'crosshair':pan?'move':'grabbing';
  if(h.h||h.axis){
   const t=h.h??h.axis;
   if(s.domain==='Tops'){c.interruptPose?.();c.markPosePointer?.(e.pointerId)}
   if(s.domain==='Hands')s.handSide=t.i;
   else if(s.domain==='Bottoms'){s.legSide=t.i;s.legPart=clamp(t.n-1,0,2)}
   else{s.side=t.i;s.jointPart=t.n===2?1:0}
   c.ui?.();redraw(true);
  }
 };
 canvas.onpointermove=e=>{
  const p=xy(e),s=state();
  if(touches.has(e.pointerId))touches.set(e.pointerId,p);
  if(pinch&&touches.size>=2){
   let [a,b]=[...touches.values()],m=midpoint(a,b),z=clamp(pinch.zoom*Math.hypot(a[0]-b[0],a[1]-b[1])/Math.max(pinch.dist,1),.38,5),scale=pinch.scale*pinch.zoom/z,[ox,oy]=pinch.origin;
   s.zoom=z;s.x=pinch.x+(pinch.mid[0]-ox)*pinch.scale-(m[0]-ox)*scale;
   s.y=pinch.y-(pinch.mid[1]-oy)*pinch.scale+(m[1]-oy)*scale;redraw(false);return;
  }
  if(!drag){if(mouse()){const h=!s.panTool&&s.joints?hit(p):{};canvas.style.cursor=h.h||h.axis?'crosshair':s.panTool?'move':'grab'}return}
  if(drag.id!==e.pointerId)return;
  let dx=p[0]-drag.p[0],dy=p[1]-drag.p[1];drag.p=p;
  if(!dx&&!dy)return;
  if(drag.h||drag.axis){moved(s,drag,dx,dy);redraw(true)}
  else if(drag.pan){s.x-=dx*(camera.right-camera.left)/canvas.clientWidth;s.y+=dy*(camera.top-camera.bottom)/canvas.clientHeight;redraw(false)}
  else{s.yaw-=dx*.009;s.pitch=clamp(s.pitch+dy*.009,-1.45,1.45);redraw(false)}
 };
 function end(e){
  const wasTracked=touches.delete(e.pointerId),hadPinch=!!pinch,s=state();
  if(drag?.id===e.pointerId)drag=null;
  if(hadPinch&&wasTracked){
   pinch=null;
   if(touches.size>=2)startPinch(s);
   else if(touches.size===1){const [id,p]=[...touches.entries()][0];drag={p,id,pan:!!s.panTool,touch:true}}
  }
  canvas.style.cursor=s.panTool?'move':'grab';c.syncControls?.();
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=end;
 canvas.onwheel=e=>{e.preventDefault();let s=state();s.zoom=clamp(s.zoom*Math.exp(-e.deltaY*(e.deltaMode===1?.018:.001)),.38,5);redraw(false)};
 return {refresh};
}
