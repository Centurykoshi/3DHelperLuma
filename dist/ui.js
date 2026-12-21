// Controls are rebuilt whenever the figure or active joint changes.
// Keep disclosure preferences independent of pose history and saved files.
const panel = document.querySelector('#panel')
const inspector = document.querySelector('#inspector')
const title = document.querySelector('#tool-title')
const expanded = new Map()
const folded = new Set(['Anatomy', 'Ribcage', 'Fine adjustments', 'Quick poses',
 'Saved on this device', 'Environment', 'Camera', 'Folds', 'Fabric', 'Head angle', 'Additional figures'])
let previousPhoto = '', pendingJump = '', fittedPhoto = ''

const toggle = document.querySelector('#section-toggle')
const list = document.querySelector('#section-list')
let previousScroll = 0
function closeList(restore=true) {
 if (list.hidden) return
 list.hidden = true
 panel.hidden = false
 toggle.setAttribute('aria-expanded','false')
 if (restore) inspector.scrollTop = previousScroll
}
function updateList() {
 closeList(false)
 const groups = [...panel.querySelectorAll(':scope > section[data-group]')]
 toggle.disabled = groups.length < 2
 toggle.title = toggle.disabled ? title.textContent : 'Jump to section'
 toggle.setAttribute('aria-label', toggle.disabled ? title.textContent : title.textContent + ' · Jump to section')
 list.replaceChildren()
 for (const section of groups) {
  const item = document.createElement('button')
  item.textContent = section.dataset.label
  item.onclick = () => {
   closeList(false)
   expanded.set(section.dataset.group, true)
   disclose(section,true)
   section.querySelector('.disclosure').focus({preventScroll:true})
   section.scrollIntoView({block:'start'})
  }
  list.append(item)
 }
}
toggle.onclick = () => {
 if (!list.hidden) return closeList()
 previousScroll = inspector.scrollTop
 panel.hidden = true
 list.hidden = false
 toggle.setAttribute('aria-expanded','true')
 inspector.scrollTop = 0
 list.querySelector('button')?.focus({preventScroll:true})
}
document.addEventListener('keydown',event=>{
 if (event.key!=='Escape' || list.hidden || inspector.hidden) return
 event.preventDefault()
 event.stopPropagation()
 closeList()
 toggle.focus({preventScroll:true})
},true)
document.addEventListener('click',event=>{
 if (!list.hidden && !list.contains(event.target) && !toggle.contains(event.target)) closeList()
},true)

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
  section.dataset.label = label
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
 updateList()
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
new MutationObserver(arrange).observe(panel, {childList:true})
arrange()
