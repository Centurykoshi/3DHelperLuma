// Keep the main Luma scene mounted. The self-contained, same-origin Cloth Lab
// is loaded on demand and explicitly paused when the workspace is closed.
const dialog = document.querySelector('#cloth-lab-workspace')
const openButton = document.querySelector('#open-cloth-lab')
const closeButton = document.querySelector('#leave-cloth-lab')
const frame = document.querySelector('#cloth-lab-frame')
const loading = document.querySelector('#cloth-lab-loading')
const hostBar = loading.parentElement
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
const studioURL = new URL('./cloth-lab/index.html', import.meta.url)
let motion
let closing = false
let childReady = false

function send(type) {
 frame.contentWindow?.postMessage({type}, studioURL.origin)
}
function animate(frames, duration) {
 motion?.cancel()
 motion = !reduceMotion.matches && typeof dialog.animate === 'function'
  ? dialog.animate(frames, {duration, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both'})
  : undefined
 return motion
}

openButton.addEventListener('click', () => {
 if (dialog.open) return
 dialog.showModal()
 requestAnimationFrame(() => { if(dialog.open && !closing) dialog.classList.add('workspace-visible') })
 if (!frame.hasAttribute('src')) {
  childReady = false
  hostBar.hidden = false
  loading.hidden = false
  closeButton.focus({preventScroll: true})
  frame.src = studioURL.href
 } else if (childReady) {
  frame.focus({preventScroll: true})
  send('cloth-lab:activate')
 } else {
  hostBar.hidden = false
  closeButton.focus({preventScroll: true})
  send('cloth-lab:status-request')
  send('cloth-lab:activate')
 }
 animate([
  {opacity: 0, transform: 'translateY(12px) scale(.99)'},
  {opacity: 1, transform: 'none'},
 ], 340)
})

function returnToLuma() {
 if (!dialog.open || closing) return
 closing = true
 send('cloth-lab:deactivate')
 dialog.classList.remove('workspace-visible')
 const current = getComputedStyle(dialog)
 const activeMotion = animate([
  {opacity: current.opacity, transform: current.transform},
  {opacity: 0, transform: 'translateY(10px) scale(.99)'},
 ], 280)
 const finish = () => {
  dialog.close()
  dialog.classList.remove('workspace-visible')
  motion?.cancel()
  motion = undefined
  closing = false
  openButton.focus({preventScroll: true})
 }
 if (activeMotion) activeMotion.finished.then(finish, finish)
 else finish()
}

frame.addEventListener('load', () => {
 if (!frame.hasAttribute('src')) return
 frame.hidden = false
 loading.hidden = true
 send(dialog.open && !closing ? 'cloth-lab:activate' : 'cloth-lab:deactivate')
 send('cloth-lab:status-request')
})
closeButton.addEventListener('click', returnToLuma)
dialog.addEventListener('cancel', event => {
 event.preventDefault()
 returnToLuma()
})
window.addEventListener('message', event => {
 if (event.origin !== studioURL.origin || event.source !== frame.contentWindow) return
 const type = event.data?.type
 if (type === 'cloth-lab:close-request') {
  returnToLuma()
 } else if (type === 'cloth-lab:ready') {
  childReady = Boolean(frame.contentDocument?.querySelector('.embed-back'))
  frame.hidden = false
  loading.hidden = true
  // The child supplies its own Back action beside its compact title.
  // Keep the host fallback visible until that action has initialized.
  const hadFocus = document.activeElement === closeButton
  hostBar.hidden = childReady
  if (dialog.open && !closing) {
   if (hadFocus && childReady) frame.focus({preventScroll: true})
   if (!event.data.active) send('cloth-lab:activate')
  } else if (event.data.active) send('cloth-lab:deactivate')
 }
})
