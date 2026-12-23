// Details follow the same curved panels as the shell, including in Reach.
export function downTrims({T,V,mesh,stroke,tube},body){
 const {PI,sin,cos}=Math
 const path=(n,fn)=>Array.from({length:n+1},(_,j)=>fn(j/n))
 const lift=(t,a,h)=>body(t,a).add(V(h*sin(a),0,h*cos(a)))
 // Padded stand with a rolled top edge and an inner facing.
 function collar(t,a){
  const r=.164+.039*sin(PI*t)+.048*t
  return V(r*sin(a),1.036-.199*t-.054*Math.max(0,cos(a))**3,r*.92*cos(a))
 }
 tube(18,72,collar,0,false)
 tube(6,72,(t,a)=>collar(0,a).lerp(V(.127*sin(a),1.012,.128*cos(a)),t).add(V(0,.012*sin(t*PI),0)),3,false)
 tube(4,72,(t,a)=>V(.127*sin(a),1.012-.15*t,.128*cos(a)),5,false)
 stroke(path(72,u=>collar(.93,u*2*PI)),.002,2)
 // Elastic waistband and zip tape.
 tube(8,96,(v,a)=>lift(.954+.046*v,a,.005+.004*sin(v*PI)),5,false)
 for(let sign of [-1,1]){
  stroke(path(96,u=>lift(.045+.948*u,sign*.034,.009)),.0055,5)
  stroke(path(24,u=>collar(u,sign*.081).add(V(0,0,.008))),.0046,5)
  const pocket=(v,h)=>lift(.638+.234*v,sign*(.81-.274*v+h),.011)
  stroke(path(32,v=>pocket(v,0)),.013,5)
  stroke(path(32,v=>pocket(v,.035)),.005,3)
  mesh(new T.SphereGeometry(.012,12,8).translate(...pocket(.035,0).toArray()),8,false)
 }
 const top=collar(.12,0).add(V(0,0,.014))
 mesh(new T.BoxGeometry(.033,.042,.022).translate(...top.toArray()),8,false)
 stroke([top,top.clone().add(V(.008,-.043,.022)),top.clone().add(V(.015,-.092,.032))],.009,4)
}
