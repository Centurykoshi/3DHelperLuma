import {PreparedStandingCache, type PreparedStanding,standingIntegrity} from './preparedStanding';

// Only neutral, settled preparations. Never persist user poses, wind or camera.
const memory=new PreparedStandingCache(32,8*1024*1024);
let db:Promise<IDBDatabase>|undefined;
function open(){
 return db??=new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('luma-prepared-v5',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('stands').createIndex('saved','saved');
  req.onerror=req.onblocked=()=>reject(Error('Storage unavailable'));
  req.onsuccess=()=>resolve(req.result);
 });
}
export async function readStand(key:string):Promise<PreparedStanding|undefined>{
 const hit=memory.get(key);if(hit)return hit;
 try{
  const entry=await Promise.race([open().then(db=>new Promise<PreparedStanding|undefined>((resolve,reject)=>{
   const req=db.transaction('stands').objectStore('stands').get(key);
   req.onsuccess=()=>resolve(req.result?.data);req.onerror=()=>reject(req.error);
  })),new Promise<undefined>(resolve=>setTimeout(resolve,150))]);
  if(entry && entry.integrity===standingIntegrity(entry)){memory.put(key,entry);return memory.get(key)}
 }catch{/* Private browsing and invalid records fall back to simulation. */}
}
export async function saveStand(key:string,data?:PreparedStanding){
 if(data)memory.put(key,data);else memory.delete(key);
 try{
  const store=(await open()).transaction('stands','readwrite').objectStore('stands');
  if(!data){store.delete(key);return}
  store.put({saved:Date.now(),data},key);
  const keys=store.index('saved').getAllKeys();
  keys.onsuccess=()=>{for(const k of keys.result.slice(0,-48))store.delete(k)};
 }catch{/* Memory cache remains available. */}
}
