export type TouchPoint={x:number;y:number};
export type PinchDelta={dx:number;dy:number;scale:number};
export function pinchDelta(a:readonly [TouchPoint,TouchPoint],b:readonly [TouchPoint,TouchPoint]):PinchDelta{
 const old=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),now=Math.hypot(b[0].x-b[1].x,b[0].y-b[1].y);
 return {dx:(b[0].x+b[1].x-a[0].x-a[1].x)/2,dy:(b[0].y+b[1].y-a[0].y-a[1].y)/2,scale:old>4&&now>4?old/now:1};
}
export function cameraModifier(e:Pick<PointerEvent,'shiftKey'|'altKey'|'ctrlKey'|'metaKey'|'button'>){
 return e.button!==0||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey;
}
export function freezeShortcut(e:Pick<KeyboardEvent,'key'|'repeat'|'isComposing'|'shiftKey'|'altKey'|'ctrlKey'|'metaKey'|'defaultPrevented'>){
 return !e.defaultPrevented&&!e.repeat&&!e.isComposing&&!e.shiftKey&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='e';
}

/** Explicitly selected fabric drag. Camera-only mode, errors, joint-edit
 * mode and Freeze gate the real grip path without changing the garment. */
export function directPullEnabled(g:{failure:unknown;fineTuning:boolean;held:boolean},selected=false):boolean{
 return selected&&!g.failure&&!g.fineTuning&&!g.held;
}
