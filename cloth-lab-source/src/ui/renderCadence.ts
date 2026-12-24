import type {PoseArrays} from '../garment/clothProtocol';

/** No approximate or skipped pose samples: only remove byte-equivalent repeats. */
export function sameValues(a:ArrayLike<number>,b:ArrayLike<number>):boolean{
 if(a.length!==b.length)return false;
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
 return true;
}
export function samePoseArrays(a:PoseArrays,b:PoseArrays):boolean{
 return a.stool===b.stool&&a.board===b.board&&a.fixedSeat===b.fixedSeat&&sameValues(a.q,b.q)&&sameValues(a.p,b.p);
}
export interface DrawFingerprint {
 geometry:object;
 positions:number;
 normals:number;
 camera:readonly number[];
 pose:PoseArrays;
 revision:number;
}
/** Render each real new frame and every changed view/pose/light; skip only the
 * repeated identical pictures while awaiting a cloth worker result. */
export function sameDraw(a:DrawFingerprint|null,b:DrawFingerprint):boolean{
 return !!a&&a.geometry===b.geometry&&a.positions===b.positions&&a.normals===b.normals&&a.revision===b.revision&&sameValues(a.camera,b.camera)&&samePoseArrays(a.pose,b.pose);
}
