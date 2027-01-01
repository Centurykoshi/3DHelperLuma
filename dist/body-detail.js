// Keep hit testing and the interactive rig on the same pose. Each edit
// invalidates queued or in-flight results before the next animation frame.
export function bodyDetail({eligible,snapshot,create,show,onFailure,delay=450}){
 let busy=false,requested=false,ready,resolveRows
 let generation=0,worker,key,timer,start,source,result,active,waiting
 function cancel(){
  generation++
  requested=false
  clearTimeout(timer);clearTimeout(start)
  result=null;active=false
  waiting?.(false);waiting=null
 }
 function clear(){
  cancel()
  busy=false
  resolveRows?.(null);ready=resolveRows=null
  worker?.terminate()
  source?.g.dispose()
  source=worker=key=null
 }
 function fail(error){
  console.warn('Keeping the interactive body mesh',error)
  clear();onFailure?.()
 }
 function display(){
  if(!active||!source||!result||!eligible())return
  show(source.g,result)
  result=null;active=false
  waiting?.(true);waiting=null
 }
 function compute(){
  clearTimeout(start);start=null
  // A slower device can finish an old pose while the user edits several more.
  // Queue only the newest request and sample its joint angles when ready.
  if(!worker||!eligible())return
  requested=busy||!source
  if(!requested){
   busy=true
   try{worker.postMessage({id:generation,key,...snapshot()})}catch(error){fail(error)}
  }
 }
 function schedule(next){
  cancel()
  if(!next)return
  if(key!==next){
   clear()
   key=next
   try{
    const current=worker=new Worker(new URL('./body-worker.js?v=121',import.meta.url),{type:'module'})
    ready=new Promise(resolve=>{resolveRows=resolve})
    current.onmessage=({data})=>{
     if(worker!==current)return
     if(data.error){fail(data.error);return}
     if(data.rows){source={rows:data.rows,g:create(data.index,data.rows.length/5)};resolveRows(data.rows);if(requested)compute();return}
     busy=false
     if(requested){compute();return}
     if(data.id!==generation)return
     result=data;display()
    }
    current.onerror=event=>{if(worker===current)fail(event.message)}
    current.postMessage({id:generation,key})
   }catch(error){fail(error);return}
  }
  start=setTimeout(compute,150)
  timer=setTimeout(()=>{active=true;display()},delay)
 }
 function finish(){
  if(!worker||!eligible()||waiting)return Promise.resolve(false)
  clearTimeout(timer)
  return new Promise(resolve=>{
   waiting=resolve;active=true
   if(start)compute()
   display()
  })
 }
 return {schedule,cancel,clear,finish,pending:()=>!!worker&&!source,restRows:()=>ready,rows:g=>source&&g===source.g?source.rows:null}
}
