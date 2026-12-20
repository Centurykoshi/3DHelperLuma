// Run from dist with Node 24. Exercise the actual CPU pose functions.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const load=path=>import(new URL('../dist/'+path,import.meta.url))
const T=await load('three.js'),{loadAtlas}=await load('female-atlas.js'),{buildEcorche}=await load('ecorche-preview.js')
const {bindFemale}=await load('female-bind.js'),{breastLayer}=await load('tissue.js')
global.fetch=async url=>new Response(fs.readFileSync(url.split('?')[0]))
const source=fs.readFileSync('app.js','utf8'),block=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)))
const factory=new Function('T','base','subset','cache','full','lite','rad','subject','human','part','ready','model','floor','updateCloth','studyPoseWaiters','updateLiveCheRaAfterPose','fetch',`
let dirty,angles={}
${block('const clamp=','\n')}
${block('const V=T.Vector3','const names=()=>hand')}
${block('function bodyOffset','let full,lite')}
${block('function shiftTrunk','function trunkControls')}
${block('function thighWeight','function positions()')}
${block('const poses={Rest','const storeKey')}
return {poses,init:()=>Promise.all([liftData(subject),loadLegs(subject)]),run(a,r){angles=a;pose(r)}}
`)
for(const subject of ['Female','Male']){
 const key=subject.toLowerCase(),info=[],parts=await loadAtlas(info,key),v=buildEcorche(T,parts,x=>x,info)
 const read=async ext=>(await fetch(key+ext)).arrayBuffer()
 const body=await read('.body'),fast=await read('.fast')
 const base=new Float32Array(body,4,new Uint32Array(body)[0]*5),subset=new Uint32Array(fast,4,new Uint32Array(fast)[0])
 const deform=bindFemale(await read('-bind.bin'),base,v.items)
 const mk=(n,index)=>{let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));g.setIndex(new T.BufferAttribute(index,1));return g}
 const full=mk(base.length/5,new Uint32Array(body,4+base.length*4)),lite=mk(subset.length,new Uint32Array(fast,4+subset.length*4))
 const model=new T.Mesh(full),tissue=key==='female'?breastLayer(T,base):null
 const rig=factory(T,base,subset,{[subject]:body},full,lite,Math.PI/180,subject,()=>true,()=>false,subject,model,new T.Object3D(),()=>{},[],()=>{},fetch)
 await rig.init()

 for(const lift of [90,117,137,160]){
  rig.run({'R lift':lift,'L lift':lift},false)
  const xyz=full.attributes.position.array
  assert(xyz.every(Number.isFinite))
  for(const side of [-1,1]){
   const male=subject==='Male',angle=lift*Math.PI/180+Math.atan2(male?.062:.05,.151)
   const c=Math.cos(angle),s=Math.sin(angle)
   const sections=[.06,.08,.11,.125,.15,.165].map(at=>({at,lo:Infinity,hi:-Infinity}))
   for(let i=0;i<xyz.length/3;i++){
    if(base[5*i]*side<=0||base[5*i+3]<.5)continue
    const x=side*xyz[i*3]-(male?.115:.103),y=xyz[i*3+1]-.786-.027*Math.min(lift/110,1)
    const along=x*s-y*c,across=x*c+y*s
    for(const row of sections)if(Math.abs(row.at-along)<.0026){
     row.lo=Math.min(row.lo,across);row.hi=Math.max(row.hi,across)
    }
   }
   for(const {hi,lo} of sections)assert(hi-lo>.035&&hi-lo<.075)
   const [a,b,d,e,f,g]=sections
   const dip=b.lo-(.6*a.lo+.4*d.lo)
   console.log(subject,lift,side,'inner deviation',dip.toFixed(5))
   assert(dip<.0016)
   if(!male){
    assert(e.hi>.018)
    assert(g.hi-g.lo<.051)
   }
  }
 }
}
