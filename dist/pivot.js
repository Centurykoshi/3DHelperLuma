import {Group,Box3,Vector3,Matrix4,MathUtils} from './three.js'

// The local rig stays untouched. Translate after rotation to keep the model centre fixed.
export class ModelPivot extends Group{
 constructor(){
  super()
  this.anchor=new Vector3()
  this.inverse=new Matrix4()
 }
 setAngles(x,y,z){
  this.rotation.set(...[x,y,z].map(MathUtils.degToRad),'YXZ')
  this.position.copy(this.anchor).applyQuaternion(this.quaternion).negate().add(this.anchor)
  this.updateMatrixWorld(true)
  this.inverse.copy(this.matrixWorld).invert()
 }
}
export function rotationControl(scene,slot,refresh,reveal){
 const group=new ModelPivot(),bounds=new Box3()
 scene.add(group)
 const button=document.createElement('button'),panel=document.createElement('section')
 button.id='rotate-model';button.title='Rotate whole model'
 button.setAttribute('aria-label',button.title)
 button.setAttribute('aria-controls','turn-tools')
 button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 1 0-2 7M20 4v6h-6"/><circle cx="12" cy="12" r="1.6"/></svg>'
 panel.id='turn-tools'
 panel.setAttribute('role','group');panel.setAttribute('aria-label',button.title)
 panel.innerHTML='<div><strong>Rotate model</strong><button type="button" aria-label="Close rotation">×</button></div>'
 slot.append(button)
 let model,version,rotated=false,ground
 const open=show=>{
  if(show)reveal(panel)
  else if(panel.parentNode)panel.remove()
  panel.hidden=!show
  button.setAttribute('aria-expanded',String(show))
 }
 open(false);button.hidden=true
 button.onclick=()=>{open(panel.hidden);refresh()}
 panel.querySelector('button').onclick=()=>{open(false);button.focus()}
 const inputs=['X','Y','Z'].map(axis=>{
  const l=document.createElement('label')
  l.innerHTML='<span>'+axis+' axis</span><input aria-label="Rotate model around '+axis+'" type="range" min="-180" max="180" value="0"><output>0°</output>'
  panel.append(l)
  const input=l.querySelector('input')
  input.oninput=()=>{l.lastChild.textContent=input.value+'°';apply()}
  return input
 })
 const resetButton=document.createElement('button')
 resetButton.textContent='Reset rotation';panel.append(resetButton)
 function apply(){
  const values=inputs.map(n=>Number(n.value))
  group.setAngles(...values)
  rotated=values.some(Boolean)
  version=null
  refresh()
 }
 function reset(){
  inputs.forEach(n=>{n.value='0';n.nextSibling.textContent='0°'})
  apply()
 }
 resetButton.onclick=reset
 function attach(next){
  group.clear();model=next;group.add(model);ground=undefined
  reset();open(false)
 }
 function update(visible,floor){
  button.hidden=!visible
  if(!visible)open(false)
  if(!model)return
  const key=[model.geometry?.uuid,model.geometry?.attributes.position.version,...model.position.toArray(),...model.quaternion.toArray()].join()
  if(version!==key){
   version=key
   group.updateMatrixWorld(true)
   bounds.setFromObject(model,true)
   if(!rotated)bounds.getCenter(group.anchor)
   if(rotated)ground=bounds.min.y-.003
   else if(ground!==undefined){floor.position.y=Math.min(-.004,bounds.min.y-.002);ground=undefined}
  }
  if(rotated)floor.position.y=ground
 }
 return {group,attach,reset,update,values:()=>inputs.map(n=>Number(n.value)),
  restore(values){
   if(model)bounds.setFromObject(model,true).getCenter(group.anchor)
   inputs.forEach((n,i)=>{n.value=values[i];n.nextSibling.textContent=values[i]+'°'})
   apply()
  },close:()=>open(false)}
}
