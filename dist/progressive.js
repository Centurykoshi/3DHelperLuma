// These files are generated offline by tools/pack-mobile.mjs. No simplifier
// or extra JS decoder is shipped to the user.
export function preferPreview(){
 const network=navigator.connection
 return typeof DecompressionStream==='function'&&(
  matchMedia('(pointer: coarse), (max-width: 700px)').matches||
  network?.saveData||['slow-2g','2g','3g'].includes(network?.effectiveType)||
  (network?.downlink>0&&network.downlink<4))
}

export async function packed(name,signal,priority='auto'){
 const version=name.startsWith('asaro-')?3:name==='skull'||name==='skull-lite'?2:1
 const response=await fetch('./progressive/'+name+'.mesh?v='+version,{signal,priority,cache:'force-cache'})
 if(!response.ok||!response.body)throw Error('Missing compressed model: '+name)
 return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

// Keep the regular asset path working on old browsers and mixed releases.
export async function asset(name,original,signal,priority){
 if(typeof DecompressionStream==='function'){
  try{return await packed(name,signal,priority)}
  catch(error){if(signal?.aborted)throw error}
 }
 const response=await fetch(original,{signal,priority})
 if(!response.ok)throw Error('Missing model: '+name)
 return response.arrayBuffer()
}

export async function bodyBuffers(key,signal){
 if(typeof DecompressionStream==='function'){
  try{
   const buffer=await packed(key+'-detail',signal,'low')
   const sizes=new Uint32Array(buffer,0,3)
   let start=12
   if(sizes.every(n=>n>0)&&sizes.reduce((a,b)=>a+b,start)===buffer.byteLength){
    return Array.from(sizes,n=>{
     const part=buffer.slice(start,start+n)
     start+=n
     return part
    })
   }
  }catch(error){if(signal?.aborted)throw error}
 }
 return Promise.all(['body','arm','legs'].map(async ext=>{
  const response=await fetch('./'+key+'.'+ext,{signal})
  if(!response.ok)throw Error('Missing figure data: '+ext)
  return response.arrayBuffer()
 }))
}
