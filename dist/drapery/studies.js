// Camera and pose studies from the reference recording, in seconds.
// Each study sets editable model parameters, with no image overlays.
export const studies=[
 {label:'0:01.5 · Shirt, relaxed',item:'Shirt',pose:'Stand',shade:0},
 {label:'0:03 · Hands on hips',item:'Shirt',pose:'Hands on hips',shade:0},
 {label:'0:07 · Forward reach',item:'Shirt',pose:'Reach',yaw:1.04,pitch:.17,zoom:1.01,arms:[[18,76,11,0],[18,76,11,0]]},
 {label:'0:10 · Reach, front',item:'Shirt',pose:'Reach',pitch:.11,zoom:1.06,arms:[[46,65,20,-7],[46,65,20,-7]]},
 {label:'0:22 · Short sleeves',item:'Shirt',pose:'Stand',sleeve:1,arms:[[24,2,5,0],[24,2,5,0]]},
 {label:'0:26 · Belted coat',item:'Coat',pose:'Stand',yaw:.46,pitch:.12,arms:[[15,10,5,0],[18,6,13,-63]]},
 {label:'0:28 · Coat, bent arms',item:'Coat',pose:'Holding',arms:[[59,9,44,35],[54,6,79,17]]},
 {label:'0:31 · Seated skirt',item:'Long skirt',pose:'Knees together',yaw:.83,pitch:.31,zoom:1.25},
 {label:'0:37 · Seated trousers',item:'Trousers',pose:'Knees together',yaw:-.84,pitch:.32,zoom:1.19},
 {label:'0:46 · Skirt, floor',item:'Long skirt',pose:'W-sit',yaw:-.72,pitch:.47,zoom:1.14},
 {label:'0:54 · Open hand and claw',item:'Hands',pose:'Claw',pitch:.11,zoom:1.05,yaw:-.36},
 {label:'1:08 · Coat, one arm raised',item:'Coat',pose:'Holding',yaw:.55,pitch:.11,arms:[[63,9,45,30],[9,7,4,0]]}
]
export function loadStudy(s,study,presets,actions,defaultView){
 const {item,pose,shade=2,yaw=0,pitch=.081,zoom=1,sleeve=0,arms}=study
 const domain=item==='Hands'?'Hands':['Long skirt','Trousers'].includes(item)?'Bottoms':'Tops'
 actions.selectWorkspace(domain)
 if(domain!=='Hands')actions.selectGarment(item)
 Object.assign(s,defaultView(domain,shade),{yaw,pitch,zoom,twist:0,lean:0,seed:0,joints:false})
 if(shade===2)Object.assign(s,{line:48,lightName:'',light:-18,height:56})
 if(item==='Shirt'&&shade===2)Object.assign(s,{light:-6,height:63})
 if(item==='Coat')Object.assign(s,{light:pose==='Stand'?-24:-10,height:pose==='Stand'?47:58})
 if(domain==='Bottoms')Object.assign(s,{light:34,height:54})
 if(domain==='Tops'){
  Object.assign(s,{pose:arms?'':pose,topPoseFrame:pose,topReachFrame:-1,topArmFrame:-1,
    arms:structuredClone(arms||presets[pose]),pronation:[0,0],open:pose==='Reach'?0:2,sleeve,cut:1,showForm:false,
    bodyShape:'Fuller',fit:1,belt:true,crease:item==='Coat'?42:55,stiff:item==='Coat'?50:76})
 }else if(domain==='Bottoms'){
  Object.assign(s,{ankles:[0,0],legSwing:[0,0],wind:0,windFreeze:true,windPhase:0,crease:item==='Trousers'?46:66,stiff:40})
  actions.setStudyPose(s,pose)
 }else{
  Object.assign(s,{handCount:2,handSide:0,handStyle:'Realistic',spread:85,boniness:35})
  actions.setStudyPose(s,'Open');s.handSide=1;actions.setStudyPose(s,pose)
 }
}
