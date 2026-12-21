import assert from 'node:assert/strict'
import * as T from '../dist/three.js'
import {ModelPivot} from '../dist/pivot.js'
const group=new ModelPivot(),model=new T.Mesh(new T.BoxGeometry(2,4,1))
group.add(model)
model.position.set(.12,.45,-.17)
group.anchor.copy(model.position)
const tip=new T.Vector3(.1,.25,.03)
for(const values of [[90,0,0],[0,90,0],[0,0,90],[90,-130,170],[0,0,0]]){
 group.setAngles(...values)
 assert(model.getWorldPosition(new T.Vector3()).distanceTo(group.anchor)<1e-7)
 const projected=tip.clone().applyMatrix4(group.matrixWorld)
 assert(Math.abs(projected.distanceTo(group.anchor)-tip.distanceTo(group.anchor))<1e-7)
 assert(projected.applyMatrix4(group.inverse).distanceTo(tip)<1e-7)
}
assert(group.matrixWorld.equals(new T.Matrix4()))
console.log('Pivot, joint and inverse transforms passed')

const {rotationControl}=await import('../dist/pivot.js')
function element(){
 return {children:[],value:'0',nextSibling:{},lastChild:{},setAttribute(k,v){this[k]=v},
  append(child){this.children.push(child);child.parentNode=this},
  remove(){this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null},
  querySelector(){return this.control??=element()}}
}
globalThis.document={createElement:element}
const slot=element(),panel=element()
const api=rotationControl(new T.Scene(),slot,()=>{},section=>panel.append(section))
api.attach(model)
assert.equal(slot.children.length,1)
assert.equal(panel.children.length,0)
const handle=slot.children[0]
assert.equal(handle.id,'rotate-model')
const floor=new T.Group()
api.update(true,floor)
assert.equal(handle.hidden,false)
handle.onclick()
const section=panel.children[0]
assert.equal(section.children.length,4)
const y=section.children[1].control
y.value='90';y.oninput()
api.close()
assert.equal(panel.children.length,0)
assert.equal(api.group.rotation.y,Math.PI/2)
handle.onclick()
assert.equal(panel.children[0],section)
section.children[3].onclick()
assert.equal(api.group.rotation.y,0)
handle.onclick()
assert.equal(panel.children.length,0)
api.update(false,floor)
assert.equal(handle.hidden,true)
api.update(true,floor)
assert.equal(handle.hidden,false)
console.log('On-demand rotation controls, angle retention and reset passed')
