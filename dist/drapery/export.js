const pngText={
 en:{title:'Save drawing reference', help:'Download the PNG. On a phone, you can also touch and hold the image to save it.', close:'Close', download:'Download PNG', share:'Share PNG', failure:'Could not share the image. Try Download or touch and hold it.'},
};
const el=(t,text)=>{const x=document.createElement(t);if(text)x.textContent=text;return x};
export function saveImage(data,filename,{showPreview=false}={}){
 if(typeof data!=='string'||!data.startsWith('data:image/png;base64,')||data.length<128)throw Error('PNG encoding failed');
 function download(){
  const a=el('a');a.download=filename;a.href=data;document.body.append(a);a.click();a.remove();
 }
 if(!showPreview||!window.HTMLDialogElement){download();return {preview:false}}
 const words=pngText.en;
 document.getElementById('drawing-export')?.remove();
 const dialog=el('dialog');dialog.id='drawing-export';dialog.setAttribute('aria-label',words.title);
 const head=el('div'),h=el('h2',words.title),close=el('button',words.close);close.type='button';close.onclick=()=>dialog.close();head.append(h,close);
 const img=el('img');img.src=data;img.alt=words.title;
 const description=el('p',words.help),bar=el('div'),dl=el('button',words.download);
 bar.className='export-actions';dl.type='button';dl.onclick=download;bar.append(dl);
 if(typeof navigator.share==='function'&&typeof navigator.canShare==='function'){
  try{
   const bytes=Uint8Array.from(atob(data.split(',',2)[1]),c=>c.charCodeAt(0));
   const files=[new File([bytes],filename,{type:'image/png'})];
   if(navigator.canShare({files})){
    const share=el('button',words.share);share.type='button';share.onclick=()=>navigator.share({files}).catch(err=>{if(err.name!=='AbortError')description.textContent=words.failure});bar.append(share);
   }
  }catch{}
 }
 dialog.append(head,img,description,bar);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 return {preview:true};
}
