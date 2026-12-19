// Shared ordinary F3 skin/pose and donor topology remain unchanged.
// The Male atlas's actual right vastus lateralis rides above the lateral
// thigh envelope from Rest into deep knee flexion. Retarget only its outer
// mid-to-distal material strip beneath the skin before rotating with femur.
const soften=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
export function alignLateralQuadriceps(v,figure,id){
 if(figure!=='Male'||id!==2)return v;
 const {x,y,z}=v;
 const lower=.23*soften((y-.302)/.032)+.77*soften((y-.330)/.050);
 const upper=1-soften((y-.418)/.035);
 const attachment=(1-soften((x+.103)/.110))*(1-soften((z-.012)/.017));
 const blend=lower*upper*attachment;
 v.x+=.0047*blend;
 v.z+=.00055*blend*(1-soften((z+.006)/.016));
 return v;
}
