import {LIMIT,N} from './assets';
export type Part={positions:Float32Array;index:Uint32Array};
export type Request={type:'init';id:number;base:string}|{type:'run';id:number}|{type:'step';id:number;seq:number};
export type Audit={frame:number;pinMax:number;minVertexVisible:number;minRestRatio:number;p95:number;maxRestRatio:number;maxVelocity:number;actualContactCount:number;observedFreeMovement:number;fullTriangleAudit:boolean;lastFullFrame:number;calm:boolean;minEdgeVisible:number|null;minCentroidVisible:number|null;displayPolicy:string};
export type Reply={type:'seed';id:number;cloth:Part;body:Part;upper:Part[]}|{type:'ready';id:number}|{type:'frame';id:number;positions:Float32Array;actualGpuReadback:true;audit:Audit}|{type:'failed';id:number;detail:string;rollback?:{positions:Float32Array;frame:number}};
export const validPositions=(p:unknown):p is Float32Array=>p instanceof Float32Array&&p.length===N*3&&p.every(Number.isFinite);
export function validFrame(msg:Extract<Reply,{type:'frame'}>,expected:number){
 const a=msg.audit;return msg.actualGpuReadback===true&&validPositions(msg.positions)&&a.frame===expected&&expected>=1&&expected<=LIMIT&&Number.isInteger(a.lastFullFrame)&&a.lastFullFrame===(expected===1?1:expected<12?1:Math.floor(expected/12)*12)&&a.fullTriangleAudit===(expected===1||expected%12===0)&&(!a.calm||a.fullTriangleAudit)&&[a.pinMax,a.minVertexVisible,a.minRestRatio,a.p95,a.maxRestRatio,a.maxVelocity,a.actualContactCount,a.observedFreeMovement].every(Number.isFinite)&&(!a.fullTriangleAudit||[a.minEdgeVisible,a.minCentroidVisible].every(x=>typeof x==='number'&&Number.isFinite(x)));
}
export class DisplayGate {
 frame=0;lastFull=0;private full:Float32Array;
 constructor(seed:Float32Array){if(!validPositions(seed))throw Error('Invalid native seed');this.full=seed.slice()}
 accept(msg:Extract<Reply,{type:'frame'}>){if(!validFrame(msg,this.frame+1))throw Error('Native reply sequence/frame validation failed');this.frame=msg.audit.frame;if(msg.audit.fullTriangleAudit){this.lastFull=this.frame;this.full=msg.positions.slice()}return msg.positions;}
 rollback(){this.frame=this.lastFull;return this.full.slice()}
}
