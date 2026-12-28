// The same button lives in the inspector header when open and at the
// viewport edge when closed. Neither workspace is unmounted on collapse.
export function sidebar(panel,heading,change,button=document.createElement('button')){
 const trackScroll=()=>panel.classList.toggle('sidebar-scrolled',panel.scrollTop>1)
 panel.addEventListener('scroll',trackScroll,{passive:true})
 trackScroll()
 const home=document.createElement('span')
 home.className='sidebar-slot'
 if(button.parentNode)button.replaceWith(home)
 else heading.append(home)
 button.type='button'
 button.classList.add('sidebar-toggle')
 button.setAttribute('aria-controls',panel.id)
 button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2.75" y="4" width="18.5" height="16" rx="3"/><path d="M15 4v16"/><path class="toggle-arrow" d="m8 9 3 3-3 3"/></svg>'
 function sync(){
  const open=!panel.hidden
  const label=open?'Collapse sidebar':'Expand sidebar'
  button.title=label
  button.setAttribute('aria-label',label)
  button.setAttribute('aria-expanded',String(open))
  const destination=open?home:document.body
  if(button.parentNode!==destination)destination.append(button)
 }
 button.onclick=()=>{
  change(panel.hidden)
  sync()
  button.focus({preventScroll:true})
 }
 sync()
 const observer=new MutationObserver(sync)
 const watch=()=>observer.observe(panel,{attributes:true,attributeFilter:['hidden']})
 watch()
 // Keep the same toggle and scroll listener when switching study subjects.
 return (next,onChange)=>{
  observer.disconnect()
  panel.removeEventListener('scroll',trackScroll)
  panel.replaceWith(next)
  panel=next
  change=onChange
  panel.querySelector('.inspector-head').append(home)
  panel.addEventListener('scroll',trackScroll,{passive:true})
  trackScroll();watch();sync()
 }
}
function mountCloth(){
 const app=document.querySelector('#app')
 const panel=app?.querySelector('aside.panel')
 if(!panel||panel.querySelector('.sidebar-toggle'))return
 panel.id='cloth-inspector'
 const heading=panel.querySelector('.section-head')
 heading.classList.add('cloth-panel-head')
 sidebar(panel,heading,open=>{
  panel.hidden=!open
  app.classList.toggle('sidebar-closed',!open)
 })
}
if(document.querySelector('#app')){
 window.addEventListener('skirt-lab:mounted',mountCloth,{once:true})
 mountCloth()
}
