// Sleeve material coordinates: t runs from shoulder to wrist, a around the cuff.
// A compression fold has a broad lip and a narrower, offset valley.
const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
const bell=x=>Math.abs(x)>3.5?0:Math.exp(-x*x)
const tuck=(x,w)=>bell(x/w)-.58*bell((x-w*1.12)/(.69*w))
export function foldField(f,arm,s){
 const sign=arm?1:-1,coat=s.garment==='Coat',down=s.garment==='Down jacket'
 const yaw=Math.atan2(f.v.dot(f.x)*sign,f.v.dot(f.z))
 const reach=smooth((f.u.z-.04)/.87),lift=smooth((1+f.u.y-.05)/1.08)
 const bend=smooth((f.b-.13)/1.5),phase=.24*Math.sin(s.seed||0)+sign*.15
 const power=(.48+.79*s.crease/100)*(1.15-.004*s.stiff)*(.85+.15*s.fit)*(coat?.90:down?.35:1)
 const width=(coat?1.24:down?1.5:1)*(1.18-.0036*s.crease)
 const load=Math.min(1,reach*.86+lift*.54)
 function column(a){
  const theta=sign*a,around=theta-yaw,inside=Math.cos(around)
  const lock=bend*smooth((inside+.65)/1.49)
  const flank=Math.sin(around+phase),front=Math.cos(theta)
  const axilla=smooth(.48+.53*front-.36*Math.sin(theta))
  const pressure=load*(.14+.86*axilla)
  const shear=.018*Math.sin(theta*2+phase)
  const crest=.19+.094*Math.sin(theta+.79)+shear-.029*load
  const split=.286-.077*Math.sin(theta-.42)+.018*front
  const upper=.455+.083*flank+.026*bend
  const lower=.611-.073*flank-.031*bend
  const lowerBias=.72+.25*Math.cos(around+.62)
  if(s.garment==='Shirt'&&s.sleeve===0){
  const inner=smooth((inside+.45)/1.45)
  return t=>{
   if(t<=.05||t>=.87)return 0
   // shoulder to underarm: one long diagonal pull
   let h=(.030+.028*load)*tuck(t-.24-.10*Math.sin(theta+.6),.062*width)*(.45+.55*axilla)
   // elbow: two wraps that converge on the inside and fade outside
   h+=(.022+.050*bend)*inner*tuck(t-.50-.055*Math.sin(around+.5),.046*width)
   h+=(.012+.044*bend)*inner*tuck(.625+.045*Math.sin(around)-t,.042*width)
   // cuff: one heavy stack of spare length
   h+=(s.sleeve===0?.040:0)*tuck(t-.775-.045*Math.sin(theta+phase),.040*width)
   return power*Math.max(-.04,Math.min(.085,h))*smooth((t-.05)/.11)*smooth((.87-t)/.07)
  }
  }
  return t=>{
   if(t<=.056||t>=.865)return 0
   let h=0
   if(t<.49){
    const underarm=smooth(.4-.62*Math.sin(theta))
    h+=pressure*(.058*tuck(t-crest,.034*width)+.032*tuck(t-split,.03*width))
    h+=(.009+.035*lift)*underarm*tuck(t-.235-.087*Math.sin(theta+.43)-shear,.039*width)
    h+=load*.023*axilla*tuck(.388+.074*Math.sin(theta-.61)-t,.028*width)
   }
   if(t>.22){
    h+=bend*(.35+.65*lowerBias)*tuck(t-.503-.091*Math.sin(theta+phase),.031*width)*.034
    h+=lock*(.064*tuck(t-upper,.036*width)+.052*tuck(lower-t,.034*width))
    h+=bend*(.012+.018*lowerBias)*tuck(t-.672-.076*Math.sin(around+.64),.058*width)
    h+=.026*pressure*tuck(t-.552+.082*Math.sin(theta+.2),.042*width)
   }
   // Excess length settles against the fixed cuff. As the forearm
   // extends, tension opens the diagonal tucks from the elbow down.
   if(!coat&&!down&&s.sleeve===0){
    const rest=(1-.77*load)*(1-.47*bend)*(.75+.25*front)
    const bias=Math.sin(theta+.28+phase+.55*sign)
    const roll=.013*Math.cos(2*theta+phase)+sign*.018
    h+=rest*(.021*(1+.52*sign)*tuck(t-.574-.069*bias-roll,.053*width)
       +.035*(1-.28*sign)*tuck(.698-.079*bias+roll-t,.043*width)
       +.032*(1+.26*sign)*tuck(t-.784+.042*bias+.009*sign,.044*width)
       +.012*tuck(t-.243+.078*bias,.048*width)*axilla)
   }
   return power*Math.max(-.037,Math.min(.079,h))*smooth((t-.056)/.114)*smooth((.865-t)/.075)
  }
 }
 return {column,load,bend,yaw}
}

