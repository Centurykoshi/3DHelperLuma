// The standing study is a display-only mesh. Pose, pulling, saving and
// collision always use the live garment controller and its original IDs.
import {BufferAttribute,BufferGeometry,Color,Group,Mesh,type Scene} from 'three';
import type {DressedForm,GarmentMaterials} from '../garment/DressedForm';
import {DRESS_FORM_COLOR} from '../torso/dressForm';
import {FABRIC_ID} from '../garment/clothProtocol';
import {PART_ATTRIBUTE} from './LineArtPass';
import {fabricColor} from './fabricColors';
import {activeFullBodyFit,clothingTab,SKIRT_DISPLAY_DEFAULTS,type AppState} from '../state';
import {selectedDressFit} from '../garment/fullBodyFit';

const files=import.meta.glob<string>('../previews/*.mesh',{query:'?url',import:'default',eager:true});
const network=(navigator as Navigator & {connection?:{effectiveType?:string;downlink?:number;saveData?:boolean}}).connection;
const enabled=typeof DecompressionStream==='function'&&(
 matchMedia('(pointer: coarse), (max-width: 700px)').matches||network?.saveData||
 ['slow-2g','2g','3g'].includes(network?.effectiveType??'')||(network?.downlink??10)<4
);

function decode(data:ArrayBuffer){
 let offset=0;
 function take(count:number){
  const values=new Uint16Array(data,offset,count);
  offset+=2*count;
  return values;
 }
 const parts=[0,1].map(part=>{
  const [n,count]=take(2);
  const xyz=Float32Array.from(new Int16Array(data,offset,3*n),x=>x/32000);
  offset+=6*n;
  const index=take(count);
  if(!n||!count||count%3||index.some(i=>i>=n))throw Error('Invalid garment preview');
  const g=new BufferGeometry();
  g.setIndex(new BufferAttribute(index,1));
  g.setAttribute('position',new BufferAttribute(xyz,3));
  g.setAttribute('color',new BufferAttribute(new Float32Array(n*3),3));
  g.setAttribute(PART_ATTRIBUTE,new BufferAttribute(new Float32Array(n).fill(part?FABRIC_ID:0),1));
  g.computeVertexNormals();
  return g;
 });
 if(offset!==data.byteLength)throw Error('Invalid preview length');
 return parts;
}
function tint(geometry:BufferGeometry,tone:string){
 const c=new Color(tone),attribute=geometry.attributes.color;
 for(let i=0;i<attribute.count;i++)attribute.setXYZ(i,c.r,c.g,c.b);
 attribute.needsUpdate=true;
}
export class GarmentPreview {
 private readonly group=new Group();
 private platform?:Mesh;
 private current?:string;
 private request?:AbortController;
 private color='';
 private parts:Mesh[]=[];
 get visible(){return this.parts.length>0;}
 constructor(scene:Scene){scene.add(this.group);}
 clear(){
  if(!this.current)return;
  this.platform=undefined;
  this.request?.abort();this.request=undefined;
  this.current=undefined;
  this.group.clear();
  for(const mesh of this.parts)mesh.geometry.dispose();
  this.parts=[];
 }
 update(state:Readonly<AppState>,materials:GarmentMaterials,model:DressedForm){
  const {garment:g,subject}=state;
  const lower=subject==='lower',selection=lower?g.lower:g.upper;
  // Only show a pose and cut for which the baked shape is representative.
  const tab=clothingTab(state);
  const matches=lower?selection.kind!=='pleated'||g.pleatedLength===null:
   g.upperFigure==='female'&&(tab==='full'?
    activeFullBodyFit(state)===selectedDressFit({},g.upper.kind,g.upperFigure):
    g.fit==='regular'&&g.sleeve==='long'&&g.unbuttoned===3);
  const url=enabled&&!g.failure&&matches&&selection.presetId===(lower?'upright':'stand')
   ?files['../previews/'+selection.kind+'.mesh']:undefined;
  if(this.current!==url){
   this.clear();
   if(url){
    this.current=url;
    this.request=new AbortController();
    void this.load(url,this.request.signal,materials,model);
   }
  }
  if(!url)return;
  const color=fabricColor(state.fabricColors,selection.kind);
  if(this.visible){
   this.parts[0].material=materials.form;
   // The display mesh has no stitched UVs. Sample the plain textile
   // material, never the live solver's seam map at an undefined UV.
   this.parts[1].material=materials.form;
   if(this.platform){
    this.platform.visible=tab!=='upper'&&(state.skirtDisplay??SKIRT_DISPLAY_DEFAULTS).platform;
    this.platform.material=materials.form;
   }
   if(color!==this.color)tint(this.parts[1].geometry,color);
  }
  this.color=color;
 }
 private async load(url:string,signal:AbortSignal,materials:GarmentMaterials,model:DressedForm){
  try{
   const response=await fetch(url,{signal,cache:'force-cache'});
   if(!response.ok||!response.body)return;
   const data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   if(signal.aborted)return;
   this.parts=decode(data).map((geometry,i)=>{
    tint(geometry,i?this.color:DRESS_FORM_COLOR);
    const mesh=new Mesh(geometry,materials.form);
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
   });
   this.group.add(...this.parts);
   this.platform=model.previewPlatform();
   this.group.add(this.platform);
  }catch(error){if(!signal.aborted)console.warn('Skipping garment preview',error);}
 }
}
