// Flat sewing measurements in metres. The garment cut is independent of
// pose, display quality and camera. Width is the full open chart width.
// body length, quarter chest, sleeve length, upper circumference, cuff
const tops={
 Shirt:[.62,.307,.566,.49,.356],Coat:[.96,.355,.58,.592,.468],
 'Down jacket':[.66,.405,.59,.682,.50],'T-shirt':[.61,.329,.244,.509,.462],
 Sweater:[.64,.343,.56,.545,.355],Hoodie:[.67,.36,.573,.58,.36],
 Cardigan:[.69,.344,.57,.54,.355]
}
function draft(p,s,u,v,half){
 const [length,chest,arm,upper,cuff]=tops[s.garment]||tops.Shirt
 const fit=1+.076*(s.fit-1)
 let width,height,curve=0
 if(p.kind==='panel'){
  const flare=s.garment==='Coat'?.16:.057
  width=chest*fit*(1+flare*v*v-.064*Math.sin(Math.PI*v))
  height=length
  curve=.028*(1-v)**3*(2*u-1)**2
 }else if(p.kind==='sleeve'){
  const short=s.garment==='Shirt'&&s.sleeve
  height=short?.249:arm
  width=(upper+(short?-.026:cuff-upper)*v+.028*Math.sin(Math.PI*v))*fit
  curve=.041*(1-v)**3*(2*u-1)**2
 }else if(p.kind==='leg'){
  const short=s.bottom==='Shorts'
  height=short?.449:.90
  width=.666-(short?.077:.189)*v+.034*Math.sin(Math.PI*v)
  curve=.036*(1-v)**4*(2*u-1)**2
 }else{
  const pleated=s.bottom==='Pleated skirt'
  // A flared skirt is a pair of annular sectors. Extra sweep supplies
  // material for the folded returns, without stretching radial seams.
  const arc=pleated?2.08:1.68
  const radius=.422/arc+(pleated?.551:.923)*v,angle=(u-.5)*arc
  return [radius*Math.sin(angle),radius*Math.cos(angle)]
 }
 return [(u-.5)*width*(half?.5:1),height*v+curve]
}
export function cutPatterns(panels,s,sample){
 let n=0,total=0
 for(const p of panels){
  p.start=n;n+=(p.rows+1)*(p.cols+1)
  total+=(p.rows+1)*(p.cols+(p.wrapped?2:1))
 }
 const input=new Float32Array(9*total),rim=new Int32Array(4*total)
 const tri=[],seams=[],map=new Int32Array(total),pieces=[]
 let cursor=0
 for(const p of panels){
  const {rows,cols,start,kind}=p,a=p.g.attributes.position.array
  const count=p.wrapped?2:1,w=cols/count
  for(let part=0;part<count;part++){
   const first=cursor
   pieces.push({p,first,w})
   for(let r=0;r<=rows;r++)for(let j=0;j<=w;j++){
    const col=part*w+j,k=sample(p,r,col),i=cursor++,h=i*9
    map[i]=start+r*(cols+1)+col
    const [x,y]=draft(p,s,j/w,r/rows,p.wrapped)
    input[h]=a[k]*.48;input[h+1]=-a[k+2]*.48;input[h+2]=1.4+a[k+1]*.48
    input[h+3]=x;input[h+4]=y
    // Preserve shoulder and waist attachment, cuff binding, placket and trim.
    input[h+8]=Number(!r||r===rows&&kind!=='skirt'||kind==='panel'&&!(p.index%2)&&j===0)
    rim.set([3*(j?i-1:i),3*(j<w?i+1:i),3*(r?i-w-1:i),3*(r<rows?i+w+1:i)],4*i)
    if(j<w&&r<rows)tri.push(i,i+1,i+w+1,i+w+1,i+1,i+w+2)
   }
  }
 }
 function sew(a,b,ja,jb,from=0,to=a.p.rows){
  for(let r=from;r<=to;r++)seams.push(3*(a.first+r*(a.w+1)+ja),3*(b.first+r*(b.w+1)+jb))
 }
 for(let i=0;i<pieces.length;i++){
  const a=pieces[i]
  if(a.p.wrapped){
   const b=pieces[++i]
   sew(a,b,a.w,0);sew(a,b,0,b.w)
  }
 }
 const body=pieces.filter(q=>q.p.kind==='panel')
 if(body.length===4){
  // Leave the armholes open. Join side seams below the underarm and centre back.
  sew(body[0],body[1],body[0].w,0,4)
  sew(body[2],body[3],body[2].w,0,4)
  sew(body[1],body[3],body[1].w,body[3].w)
 }
 if(panels[0].kind==='leg'&&pieces.length===4){
  const rise=s.bottom==='Shorts'?8:4
  sew(pieces[0],pieces[2],0,0,0,rise)
  sew(pieces[1],pieces[3],pieces[1].w,pieces[3].w,0,rise)
 }
 return {seams,rim,n,offsets:new Float32Array(n*3),input,tri:Int32Array.from(tri),map,parts:pieces.length}
}
