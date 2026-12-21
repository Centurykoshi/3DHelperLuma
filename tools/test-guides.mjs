import {guideLines,createLab} from '../dist/experimental.js'
import * as T from '../dist/three.js'
import assert from 'node:assert/strict'
let count=0
for(const aspect of [0.55,1,1.8])for(const tilt of [-.8,-.1,0,.1,.8])for(let yaw=-90;yaw<=90;yaw+=5){
 const c=new T.PerspectiveCamera(31,aspect,.005,80)
 c.position.set(0,tilt,2);c.lookAt(0,0,0);c.updateMatrixWorld()
 const h=800,w=h*aspect,lines=guideLines(c,w,h,yaw)
 const horizon=c.position.clone().add(new T.Vector3(0,0,-1)).project(c)
 assert.equal(lines.some(l=>l.kind==='horizon'),Math.abs(horizon.y)<1)
 for(const {p,q,kind} of lines){
  assert([...p,...q].every(Number.isFinite))
  for(const [x,y] of [p,q])assert(x===0||x===w||y===0||y===h)
  if(kind==='horizon')continue
  const a=yaw*Math.PI/180+kind*Math.PI/2
  const vp=new T.Vector4(Math.sin(a),0,Math.cos(a),0).applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix)
  const x=(vp.x+vp.w)*w/2,y=(vp.w-vp.y)*h/2
  assert(Math.abs((x-p[0]*vp.w)*(q[1]-p[1])-(y-p[1]*vp.w)*(q[0]-p[0]))<1e-6)
 }
 count++
}
console.log(count,'projection cases passed')
const noop=()=>{},ctx=new Proxy({},{get:(o,k)=>o[k]||noop})
const node=()=>({children:[],append(n){this.children.push(n)},getContext:()=>ctx,after:noop,addEventListener:noop,setAttribute:noop,classList:{toggle:noop}})
global.document={createElement:node}
const panel=node(),scene=new T.Scene(),sphere=new T.Mesh(),floor=new T.Mesh(),cam=new T.PerspectiveCamera(),canvas=Object.assign(node(),{width:900,height:600,clientWidth:900,clientHeight:600})
const r={shadowMap:{},render(){
 const group=scene.children[0],paper=group.children[0],grid=group.children.at(-1)
 assert.equal(grid.visible,!!(bits&1));assert.equal(paper.visible,!!(bits&6))
 assert(paper.material.depthTest&&!paper.material.depthWrite)
 assert(!sphere.material.depthWrite&&!floor.material.depthWrite)
}}
const lab=createLab({scene,canvas,dirty:noop,ui(){panel.children=[];lab.panel(panel)},read:()=>({cam,canvas,scene,r,sphere,floor,human:false})})
lab.panel(panel)
const nodes=n=>[n,...n.children.flatMap(nodes)]
let bits=0
for(const next of [0,1,3,2,6,7,5,4,0]){
 const i=[1,2,4].indexOf(bits^next)
 if(i>=0)nodes(panel).find(n=>n.textContent===['Grid','Horizon','Perspective'][i]).onclick()
 bits=next;lab.render();lab.exportCanvas()
 assert(sphere.material.depthWrite&&floor.material.depthWrite)
}
console.log('All combinations and depth restoration passed')
