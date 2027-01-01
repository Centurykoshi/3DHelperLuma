// Offline only. Run from cloth-lab-source with Playwright and a WebGPU browser.
// Bake the actual default standing frame before the wind starts. No live
// vertex ID, collider or solver data is ever replaced by this display mesh.
import {createServer} from 'vite'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {MeshoptSimplifier as simplify} from 'meshoptimizer'
const {chromium}=createRequire(import.meta.url)('playwright')
await simplify.ready
const out='src/previews'
mkdirSync(out,{recursive:true})
const server=await createServer({configFile:'skirt.vite.config.ts',server:{host:'127.0.0.1',hmr:false,watch:null},plugins:[{
 name:'preview-capture',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/skirt-main.ts'))return code+`
   import {selectClothingTab} from './state'
   import {BOTTOM_KINDS, TOPS} from './garment/garments'
   import {VISIBLE_DRESS_KINDS} from './garment/garmentVisibility'
   window.bake={kinds:[...BOTTOM_KINDS,...TOPS,...VISIBLE_DRESS_KINDS],app:()=>app,
     select(kind){store.update(s=>{
       selectClothingTab(s,BOTTOM_KINDS.includes(kind)?'lower':TOPS.includes(kind)?'upper':'full')
       s.garment[s.subject].kind=kind
       s.garment.wind.speed=0
       s.garment.fullBodyWind.speed=0
     })}}
  `
 }
}]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME, args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader','--disable-vulkan-surface']})
try{
 const page=await browser.newPage({viewport:{width:360,height:460}})
 page.on('pageerror',error=>console.warn(error.message))
 await page.goto(server.resolvedUrls.local[0])
 await page.waitForFunction(()=>window.bake?.app())
 const kinds=process.argv.slice(2)
 await page.evaluate(()=>{window.bake.app().render=()=>{}})
 for(const kind of kinds.length?kinds:await page.evaluate(()=>window.bake.kinds)){
  await page.evaluate(k=>window.bake.select(k),kind)
  await page.waitForFunction(k=>{
   const a=window.bake.app(),d=a.diagnostics()
   return d.kind===k&&(d.failure||d.ready&&!a.garment.dressing&&!a.garment.pending)
  },kind,{timeout:240000})
  const parts=await page.evaluate(()=>{
   const a=window.bake.app(),model=a.garment.model,root=model.root
   if(!model.dressed)throw Error(JSON.stringify(a.diagnostics().failure))
   root.updateMatrixWorld(true)
   const result=[[],[]]
   root.traverseVisible(m=>{
    if(!m.isMesh||m.isInstancedMesh||!m.geometry.index||m===model.floor||(m.name!=='dress-form'&&m.parent!==root))return
    const p=[],v=root.position.clone()
    for(let j=0;j<m.geometry.attributes.position.count;j++){
     m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld)
     p.push(v.x,v.y,v.z)
    }
    result[m.name==='dress-form'?0:1].push([p,Array.from(m.geometry.index.array)])
   })
   return result
  })
  const output=[]
  for(const [part,meshes] of parts.entries()){
   const points=[],indices=[]
   for(const [coords,faces] of meshes){
    const base=points.length/3
    for(const f of faces)indices.push(f+base)
    for(const v of coords)points.push(v)
   }
   const p=Float32Array.from(points)
   const [ix]=simplify.simplify(Uint32Array.from(indices),p,3,Math.min(indices.length,(part?3000:3000)*3),.035,['Permissive'])
   const [map,n]=simplify.compactMesh(ix)
   if(n<=0||n>65535||ix.length>65535)throw Error('Invalid preview size '+n+' / '+ix.length)
   const pos=new Int16Array(3*n)
   map.forEach((v,i)=>{if(v<n)for(let j=0;j<3;j++){
    const value=Math.round(32000*p[3*i+j])
    if(Math.abs(value)>32767||!Number.isFinite(value))throw Error('Invalid preview position '+value+' '+kind)
    pos[3*v+j]=value
   }})
   output.push(new Uint16Array([n,ix.length]),pos,Uint16Array.from(ix))
  }
  const file=gzipSync(Buffer.concat(output.map(a=>Buffer.from(a.buffer))),{level:9})
  writeFileSync(out+'/'+kind+'.mesh',file)
  console.log(kind,file.length)
 }
}finally{await browser.close();await server.close()}
