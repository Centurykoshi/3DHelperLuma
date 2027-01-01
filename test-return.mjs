import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const code=readFileSync('dist/app.js','utf8')
const section=(start,end)=>code.slice(code.indexOf(start),code.indexOf(end,code.indexOf(start)))
const scene=section('let surfaceLost=', '// Linked studies')+section('function resize(){', 'function light(type,')+
 section("canvas.addEventListener('webglcontextlost'",'const flankDeadlineMs')
const win=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget()
canvas.parentNode={clientWidth:1000,clientHeight:700}
canvas.style={}
let next,draws=0,resizes=0
const noop=()=>{}
const harness={window:win,document:doc,canvas,stageNode:canvas.parentNode,shell:canvas.parentNode,layoutPanes:noop,panes:{w:1000,h:700},devicePixelRatio:1,msg:{},studyError:'',studyContextError:'study',
 ResizeObserver:class{observe(){}},frame:'Full',tab:'Pose',dirty:false,stageAspect:1,
 requestAnimationFrame:f=>next=f,projectCamera:noop,cam:{updateMatrixWorld:noop},
 markers:noop,syncClothStudioView:noop,lightHandle:noop,positionLabel:noop,poseLocked:()=>false,
 renderStudio(){draws++},r:{shadowMap:{},getPixelRatio:()=>1,setSize(w,h){resizes++;canvas.width=w;canvas.height=h}}}
vm.runInNewContext(scene,harness)
next()
for(let i=0;i<20;i++){
 const count=draws
 win.dispatchEvent(new Event('studio:reveal-body'))
 for(let j=0;j<5;j++)next()
 assert.equal(draws,count+3)
}
assert.equal(resizes,1)
const lost=new Event('webglcontextlost',{cancelable:true})
canvas.dispatchEvent(lost);assert(lost.defaultPrevented)
const before=draws
win.dispatchEvent(new Event('studio:reveal-body'));next();assert.equal(draws,before)
canvas.dispatchEvent(new Event('webglcontextrestored'));next();assert.equal(draws,before+1)
doc.hidden=true;next();assert.equal(draws,before+1)
doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));next();assert.equal(draws,before+2)
canvas.parentNode.clientWidth=0;win.dispatchEvent(new Event('studio:reveal-body'));next();assert.equal(resizes,1)
canvas.parentNode.clientWidth=1300;win.dispatchEvent(new Event('studio:reveal-body'));next();assert.equal(canvas.width,1300)
console.log('PASS 20 redraw cycles, unchanged buffer, context restoration, visibility and zero-width recovery')
