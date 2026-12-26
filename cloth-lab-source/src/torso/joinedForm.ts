import {BufferGeometry,BufferAttribute,Vector3,Color} from 'three';
import {FIGURES} from './figures';
import {BodyShape} from './bodyShape';
import {restFrames,type TorsoFrames} from './skeleton';
import {LinearBlendSkin} from './skinning';
import {DRESS_FORM_COLOR} from './dressForm';

const figure=FIGURES.dress.female;
const donor=FIGURES.lower;
const count=10642;
export interface Anatomy {positions:Float32Array;index:Uint32Array;weights:Float32Array}
let loaded:Promise<Anatomy>|undefined;
export function loadAnatomy(){
 // Download the original joined mesh on the first Experiment visit only.
 const get=async(name:string)=>{
  const response=await fetch('./joined/native/actual-joined-'+name);
  if(!response.ok)throw Error('Joined form asset missing: '+name);
  return response.arrayBuffer();
 };
 return loaded??=Promise.all([get('positions.f32'),get('index.u32'),get('weights.f32')])
  .then(([p,i,w])=>({positions:new Float32Array(p),index:new Uint32Array(i),weights:new Float32Array(w)}))
  .catch(error=>{loaded=undefined;throw error});
}

/** Display geometry only. Full Body supplies every pose and the collision shape. */
export class JoinedForm {
 readonly geometry=new BufferGeometry();
 private readonly rest=new Float32Array(3*count);
 private readonly posed=new Float32Array(3*count);
 private readonly skin:LinearBlendSkin;
 private body=new BodyShape(figure,.007);
 private first=true;
 constructor({positions,index,weights}:Anatomy) {
  if(positions.length!==3*count||index.length!==21280*3||weights.length!==17*count||
     index.some(i=>i>=count)||!positions.every(Number.isFinite))throw Error('Invalid joined body');
  const joints=new Uint16Array(count*4),influence=new Float32Array(count*4);
  // Retarget the donor legs to the native hip, knee and ankle spacing.
  // The donor chest is offset forward in the joined rest pose.
  const delta=figure.rest.map((p,j)=>j===1?new Vector3(0,0,-.05088922363176078):j>=9?p.clone().sub(donor.rest[j]):new Vector3());
  const v=new Vector3();
  for(let i=0;i<count;i++){
   v.fromArray(positions,3*i);
   let k=0,sum=0;
   for(let j=0;j<17;j++){
    const w=weights[17*i+j];if(w===0)continue;
    if(k===4||!(w>0))throw Error('Invalid anatomical weights');
    joints[4*i+k]=j;influence[4*i+k++]=w;sum+=w;
    v.addScaledVector(delta[j],w);
   }
   if(Math.abs(sum-1)>1e-5)throw Error('Invalid anatomical weight sum');
   v.toArray(this.rest,3*i);
  }
  this.skin=new LinearBlendSkin(restFrames(figure),joints,influence);
  const colors=new Float32Array(3*count),color=new Color(DRESS_FORM_COLOR);
  for(let i=0;i<count;i++)color.toArray(colors,3*i);
  this.geometry.setIndex(new BufferAttribute(index,1)).setAttribute('position',new BufferAttribute(this.posed,3)).setAttribute('color',new BufferAttribute(colors,3));
 }
 setCrevice(value:number){this.body=new BodyShape(figure,value);this.first=true}
 update(frames:TorsoFrames){
  const body=this.body.setPose(frames);
  if(!this.first&&body.stationary)return;
  this.first=false;
  this.skin.setPose(frames);
  const out=this.posed,r=this.rest,sample={mask:0,distance:0},normal=new Vector3();
  for(let i=0;i<r.length;i+=3){
   this.skin.apply(i/3,r[i],r[i+1],r[i+2],false,out,i);
   // Keep the anatomical hips and waist inside the same contact envelope
   // that Full Body uses. Never push the cloth or change a solver particle.
   if(r[i+1]>.40&&r[i+1]<1.16){
    let budget=.065;
    for(let pass=0;pass<3&&budget>0;pass++){
     const x=out[i],y=out[i+1],z=out[i+2];
     body.sample(x,y,z,.075,sample);
     if(!sample.mask||sample.distance<=-.0008)break;
     body.gradient(x,y,z,sample.mask,normal);
     const n=normal.length();if(n<.25)break;
     const shift=Math.min(budget,(sample.distance+.0008)/n)*Math.min(1,(r[i+1]-.4)/.1,(1.16-r[i+1])/.04);
     out[i]-=normal.x*shift/n;out[i+1]-=normal.y*shift/n;out[i+2]-=normal.z*shift/n;
     budget-=shift;
    }
   }
   out[i+1]=Math.max(0,out[i+1]);
  }
  this.geometry.attributes.position.needsUpdate=true;
  this.geometry.computeVertexNormals();
  this.geometry.boundingSphere=null;
  this.geometry.boundingBox=null;
 }
}
