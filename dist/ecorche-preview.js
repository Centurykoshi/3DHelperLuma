// Isolated review-only 3D overlay prototype. Geometry, not a paint map.
export const variantInfo=[null,
 {name:'Right rectus femoris',cue:'Front of the thigh; lifts the thigh and helps straighten the knee.',color:'#c6645a'},
 {name:'Right vastus lateralis',cue:'Broad outer quadriceps belly; helps straighten the knee.',color:'#af6958'},
 {name:'Right vastus medialis',cue:'Inner quadriceps teardrop; helps straighten the knee.',color:'#b37873'},
 {name:'Right patella',cue:'The kneecap is a bone, not a muscle.',color:'#d4be9d'},
 {name:'Right vastus intermedius',cue:'A deep quadriceps muscle behind rectus femoris.',color:'#90584d'},
 {name:'Right femur',cue:'The thigh bone. This is bone, not muscle.',color:'#817468'}
];
export function readEcorche(buffer){
 const d=new DataView(buffer);if(d.byteLength<8||d.getUint32(0)!==0x45435231||d.getUint32(4,true)!==6)throw Error('Invalid anatomy asset');
 let p=8;const parts=[];
 for(let id=1;id<variantInfo.length;id++){
  if(p+8>d.byteLength)throw Error('Incomplete anatomy object');
  const n=d.getUint32(p,true),m=d.getUint32(p+4,true);p+=8;
  const end=p+n*16+m*4;
  if(!n||n>145000||!m||m%3||end>d.byteLength)throw Error('Invalid anatomy topology');
  const rest=new Float32Array(buffer,p,n*4),index=new Uint32Array(buffer,p+n*16,m);
  if(!rest.every(Number.isFinite)||!index.every(i=>i<n))throw Error('Invalid anatomy vertices');
  for(let q=3;q<rest.length;q+=4)if(rest[q]<0||rest[q]>1)throw Error('Invalid bend weight');
  parts.push({id,rest,index});p=end;
 }
 if(p!==d.byteLength)throw Error('Unexpected mesh data');
 return parts;
}
export function buildEcorche(T,parts,transform,info=variantInfo){
 const root=new T.Group(),pt=new T.Vector3(),items=[];
 try {
  for(const {id,rest,index} of parts){
   const geometry=new T.BufferGeometry();
   const coordinates=new Float32Array(rest.length/4*3);
   const material=new T.MeshStandardMaterial({color:info[id].color,roughness:.83,
    emissive:info[id].color,emissiveIntensity:.32,toneMapped:false});
   // A restrained directional diffuse floor is strictly local material
   // shading; existing orientation, studio lights, backdrop and casts remain.
   material.onBeforeCompile=(shader)=>{
    const hook='#include <opaque_fragment>';
    shader.fragmentShader=shader.fragmentShader.replace(hook,`
    vec3 relief = diffuseColor.rgb * (.52 + .30 * max(0.0,dot(normalize(normal),vec3(-.40,.58,.71))));
    outgoingLight = max(outgoingLight, relief);
    `+hook);
   };
   const mesh=new T.Mesh(geometry,material);
   mesh.userData={id};root.add(mesh);items.push(mesh);
   for(let i=0,j=0;i<rest.length;i+=4,j+=3)transform(pt.fromArray(rest,i),rest[i+3],id).toArray(coordinates,j);
   const I=coordinates.length/3<=65535?new Uint16Array(index):index;
   geometry.setIndex(new T.BufferAttribute(I,1));geometry.setAttribute('position',new T.BufferAttribute(coordinates,3));
   geometry.computeVertexNormals();geometry.computeBoundingSphere();
  }
 }catch(e){disposeEcorche(root);throw e}
 return {root,items};
}
export function disposeEcorche(root){
 if(!root)return;
 root.removeFromParent();
 root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose()}});
}
