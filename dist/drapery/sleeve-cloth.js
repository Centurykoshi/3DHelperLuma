import {shadePanels} from './folds.js'
// Position-based cloth on every second sleeve row and column.
// The skinned guide supplies boundary conditions and a bounded fallback for
// extreme poses. Internal distances are frozen at bind, not reset each tick.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
function sleeve(object,state,bind){
 const insulated=state.garment==='Down jacket',heavy=state.garment==='Coat'
 const g=object.geometry,{columns,rows,arm}=object.userData.poseDrive
 const R=(rows+1)/2,C=columns/2,N=R*C,P=g.attributes.position.array
 const array=()=>new Float32Array(N*3)
 const pos=array(),old=array(),goal=array(),last=array(),delta=array(),w=new Float32Array(N)
 const index=(r,c)=>3*(r*C+(c+C)%C)
 function sample(){
  for(let r=0;r<R;r++)for(let c=0;c<C;c++){
   const i=index(r,c),j=3*(2*r*columns+2*c)
   for(let d=0;d<3;d++)goal[i+d]=P[j+d]
  }
 }
 sample();pos.set(goal);old.set(goal);last.set(goal)
 const compression=new Float32Array(N),pressure=array()
 const links=[]
 for(let r=0;r<R;r++)for(let c=0;c<C;c++){
  const i=index(r,c)
  w[i/3]=clamp(Math.min((r-4)/6,(R-1-r)/4),0,1)
  function link(dr,dc,type){
   if(r+dr>=R)return
   const j=index(r+dr,c+dc)
   const len=Math.hypot(pos[i]-pos[j],pos[i+1]-pos[j+1],pos[i+2]-pos[j+2])
   // Neutral pattern spacing avoids baking a bent elbow into the rest lengths.
   const rest=dc===0?clamp(len,.029*dr,(insulated?.041:.033)*dr):len
   links.push(i,j,rest,type)
  }
  link(1,0,0);link(0,1,0);link(1,1,1);link(1,-1,1);link(2,0,2);link(0,2,2)
 }
 function contact(i,start,axis,length,radius){
  const x=pos[i]-start.x,y=pos[i+1]-start.y,z=pos[i+2]-start.z
  const t=clamp(x*axis.x+y*axis.y+z*axis.z,0,length)
  const a=x-t*axis.x,b=y-t*axis.y,c=z-t*axis.z,l=a*a+b*b+c*c
  if(l<radius*radius&&l>1e-12){
   const push=radius/Math.sqrt(l)-1
   pos[i]+=a*push;pos[i+1]+=b*push;pos[i+2]+=c*push
  }
 }
 let awake=false
 function step(f,steps,fade){
  if(!awake){
   const rest=bind[arm]
   if(f.B.distanceToSquared(rest.B)+f.C.distanceToSquared(rest.C)<1e-8&&Math.abs(f.roll-rest.roll)<1e-5)return 0
   awake=true
  }
  sample()
  // Estimate longitudinal strain over four particle intervals. The chord
  // shortens on the inside of a bend. Relax the signed signal over time
  // and push only compressed regions along their local surface normals.
  const normal=g.attributes.normal.array
  for(let r=5;r<R-2;r++)for(let c=0;c<C;c++){
   const i=index(r,c),a=index(r-2,c),b=index(r+2,c)
   const chord=Math.hypot(goal[a]-goal[b],goal[a+1]-goal[b+1],goal[a+2]-goal[b+2])
   const strain=clamp((.118-chord)/.065,0,1)
   const age=1-Math.pow(.68,steps)
   compression[i/3]+=age*(strain-compression[i/3])
   const left=index(r,c-1),right=index(r,c+1)
   const across=(compression[left/3]+compression[right/3]+2*compression[i/3])*.25
   // Reinforce the existing raised lip, leaving a narrow channel next to it.
   const j=3*(2*r*columns+2*c)
   let curve=0
   for(let d=0;d<3;d++)curve+=normal[j+d]*(goal[i+d]-.5*(goal[a+d]+goal[b+d]))
   const amount=(insulated?.005:heavy?.009:.013)*across*Math.tanh(curve*90)*(.6+state.crease*.007)
   for(let d=0;d<3;d++)pressure[i+d]=amount*normal[j+d]
  }
  const stiffness=clamp(state.stiff/100+(heavy?.14:insulated?.18:0),0,1), strength=[.86,.39,.045+.29*stiffness],limit=.042-.014*stiffness+.005*(state.fit-1)
  for(let sub=0;sub<steps;sub++){
   for(let i=0;i<pos.length;i++){
    const dv=(goal[i]-last[i])/steps,t=last[i]+(sub+1)*dv
    const x=pos[i],velocity=clamp((x-old[i])*.84,-.014,.014)
    old[i]=x+dv
    pos[i]=w[(i/3)|0]===0?t:x+dv+velocity-clamp(dv*.33,-.008,.008)+(i%3===1?-.00086:0)
   }
   for(let pass=0;pass<4;pass++){
    for(let e=0;e<links.length;e+=4){
     const i=links[e],j=links[e+1],a=w[i/3],b=w[j/3]
     if(!(a+b))continue
     const x=pos[j]-pos[i],y=pos[j+1]-pos[i+1],z=pos[j+2]-pos[i+2]
     const l=Math.sqrt(x*x+y*y+z*z)||1
     const h=(1-links[e+2]/l)*strength[links[e+3]]/(a+b)
     pos[i]+=x*h*a;pos[i+1]+=y*h*a;pos[i+2]+=z*h*a
     pos[j]-=x*h*b;pos[j+1]-=y*h*b;pos[j+2]-=z*h*b
    }
    for(let i=0;i<pos.length;i+=3){
     const free=w[i/3];if(!free)continue
     if(sub===steps-1){
      contact(i,f.A,f.u,.68,insulated?.143:heavy?.116:.097);contact(i,f.B,f.v,.604,insulated?.132:heavy?.105:.088)
     }
     let dist=0
     for(let d=i;d<i+3;d++){
      const t=last[d]+(goal[d]-last[d])*(sub+1)/steps
      delta[d]=pos[d]-t;dist+=delta[d]**2
     }
     const keep=Math.min(.99-.025*stiffness,limit*free/(Math.sqrt(dist)||1e-9))
     for(let d=i;d<i+3;d++)pos[d]+=pressure[d]*.092-delta[d]*(1-keep)
    }
   }
  }
  last.set(goal)
  let peak=0
  for(let i=0;i<pos.length;i++){const particle=(i/3)|0
   const bend=clamp(f.b/1.45,0,1)
   const response=insulated?.74:Math.min(1,.31+.49*bend+.36*compression[particle]+.14*Math.max(0,f.u.z))
   delta[i]=(pos[i]-goal[i])*fade*response;peak=Math.max(peak,Math.abs(delta[i]))}
  // Filter only the displacement. Preserve the authored fine folds.
  for(let r=1;r<R-1;r++)for(let c=0;c<C;c++)for(let d=0;d<3;d++){
   const i=index(r,c)+d
   if(!w[(i/3)|0])continue
   goal[i]=delta[i]*.6+.1*(delta[index(r-1,c)+d]+delta[index(r+1,c)+d]+delta[index(r,c+1)+d]+delta[index(r,c-1)+d])
  }
  for(let i=0;i<delta.length;i++)if(w[(i/3)|0])delta[i]=goal[i]
  // Periodic interpolation around the seam; no changing indices or re-meshing.
  for(let r=0;r<rows;r++)for(let c=0;c<columns;c++){
   const a=index(r>>1,c>>1),b=index(r>>1,(c+1)>>1),u=index((r+1)>>1,c>>1),v=index((r+1)>>1,(c+1)>>1)
   for(let d=0;d<3;d++)P[3*(r*columns+c)+d]+=.25*(delta[a+d]+delta[b+d]+delta[u+d]+delta[v+d])
  }
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
  return peak
 }
 return {arm,step}
}
export function makeSleeves(model,state,bind){
 const sleeves=model.children.filter(o=>o.userData.poseDrive?.role==='sleeve').map(o=>sleeve(o,state,bind))
 const pull=panelLoad(model,bind,state);let time=0
 return (frames,fade)=>{
  const now=performance.now(),steps=time?clamp(Math.round((now-time)/12),1,3):1
  time=now
  let peak=0
  pull(frames,steps,fade)
  for(const s of sleeves)peak=Math.max(peak,s.step(frames[s.arm],steps,fade))
  return peak
 }
}

