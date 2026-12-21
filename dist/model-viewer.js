import * as T from './three.js'
import {GLTFLoader} from './GLTFLoader.js'
export async function openModel(bytes){
 const mgr=new T.LoadingManager()
 mgr.setURLModifier(url=>{
  if(!/^(blob:|data:)/i.test(url))throw Error('Use a GLB with all textures and buffers embedded.')
  return url
 })
 const {scene}=await new GLTFLoader(mgr).parseAsync(bytes,'')
 const materials=new Map()
 scene.traverse(n=>{
  if(n.isLight)n.visible=false
  if(n.isMesh){materials.set(n,n.material);n.castShadow=n.receiveShadow=true;n.frustumCulled=false}
 })
 function dispose(){
  const assets=new Set()
  for(const [n,m] of materials){
   assets.add(n.geometry);if(n.skeleton)assets.add(n.skeleton)
   for(const mat of [m].flat()){assets.add(mat);for(const t of Object.values(mat))if(t?.isTexture)assets.add(t)}
  }
  for(const a of assets){if(a.isTexture)a.image?.close?.();a.dispose()}
 }
 scene.updateMatrixWorld(true)
 const bounds=new T.Box3().setFromObject(scene,true)
 const size=bounds.getSize(new T.Vector3()).length()
 if(!materials.size||!Number.isFinite(size)||size<=0){dispose();throw Error('Invalid model dimensions.')}
 const root=new T.Group(),center=bounds.getCenter(new T.Vector3())
 root.add(scene)
 root.scale.setScalar(1/size)
 root.position.set(-center.x/size,-bounds.min.y/size,-center.z/size)
 root.updateMatrixWorld(true)
 return {root,dispose,surface:clay=>materials.forEach((m,n)=>n.material=clay||m)}
}
