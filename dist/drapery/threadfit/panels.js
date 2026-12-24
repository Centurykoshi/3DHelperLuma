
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
const len=(a,i,j)=>Math.hypot(a[i]-a[j],a[i+1]-a[j+1],a[i+2]-a[j+2])
// Luma-specific moving reference, analogous to ThreadFit's authored pose tracks.
// Material coordinates stay fixed during a drag. Shoulder loading shifts the
// diagonal from the armscye towards the placket. Ease collects below the chest.
function reference(p,s){
 if(s.domain!=='Tops'||s.garment==='Down jacket')return
 const {R,C,g,kind}=p,a=g.attributes.position.array
 const side=kind==='sleeve'?p.index%2:Math.floor(p.index/2)%2
 const [raise,front,bend,turn]=s.arms[side],sign=side?1:-1
 const pull=smooth((front-2)/74),lift=smooth((raise-15)/112),flex=smooth((bend-10)/97)
 const load=Math.min(1,pull+lift+.26*flex)
 const coat=s.garment==='Coat'
 const thick=({gauze:.78,silk:.82,linen:1.12,denim:1.31,winter:1.5,quilt:1.55,comforter:1.7})[s.threadMaterial]||1
 const width=thick*(1.17-.0034*s.crease)*(coat?1.24:1)
 const gain=(.52+.008*s.crease)*(1.17-.004*s.stiff)*(.79+.21*s.fit)/(Math.sqrt(thick))
 // A rolled crest with a short return on the compressed side.
 function roll(x,w){
  x/=w*width
  if(x < -3||x>3.6)return 0
  return Math.exp(-x*x)-.51*Math.exp(-1.85*(x-1.19)**2)
 }
 if(kind==='panel'){
  const back=p.index%2===1
  for(let j=1;j<C-1;j++){
   const h=back?1-j/(C-1):j/(C-1),d=1-h
   const edge=smooth(h/.21)*smooth(d/.16)
   const start=.414-.093*lift+.018*sign-.022*pull
   const bias=Math.sin(.83*(s.seed||0)+sign*.98)
   const sling=start+(.119+.168*load)*d+(.087+.19*load)*h*d+.026*bias*d
   const split=start+.073+.038*bias+(.18+.19*load)*d-.09*h*d
   const fade=smooth((h-.09+.09*bias)/(.62+.15*sign))
   const column=.38+.065*sign
   for(let r=Math.ceil(R*.25);r<R-1;r++){
    const t=r/(R-1),k=3*(r*C+j)
    const tension=(.018+.037*load)*(.29+.71*fade)*roll(t-sling,.028+.022*d)
      +(.014+.018*load)*(.55-.23*bias)*roll(split-t,.024+.012*h)
      +.024*load*smooth((h-.23)/.58)*roll(t-start+.083-.15*d,.027)
    const ease=.026*roll(h-column-.45*(t-.69)-.065*load,.082)+.017*roll(.72-.35*(t-.69)-h,.068)
    const waist=.022*roll(t-.66+.15*h-.035*sign-.06*lift,.036)*smooth(h/.72)
    const hang=smooth((t-.51)/.24)*(1-.64*load)
    const amp=gain*edge*smooth((t-.25)/.13)*smooth((1-t)/.085)*(back?.8:1)
    const height=amp*(tension+(coat?0:ease*hang+waist*(1-.74*load)))
    const travel=Math.max(-.006,height)
    a[k]+=sign*travel*h;a[k+2]+=(back?-1:1)*travel*(1-h*h)
   }
  }
 }else if(kind==='sleeve'&&!(s.garment==='Shirt'&&s.sleeve)&&s.garment!=='T-shirt'){
  const yaw=turn*Math.PI/180
  for(let r=1;r<R-1;r++){
   const t=r/(R-1)
   if(t<.27||t>.97)continue
   let x=0,y=0,z=0
   for(let j=0;j<C;j++){const k=3*(r*C+j);x+=a[k]/C;y+=a[k+1]/C;z+=a[k+2]/C}
   for(let j=0;j<C;j++){
    const k=3*(r*C+j),angle=sign*j*2*Math.PI/C-yaw
    const inside=smooth((Math.cos(angle)+.72)/1.55),skew=Math.sin(angle+.28)
    const bunch=flex*(.19+.81*inside)
    const elbow=.031*roll(t-.46-.085*skew,.039)+.034*roll(.746-.077*skew-t,.042)
    const lower=(1-.82*load)*.025*roll(t-.84-.051*Math.sin(angle+.5),.034)
    const flank=.025*flex*roll(t-.574+.119*Math.cos(angle+.6),.033)*(.42+.58*inside)
    const dx=a[k]-x,dy=a[k+1]-y,dz=a[k+2]-z
    const f=gain*(bunch*elbow+lower+flank)*smooth((.97-t)/.115)/Math.max(.09,Math.hypot(dx,dy,dz))
    a[k]+=dx*f;a[k+1]+=dy*f;a[k+2]+=dz*f
   }
  }
 }
}
function stage(panels){
 let n=0,t=0
 for(const p of panels){
  p.start=n;n+=(p.rows+1)*(p.cols+1);t+=2*p.rows*p.cols
 }
 const input=new Float32Array(9*n),tri=new Int32Array(3*t)
 const seams=[],rim=new Int32Array(n*4),offsets=new Float32Array(3*n)
 let f=0
 for(const p of panels){
  const {rows,cols,start}=p,a=p.g.attributes.position.array
  // Preserve the metric rest spacing of the garment, independently of camera zoom.
  const X=new Float32Array(cols+1),Y=new Float32Array(rows+1)
  for(let r=0;r<=rows;r++)for(let j=0;j<=cols;j++){
   const k=sample(p,r,j)
   if(j)X[j]+=len(a,k,sample(p,r,j-1))*.48/(rows+1)
   if(r)Y[r]+=len(a,k,sample(p,r-1,j))*.48/(cols+1)
  }
  for(const axis of [X,Y])for(let i=1;i<axis.length;i++)axis[i]=axis[i-1]+Math.max(.002,axis[i])
  for(let r=0;r<=rows;r++)for(let j=0;j<=cols;j++){
   const k=sample(p,r,j),i=start+r*(cols+1)+j,h=9*i
   input[h]=a[k]*.48;input[h+1]=-a[k+2]*.48;input[h+2]=1.4+a[k+1]*.48
   // Tailoring ease is extra material length available for buckling.
   input[h+3]=X[j];input[h+4]=Y[r]*(p.kind==='sleeve'?1.045:p.kind==='leg'?1.025:1.012)
   // Leave the interior mobile. Only actual joining edges follow the skeleton rigidly.
   if(!r||r===rows||(!p.wrapped&&(!j||j===cols)))input[h+8]=1
   const left=j?i-1:p.wrapped?i+cols:i,right=j<cols?i+1:p.wrapped?i-cols:i
   if(p.wrapped&&j===0&&r>0&&r<rows)seams.push(3*i,3*(i+cols))
   rim.set([left*3,right*3,(r?i-cols-1:i)*3,(r<rows?i+cols+1:i)*3],4*i)
   if(j<cols&&r<rows){
    const b=i+cols+1
    tri.set([i,i+1,b,b,i+1,b+1],f);f+=6
   }
  }
 }
 return {seams,rim,n,offsets,input,tri}
}
// Flow.cpp reconstruct: smooth control displacements in material space, then
// bind all three components to the dense posed mesh. Keep the guide immutable.
function capsule(a,b,r,t){
 const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
 return {a,x,y,z,r,t,inv:1/Math.max(1e-8,x*x+y*y+z*z)}
}
function transfer(points,panels,state,weight,chains,stats){
 const D=state.offsets
 const arms=panels.some(p=>p.kind==='sleeve')
 const obstacles=chains.flatMap(([a,b,c])=>arms?
  [capsule(a,b,.098,.088),capsule(b,c,.088,.071)]:
  [capsule(a,b,.185,.148),capsule(b,c,.148,.109)])
 let peak=0,hits=0
 for(const p of panels){
  const {rows,cols,start,g,C,R,kind,from}=p
  const a=g.attributes.position.array,n=g.attributes.normal.array
  const limit=kind==='skirt'?.078:kind==='sleeve'?.054:kind==='leg'?.032:.037
  const motionGain=weight*(kind==='sleeve'?.56:kind==='leg'?.52:kind==='skirt'?.8:1)
  const vertical=kind==='leg'?.19:.06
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
  for(let r=1;r<R-1;r++){
   const u=(r/(R-1)-from)/(1-from)*rows
   if(u<=0)continue
   const y=Math.floor(u),v=u-y
   let cx=0,cy=0,cz=0
   if(p.wrapped)for(let j=0;j<C;j++){
    const k=3*(r*C+j);cx+=a[k]/C;cy+=a[k+1]/C;cz+=a[k+2]/C
   }
   for(let j=p.wrapped?0:1;j<(p.wrapped?C:C-1);j++){
    const h=j/(C-1)*cols,x=Math.min(cols-1,Math.floor(h)),w=h-x,k=3*(r*C+j)
    const i=(start+y*(cols+1)+x)*3
    const bind=b=>(1-v)*((1-w)*D[b]+w*D[b+3])+v*((1-w)*D[b+step]+w*D[b+step+3])
    let dx=bind(i),dy=bind(i+1),dz=bind(i+2)
    const out=(a[k]-cx)*n[k]+(a[k+1]-cy)*n[k+1]+(a[k+2]-cz)*n[k+2]>=0?1:-1
    let edge=smooth(Math.min(u,rows-u,p.wrapped?rows:h,p.wrapped?rows:cols-h)/1.5)
    // Keep the waist facing, pockets and turned hem attached to their trims.
    if(kind==='leg'||kind==='skirt'){
     const t=r/(R-1)
     edge*=smooth((t-.092)/.135)*smooth((.956-t)/.09)
    }
    const normal=n[k]*dx+n[k+1]*dy+n[k+2]*dz
    const slide=kind==='panel'?.36:.57
    const push=out*clamp(out*normal,-gap,limit)-slide*normal
    dx=edge*(slide*dx+n[k]*push);dy=edge*(slide*dy+n[k+1]*push);dz=edge*(slide*dz+n[k+2]*push)
    // Tapered moving body contacts. Preserve pre-existing fit where the guide
    // itself is closer than the nominal radius and never expand a fixed seam.
    for(const o of obstacles){
     const X=p.a[k]-o.a.x,Y=p.a[k+1]-o.a.y,Z=p.a[k+2]-o.a.z
     const t=clamp((X*o.x+Y*o.y+Z*o.z)*o.inv,0,1)
     const ax=X-t*o.x,ay=Y-t*o.y,az=Z-t*o.z
     const d2=ax*ax+ay*ay+az*az,radius=o.r+(o.t-o.r)*t
     if(d2>(radius+.12)**2)continue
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
   key='';stats.panels=stats.vertices=stats.peak=0;stats.sleeping=true;return false
  }
  const wind=(s.domain==='Bottoms'?s.wind:s.threadWind)||0
  const pose=JSON.stringify(s.domain==='Tops'?[s.arms,s.pronation,s.cut,s.open,s.bodyShape]:[s.legs,s.legSwing,s.ankles])
  if(moving||wind!==lastWind||pose!==lastPose){until=now+370;quiet=0}
  lastPose=pose
  lastWind=wind

  const begin=performance.now()
  try{
   const next=grids(model,s)
   if(!next.length){key="";stats.panels=stats.vertices=stats.peak=0;stats.sleeping=true;return false}
   const id=[s.domain,s.garment,s.bottom,s.cut,s.bodyShape,s.fit,s.stiff,s.crease,s.threadMaterial,s.sleeve,s.seed,...next.map(p=>p.kind)].join('/')
   if(key!==id){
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
    reference(p,s)
   }
   if(key!==id){
    quiet=0;state=stage(panels);key=id;carry=1;clock=now;points=null;version++
    const {input,tri,rim,seams}=state
    worker.postMessage({version,input,tri,rim,seams,material:s.threadMaterial,stiff:s.stiff},[input.buffer,tri.buffer,rim.buffer])
    stats.panels=panels.length;stats.vertices=state.n
   }
   const frozen=paused||(!wind&&!moving&&now>=until&&quiet>=30)||(!moving&&wind>0&&(s.domain==='Bottoms'?s.windFreeze:s.threadFreeze))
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
    const speed=wind*.083*(1+.16*Math.sin(stats.ticks*.047)),steps=Math.min(2,Math.floor(carry))
    worker.postMessage({version,guide,steps,x:x*speed,y:y*speed},[guide.buffer])
    busy=true;carry-=steps
   }
   if(!points)points=new Float32Array(3*state.n)
   const weight=(.72+.48*s.crease/100)*(s.garment==='Down jacket'&&s.domain==='Tops'?.55:1)
   stats.peak=transfer(points,panels,state,weight,chains(),stats);stats.ms=performance.now()-begin
   return !frozen
  }catch(e){restore();fail(e);return false}
 }
 return {apply,restore,stats}
}
