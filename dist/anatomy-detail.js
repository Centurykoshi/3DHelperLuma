// Optional sculpt of the existing stock vertices. No new body, weights, or atlas.
// Coordinates are in the native rest surface; the unchanged Luma rig carries them.
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
const S=(v,a,b)=>smooth((v-a)/(b-a))
const G=(v,w)=>Math.exp(-((v/w)**2))

export function anatomyPose(subject,angles){
 if(subject!=='Male'&&subject!=='Female')return null
 const male=subject==='Male'
 function side(prefix){
  const get=(joint)=>Number.isFinite(angles[prefix+joint])?angles[prefix+joint]:0
  const lift=get('lift'),reach=Math.abs(get('reach')),knee=get('knee'),ankle=get('ankle')
  const raisedFade=1-S(lift,99,male?124:122)*S(reach,male?16:17,male?32:31)
  const reachDrive=S(reach,18,73)
  const chest=male?S(lift,-8,0)**2*(1-S(reach,53,70))*raisedFade:
   (1-S(lift,34,59)*S(reach,52,69))*raisedFade
  const flex=S(knee,10,113),plantar=Math.tanh(ankle/50)
  return {male,sign:prefix==='L '?1:-1,chest,
   rise:S(Math.hypot(lift,.78*reach),12,135),reachDrive,reachEase:1-.35*S(reach,20,85),
   fold:S(lift,57,115)*(1-.35*S(reach,35,92)),
   clarity:S(lift,66,113)*(1-.5*S(reach,25,78)),
   calf:1-S(knee,82,100),footFold:S(ankle,26,41),flex,plantar}
 }
 return {positive:side('L '),negative:side('R ')}
}

export function sculptSurface(v,x,y,z,w,profile){
 if(y>=.060&&y<=.264){
  const ax=Math.abs(x)
  if(ax<.021||!profile.calf)return
  const {male,sign,flex,plantar}=profile,u=S(y,.06,.248)
  const cx=male?.101-.014*u:.075-.0041*u,cz=male?-.037+.018*u:-.027+.012*u
  const dx=ax-cx,dz=z-cz,dist=Math.hypot(dx,dz)
  if(dist<.0035)return
  const nx=dx/dist,nz=dz/dist,ends=S(y,.060,.086)*(1-S(y,.226,.264))*S(-nz,-.31,.48)
  if(!ends)return
  // The medial head is fuller/lower; both blend with the soleus and the
  // compact Achilles beneath one continuous skin surface.
  const med=Math.exp(-4.25*(1+.62*nx+.784*nz)),lat=Math.exp(-4.75*(1-.62*nx+.784*nz))
  const soleus=Math.exp(-2.1*(1+.26*nx+.966*nz)),tendon=Math.exp(-8*(1+nz))
  const belly=(1-.31*flex+.11*plantar)*((male?.0100:.0083)*med*G(y-.169-.008*flex,.051)+(male?.0087:.0071)*lat*G(y-(male?.198:.194)-.006*flex,.043))
  const deep=(male?.0032:.0027)*soleus*G(y-.133,.047)*(1-S(y,.159,.205))*S(y,.071,.111)*(.97+.12*flex)
  const ach=(male?.0028:.00235)*tendon*G(y-.101,.036)*(1-S(y,.117,.160))*(1+.14*plantar)
  const guard=profile.calf*(1-profile.footFold*(1-S(y,.100,.141)))
  const d=ends*guard*(belly+deep+ach)
  v.x+=sign*nx*d;v.z+=nz*d
  return
 }
 if(y<.644||y>.846||z<-.035||!profile.chest)return
 const ax=Math.abs(x),{male,sign,chest}=profile
 if(male){
  if(ax<.024||ax>.181||z<-.026)return
  const {reachDrive,fold}=profile
  const progress=S(ax,.047,.119),taper=S(ax,.026,.064)*(1-S(ax,.128,.179))
  const low=.693+.047*progress-.021*S(ax,.120,.169)
  const a=G(y-(low+.028),.040)*taper*S(z,-.015,.055)
  const lower=G(y-(low+.009),.024)*S(ax,.050,.086)*(1-S(ax,.116,.153))*S(z,-.010,.051)
  const inner=G(ax-.110,.022)*G(y-.733,.035)*S(z,-.009,.020)
  const front=G(ax-.129,.034)*G(y-.747,.049)*S(z,-.013,.025)*S(w,.16,.72)
  const keep=1-.51*G(ax-.111,.021)*G(y-.718,.016)*G(z-.002,.018)
  const stress=S(w,.075,.32)*(1-.44*S(w,.64,.92))*(1-.54*S(z,.035,.075))
  const gain=chest*keep*(1-.24*reachDrive)*(1-.82*reachDrive*stress)
  v.z+=gain*(.0082*a+.0120*lower+.0060*front+.0058*fold*inner)
  v.y+=gain*(.0040*a+.0070*lower+.0044*fold*inner)
  v.x+=sign*gain*(.0058*lower*(1-.65*w)-.0021*(1-.9*reachDrive)*front+.0017*fold*inner)
  return
 }
 if(y<.650||y>.830||ax<.027||ax>.165)return
 const {rise,reachEase,clarity}=profile
 const center=.718+.043*S(ax,.041,.113)-.035*S(ax,.112,.160)
 const sheet=G(y-center,.049)*S(ax,.028,.067)*(1-S(ax,.123,.168))*S(z,-.014,.044)
 const lateral=G(ax-.080,.032)*G(y-.723,.047)*S(z,.007,.066)
 const shoulder=G(ax-.108,.039)*G(y-.762,.040)*S(z,-.012,.031)
 const keep=1-.58*G(y-.741,.019)*G(ax-.092,.014)*G(z-.005,.016)
 const gain=chest*keep*reachEase
 v.z+=gain*((.007+.0095*G(ax-.088,.038))*sheet+.0045*shoulder+.0024*lateral)*(1+.15*rise)
 v.y+=gain*(.0098*lateral+.0032*sheet)*(1-.22*rise)
 v.x+=sign*gain*(.0106*lateral*(1-.55*w)+.0022*sheet-.0020*shoulder*w)
 if(clarity){
  const insertion=S(ax,.067,.096)*(1-S(ax,.121,.159))*G(y-(.745+.13*(ax-.100)),.029)*S(z,-.018,.020)
  v.z+=chest*clarity*(.0086*insertion*(.88+.12*S(w,.18,.65)))
  v.y+=chest*clarity*.0031*insertion
  v.x-=sign*chest*clarity*.0038*insertion*S(w,.14,.8)
 }
}

