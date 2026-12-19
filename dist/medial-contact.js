// Open quadriceps mesh, not clinical motion. Local outward glide for the
// Male atlas vastus medialis where deep knee bends clip the medial femur.
// Weight sampled in rest coordinates, displacement applied after knee
// bend/guide and before the shared rigid hip transform.
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const axis=Object.freeze([.936,.126,-.329]);
export const medialGlideAxis=axis;
export function sampleMedialGlide(x,y,z,degrees){
 if(!(degrees>0))return 0;
 const a=(x+.06785)/.0065,b=(y-.30710)/.013,c=(z+.0029)/.010;
 const radius=Math.sqrt(a*a+b*b+c*c);
 if(radius>=1)return 0;
 const footprint=1-ease((radius-.30)/.70);
 // Small sub-surface glide, continuous from the exact original neutral fit.
 return .00195*clamp(degrees/135)*ease(degrees/12)*footprint;
}
