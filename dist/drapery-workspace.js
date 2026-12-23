const dialog = document.querySelector('#drapery-workspace')
const openButton = document.querySelector('#open-drapery')
const closeButton = document.querySelector('#leave-drapery')
const frame = document.querySelector('#drapery-frame')
const loading = document.querySelector('#drapery-loading')
const loadingChrome = loading.parentElement
const title = document.querySelector('#drapery-workspace-title')
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
const studioURL = new URL('./drapery/index.html', import.meta.url)
let motion
let closing = false

function animate(frames, duration) {
 motion?.cancel()
 motion = !reduceMotion.matches && typeof dialog.animate === 'function'
  ? dialog.animate(frames, { duration, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' })
  : undefined
 return motion
}

openButton.addEventListener('click', () => {
 if (dialog.open) return
 dialog.showModal()
 closeButton.focus({ preventScroll: true })
 if (!frame.hasAttribute('src')) {
  loading.hidden = false
  frame.src = studioURL
 }
 animate([
  { opacity: 0, translate: '0 14px', scale: '.987' },
  { opacity: 1, translate: '0 0', scale: '1' },
 ], 260)
})

function returnToLuma() {
 if (!dialog.open || closing) return
 closing = true
 const activeMotion = animate([
  { opacity: getComputedStyle(dialog).opacity },
  { opacity: 0, translate: '0 8px', scale: '.992' },
 ], 170)
 const finish = () => {
  frame.contentWindow?.postMessage('luma-drapery:deactivate', studioURL.origin)
  dialog.close()
  motion?.cancel()
  motion = undefined
  closing = false
  openButton.focus({ preventScroll: true })
 }
 if (activeMotion) activeMotion.finished.then(finish, finish)
 else finish()
}

frame.addEventListener('load', () => {
 if (!frame.hasAttribute('src')) return
 const hadFocus = document.activeElement === closeButton
 const studio = frame.contentDocument
 const stage = studio?.querySelector('#stage')
 const inspector = studio?.querySelector('#panel > .inspector')
 loading.hidden = true
 frame.hidden = false
 // Move the existing close button and listener into the actual studio sidebar.
 if (stage && inspector) {
  stage.append(title)
  inspector.prepend(closeButton)
  loadingChrome.hidden = true
 } else {
  loading.before(closeButton, title)
  loadingChrome.hidden = false
 }
 if (hadFocus && dialog.open && !closing) closeButton.focus({ preventScroll: true })
})
closeButton.addEventListener('click', returnToLuma)
dialog.addEventListener('cancel', event => {
 event.preventDefault()
 returnToLuma()
})
window.addEventListener('message', event => {
 if (event.origin === studioURL.origin &&
     event.source === frame.contentWindow &&
     event.data === 'luma-drapery:escape') returnToLuma()
})
