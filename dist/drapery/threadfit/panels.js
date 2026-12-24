import {restingShape} from './rest.js'
import {cutPatterns} from './pattern.js'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
// Each unrolled patch has pinned edges at its seams. Body and sleeve
// coordinates are sampled from the current skinned or fitted surface.
function grids(model,s){
 const list=[]
 function add(g,R,C,kind,rows,cols,from=0){
  list.push({g,R,C,kind,rows,cols,from,wrapped:kind!=='panel',index:list.filter(q=>q.kind===kind).length})
 }
 for(const o of model.children){
  if(o.userData.role!==0)continue
  const g=o.geometry,n=g.attributes.position.count,idx=g.index?.count
  if(s.domain==='Tops'){
   // Both the stock display and the procedural pattern use the same
   // sewn layout. Only accept exact, regular triangulations.
   for(const [R,C] of [[77,56],[49,42],[49,44]])
    if(n===R*C&&idx===6*(R-1)*C)add(g,R,C,'sleeve',24,16)
   for(const [R,C] of [[83,45],[50,30]])
    if(n===R*C&&idx===6*(R-1)*(C-1))add(g,R,C,'panel',16,9,.19)
  }else if(s.domain==='Bottoms'){
   if(n===52*112)add(g,52,112,'skirt',17,30)
   if(n===65*52||n===45*52)add(g,n/52,52,'leg',21,16)
  }
 }
 return list
}
function sample(p,r,j){
 const row=Math.round((p.from+(1-p.from)*r/p.rows)*(p.R-1))
 const col=Math.round(j*(p.C-1)/p.cols)
 return 3*(row*p.C+col)
}
// Flow.cpp reconstruct: smooth control displacements in material space, then
// bind all three components to the dense posed mesh. Keep the guide immutable.
function capsule(a,b,r,t){
 const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
 return {a,x,y,z,r,t,inv:1/Math.max(1e-8,x*x+y*y+z*z)}
}
function cubic(a,b,c,d,t){
 const x=(c-a)*.5,y=(d-b)*.5
 return b+t*(x+t*(3*(c-b)-2*x-y+t*(2*(b-c)+x+y)))
}
function transfer(points,panels,state,weight,chains,stats,holds){
 const D=state.offsets
 const arms=panels.some(p=>p.kind==='sleeve')
 const obstacles=chains.flatMap(([a,b,c])=>arms?
  [capsule(a,b,.098,.088),capsule(b,c,.088,.071)]:
  [capsule(a,b,.185,.148),capsule(b,c,.148,.109)])
 let peak=0,hits=0
 for(const p of panels){
  const {rows,cols,start,g,C,R,kind,from}=p
  const a=g.attributes.position.array,n=g.attributes.normal.array
  const limit=kind==='skirt'?.118:kind==='sleeve'?.071:kind==='leg'?.047:.058
  const motionGain=weight*(kind==='sleeve'?.76:kind==='leg'?.69:kind==='skirt'?.92:1)
  const vertical=kind==='leg'?.16:.047
  const gap=kind==='panel'?.009:kind==='skirt'?.028:.024
  const step=(cols+1)*3
  for(let r=0;r<=rows;r++)for(let j=0;j<=cols;j++){
   const i=3*(start+r*(cols+1)+j)
   const l=j?i-3:p.wrapped?i+cols*3:i,h=j<cols?i+3:p.wrapped?i-cols*3:i
   const b=r?i-step:i,t=r<rows?i+step:i
   const d=Math.hypot(points[i],points[i+1],points[i+2])
   if(!Number.isFinite(d))throw Error('Unstable panel')
   const gain=motionGain/Math.sqrt(1+(d/limit)**2)
   for(let q=0;q<3;q++)D[i+q]=gain*((.8-2*vertical)*points[i+q]+.1*(points[l+q]+points[h+q])+vertical*(points[b+q]+points[t+q]))
  }
  // A small grab kernel gives immediate feedback between worker ticks.
  // Constrain a neighbourhood in chart space, keeping the seam continuous.
  for(const hold of holds){
   const q=hold.i-start
   if(q<0||q>=(rows+1)*(cols+1))continue
   const row=Math.floor(q/(cols+1)),col=q%(cols+1)
   for(let r=1;r<rows;r++)for(let j=0;j<=cols;j++){
    const dx=Math.abs(j-col),h=p.wrapped?Math.min(dx,cols-dx):dx
    const fall=(hold.fade??1)*Math.exp(-.34*h*h-.23*(r-row)**2)
    if(fall<.002)continue
    const b=(start+r*(cols+1)+j)*3
    D[b]+=fall*(hold.x-D[b]);D[b+1]+=fall*(hold.y-D[b+1]);D[b+2]+=fall*(hold.z-D[b+2])
   }
  }
  for(let r=1;r<R-1;r++){
   const u=(r/(R-1)-from)/(1-from)*rows
   if(u<=0)continue
   const y=Math.floor(u),v=u-y
   // Reconstruct a continuous tangent over the solver rows. Linear binding
   // alone creates a lighting discontinuity at every control row.
   const row=p.row??=new Float32Array(step)
   const first=start*3+y*step
   for(let q=0;q<step;q++){
    const i=first+q,b=D[i],c=D[i+step]
    const left=y?D[i-step]:b,right=y+1<rows?D[i+2*step]:c
    row[q]=cubic(left,b,c,right,v)
   }
   let cx=0,cy=0,cz=0
   if(p.wrapped)for(let j=0;j<C;j++){
    const k=3*(r*C+j);cx+=a[k]/C;cy+=a[k+1]/C;cz+=a[k+2]/C
   }
   for(let j=p.wrapped?0:1;j<(p.wrapped?C:C-1);j++){
    const h=j/(C-1)*cols,x=Math.min(cols-1,Math.floor(h)),w=h-x,k=3*(r*C+j)
    const i=x*3
    const before=x?-3:p.wrapped?step-6:0,after=x+1<cols?6:p.wrapped?6-step+3:3
    const bind=b=>cubic(row[b+before],row[b],row[b+3],row[b+after],w)
    let dx=bind(i),dy=bind(i+1),dz=bind(i+2)
    const out=(a[k]-cx)*n[k]+(a[k+1]-cy)*n[k+1]+(a[k+2]-cz)*n[k+2]>=0?1:-1
    let edge=smooth(Math.min(u,rows-u,p.wrapped?rows:h,p.wrapped?rows:cols-h)/1.5)
    // Keep the waist facing, pockets and turned hem attached to their trims.
    if(kind==='leg'||kind==='skirt'){
     const t=r/(R-1)
     edge*=smooth((t-.092)/.135)*smooth((.956-t)/.09)
    }
    const normal=n[k]*dx+n[k+1]*dy+n[k+2]*dz
    const slide=holds.length?.82:kind==='panel'?.55:.69
    const push=out*clamp(out*normal,-gap,holds.length?.32:limit)-slide*normal
    dx=edge*(slide*dx+n[k]*push);dy=edge*(slide*dy+n[k+1]*push);dz=edge*(slide*dz+n[k+2]*push)
    // Tapered moving body contacts. Preserve pre-existing fit where the guide
    // itself is closer than the nominal radius and never expand a fixed seam.
    for(const o of obstacles){
     const X=p.a[k]-o.a.x,Y=p.a[k+1]-o.a.y,Z=p.a[k+2]-o.a.z
     const t=clamp((X*o.x+Y*o.y+Z*o.z)*o.inv,0,1)
     const ax=X-t*o.x,ay=Y-t*o.y,az=Z-t*o.z
     const d2=ax*ax+ay*ay+az*az,radius=o.r+(o.t-o.r)*t
     if(d2>(radius+(holds.length?.34:.12))**2)continue
     const l=Math.sqrt(d2)||1e-7
     const correction=(Math.min(l,radius)-l)*l-((a[k]-p.a[k]+dx)*ax+(a[k+1]-p.a[k+1]+dy)*ay+(a[k+2]-p.a[k+2]+dz)*az)
     if(correction>0){
      const f=correction/(d2+1e-12)
      dx+=ax*f;dy+=ay*f;dz+=az*f;hits++
     }
    }
    if(kind==='skirt'||kind==='leg')dy=Math.max(dy,-1.075-a[k+1])
    a[k]+=dx;a[k+1]+=dy;a[k+2]+=dz
    peak=Math.max(peak,dx*dx+dy*dy+dz*dz)
   }
  }
  // Rotate the authored smooth normals by the change in the surface gradient.
  for(let r=Math.max(1,Math.floor(from*(R-1)));r<R-1;r++)for(let j=p.wrapped?0:1;j<(p.wrapped?C:C-1);j++){
   const k=3*(r*C+j)
   let x=n[k],y=n[k+1],z=n[k+2]
   for(let axis=0;axis<2;axis++){
    const h=k+3*(axis?C:j===C-1?1-C:1),l=k-3*(axis?C:j?1:1-C)
    const u=a[h]-a[l],v=a[h+1]-a[l+1],w=a[h+2]-a[l+2]
    const f=((u-p.a[h]+p.a[l])*n[k]+(v-p.a[h+1]+p.a[l+1])*n[k+1]+(w-p.a[h+2]+p.a[l+2])*n[k+2])/Math.max(.0002,u*u+v*v+w*w)
    x-=u*f;y-=v*f;z-=w*f
   }
   const inv=1/Math.sqrt(x*x+y*y+z*z+1e-12)
   n[k]=x*inv;n[k+1]=y*inv;n[k+2]=z*inv
  }
  g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true
 }
 stats.bodyCorrections=hits
 return Math.sqrt(peak)
}
export function makePanels(redraw){
 let quiet=0,lastPose="",worker,busy=false,version=0,points=null,failed=false,key='',panels=[],state,clock=0,carry=0,until=0,lastWind=0,saved=[]
 let grab=null,released=null,cutKey=""
 let gustStart=-Infinity,lastForces=''
 function gust(){gustStart=performance.now()}
 const cache=new Map()
 function pull(value){
  if(grab&&!value)released={...grab,at:performance.now()}
  if(value)released=null
  grab=value;stats.pulling=!!grab;quiet=0;until=performance.now()+450
 }
 function active(){
  return key&&stats.ready&&stats.panels?{key:cutKey,panels}:null
 }
 const stats={ready:false,ticks:0,panels:0,peak:0,ms:0,contacts:0,vertices:0}
 try{
  worker=new Worker(new URL('./solver.js',import.meta.url),{type:'module'})
  worker.onmessage=({data})=>{
   if(data.error)return fail(new Error(data.error))
   if(data.ready){stats.ready=true;redraw();return}
   busy=false
   if(data.version!==version)return
   points=data.points;quiet+=data.steps;stats.ticks+=data.steps;stats.solveMs=data.ms;stats.contacts=data.contacts
  }
  worker.onerror=fail
 }catch(e){queueMicrotask(()=>fail(e))}
 function fail(e){worker?.terminate();failed=true;stats.failed=true;stats.ready=false;console.warn('ThreadFit disabled',e);redraw()}
 function restore(){
  for(const {g,a,n} of saved){
   g.attributes.position.array.set(a);g.attributes.normal.array.set(n)
   g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true
  }
  saved=[]
 }
 function apply(model,s,now,moving,reduced,paused,chains){
  if(!stats.ready||failed||s.threadMode===false||s.domain==='Hands'||reduced||s.showForm&&s.domain==='Tops'&&s.garment==='Shirt'){
   if(grab)pull(null)
   key='';stats.captured=stats.pieces=stats.stitches=stats.panels=stats.vertices=stats.peak=0;stats.sleeping=true;return false
  }
  const gravity=clamp(s.threadGravity??100,0,200),drag=clamp(s.threadDamping??50,0,100)
  const forces=gravity+'/'+drag
  const burst=Math.max(0,1-(now-gustStart)/1050)**2
  const wind=(s.domain==='Bottoms'?s.wind:s.threadWind)||0
  const pose=JSON.stringify(s.domain==='Tops'?[s.arms,s.pronation,s.open,s.twist,s.lean,s.loft,s.belt]:[s.legBasePose,s.legs,s.legSwing,s.ankles])
  if(forces!==lastForces||burst||moving||wind!==lastWind||pose!==lastPose){until=now+370;quiet=0}
  lastForces=forces;lastPose=pose
  lastWind=wind

  const begin=performance.now()
  try{
   const next=grids(model,s)
   if(!next.length){key="";stats.captured=stats.pieces=stats.stitches=stats.panels=stats.vertices=stats.peak=0;stats.sleeping=true;return false}
   const id=[s.domain,s.domain==='Tops'?[s.garment,s.cut,s.bodyShape,s.fit,s.sleeve]:s.bottom,s.stiff,s.crease,s.threadMaterial,s.seed,...next.map(p=>p.kind)].join('/')
   // Persistent holds belong to a cut, even after a fabric change.
   cutKey=id.split('/').slice(0,2).join('/')
   const cacheKey=id+pose+(gravity===100&&drag===50?'':'/'+forces)
   const holds=(s.folds||[]).filter(h=>h.key===cutKey&&h.i<next.reduce((n,p)=>n+(p.rows+1)*(p.cols+1),0))
   if(key!==id){
    pull(null);released=null
    panels=next
   }else{
    // Drag previews use a coarser display mesh. Keep the same simulated
    // particles and velocity when switching back to detailed rendering.
    for(let i=0;i<next.length;i++){
     const p=panels[i],q=next[i]
     if(p.R!==q.R||p.C!==q.C){p.a=p.n=null}
     Object.assign(p,q)
    }
   }
   for(const p of panels){
    const {position,normal}=p.g.attributes
    p.a??=new Float32Array(position.array.length);p.n??=new Float32Array(normal.array.length)
    p.a.set(position.array);p.n.set(normal.array);saved.push({g:p.g,a:p.a,n:p.n})
   }
   if(key!==id){
    quiet=0;state=cutPatterns(panels,s,sample);key=id;carry=1;clock=now;points=null;version++
    const {input,tri,rim,seams,map,n}=state
    const warm=cache.get(cacheKey)??restingShape(cacheKey,n)
    stats.warm=!!warm;stats.pieces=state.parts;stats.stitches=seams.length/2
    if(warm){points=warm.slice();quiet=28}
    worker.postMessage({version,input,tri,rim,seams,map,n,warm,material:s.threadMaterial,stiff:s.stiff},[input.buffer,tri.buffer,rim.buffer])
    stats.panels=panels.length;stats.vertices=state.n
   }
   const bodies=chains()
   const stopped=wind>0&&(s.domain==='Bottoms'?s.windFreeze:s.threadFreeze)
   const frozen=paused||(!grab&&!moving&&((!wind&&now>=until&&quiet>=38)||stopped&&!burst&&now>=until&&quiet>=2))
   stats.captured=holds.length
   if(!paused&&!wind&&frozen&&!holds.length&&points&&!stats.sleeping){
    if(cache.size>=12)cache.delete(cache.keys().next().value)
    cache.set(cacheKey,points.slice())
   }
   stats.sleeping=!!frozen
   carry=Math.min(2,carry+(frozen?0:Math.max(0,now-clock)*.06));clock=now
   const direction=s.domain==='Bottoms'?s.windFrom:s.threadFrom
   const [x,y]=({Left:[1,0],Right:[-1,0],Front:[0,1],Back:[0,-1]})[direction]||[0,1]
   if(carry>=1&&!frozen&&!busy){
    const guide=new Float32Array(state.n*3)
    for(const p of panels){
     const a=p.g.attributes.position.array
     let j=p.start*3
     for(let r=0;r<=p.rows;r++)for(let u=0;u<=p.cols;u++){
      const k=sample(p,r,u)
      guide[j++]=a[k]*.48;guide[j++]=-a[k+2]*.48;guide[j++]=1.4+a[k+1]*.48
     }
    }
    const speed=Math.min(110,wind+90*burst)*.083*(1+.16*Math.sin(stats.ticks*.047)),steps=Math.min(2,Math.floor(carry))
    const floor=s.domain==='Bottoms',colliders=[]
    for(const chain of bodies)for(let j=0;j<2;j++){
     const a=chain[j],b=chain[j+1],x=.48*(b.x-a.x),y=-.48*(b.z-a.z),z=.48*(b.y-a.y)
     const radii=floor?[.185,.148,.109]:[.098,.088,.071]
     colliders.push([.48*a.x,-.48*a.z,1.4+.48*a.y,x,y,z,1/Math.max(.0001,x*x+y*y+z*z),radii[j]*.48,(radii[j+1]-radii[j])*.48])
    }
    const targets=grab?[...holds.filter(q=>q.i!==grab.i),grab]:holds
    worker.postMessage({version,guide,steps,gravity,drag,x:x*speed,y:y*speed,colliders,floor,targets},[guide.buffer])
    busy=true;carry-=steps
   }
   if(!points)points=new Float32Array(3*state.n)
   const weight=(.72+.48*s.crease/100)*(s.garment==='Down jacket'&&s.domain==='Tops'?.55:1)
   let display=grab?[...holds,grab]:holds
   if(released){
    const fade=1-smooth((now-released.at)/290)
    if(!fade||holds.some(h=>h.i===released.i))released=null
    else display=[...holds,{...released,fade}]
   }
   stats.peak=transfer(points,panels,state,weight,bodies,stats,display);stats.ms=performance.now()-begin
   return !frozen
  }catch(e){restore();fail(e);return false}
 }
 return {apply,restore,stats,active,pull,gust}
}
