/** Same native Wind for the exact approved joined Swing session. No custom
 * force, simulated gusts, geometry changes or alternate shader. Apply once
 * immediately before each real native ClothSolver.step. New session gets a
 * new Wind instance; changing speed/direction/phase retains gust history. */
import {CALM,WIND_FROM,WIND_SPEED,Wind,type WindState} from '../garment/Wind';
import {stepDuration} from '../garment/clothTime';
import type {ClothSolver,ClothInput} from '../garment/ClothSolver';
import {ASSETS,BODY_ID,BODY_SHA,RECIPE_ID,N,F} from './assets';
export const JOINED_SWING_WIND_DEFAULT:Readonly<WindState>={speed:2.5,azimuth:0};
const allowedDirections=new Set<number>(WIND_FROM.map(x=>x.azimuth));
export function exactJoinedWindState(value:unknown):WindState{
 if(typeof value!=='object'||value===null)throw Error('Invalid native Wind state');
 const {speed,azimuth}=value as WindState;
 if(!Number.isFinite(speed)||speed<WIND_SPEED.min||speed>WIND_SPEED.max||!allowedDirections.has(azimuth))throw Error('Invalid native Wind speed or direction');
 return {speed,azimuth};
}
export function createJoinedSwingWind(input:ClothInput,solver:ClothSolver,identity:{bodyId:string,bodySHA256:string,seedSHA256:string,recipeId:string}){
 // Caller verifies actual raw body/seed hashes before hydration, as existing
 // frozen/moving worker does. Never attach to another solver or topology.
 if(identity.bodyId!==BODY_ID||identity.bodySHA256!==BODY_SHA||identity.seedSHA256!==ASSETS.seed[1]||identity.recipeId!==RECIPE_ID||
   !(input.index instanceof Uint32Array)||input.index.length!==F*3||input.index.some(i=>i>=N)||input.positions.length!==N*3||input.fabric.density!==.18||solver.count!==N)
  throw Error('Wrong approved native joined Swing Wind identity');
 const index=input.index.slice(),wind=new Wind(input.fabric.density,input.positions.length),positions=solver.positions,velocity=solver.velocity,push=solver.push;
 let disposed=false,applies=0;
 function apply(state:WindState=CALM,dt=.02){
  if(disposed||solver.positions!==positions||solver.velocity!==velocity||solver.push!==push||
     !(positions instanceof Float32Array)||!(velocity instanceof Float32Array)||!(push instanceof Float32Array)||
     positions.length!==N*3||velocity.length!==N*3||push.length!==N*3||
     !positions.every(Number.isFinite)||!velocity.every(Number.isFinite)||dt!==.02)
   throw Error('Invalid or lost current approved native Swing Wind frame');
  const exact=exactJoinedWindState(state),duration=stepDuration(dt);
  wind.blow(exact,duration,solver,index);
  if(!push.every(Number.isFinite))throw Error('Invalid actual native Wind acceleration');
  applies++;
  return {state:exact,duration,applies};
 }
 return {apply,dispose(){disposed=true;},count:()=>applies};
}
