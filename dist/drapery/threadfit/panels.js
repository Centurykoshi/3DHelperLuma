
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
// Each unrolled patch has pinned edges at its seams. Body and sleeve
// coordinates are sampled from the current skinned or fitted surface.
function grids(model,s){
 const list=[]
 function add(g,R,C,kind,rows,cols,from=0){
  list.push({g,R,C,kind,rows,cols,from,wrapped:kind!=='panel'})
 }
 for(const o of model.children){
  if(o.userData.role!==0)continue
  const g=o.geometry,n=g.attributes.position.count,idx=g.index?.count
  if(s.domain==='Tops'){
   // Both the stock display and the procedural pattern use the same
   // sewn layout. Only accept exact, regular triangulations.
   for(const [R,C] of [[77,56],[49,42],[49,44]])
    if(n===R*C&&idx===6*(R-1)*C)add(g,R,C,'sleeve',16,12)
   for(const [R,C] of [[83,45],[50,30]])
    if(n===R*C&&idx===6*(R-1)*(C-1))add(g,R,C,'panel',13,7,.29)
  }else if(s.domain==='Bottoms'){
   if(n===52*112)add(g,52,112,'skirt',17,30)
   if(n===65*52||n===45*52)add(g,n/52,52,'leg',16,12)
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
function stage(panels){
 let n=0,t=0
 for(const p of panels){
  p.start=n;n+=(p.rows+1)*(p.cols+1);t+=2*p.rows*p.cols
 }
 const input=new Float32Array(9*n),tri=new Int32Array(3*t)
 const anchors=[],offsets=new Float32Array(3*n)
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
   input[h+3]=X[j];input[h+4]=Y[r]
   if(!j||!r||j===cols||r===rows||(r%4===0&&j%4===0)){
    input[h+8]=1;anchors.push({p,k,i,r,j})
   }
   if(j<cols&&r<rows){
    const b=i+cols+1
    tri.set([i,i+1,b,b,i+1,b+1],f);f+=6
   }
  }
 }
 return {anchors,n,offsets,input,tri,indices:Int32Array.from(anchors,a=>a.i)}
}
function transfer(points,panels,state,weight){
 const D=state.offsets
 let peak=0
 for(const p of panels){
  const {rows,cols,start,g,C,R,kind,from}=p
  const a=g.attributes.position.array,n=g.attributes.normal.array
  const slope=p.slope??=new Float32Array(R*C)
  const limit=kind==='skirt'?.065:kind==='sleeve'?.041:.026
  for(let r=0;r<=rows;r++)for(let j=0;j<=cols;j++){
   const i=3*(start+r*(cols+1)+j),k=sample(p,r,j)
   const x=points[i]/.48-a[k],y=(points[i+2]-1.4)/.48-a[k+1],z=-points[i+1]/.48-a[k+2]
   const d=Math.sqrt(x*x+y*y+z*z)
   if(!Number.isFinite(d))throw Error('Unstable panel')
   const gain=Math.min(1,limit/(d+.00001))*weight
   D[i]=x*gain;D[i+1]=y*gain;D[i+2]=z*gain
  }
  // Project into the garment's clearance envelope. Never drive the
  // inner surface through the underlying arm or pull seams apart.
  for(let r=1;r<R-1;r++){
   const u=(r/(R-1)-from)/(1-from)*rows
   if(u<=0)continue
   const y=Math.floor(u),v=u-y,step=(cols+1)*3
   let cx=0,cy=0,cz=0
   if(p.wrapped)for(let j=0;j<C;j++){
    const k=3*(r*C+j);cx+=a[k]/C;cy+=a[k+1]/C;cz+=a[k+2]/C
   }
   for(let j=1;j<C-1;j++){
    const h=j/(C-1)*cols,x=Math.floor(h),w=h-x,k=3*(r*C+j)
    const i=(start+y*(cols+1)+x)*3
    const dot=b=>n[k]*D[b]+n[k+1]*D[b+1]+n[k+2]*D[b+2]
    const d=(1-v)*((1-w)*dot(i)+w*dot(i+3))+v*((1-w)*dot(i+step)+w*dot(i+step+3))
    const out=(a[k]-cx)*n[k]+(a[k+1]-cy)*n[k+1]+(a[k+2]-cz)*n[k+2]>=0?1:-1
    const edge=smooth(Math.min(u,rows-u,h,cols-h)/1.6)
    const push=out*edge*clamp(out*d,-.002,limit)
    slope[r*C+j]=push
    a[k]+=n[k]*push;a[k+1]+=n[k+1]*push;a[k+2]+=n[k+2]*push
    peak=Math.max(peak,Math.abs(push))
   }
  }
  // Tilt the existing normals by the gradient of displacement. This
  // preserves the illustrator's shading and avoids a full triangle pass.
  for(let r=Math.max(1,Math.floor(from*(R-1)));r<R-1;r++)for(let j=1;j<C-1;j++){
   const i=r*C+j,k=3*i
   let x=n[k],y=n[k+1],z=n[k+2]
   for(let axis=0;axis<2;axis++){
    const step=axis?C:1,h=k+3*step,l=k-3*step
    const u=a[h]-a[l],v=a[h+1]-a[l+1],w=a[h+2]-a[l+2]
    const f=(slope[i+step]-slope[i-step])/Math.max(.0002,u*u+v*v+w*w)
    x-=u*f;y-=v*f;z-=w*f
   }
   const inv=1/Math.sqrt(x*x+y*y+z*z+1e-12)
   n[k]=x*inv;n[k+1]=y*inv;n[k+2]=z*inv
  }
  g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true
 }
 return peak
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
 function apply(model,s,now,moving,reduced,paused){
  if(!stats.ready||failed||s.threadMode===false||s.domain==='Hands'||reduced||s.showForm&&s.domain==='Tops'&&s.garment==='Shirt'){
   key='';stats.panels=0;return false
  }
  const wind=(s.domain==='Bottoms'?s.wind:s.threadWind)||0
  const pose=JSON.stringify(s.domain==='Tops'?[s.arms,s.pronation,s.cut,s.open,s.bodyShape]:[s.legs,s.legSwing,s.ankles])
  if(moving||wind!==lastWind||pose!==lastPose){until=now+370;quiet=0}
  lastPose=pose
  lastWind=wind

  const begin=performance.now()
  try{
   const next=grids(model,s)
   if(!next.length){stats.panels=0;return false}
   const id=[s.domain,s.garment,s.bottom,s.fit,s.stiff,s.threadMaterial,s.sleeve,s.seed,...next.map(p=>p.kind)].join('/')
   if(key!==id){
    quiet=0;panels=next;state=stage(panels);key=id;carry=1;clock=now;points=null;version++
    const {input,tri,indices}=state
    worker.postMessage({version,input,tri,indices,material:s.threadMaterial,stiff:s.stiff},[input.buffer,tri.buffer,indices.buffer])
    stats.panels=panels.length;stats.vertices=state.n
   }else{
    // Drag previews use a coarser display mesh. Keep the same simulated
    // particles and velocity when switching back to detailed rendering.
    let resize=false
    for(let i=0;i<next.length;i++){
     const p=panels[i],q=next[i]
     if(p.R!==q.R||p.C!==q.C){p.slope=p.a=p.n=null;resize=true}
     Object.assign(p,q)
    }
    if(resize)for(const a of state.anchors)a.k=sample(a.p,a.r,a.j)
   }
   const frozen=paused||(!wind&&!moving&&now>=until&&quiet>=30)||(!moving&&wind>0&&(s.domain==='Bottoms'?s.windFreeze:s.threadFreeze))
   stats.sleeping=!!frozen
   carry=Math.min(2,carry+(frozen?0:Math.max(0,now-clock)*.06));clock=now
   const direction=s.domain==='Bottoms'?s.windFrom:s.threadFrom
   const [x,y]=({Left:[1,0],Right:[-1,0],Front:[0,1],Back:[0,-1]})[direction]||[0,1]
   if(carry>=1&&!frozen&&!busy){
    const pins=new Float32Array(state.anchors.length*3)
    let j=0
    for(const {p,k} of state.anchors){
     const a=p.g.attributes.position.array
     pins[j++]=a[k]*.48;pins[j++]=-a[k+2]*.48;pins[j++]=1.4+a[k+1]*.48
    }
    const speed=wind*.083*(1+.16*Math.sin(stats.ticks*.047)),steps=Math.min(2,Math.floor(carry))
    worker.postMessage({version,pins,steps,x:x*speed,y:y*speed},[pins.buffer])
    busy=true;carry-=steps
   }
   if(!points){stats.peak=0;return !frozen}
   for(const p of panels){
    const {position,normal}=p.g.attributes
    p.a??=new Float32Array(position.array.length);p.n??=new Float32Array(normal.array.length)
    p.a.set(position.array);p.n.set(normal.array);saved.push({g:p.g,a:p.a,n:p.n})
   }
   const weight=(wind||moving?1:.40+.60*smooth((until-now)/370))*(.58+.24*s.crease/100)
   stats.peak=transfer(points,panels,state,weight);stats.ms=performance.now()-begin
   return !frozen
  }catch(e){restore();fail(e);return false}
 }
 return {apply,restore,stats}
}
