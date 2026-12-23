// While embedded, Escape returns to the parent workspace even with focus in this frame.
if (window.parent !== window) {
 window.addEventListener('message', event => {
  if (event.source === window.parent && event.origin === window.location.origin &&
      event.data === 'luma-drapery:deactivate') window.dispatchEvent(new Event('luma-drapery:deactivate'))
 })
 window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.defaultPrevented) {
   event.preventDefault()
   window.parent.postMessage('luma-drapery:escape', window.location.origin)
  }
 })
}
