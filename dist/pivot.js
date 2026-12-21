import {Group,Box3,Vector3,Matrix4,MathUtils} from './three.js'

// The local rig stays untouched. Translate after rotation to keep the marker fixed.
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
export function rotationControl(scene,layer,refresh,reveal){
 const group=new ModelPivot(),bounds=new Box3(),pos=new Vector3()
 scene.add(group)
 const button=document.createElement('button'),panel=document.createElement('section')
 button.id='centre-turn';button.title='Rotate whole model'
 button.setAttribute('aria-label',button.title)
 button.setAttribute('aria-controls','turn-tools')
 button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 1 0-2 7M20 4v6h-6"/><circle cx="12" cy="12" r="1.6"/></svg>'
 panel.id='turn-tools'
 panel.setAttribute('role','group');panel.setAttribute('aria-label',button.title)
 panel.innerHTML='<div><strong>Rotate model</strong><button type="button" aria-label="Close rotation">×</button></div>'
 layer.append(button)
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
 function update(camera,visible,floor,occupied){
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
  if(!visible)return
  const w=layer.clientWidth,h=layer.clientHeight
  pos.copy(group.anchor).project(camera)
  let x=(1+pos.x)*w/2,y=(1-pos.y)*h/2
  if(pos.z>1||pos.z< -1||x<0||x>w||y<0||y>h){button.hidden=true;open(false);return}
  const covers=(a,b)=>occupied.some(p=>Math.hypot(a-p.x,b-p.y)<27)
  if(covers(x,y)){
   for(const [dx,dy] of [[34,0],[-34,0],[0,34],[0,-34],[48,0]])if(!covers(x+dx,y+dy)){x+=dx;y+=dy;break}
  }
  button.style.left=x+'px';button.style.top=y+'px'
 }
 return {group,attach,reset,update,close:()=>open(false)}
}
