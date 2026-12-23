// Kinematic garment ease over a provided fit form; not simulated cloth.
const {sin,cos,abs,exp,sqrt}=Math;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=n=>{const q=clamp(n,0,1);return q*q*(3-2*q)};
const bell=n=>exp(-n*n);
const softMax=(a,b,k=.012)=>.5*(a+b+sqrt((a-b)**2+k*k));

export function createFitSurface({V,s,sampleForm,depthAt,reach,lift,followThrough=0,moving=false}){
 const cut=s.cut!==0,fit=clamp(s.fit??1,0,2),room=[.023,.044,.071][fit];
 // Fit a shirt to the hanger points (shoulder, chest, hip) and leave the waist
 // as fabric suspended between those points, not an offset copy of the skin.
 const sideAt=y=>abs(sampleForm(y,Math.PI/2).x);
 const chestSpan=sideAt(.53),hipSpan=Math.max(sideAt(-.39),sideAt(-.455),sideAt(-.51));
 const yokeWidth=chestSpan+.033+room*.57;
 const dropWidth=hipSpan+.033+room*.57;
 const nudge=clamp(followThrough,-1,1),bridgeCache=moving?new Map():null;
 const frontBridge=(y,a,section)=>{
   const front=Math.max(0,cos(a)), lateral=abs(sin(a));
   if(y>=.55||front===0)return section.z;
   // Redirect the front over the chest and give the lower panel a longer
   // tangent. The cloth clears the form without tracing its underbust fold.
   const side=(a>0?1:-1),peak=.429+.019*side*bell((lateral-.39)/.32);
   let anchor=bridgeCache?.get(a);if(!anchor){anchor=[sampleForm(peak,a).z,sampleForm(-.48,a).z];bridgeCache?.set(a,anchor);}
   const [chest,low]=anchor;
   const breakY=.46+.09*lateral;
   const fall=smooth((breakY-y)/(cut?.79:.94));
   const sail=.019*bell((lateral-.42)/.31)*smooth((.47-y)/.23)*(1-smooth((.05-y)/.48));
   const bridge=mix(chest+.006,low+(cut?.012:.022)*front,fall)+sail;
   return mix(section.z,softMax(section.z,bridge,.033),front**.49*smooth((.55-y)/.23));
 };
 function sample(t,a){
   const sx=sin(a),cz=cos(a),side=abs(sx),front=Math.max(0,cz),i=+(sx>0),
     up=lift(i),forward=mix(reach(0),reach(1),smooth(.5+sx/1.46)),tail=smooth((t-.55)/.45),neck=smooth(t/.122);
   const back=Math.max(0,-cz), arc=abs(cz)**1.65;
   // Front and back shirttails meet a raised side seam; the hem is not a
   // second hip ring and the placket runs uninterrupted to the front tail.
   const sideRise=.017+.017*Number(cut),frontDrop=.113+.013*Number(cut),backDrop=.109;
   const hemOffset=sideRise*(1-arc)-frontDrop*front**1.65-backDrop*back**1.65;
   const y=.89-1.551*t+hemOffset*t**5+.040*up*side**2*sin(Math.PI*t)
        +nudge*.008*tail*(sx+.26*cz);
   const p=sampleForm(y,a),axial=neck*room;
   const easeZ=axial+neck*(.014 + (cut?.011:.004)*bell((y-.40)/.29));
   const can=.116*forward*front**.75*smooth((t-.045)/(.40-.14*side))*(1-smooth((t-.43)/.43));
   const fall=smooth((.23-y)/.92), draw=bell((y+.126)/.417);
   const hangTail=smooth((y+.50)/.33);
   const drop=mix(yokeWidth,dropWidth,fall)-(.019+.040*Number(cut)+.006*forward)*draw+.016*forward*hangTail;
   const skinWidth=p.halfWidth??sideAt(y);
   // Smoothly hand the shoulder to untouched armscye coordinates. From the
   // armpit down one continuous line controls the side-seam silhouette.
   const hang=smooth((.612-y)/.27);
   const sideWidth=mix(skinWidth+axial+.028*neck,softMax(drop,skinWidth+(.006+room*.28),.038),hang);
   const x=(sideWidth-.009*forward*hang)*sx+nudge*.009*tail*front**2;
   // Slack is pulled diagonally from each armhole as the elbow lifts.
   const angle=s.arms[i][0],bend=s.arms[i][2]
   const load=smooth((angle-12)/46)*smooth(bend/80)+.64*forward
   const seam=smooth((side-.17)/.61)*smooth((t-.07)/.14)
   const line=t-.274-.122*(1-side)+.051*up+.011*sx
   const dart=bell(line/.042)-.72*bell((line-.038)/.029)
   const grain=side-.64-.31*(.54-t)+.042*sin(t*7+i)
   const crease=bell(grain/.127)-.69*bell((grain+.127)/.09)
   const excess=Math.min(1.4,s.crease/55)*(.68+.32*fit)
   const tension=excess*seam*((.005+.021*load)*dart+.026*load*crease*bell((t-.44)/.17))
   const z=frontBridge(y,a,p)+cz*(easeZ+tension)+can*front
    -.017*draw*front*(cut?1:.4)+.012*tail*cz*sin(5*a+.74*t);
   return V(x,y,z);
 }
 function keepClear(pos,section=null){
   // Measure actual cloth and skin at the same world-space x/y, not at two
   // different columns that merely have the same parametric angle.
   const forward=pos.z>=0, skin=depthAt(pos.y,pos.x,forward,section);
   if(skin===null||!Number.isFinite(skin))return pos;
   const roomAtNeck=mix(.004,room*.48,smooth((.822-pos.y)/.24)), limit=skin+(forward?roomAtNeck:-roomAtNeck);
   const diff=forward?pos.z-limit:limit-pos.z;
   if(diff<.006)pos.z=forward?softMax(pos.z,limit,.004):-softMax(-pos.z,-limit,.004);
   return pos;
 }
 return {sample,keepClear};
}
