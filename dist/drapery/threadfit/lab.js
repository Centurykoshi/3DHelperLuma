import {runtime,material,fabrics} from './runtime.js'
export async function openLab(name){
 if(document.querySelector('.tf-lab'))return
 const dialog=document.createElement('dialog')
 dialog.className='tf-lab'
 dialog.setAttribute('aria-label','Fabric study')
 dialog.innerHTML=`<header><strong>Fabric study</strong><button data-end>Done</button></header>
 <div class="tf-sheet"><canvas aria-label="Drag the cloth to pull it or draw a cut"></canvas><output>Preparing fabric…</output></div>
 <footer><div><button data-tool="Pull" aria-pressed="true">Pull</button><button data-tool="Cut" aria-pressed="false">Cut</button></div>
 <select aria-label="Study fabric"></select><label>Wind <input type="range" min="0" max="8" step=".25" value="0"></label>
 <button data-drop>Release</button><button data-reset>Reset</button></footer>`
 const $=s=>dialog.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d'),caption=$('output')
 const select=$('select')
 for(const key of Object.keys(fabrics))select.add(new Option(key[0].toUpperCase()+key.slice(1),key))
 select.value=name
 document.body.append(dialog)
 let raf=0,tool='Pull',active=null,last=0,acc=0,c
 const pause=detail=>window.dispatchEvent(new CustomEvent('fabric-study',{detail}))
 pause(true)
 const close=()=>dialog.close()
 window.addEventListener('luma-drapery:deactivate',close)
 dialog.addEventListener('close',()=>{
  cancelAnimationFrame(raf);window.removeEventListener('luma-drapery:deactivate',close)
  dialog.remove();pause(false)
 })
 dialog.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}}
 $('[data-end]').onclick=close
 dialog.showModal()
 try{c=await runtime()}catch{caption.textContent='Fabric could not load. Close and try again.';return}
 if(!dialog.open)return
 const positions=()=>new Float32Array(c.memory.buffer,c.cut_view(0),3*c.cut_count(0))
 const project=()=>{const {width:w,height:h}=canvas.getBoundingClientRect();return [w,h,Math.min(w/2.1,h/2.45)]}
 const coords=e=>{
  const rect=canvas.getBoundingClientRect(),[w,h,s]=project()
  return [(e.clientX-rect.left-w/2)/s,1.13-(e.clientY-rect.top-h/2)/s]
 }
 function reset(){
  active=null;material(c,select.value,55);c.cut_settings(2,4,1)
  c.cut_rod(0,0,0,0,0);c.cut_grid(30,25,1.52,1.43,2.13,.79)
  $('[data-drop]').disabled=false
 }
 reset();select.onchange=reset;$('[data-reset]').onclick=reset
 $('[data-drop]').onclick=e=>{c.cut_release();e.currentTarget.disabled=true}
 for(const button of dialog.querySelectorAll('[data-tool]'))button.onclick=()=>{
  tool=button.dataset.tool
  for(const b of dialog.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',b===button)
  canvas.style.cursor=tool==='Pull'?'grab':'crosshair'
 }
 canvas.onpointerdown=e=>{
  if(active||e.button!==0)return
  const [x,z]=coords(e),p=positions()
  let best=.016,k=-1
  for(let i=0;i<p.length;i+=3){
   const dist=(x-p[i])**2+(z-p[i+2])**2
   if(dist<best){best=dist;k=i/3}
  }
  if(k<0&&tool==='Pull')return
  active={x,z,k,id:e.pointerId,tool,track:-1}
  canvas.setPointerCapture(e.pointerId)
 }
 function move(e){
  if(!active||e.pointerId!==active.id)return
  const [x,z]=coords(e),a=active
  if(a.tool==='Pull')c.cut_grip(a.k,x,-.16,Math.max(.02,z))
  else if(Math.hypot(a.x-x,a.z-z)>.006&&c.cut_count(0)<6500){
   const p=positions(),t=a.track*3
   const result=c.cut_continue(a.track,t>=0?p[t]:a.x,t>=0?p[t+2]:a.z,x,z,1,0,0,0,0,1)
   a.track=-1
   if(result>0){
    const q=positions()
    let best=.00024**2
    for(let k=0;k<q.length;k+=3){
     const d=(q[k]-x)**2+(q[k+2]-z)**2
     if(d<best){best=d;a.track=k/3}
    }
   }
   a.x=x;a.z=z
  }
 }
 const stop=()=>{active=null;c.cut_grip(-1,0,0,0)}
 canvas.onpointermove=move;canvas.onpointerup=e=>{move(e);stop()}
 canvas.onpointercancel=canvas.onlostpointercapture=stop
 function paint(t){
  if(!dialog.open)return
  acc=Math.min(2,acc+(t-last)*.06);last=t
  while(acc>=1){c.cut_step(0,+$('input').value,0);acc--}
  const [w,h,scale]=project(),ratio=Math.min(2,devicePixelRatio)
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h)
  const p=positions(),index=new Int32Array(c.memory.buffer,c.cut_view(2),3*c.cut_count(1))
  const faces=[]
  for(let j=0;j<index.length;j+=3){
   const a=3*index[j],b=3*index[j+1],d=3*index[j+2]
   const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2],x=p[d]-p[a],y=p[d+1]-p[a+1],z=p[d+2]-p[a+2]
   const nx=v*z-w*y,ny=w*x-u*z,nz=u*y-v*x
   const value=Math.abs(-.47*nx-.67*ny+.57*nz)/(Math.hypot(nx,ny,nz)||1e-8)
   faces.push([a,b,d,p[a+1]+p[b+1]+p[d+1],value])
  }
  faces.sort((a,b)=>b[3]-a[3]);ctx.lineWidth=.75;ctx.lineJoin='round'
  for(const [a,b,d,,light] of faces){
   ctx.fillStyle=ctx.strokeStyle='hsl(170 23% '+(27+light*50)+'%)'
   ctx.beginPath()
   for(const i of [a,b,d])ctx.lineTo(w/2+p[i]*scale,h/2+(1.13-p[i+2])*scale)
   ctx.closePath();ctx.fill();ctx.stroke()
  }
  const n=c.cut_count(2)
  const line=(tool==='Pull'?'Drag a fold':'Draw across the fabric')+'  ·  '+n+(n===1?' piece':' pieces')
  if(caption.textContent!==line)caption.textContent=line
  raf=requestAnimationFrame(paint)
 }
 raf=requestAnimationFrame(paint)
}