// A damped shoulder load pulls diagonally into each panel. Its falloff
// vanishes at the placket, sleeve socket and hem, preserving their welds.
function panelLoad(model,bind,state){
 const loads=[0,0],rates=[0,0]
 const panels=model.children.filter(o=>o.userData.poseDrive?.role==='hem'&&o.userData.role===0&&o.geometry.attributes.position.count===83*45)
 const bell=x=>Math.exp(-x*x)
 return (frames,steps,fade)=>{
  for(let i=0;i<2;i++){
   const a=frames[i].B,b=bind[i].B
   const force=clamp((a.y-b.y)*1.28+(a.z-b.z)*.68,-1,1)
   for(let t=0;t<steps;t++){
    rates[i]=.71*rates[i]+.085*(force-loads[i])
    loads[i]+=rates[i]
   }
  }
  for(const o of panels){
   const g=o.geometry,p=g.attributes.position.array
   const load=loads[+(p[(42*45+22)*3]>0)]*fade
   if(Math.abs(load)<.0001&&Math.abs(loads[0])+Math.abs(loads[1])<.0001)continue
   for(let r=33;r<80;r++)for(let c=1;c<44;c++){
    const k=(r*45+c)*3,x=Math.abs(p[k]),y=p[k+1]
    const m=Math.sin(Math.PI*c/44)**2*clamp((r-32)/6,0,1)*clamp((80-r)/10,0,1)
    const d=y-.12-(x-.30)*1.32
    p[k+1]+=load*m*.042*bell((y-.09)/.42)
    p[k+2]+=Math.sign(p[k+2])*m*(Math.abs(load)*.025*bell(d/.058)+load*.012*bell((d+.14)/.074))
   }
   g.computeVertexNormals()
   shadePanels(g,frames,state.garment==='Coat')
  }
 }
}
