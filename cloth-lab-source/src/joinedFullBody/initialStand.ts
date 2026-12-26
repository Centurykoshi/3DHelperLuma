import {standingIntegrity,type PreparedStanding} from '../garment/preparedStanding';
/** A previously solved neutral Swing. Native runtime always advances the
 * solver and validates skin contact before admitting this to the viewport. */
export async function initialStand(base:string,key:string,full:boolean):Promise<PreparedStanding|undefined>{
 try {
  const response=await fetch(new URL(full?'stand-fuller.json':'stand-original.json',base));
  if(!response.ok)return;
  const {key:stored,data}=await response.json();
  if(key!==stored)return;
  const {solver,warmPose}=data;
  solver.positions=Float32Array.from(solver.positions);
  solver.touched=Uint32Array.from(solver.touched);
  warmPose.q=Float64Array.from(warmPose.q);
  warmPose.p=Float64Array.from(warmPose.p);
  if(standingIntegrity(data)===data.integrity)return data;
 } catch { /* Unavailable seed: run the ordinary cold solve. */ }
}
