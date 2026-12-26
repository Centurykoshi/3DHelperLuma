import {protectControl,type JoinedUiPolicy} from '../joinedFullBody/uiPolicy';
import type { ArchiveAction } from '../garment/clothArchive';
import { languages, LOCALES, MESSAGES, tr } from '../i18n';
import { SUBJECTS, type Subject, shownHalf, type AppState, type Store } from '../state';
import { button, h, segmented, select, showWhen, watch } from './controls';

/** 场景和语言常驻页头，独立于可更换背景、缩放的画布。 */
export function mountTopBar(store: Store<AppState>, header: HTMLElement, choose: (subject: Subject) => void): void {
  const subjects = select(
    store,
    SUBJECTS.map((value) => ({ value, label: tr((m) => m.subjects[value]) })),
    store.get().subject,
    choose,
  );
  const locales = segmented(
    store,
    LOCALES.map((locale) => ({ value: locale, label: languages[locale].name })),
    { get: (s) => s.locale, set: (s, v) => (s.locale = v) },
  );
  locales.classList.add('locale-switch');
  LOCALES.forEach((locale, i) => locales.children[i].setAttribute('lang', languages[locale].tag));
  watch(store, ({ locale }) => {
    const { subject, language } = MESSAGES[locale].app;
    subjects.setAttribute('aria-label', subject);
    locales.setAttribute('aria-label', language);
  });
  header.append(subjects, locales);
}

export function clothTools(store: Store<AppState>, run: (action: ArchiveAction) => void, toggleHeld:()=>boolean, resetPose:()=>void,joinedPolicy?:JoinedUiPolicy): HTMLElement {
  const hold=button(store,s=>s.garment.held?'Resume cloth':'Freeze folds',()=>{if(!toggleHeld())feedback.textContent='Wait for the cloth to be ready.';},'pull-hold');
  hold.title='E — freeze or resume the last rendered cloth shape';
  hold.setAttribute('aria-keyshortcuts','E');
  const feedback=h('span',{class:'pull-feedback',role:'status','aria-live':'polite'});
  const pullTools=h('div',{class:'pull-tools'},hold,feedback);
  let phase='idle';
  function refresh(){
    const g=store.get().garment,active=phase==='holding'||phase==='settling';
    hold.hidden=!active&&!g.held;
    const status=g.held?'Frozen · E to resume':phase==='holding'?'Holding · E to freeze':phase==='settling'?'Releasing fabric':phase==='pinching'?'Pinch to move view':phase==='viewing'?'Wait for the view to settle':'';
    if(feedback.textContent!==status)feedback.textContent=status;
    feedback.hidden=!status;pullTools.hidden=!status;
  }
  document.addEventListener('cloth-pull-state',e=>{phase=String((e as CustomEvent).detail);refresh();});
  watch(store,refresh);
  const pull=button(store,{icon:'palm',label:'Pull Fabric'},()=>store.update(s=>{s.pullFabricEnabled=!s.pullFabricEnabled;}),'pull-fabric');
  watch(store,s=>{
    pull.setAttribute('aria-pressed',String(s.pullFabricEnabled));
    pull.title=s.pullFabricEnabled
      ? (s.garment.held?'Pull Fabric on · resume cloth to drag':s.garment.fineTuning?'Pull Fabric on · exit joint editing to drag':'Pull Fabric on · click and drag visible cloth')
      : 'Pull Fabric off · drag to orbit the camera';
  });
  const reset=button(store,{icon:'reset',label:'Reset pose'},resetPose,'reset-pose');
  const save = button(store, { icon: 'save', label: tr((m) => m.garment.save) }, () => run('save'));
  const load = button(store, { icon: 'load', label: tr((m) => m.garment.load) }, () => run('load'));
  const message = h('span', { class: 'cloth-status', role: 'status' });
  let timer: number;
  store.subscribe(({ garment, locale }, prev) => {
    if (garment.archive === prev.garment.archive && locale === prev.locale) return;
    window.clearTimeout(timer);
    message.textContent = garment.archive ? MESSAGES[locale].garment.archive[garment.archive] : '';
    if (garment.archive) timer = window.setTimeout(() => store.update((s) => { s.garment.archive = null; }), 2000);
  });
  protectControl(store,pull,joinedPolicy,'Joined Pull Fabric testing pending');
  protectControl(store,hold,joinedPolicy,'Joined Freeze testing pending');
  protectControl(store,save,joinedPolicy,'Joined fold archive testing pending');
  protectControl(store,load,joinedPolicy,'Joined fold archive testing pending');
  const nativeStatus=h('span',{class:'cloth-status',role:'status','aria-live':'polite'});
  if(joinedPolicy)watch(store,()=>{nativeStatus.textContent=joinedPolicy.active()?joinedPolicy.status():'';nativeStatus.hidden=!nativeStatus.textContent});
  const tools = h('div', { class: 'cloth-tools-container' },pullTools,h('div',{class:'cloth-tools'},pull,reset,save,load,message,...(joinedPolicy?[nativeStatus]:[])));
  return showWhen(store, tools, (s) => shownHalf(s) !== null && !s.garment.failure);
}
