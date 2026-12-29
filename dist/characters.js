// Browser-local character library. Blob references avoid eagerly decoding saved characters.
const db=new Promise((resolve,reject)=>{
 const req=indexedDB.open('luma-characters',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('models',{keyPath:'id'})
 req.onsuccess=()=>resolve(req.result)
 req.onerror=req.onblocked=()=>reject(Error('Storage unavailable'))
})
async function storage(op,value){
 const tx=(await db).transaction('models',op==='getAll'?'readonly':'readwrite')
 const req=tx.objectStore('models')[op](value)
 return new Promise((ok,no)=>{tx.oncomplete=()=>ok(req.result);tx.onabort=tx.onerror=()=>no(tx.error)})
}
export function characters({ui,btn,el,current,choose,blocked,update}){
 const records=new Map()
 let notice='',busy=false
 storage('getAll').then(items=>{for(const item of items)if(!['rig-Robot','rig-CesiumMan'].includes(item.id))records.set(item.id,item);if(items.length)ui()}).catch(()=>{notice='Storage unavailable. Imports last for this session.'})
 async function save(item){
  records.set(item.id,item)
  try{await storage('put',item)}catch{notice='Could not save to this browser. This change lasts for this session.'}
 }
 async function prepare(item){
  const {openModel}=await import('./model-viewer.js?v=55')
  return openModel(await item.file.arrayBuffer())
 }
 async function add(file){
  if(busy||blocked())return
  busy=true;notice='Reading model…';ui()
  const id=current()
  try{
   if(!file||file.size>80*1024*1024)throw Error('Choose a file under 80 MB.')
   const item={id:'rig-'+crypto.randomUUID(),file,name:file.name.replace(/\.(glb|gltf)$/i,'').slice(0,48)||'Character'}
   const test=await prepare(item)
   test.dispose()
   notice=''
   await save(item)
   if(current()===id&&!blocked())choose(item.id)
  }catch(e){notice=/^(Choose|Use a GLB|Invalid model)/.test(e.message)?e.message:'Unable to read model. Use an uncompressed, self-contained GLB or glTF.'}
  finally{busy=false;ui()}
 }
 function panel(box,beforeImport){
  const row=()=>el(box,'div','','row')
  const line=row()
  btn(line,'Asaro Head',()=>choose('Asaro Head'),current()==='Asaro Head')
  beforeImport?.(row)
  const input=el(box,'input');input.type='file';input.accept='.glb,.gltf';input.hidden=true;input.style.display='none'
  input.onchange=()=>{if(input.files[0])add(input.files[0])}
  const pick=btn(row(),'Import 3D Model',()=>input.click(),false,'GLB or embedded glTF · up to 80 MB · saved in this browser')
  pick.id='import-model'
  pick.disabled=busy
  const active=records.get(current())
  for(const item of records.values()){
   const b=btn(row(),item.name,()=>choose(item.id),item===active)
   b.style.overflowWrap='anywhere';b.style.minWidth='0'
  }
  if(notice)el(box,'small',notice).setAttribute('role','status')
  if(active){
   el(box,'small','View only · Drag to orbit, scroll to zoom')
   const p=row()
   for(const style of ['Original','Clay'])btn(p,style,()=>{active.clay=style==='Clay';update();ui();save(active)},active.clay?style==='Clay':style==='Original')
   const manage=row()
   btn(manage,'Rename',async()=>{const n=prompt('Model name',active.name)?.trim();if(n){active.name=n.slice(0,48);await save(active);update();ui()}})
   btn(manage,'Delete from device',async()=>{
    if(!confirm('Remove '+active.name+' from this browser?'))return
    if(active.id===current())choose('Female')
    records.delete(active.id)
    try{await storage('delete',active.id)}catch{notice='Could not update local storage.'}
    ui()
   })
  }
 }
 return {panel,adopt:item=>records.set(item.id,item),get:id=>records.get(id),load:id=>prepare(records.get(id))}
}
