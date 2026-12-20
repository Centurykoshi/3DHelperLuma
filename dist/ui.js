// Controls are rebuilt whenever the figure or active joint changes.
// Keep disclosure preferences independent of pose history and saved files.
const panel = document.querySelector('#panel')
const inspector = document.querySelector('#inspector')
const title = document.querySelector('#tool-title')
const expanded = new Map()
const folded = new Set(['Anatomy', 'Ribcage', 'Fine adjustments', 'Quick poses',
 'Pose from photo', 'Saved on this device', 'Environment', 'Camera', 'Folds'])
let previousPhoto = '', pendingJump = '', fittedPhoto = ''

function disclose(section, open) {
 section.classList.toggle('folded', !open)
 section.querySelector('.disclosure').setAttribute('aria-expanded', String(open))
}
function jump(id) {
 const section = document.getElementById(id)
 if (!section?.dataset.group) return
 expanded.set(section.dataset.group, true)
 disclose(section, true)
 section.scrollIntoView({block:'start'})
}
function arrange() {
 const photo = panel.querySelector('#thumb')?.src || ''
 const newPhoto = photo && previousPhoto !== photo
 previousPhoto = photo
 const sections = panel.querySelectorAll(':scope > section')
 for (const section of sections) {
  if (section.dataset.group) continue
  const heading = section.querySelector('h3')
  if (!heading || sections.length === 1) continue
  const label = heading.textContent
  const key = title.textContent + '/' + label
  section.dataset.group = key
  const button = document.createElement('button')
  button.className = 'disclosure'
  button.textContent = label
  const study = section.querySelector('#study-toggle')
  const summary = study ? (study.classList.contains('active')?'On':'Off')
   : section.querySelector('.row button.active')?.textContent
  if (summary && label !== 'Pose editing') {
   const preview = document.createElement('span')
   preview.textContent = summary
   button.append(preview)
  }
  heading.replaceChildren(button)
  const defaultOpen = !folded.has(label) || (study && study.classList.contains('active')) ||
    (section.id === 'upload' && photo)
  const open = expanded.get(key) ?? defaultOpen
  disclose(section, Boolean(open))
  button.onclick = () => {
   const next = section.classList.contains('folded')
   expanded.set(key, next)
   disclose(section, next)
  }
 }
 if (newPhoto && title.textContent === 'Pose') pendingJump = 'upload'
 if (!photo) fittedPhoto = ''
 if (photo && fittedPhoto !== photo && panel.querySelector('#reference-fit')) {
  fittedPhoto = photo
  pendingJump = 'reference-fit'
 }
 if (pendingJump && !inspector.hidden) jump(pendingJump)
 pendingJump = ''
}
// Let existing scroll shortcuts reveal a collapsed destination before scrolling.
panel.addEventListener('click', event => {
 const button = event.target.closest('button')
 if (!button || button.classList.contains('disclosure')) return
 if (button.closest('#quick, #book')) return
 if (button.textContent === 'Quick poses') jump('quick')
 if (button.textContent === 'Saved') jump('book')
}, true)
panel.addEventListener('change', event => {
 if (event.target.type === 'file' && event.target.accept.includes('image') && event.target.files.length) pendingJump = 'upload'
}, true)
new MutationObserver(arrange).observe(panel, {childList:true})
arrange()
