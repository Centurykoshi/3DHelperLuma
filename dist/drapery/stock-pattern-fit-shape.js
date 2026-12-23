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
 const fuller=(s.sleeve??0)===0 && String(s.bodyShape).toLowerCase()==='fuller';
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
   // Curved shirttails: the side seam finishes above both tails; the
   // back sits a little lower when untucked. Keep the upper block unchanged.
   const sideRise=.064+.020*Number(cut),frontDrop=.160+.015*Number(cut),backDrop=.211;
   const hemOffset=sideRise*(1-arc)-frontDrop*front**1.65-backDrop*back**1.65;
   const loose=clamp(.46+.29*fit+.25*(1-s.stiff/100),.22,1.35);
   const sweep=.013*loose*tail*(.24+side*.65)*sin(3*a+.76);
   // The raised arm actually takes up the side seam, including the tail;
   // the opposite fastening line stays weighted. No displacement at the neck.
   const pickup=up*side**1.65*smooth((t-.06)/.23)*
       (.095+.115*smooth((t-.21)/.52));
   const y=.89-1.551*t+hemOffset*t**5+sweep+pickup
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
   // A free-hanging lower block has a little room at the hip; it is not
   // cinched to the mannequin waist. Allow the side seams to drift independently.
   const lower=smooth((t-.40)/.45);
   const hipSlack=loose*lower*(.021+.012*sin(3*a+.47*t)+.005*cos(5*a));
   const x=(sideWidth-.009*forward*hang+hipSlack)*sx+nudge*.009*tail*front**2;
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
   // Broad suspended folds open below the chest and run out to the hem.
   // Angular distances stay continuous across both side seams. Keep the
   // closure calm; instead of mirroring a noise pattern, hang each side
   // from a different support point with its own fullness.
   const handed=sx>=0?1:-1;
   const ang=Math.acos(clamp(cz,-1,1)); // center-front = 0, side seam = pi/2
   const weight=(.63+.37*clamp(s.crease/60,0,1.6))*loose;
   const free=smooth((t-.24)/.47);
   const crest=(center,w)=>bell((ang-center)/w);
   const first=(handed>0?.39:.31)+(.36+.105*handed)*t+.105*sin(4.1*t+handed*.62);
   const second=(handed>0?1.04:1.12)+.14*t-.10*sin(3.4*t+handed*.35);
   const topFall=free*(.81+.19*t)*(.64+.36*smooth((t-.48)/.34));
   const flute=topFall*(.041*crest(first,.17)-.018*crest(first+.20,.128)
      +.032*crest(second,.197)-.014*crest(second+.175,.14)
      +.026*crest(2.47-.13*t+.07*handed,.20));
   const gatherT=.46+.057*handed+.245*Math.max(0,.91-side)-.047*up;
   const drag=(.009+.015*load)*bell((t-gatherT)/.049)
            -.007*bell((t-gatherT-.058)/.041);
   // Cloth drawn from a raised armscye develops a diagonal tension ridge,
   // with a broader secondary plane below it rather than a mirrored wrinkle.
   const fanPhase=t-(.303+.25*(1-side)+.044*handed);
   const fan=up*smooth((ang-.06)/.26)*(1-smooth((ang-1.75)/.45))*
       (.045*bell(fanPhase/.087)-.021*bell((fanPhase-.109)/.064)
        +.028*bell((fanPhase-.21)/.12));
   // Only the fuller fit form needs this extra shaping. The apex holds the
   // front panel out; excess cloth buckles toward the armhole and lets go
   // below it. Keep the closure and the apex itself smooth and unpinched.
   let bustSlack=0;
   if(fuller && front>0 && ang>.25 && ang<1.53 && y>-.02 && y<.68){
     const across=smooth((ang-.25)/.36)*(1-smooth((ang-1.19)/.34));
     const run=clamp((ang-.37)/.95,0,1);
     const end=handed*.017+.065*up;
     const upper=.295+.188*run-.034*run*run+end;
     const lower=.030+.295*run+.019*run*run+.34*end;
     const second=smooth((ang-(handed>0?.55:.40))/.49)*(1-smooth((ang-1.09)/.31));
     const lip=(dy,w)=>bell(dy/w)-.36*bell((dy+.044)/(.83*w));
     const fullness=clamp(s.crease/55,0,1.4)*(.76+.28*fit)*(1.14-.27*clamp(s.stiff/100,0,1));
     bustSlack=across*fullness*smooth((y+.02)/.105)*(1-smooth((y-.59)/.09))*
        ((s.stockPattern==='female-native'?.0038:.031)*lip(y-upper,.054)+(s.stockPattern==='female-native'?.004:.010+.003*handed)*lip(y-lower,.064)*second);
   }
   const shaping=weight*(flute+fan+drag*smooth((ang-.095)/.26)*(1-smooth((ang-1.38)/.34)));
   const z=frontBridge(y,a,p)+cz*(easeZ+tension+shaping+bustSlack)+can*front
    -.017*draw*front*(cut?1:.4)+.012*tail*cz*sin(5*a+.74*t);
   return V(x+sx*(shaping*.73+bustSlack*.57),y,z);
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
