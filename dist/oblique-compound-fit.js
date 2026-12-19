// Bounded material-coordinate correction for the source right external oblique.
// Uses the existing posed sheet's nearby material coordinates, not authored
// replacement vertices or a lookup from a pose name.
const patches=[
 {center:[-.076,.575,.018],width:[.021,.024,.020],inward:[.0009,0,-.00018]},
 {center:[-.042,.580,.063],width:[.026,.025,.023],inward:[0,0,-.0009]},
];
const smooth=v=>{const x=Math.max(0,Math.min(1,v));return x*x*(3-2*x)};
export function crossedFlexWeight(a){
 if(a.matched)return 0;
 const keys=['Lean','Twist','Bow','R hip','L hip','Pelvic pitch','Pelvic tilt'];
 if(keys.some(k=>!Number.isFinite(a[k]??0)))return 0;
 const load=Math.max(0,a['R hip']??0,a['L hip']??0)+.45*(Math.abs(a['Pelvic pitch']??0)+Math.abs(a['Pelvic tilt']??0));
 return smooth((-(a.Lean??0)-7)/8)*smooth((-(a.Twist??0)-14)/10)*smooth(((a.Bow??0)-8)/10)*(1-smooth((load-32)/20));
}
// Basis is a material-space covariance, not a scene-coordinate transform.
function solve(M,S){
 const J=M.map((row,r)=>[...row,...S[r]]);
 for(let i=0;i<3;i++){
  let p=i;for(let j=i+1;j<3;j++)if(Math.abs(J[j][i])>Math.abs(J[p][i]))p=j;
  if(Math.abs(J[p][i])<1e-12)return null;
  [J[p],J[i]]=[J[i],J[p]];
  const scale=J[i][i];for(let j=i;j<6;j++)J[i][j]/=scale;
  for(let k=0;k<3;k++)if(k!==i){const v=J[k][i];for(let j=i;j<6;j++)J[k][j]-=v*J[i][j]}
 }
 return J.map(row=>row.slice(3));
}
function dampStretch(A){
 const G=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>A[i][0]*A[j][0]+A[i][1]*A[j][1]+A[i][2]*A[j][2]));
 const U=[[1,0,0],[0,1,0],[0,0,1]];
 // Fixed small eigensolve for the 3-D material covariance. Clamp stretching
 // and compression in principal directions without rotating donor ridges.
 for(let n=0;n<14;n++){
  let i=0,j=1;
  for(const [x,y] of [[0,2],[1,2]])if(Math.abs(G[x][y])>Math.abs(G[i][j])){i=x;j=y}
  const q=G[i][j];if(Math.abs(q)<1e-11)break;
  const ii=G[i][i],jj=G[j][j],theta=.5*Math.atan2(2*q,jj-ii),c=Math.cos(theta),s=Math.sin(theta);
  for(let k=0;k<3;k++){
   if(k!==i&&k!==j){
    const x=G[k][i],y=G[k][j];
    G[k][i]=G[i][k]=c*x-s*y;G[k][j]=G[j][k]=s*x+c*y;
   }
   const x=U[k][i],y=U[k][j];U[k][i]=c*x-s*y;U[k][j]=s*x+c*y;
  }
  G[i][i]=c*c*ii-2*c*s*q+s*s*jj;G[j][j]=s*s*ii+2*c*s*q+c*c*jj;G[i][j]=G[j][i]=0;
 }
 const alg=A.map(row=>row.slice());
 for(let k=0;k<3;k++){
  const sigma=Math.sqrt(Math.max(0,G[k][k]));
  if(!Number.isFinite(sigma)||sigma<.10)return null;
  const adjustment=Math.min(1.33,Math.max(.67,sigma))/sigma-1;
  for(let j=0;j<3;j++){
   const shadow=U[0][k]*A[0][j]+U[1][k]*A[1][j]+U[2][k]*A[2][j];
   for(let i=0;i<3;i++)alg[i][j]+=adjustment*U[i][k]*shadow;
  }
 }
 return alg;
}
function localFrame(rest,posed,patch){
 const c=patch.center,r=patch.width,s=[0,0,0],u=[0,0,0];
 const M=[[0,0,0],[0,0,0],[0,0,0]],S=[[0,0,0],[0,0,0],[0,0,0]];
 let total=0;
 for(let i=0,k=0;i<rest.length;i+=4,k+=3){
  const p=[rest[i]-c[0],rest[i+1]-c[1],rest[i+2]-c[2]];
  const x=p[0]/(.78*r[0]),y=p[1]/(.78*r[1]),z=p[2]/(.78*r[2]);
  const a=Math.exp(-(x*x+y*y+z*z));if(a<=.03)continue;
  total+=a;
  for(let j=0;j<3;j++){
   s[j]+=p[j]*a;u[j]+=posed[k+j]*a;
   for(let z=0;z<3;z++){M[j][z]+=a*p[j]*p[z];S[j][z]+=a*p[j]*posed[k+z]}
  }
 }
 if(total<10)return null;
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){M[i][j]-=s[i]*s[j]/total;S[i][j]-=s[i]*u[j]/total}
 const base=solve(M,S);if(!base)return null;
 const A=dampStretch(base);if(!A)return null;
 // The shift is derived from the fit centroid before singular-value cap.
 const anchor=u.map((v,j)=>(v-s[0]*base[0][j]-s[1]*base[1][j]-s[2]*base[2][j])/total+patch.inward[j]);
 return {anchor,A};
}
export function compoundMaterialFit(rest,positions,angles){
 const gain=crossedFlexWeight(angles);
 if(!gain||rest.length/4!==positions.length/3)return positions;
 const frames=patches.map(p=>localFrame(rest,positions,p));
 if(frames.some(p=>!p))return positions;
 const out=new Float32Array(positions.length);
 for(let i=0,k=0;i<rest.length;i+=4,k+=3){
  const qx=positions[k],qy=positions[k+1],qz=positions[k+2];
  let x=qx,y=qy,z=qz;
  for(let j=0;j<patches.length;j++){
   const {center:c,width:r}=patches[j],{anchor,A}=frames[j];
   const a=rest[i]-c[0],b=rest[i+1]-c[1],d=rest[i+2]-c[2];
   const radius=Math.hypot(a/(r[0]*.9),b/(r[1]*.9),d/(r[2]*.9));
   const w=gain*(1-smooth((radius-.82)/1.03));if(!w)continue;
   x+=w*(anchor[0]+a*A[0][0]+b*A[1][0]+d*A[2][0]-qx);
   y+=w*(anchor[1]+a*A[0][1]+b*A[1][1]+d*A[2][1]-qy);
   z+=w*(anchor[2]+a*A[0][2]+b*A[1][2]+d*A[2][2]-qz);
  }
  if(!Number.isFinite(x+y+z))return positions;
  out[k]=x;out[k+1]=y;out[k+2]=z;
 }
 return out;
}
