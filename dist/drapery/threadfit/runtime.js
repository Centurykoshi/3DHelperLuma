// ThreadFit material coefficients. See LICENSE and SOURCE.md.
export const fabrics={
  gauze:[42,0.137,0.075,3.4,0.24,5,0.042,0.066,0.262,0.65],
  silk:[72,0.219,0.046,4.55,0.14,5,0.028,0.043,0.218,0.46],
  cotton:[115,0.29,0.05,5.8,0.16,5,0.0225,0.039,0.12,0.182],
  linen:[214,0.261,0.068,7.6,0.45,5,0.014,0.023,0.078,0.109],
  denim:[352,0.329,0.08,9,0.42,5,0.0095,0.016,0.051,0.078],
  winter:[488,0.368,0.094,12.2,0.53,6.3,0.012,0.018,0.057,0.066],
  sheet:[150,0.29,0.055,6.65,0.3,5,0.025,0.04,0.153,0.3],
  quilt:[610,0.407,0.096,10,0.48,10,0.013,0.021,0.085,0.112],
  comforter:[1240,0.48,0.115,14.2,0.55,22,0.0075,0.01,0.038,0.044]
}
let pending
export async function runtime(){
 const module=await (pending??=fetch(new URL('./Cut.wasm',import.meta.url)).then(async r=>{
  if(!r.ok)throw Error('ThreadFit unavailable')
  return WebAssembly.compile(await r.arrayBuffer())
 }))
 const {exports:c}=new WebAssembly.Instance(module,{wasi_snapshot_preview1:{
  random_get(p,n){crypto.getRandomValues(new Uint8Array(c.memory.buffer,p,n));return 0},
  proc_exit(code){throw Error('ThreadFit exit '+code)}
 }})
 c._initialize?.()
 return c
}
export function material(c,name,stiff){
 const args=[...(fabrics[name]||fabrics.cotton)]
 const flex=2**((55-stiff)/50)
 for(let i=6;i<10;i++)args[i]=Math.min(i<8?.99:4,args[i]*flex)
 if(!c.cut_material(...args))throw Error('Invalid cloth material')
}
