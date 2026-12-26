import type {HydratedJoinedRecipe} from './recipePackets';
// Extra weft ease only below the waist. Seam partners receive identical
// multipliers because the falloff is evaluated on the sewn vertex.
export function gatherSwing(r:HydratedJoinedRecipe){
 if(r.packet.kind!=='swing')return;
 const {cut,positions,gather}=r.mesh;
 for(let i=0;i<gather.length;i++){
  const y=positions[3*cut.vertex[i]+1];
  const t=Math.min(1,Math.max(0,(1.01-y)/.36));
  gather[i]*=1+.105*t*t*(3-2*t);
 }
 r.fabric.rigidity*=.72;
}