// Reattach tapered line-art marks to the deformed surface after physics.
// Track material coordinates and sample across the periodic seam.
export function refitInk(model,frames,s){
 if(s.shade!==2||!s.line)return
 const shells=[]
 for(const o of model.children){
  const tag=o.userData.poseDrive
  if(tag?.role==='sleeve')shells[tag.arm]=[o.geometry,tag,foldField(frames[tag.arm],tag.arm,s)]
 }
 for(const o of model.children){
  const tag=o.userData.poseDrive
  if(tag?.role!=='trace'||!tag.path||!shells[tag.arm])continue
  const [g,{columns:C,rows:R,end},field]=shells[tag.arm]
  const [center,skew,phase,lo,hi,weight,kind]=tag.path
  const intensity=kind===1?field.bend:field.load
  const p=g.attributes.position.array,n=g.attributes.normal.array,out=o.geometry.attributes.position
  for(let r=0;r<=26;r++){
   const u=r/26,theta=lo+u*(hi-lo),a=(theta+(kind===1?field.yaw:0))*(tag.arm?1:-1)
   const x=((a/(2*Math.PI))%1+1)%1*C,c=Math.floor(x),v=x-c
   const offset=kind===1?(center<.5?.026:-.031)*field.bend:0
   const line=center+offset+skew*Math.sin(theta+phase)
   for(let j=0;j<3;j++){
    const t=line+(j-1)*.5*weight*intensity*Math.sin(Math.PI*u)*(.75+s.line*.018)
    const y=clamp(t/end)*(R-1),row=Math.min(R-2,Math.floor(y)),w=y-row
    const i=3*(row*C+c),k=3*(row*C+(c+1)%C),stride=3*C
    for(let d=0;d<3;d++){
     const at=q=>p[q+d]+.0024*n[q+d]
     out.array[(r*3+j)*3+d]=(1-w)*((1-v)*at(i)+v*at(k))+w*((1-v)*at(i+stride)+v*at(k+stride))
    }
   }
  }
  out.needsUpdate=true;o.geometry.computeVertexNormals();o.geometry.computeBoundingSphere()
 }
}

// Match the broad hanging chest plane on both sides of a moving shirt.
// Blend across the placket even when only one arm moves.
export function shadePanels(g,frames,coat){
 const p=g.attributes.position.array,n=g.attributes.normal.array
 const lift=frames.map(f=>smooth((Math.asin(Math.max(-1,Math.min(1,f.u.z)))*180/Math.PI-4)/68))
 for(let k=0;k<p.length;k+=3){
  const x=p[k],z=p[k+2],t=(.89-p[k+1])/(coat?2.23:1.58)
  if(z<=.10||t<.075)continue
  const side=Math.min(1,Math.abs(x)/.47),end=.510-.282*side**1.6+.022*(1-side**1.3)
  const gain=(lift[0]+(lift[1]-lift[0])*smooth(.5+x/.72))*smooth((z-.10)/.12)*smooth((t-.075)/.10)*(1-.33*smooth((t-end+.117)/.115))*(1-smooth((t-end-.023)/.162))
  n[k+1]+=gain*Math.max(0,.74-n[k+1])
  const scale=1/(Math.sqrt(n[k]**2+n[k+1]**2+n[k+2]**2)||1)
  n[k]*=scale;n[k+1]*=scale;n[k+2]*=scale
 }
 g.attributes.normal.needsUpdate=true
}
