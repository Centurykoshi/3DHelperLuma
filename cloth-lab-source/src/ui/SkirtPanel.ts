/**
 * Clothing-only adaptation of HandRef's UI panel.
 * Copyright 2026 moayuisuda. Apache-2.0; see LICENSE and NOTICE.
 * Modified: retain lower-body pose, all garments, both upper forms, wind, shading, light and view;
 * no camera tracking or hand controls are constructed.
 */
import { MathUtils } from 'three';
import {BACKDROP_PRESETS, STUDIO_BACKGROUND, STUDIO_COLORS_DEFAULTS, type HexColor} from '../render/studioColors';
import {studioColorField} from './StudioColorField';
import {fabricColor,setFabricPreference} from '../render/fabricColors';
import { HALVES, UPPER_FIGURES, type Half } from '../torso/figures';
import { VISIBLE_DRESS_KINDS, isLegacyDress } from '../garment/garmentVisibility';
import { TOPS, BOTTOM_KINDS, SHIRT_BUTTONS, SHIRT_FITS, SHIRT_SLEEVES, PLEATED_LENGTH, DEFAULT_PLEATED_LENGTH, SHARPNESS_RANGE, STIFFNESS_RANGE } from '../garment/garments';
import { tr, type Messages } from '../i18n';
import {joinedDisabled,protectControl,type JoinedUiPolicy} from '../joinedFullBody/uiPolicy';
import { createFullBodyFitControl } from './FullBodyFitControl';
import { LIGHT_TYPES, resetStudioLighting, type Source, LIGHT_PRESETS, SKIRT_DISPLAY_DEFAULTS, RANGES, SHADING_MODES, shownHalf, clothingTab, selectClothingTab, windClothingTab, activeClothWind, setClothWind, type ClothingTab, alterGarment, applyTorsoPreset, setTorsoAngles, setUpperFigure, Store, type AppState } from '../state';
import { TORSO_LOWER, TORSO_UPPER, jointDofs } from '../torso/joints';
import { FULL_PRESETS, TORSO_PRESETS } from '../torso/presets';
import { ARM_JOINTS, LEG_JOINTS, SIDES as TORSO_SIDES, limbName, baseName, torsoJoint } from '../torso/skeleton';
import { button, chips, foldout, group, h, row, section, segmented, showWhen, slider, text, toggle, watch, type Binding, type Label } from './controls';
import { WIND_FROM, WIND_SPEED } from '../garment/Wind';

const TABS = [...HALVES, 'full'] as const;
type S = Store<AppState>;
const deg = (v: number) => `${v}°`;

export function createSkirtPanel(store: S, redress: () => void, lightControls: HTMLElement, integratedClothingTabs?:HTMLElement,joinedPolicy?:JoinedUiPolicy): HTMLElement {
  return h('aside', { class: 'panel' },
    section(store,'garment',()=> 'Clothing', [
      integratedClothingTabs??segmented(store, [{value:'lower' as const,label:'Bottoms'}, {value:'upper' as const,label:'Tops'}, {value:'full' as const,label:'Full body'}],
        {get:clothingTab,set:selectClothingTab}),
    ]),
    ...(joinedPolicy?[showWhen(store,h('p',{class:'hint',role:'status'},text(store,()=> 'Cloth paused at Stand. '+joinedPolicy.status()+'. Choose a pose or adjust wind to resume.')),()=>joinedPolicy.active()&&!!joinedPolicy.status())]:[]),
    ...TABS.map(tab=>showWhen(store,torsoPoseSection(store,tab,joinedPolicy),s=>clothingTab(s)===tab)),
    garmentSection(store, redress,joinedPolicy), showWhen(store,windSection(store,joinedPolicy),s=>windClothingTab(s)!==null),
    shadingSection(store), lightSection(store, lightControls), viewSection(store));
}

function garmentSection(store: S, redress: () => void,joinedPolicy?:JoinedUiPolicy): HTMLElement {
  type Garment = AppState['garment'];
  const bind = <V>(get: (garment: Readonly<Garment>) => V, set: (garment: Garment, v: V) => void): Binding<AppState, V> => ({
    get: (s) => get(s.garment),
    set: (s, v) => alterGarment(s, (garment) => set(garment, v)),
  });
  const upperFigure = segmented(
    store,
    UPPER_FIGURES.map((value) => ({ value, label: tr((m) => m.garment.figures[value]) })),
    { get: (s) => s.garment.upperFigure, set: (s,v)=>{if(!joinedPolicy?.active()||v==='female')setUpperFigure(s,v)} },
  );
  if(joinedPolicy)watch(store,()=>UPPER_FIGURES.forEach((v,i)=>joinedDisabled(upperFigure.children[i] as HTMLButtonElement,joinedPolicy.active()&&v!=='female','Joined male body is pending native validation')));
  const kindOf = (tab: ClothingTab) => {
    if(tab==='full'){
      // Select the native garment first, then expose only its relevant properties.
      // A loaded hidden legacy cut is represented by a temporary option that
      // cannot be selected as a new garment, but remains fully usable/savable.
      const legacy=h('option',{value:'',disabled:'',hidden:''});
      const options=VISIBLE_DRESS_KINDS.map(value=>h('option',{value},text(store,tr(m=>m.garment.kinds[value]))));
      const picker=h('select',{class:'select garment-style-select'},...options,legacy);
      picker.onchange=()=>{
        const kind=VISIBLE_DRESS_KINDS.find(k=>k===picker.value);
        if(kind&&(!joinedPolicy?.active()||joinedPolicy.style(kind)))store.update(s=>alterGarment(s,g=>{if(clothingTab(s)==='full')g.upper.kind=kind}));
      };
      watch(store,s=>{
        const kind=s.garment.upper.kind;
        if(joinedPolicy)options.forEach((el,i)=>joinedDisabled(el,joinedPolicy.active()&&!joinedPolicy.style(VISIBLE_DRESS_KINDS[i]),'This dress is pending joined-body validation'));
        picker.setAttribute('aria-label',tr(m=>m.garment.styleLabel)(s));
        legacy.hidden=!isLegacyDress(kind);
        legacy.value=isLegacyDress(kind)?kind:'';
        legacy.textContent=isLegacyDress(kind)?tr(m=>m.garment.kinds[kind])(s)+((kind==='aline'||kind==='maxi')?' · legacy':''):'';
        if(isLegacyDress(kind)||VISIBLE_DRESS_KINDS.some(k=>k===kind))picker.value=kind;
      });
      const selected=row(store,tr(m=>m.garment.styleLabel),picker);selected.classList.add('garment-style-row');
      return selected;
    }
    const half=tab;
    const kinds=tab==='upper'?TOPS:BOTTOM_KINDS;
    const picker = segmented(
      store,
      kinds.map((value) => ({ value, label: tr((m) => m.garment.kinds[value]) })),
      bind((g) => g[half].kind, (g, v) => (g[half].kind = v)),
    );
    return picker;
  };
  const fit = segmented(
    store,
    SHIRT_FITS.map((value) => ({ value, label: tr((m) => m.garment.fits[value]) })),
    bind((g) => g.fit, (g, v) => (g.fit = v)),
  );
  const sleeve = segmented(
    store,
    SHIRT_SLEEVES.map((value) => ({ value, label: tr((m) => m.garment.sleeves[value]) })),
    bind((g) => g.sleeve, (g, v) => (g.sleeve = v)),
  );
  const pleatedLength = slider(
    store,
    tr((m) => m.garment.pleatedLength),
    { ...PLEATED_LENGTH, format: (v) => `${v} cm`, ends: [tr((m) => m.garment.short), tr((m) => m.garment.long)] },
    bind((g) => g.pleatedLength ?? DEFAULT_PLEATED_LENGTH, (g, v) => (g.pleatedLength = v)),
  );
  const unbutton = chips(
    store,
    Array.from({ length: SHIRT_BUTTONS }, (_, i) => ({ value: i, label: String(i + 1) })),
    (s, i) => Boolean(s.garment.unbuttoned & (1 << i)),
    (s, i) => (s.garment.unbuttoned ^= 1 << i),
    SHIRT_BUTTONS,
  );
  // 这一栏只在画面上是人台时显示
  const tuning = (s: Readonly<AppState>) => s.garment.tuning[s.garment[shownHalf(s) ?? 'upper'].kind];
  // 软硬按倍数的对数调节：滑杆的值是 log₂(倍数)，软一倍与硬一倍对称
  const stiffness = slider(
    store,
    tr((m) => m.garment.stiffness),
    {
      min: Math.log2(STIFFNESS_RANGE.min),
      max: Math.log2(STIFFNESS_RANGE.max),
      step: 0.1,
      format: (v) => `×${(2 ** v).toFixed(2)}`,
      ends: [tr((m) => m.garment.soft), tr((m) => m.garment.stiff)],
    },
    { get: (s) => Math.log2(tuning(s).stiffness), set: (s, v) => alterGarment(s, () => (tuning(s).stiffness = 2 ** v)) },
  );
  const sharpness = slider(
    store,
    tr((m) => m.garment.sharpness),
    { ...SHARPNESS_RANGE, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, ends: [tr((m) => m.garment.rounded), tr((m) => m.garment.sharp)] },
    { get: (s) => tuning(s).sharpness, set: (s, v) => alterGarment(s, () => (tuning(s).sharpness = v)) },
  );
  const selectedKind=(s:Readonly<AppState>)=>s.garment[shownHalf(s)??'lower'].kind;
  const clothColor=studioColorField(store,'Fabric color',{
    get:s=>fabricColor(s.fabricColors,selectedKind(s)),
    set:(s,value)=>setFabricPreference(s.fabricColors,selectedKind(s),value),
  });
  const resetColor=button(store,tr(m=>m.garment.resetFabricLabel),()=>store.update(s=>{delete s.fabricColors[selectedKind(s)];}));
  resetColor.setAttribute('aria-label','Reset fabric color');resetColor.setAttribute('title','Reset fabric color');
  const fabricControls=h('div',{class:'garment-material-properties'},
    h('h3',{class:'garment-property-heading'},text(store,tr(m=>m.garment.materialLabel))),
    row(store,'Fabric color',h('span',{class:'garment-color-inline'},clothColor,resetColor)),
    h('p',{class:'hint garment-material-hint'},'Custom fabric color is shown in Default shading.'),
    foldout(store,tr(m=>m.garment.fabricBehaviorLabel),[protectControl(store,stiffness,joinedPolicy,'Joined fabric tuning is pending native validation'),protectControl(store,sharpness,joinedPolicy,'Joined fabric tuning is pending native validation')]));

  return section(store, 'garment', tr((m) => m.garment.title), [
    ...TABS.map((tab) => showWhen(store, kindOf(tab), (s) => clothingTab(s) === tab)),
    showWhen(store, row(store, tr((m) => m.garment.figure), upperFigure), (s) => s.subject === 'upper'),
    createFullBodyFitControl(store,joinedPolicy),
    showWhen(store, group(
      showWhen(store, row(store, tr((m) => m.garment.fit), fit), (s) => s.garment.upper.kind === 'shirt'),
      row(store, tr((m) => m.garment.sleeve), sleeve),
      row(store, tr((m) => m.garment.unbutton), unbutton),
    ), (s) => s.subject === 'upper' && (s.garment.upper.kind === 'shirt' || s.garment.upper.kind === 'photo-red-top')),
    showWhen(store, pleatedLength, (s) => s.subject === 'lower' && s.garment.lower.kind === 'pleated'),
    fabricControls,
    button(store, tr((m) => m.garment.redress), () => {
      store.update((s) => (s.garment.held = false));
      redress();
    }),
  ]);
}

/** 风：风速、吹来的方向；风中的裙摆一直在动，定格后停在这一刻，慢慢画 */
function windSection(store: S,joinedPolicy?:JoinedUiPolicy): HTMLElement {
  const speed = slider(
    store,
    tr((m) => m.wind.speed),
    { ...WIND_SPEED, step: 0.5, format: (v) => `${v.toFixed(1)} m/s`, ends: [tr((m) => m.wind.calm), tr((m) => m.wind.strong)] },
    { get: (s) => activeClothWind(s).speed, set: (s, speed) => setClothWind(s, { speed }) },
  );
  const azimuth = segmented(
    store,
    WIND_FROM.map(({ id, azimuth: value }) => ({ value, label: tr((m) => m.wind.from[id]) })),
    { get: (s) => activeClothWind(s).azimuth, set: (s, azimuth) => setClothWind(s, { azimuth }) },
  );
  const held = toggle(store, tr((m) => m.wind.hold), {
    get: (s) => s.garment.held,
    set: (s, v) => {
      s.garment.held = v;
      if (v) s.garment.pulling = false;
    },
  });
  return section(store, 'wind', tr((m) => m.wind.title), [
    ...(joinedPolicy?[showWhen(store,h('p',{class:'hint'},text(store,()=>joinedPolicy.windStatus())),()=>joinedPolicy.active())]:[]),
    protectControl(store,speed,joinedPolicy,'Wind is not currently available for this joined native phase',()=>joinedPolicy?.wind()??false),
    showWhen(store, group(protectControl(store,row(store, tr((m) => m.wind.direction), azimuth),joinedPolicy,'Wind is not currently available for this joined native phase',()=>joinedPolicy?.wind()??false), protectControl(store,held,joinedPolicy,'Joined cloth hold testing pending')), (s) => activeClothWind(s).speed > 0),
  ]);
}

function torsoPoseSection(store: S, tab: ClothingTab,joinedPolicy?:JoinedUiPolicy): HTMLElement {
  const half: Half = tab === 'full' ? 'upper' : tab;
  type PartKey = keyof Messages['garment']['parts'];
  // 上半身：躯干（胸）与两臂各一组；下半身：躯干（骨盆）与两腿各一组。按人自己的左右，肢体末端没有自由度
  const limbs = half === 'upper' ? ({ name: 'arm', joints: ARM_JOINTS } as const) : ({ name: 'leg', joints: LEG_JOINTS } as const);
  const parts: { id: PartKey; joints: number[] }[] = [
    { id: 'trunk', joints: [torsoJoint(half === 'upper' ? 'chest' : 'pelvis')] },
    ...TORSO_SIDES.map((side) => ({
      id: `${limbs.name}-${side}` as const,
      joints: limbs.joints.map((j) => torsoJoint(limbName(j, side))).filter((joint) => jointDofs(joint).length > 0),
    })),
  ];
  if (tab === 'full') {
    parts[0].joints.unshift(torsoJoint('pelvis'));
    for (const side of TORSO_SIDES) parts.push({
      id: `leg-${side}`,
      joints: LEG_JOINTS.map(j => torsoJoint(limbName(j, side))).filter(j => jointDofs(j).length > 0),
    });
  }
  type JointKey = keyof Messages['garment']['joints'];
  const groups = parts.map(({ id, joints }) => ({
    id,
    label: text(store, tr((m) => m.garment.parts[id])),
    initial: joints[0],
    joints: joints.map((joint) => ({
      id: joint,
      label: text(store, tab === 'full' && baseName(joint) === 'pelvis' ? 'Hips / Pelvis' :
        tab === 'full' && baseName(joint) === 'chest' ? 'Waist / Chest' : tr((m) => m.garment.joints[baseName(joint) as JointKey])),
      sliders: jointDofs(joint).map(({ key, index }) =>
        angleSlider(store, tab === 'full' && baseName(joint) === 'pelvis' && key === 'flexion' ? () => 'Front / back tilt' :
          tab === 'full' && baseName(joint) === 'pelvis' && key === 'lateral' ? () => 'Side tilt' : tr((m) => m.garment.dofs[key]), TORSO_LOWER[index], TORSO_UPPER[index], {
          get: (s) => s.garment[half].angles[index],
          set: (s, v) => setTorsoAngles(s, half, s.garment[half].angles.map((a, i) => (i === index ? v : a))),
        }),
      ),
    })),
  }));
  const editing: Binding<AppState, number | null> = { get: (s) => s.garment[half].editing, set: (s, joint) => (s.garment[half].editing = joint) };
  const editor = group(h('p', { class: 'hint' }, tab === 'full' ? 'Click a joint point to show its controls. Drag to move it with the native rig; arcs rotate the active joint. Pelvis tilts without translating the grounded body. Waist and Chest share the same torso articulation. While the model settles, tap to select; start a drag when the points align.' : text(store, tr((m) => m.garment.fineTuneHint[half]))), ...jointEditor(store, editing, groups));
  const presets=tab === 'full' ? FULL_PRESETS : TORSO_PRESETS[half];
  const poseChips=chips(
      store,
      presets.map((p) => ({ value: p.id, label: (s:Readonly<AppState>)=>tr((m) => m.garment.presets[p.labelId ?? p.id])(s) })),
      (s, id) => joinedPolicy?.active()&&tab==='full'?joinedPolicy.selectedPose()===id:s.garment[half].presetId===id,
      (s, id) => {if(joinedPolicy?.active()){if(joinedPolicy.pose(id))joinedPolicy.choosePose(id);return;}applyTorsoPreset(s, half, id);},
      3,
    );
  if(joinedPolicy&&tab==='full')watch(store,()=>presets.forEach((p,i)=>joinedDisabled(poseChips.children[i] as HTMLButtonElement,joinedPolicy.active()&&!joinedPolicy.pose(p.id),'Moving joined cloth for this preset is pending validation')));
  return section(store, 'pose', tr((m) => m.garment.pose), [showWhen(store,poseChips,()=>tab!=='full'||!joinedPolicy?.active()),
    ...(joinedPolicy&&tab==='full'?[showWhen(store,group(
     chips(store,[{value:'stand',label:'Stand'},{value:'relaxed',label:'Arms relaxed'},{value:'open',label:'Arms open'}],
       (_,id)=>joinedPolicy.selectedPose()===id,(_,id)=>joinedPolicy.choosePose(id),3),

    ),()=>joinedPolicy.active())]:[]),
    showWhen(store, protectControl(store,editor,joinedPolicy,'Joined joint controls testing pending'), (s) => s.garment.fineTuning),
  ]);
}

function angleSlider(store: S, label: (s: Readonly<AppState>) => string, lower: number, upper: number, bind: Binding<AppState, number>): HTMLElement {
  const [min, max] = [lower, upper].map((a) => Math.round(MathUtils.radToDeg(a)));
  return slider(store, label, { min, max, step: 1, format: deg }, {
    get: (s) => Math.round(MathUtils.radToDeg(bind.get(s))),
    set: (s, v) => bind.set(s, MathUtils.degToRad(v)),
  });
}

interface EditorJoint {
  id: number;
  label: Label<object>;
  sliders: HTMLElement[];
}

interface EditorGroup {
  id: string;
  label: Label<object>;
  /** 第一次切到这组时选中的关节 */
  initial: number;
  joints: EditorJoint[];
}

/**
 * 关节微调（手与上半身共用）：先选一组（手指、身体部位），再选组内的关节，只显示这个关节的自由度滑杆。
 * selected：选中的关节，没有为 null；切回一组时回到它上次选中的关节
 * （选择器的文字随界面语言，由调用方给出已绑定应用 Store 的文字节点）
 */
function jointEditor<T extends object, J extends number | null>(store: Store<T>, selected: Binding<T, J | number>, groups: EditorGroup[]): HTMLElement[] {
  const groupOf = (s: Readonly<T>) => groups.find((g) => g.joints.some((j) => j.id === selected.get(s)));
  const last = new Map(groups.map((g) => [g.id, g.initial]));
  watch(store, (s) => {
    const g = groupOf(s);
    if (g) last.set(g.id, selected.get(s)!);
  });
  const groupPicker = segmented(
    store,
    groups.map((g) => ({ value: g.id, label: g.label })),
    { get: (s) => groupOf(s)?.id ?? '', set: (s, id) => selected.set(s, last.get(id)!) },
  );
  // 组是作用对象，用页签；关节在其下用分段选择，层级分明
  groupPicker.classList.add('tabs');
  const jointPickers = groups.map((g) =>
    showWhen(store, segmented<T, J | number>(store, g.joints.map((j) => ({ value: j.id, label: j.label })), selected), (s) => groupOf(s) === g),
  );
  const sliderGroups = groups.flatMap((g) => g.joints.map((j) => showWhen(store, group(...j.sliders), (s) => selected.get(s) === j.id)));
  return [group(groupPicker, ...jointPickers), ...sliderGroups];
}

function shadingSection(store: S): HTMLElement {
  const isLine = (s: Readonly<AppState>) => s.shading.mode === 'lineart';
  const levels = segmented(
    store,
    [
      { value: 2 as const, label: tr((m) => m.shading.twoLevels) },
      { value: 3 as const, label: tr((m) => m.shading.threeLevels) },
    ],
    { get: (s) => s.shading.toonSteps, set: (s, v) => (s.shading.toonSteps = v) },
  );
  return section(store, 'shading', tr((m) => m.shading.title), [
    chips(
      store,
      SHADING_MODES.map((mode) => ({
        value: mode,
        label: tr((m) => m.shading.modes[mode].name),
        title: tr((m) => m.shading.modes[mode].hint),
      })),
      (s, id) => s.shading.mode === id,
      (s, id) => (s.shading.mode = id as AppState['shading']['mode']),
      3,
    ),
    showWhen(
      store,
      slider(
        store,
        tr((m) => m.shading.threshold),
        { ...RANGES.notanThreshold, format: (v) => `${Math.round(v * 100)}%`, ends: [tr((m) => m.shading.lessShadow), tr((m) => m.shading.moreShadow)] },
        { get: (s) => s.shading.notanThreshold, set: (s, v) => (s.shading.notanThreshold = v) },
      ),
      (s) => s.shading.mode === 'notan',
    ),
    showWhen(store, row(store, tr((m) => m.shading.levels), levels), (s) => isLine(s) && s.shading.lineShade),
    showWhen(
      store,
      group(
        slider(
          store,
          tr((m) => m.shading.lineWidth),
          { ...RANGES.lineWidth, format: (v) => `${v}px` },
          { get: (s) => s.shading.lineWidth, set: (s, v) => (s.shading.lineWidth = v) },
        ),
        slider(
          store,
          tr((m) => m.shading.lineThreshold),
          { ...RANGES.lineThreshold, format: (v) => `${v}°`, ends: [tr((m) => m.shading.moreLines), tr((m) => m.shading.fewerLines)] },
          { get: (s) => s.shading.lineThreshold, set: (s, v) => (s.shading.lineThreshold = v) },
        ),
        toggle(store, tr((m) => m.shading.lineShade), { get: (s) => s.shading.lineShade, set: (s, v) => (s.shading.lineShade = v) }),
      ),
      isLine,
    ),
  ]);
}

// These six display options are adaptations of the observed reference controls.
// State is owned by SkirtApp; checkbox defaults match its initial rendering.
const forkWords = {
  en: { shadows: 'Cast shadows', followLight: 'Light follows view', orthographic: 'Orthographic', autoOrbit: 'Auto orbit', grid: 'Perspective grid', platform: 'Platform', display:'Display', fov:'Field of view', azimuth:'Azimuth', elevation:'Elevation', studio:'Studio', white:'White', gray:'Gray', dark:'Dark' },
  zh: { shadows:'投射阴影', followLight:'灯光跟随视角', orthographic:'正交投影', autoOrbit:'自动环绕', grid:'透视网格', platform:'展示台', display:'显示', fov:'视野', azimuth:'方位角', elevation:'仰角', studio:'影棚', white:'白色', gray:'灰色', dark:'深色' },
  ja: { shadows:'影を落とす', followLight:'ライトが視点に追従', orthographic:'平行投影', autoOrbit:'自動回転', grid:'パースグリッド', platform:'台座', display:'表示', fov:'画角', azimuth:'方位角', elevation:'仰角', studio:'スタジオ', white:'白', gray:'グレー', dark:'ダーク' },
} as const;
const forkLabel=(key:keyof typeof forkWords.en)=>(s:Readonly<AppState>)=>forkWords[s.locale][key];
type DisplayKey=keyof typeof SKIRT_DISPLAY_DEFAULTS;
function displayControl(store:S,key:DisplayKey):HTMLElement {
  return toggle(store, forkLabel(key), {
    get:s=>(s.skirtDisplay ?? SKIRT_DISPLAY_DEFAULTS)[key],
    set:(s,v)=>{s.skirtDisplay={...SKIRT_DISPLAY_DEFAULTS,...s.skirtDisplay,[key]:v};},
  });
}

function lightSection(store: S, controls: HTMLElement): HTMLElement {
  const selected = (s:Readonly<AppState>) => s.light.sources[s.light.selected];
  const light = <K extends keyof Source>(key: K): Binding<AppState, Source[K]> => ({
    get: s => selected(s)[key],
    set: (s,v) => { selected(s)[key]=v; },
  });
  return section(store, 'light', tr((m) => m.light.title), [
    controls,
    segmented(store,LIGHT_TYPES.map(value=>({value,label:value})),light('type')),
    slider(store,'Intensity',{min:0,max:8,step:.05,format:v=>v.toFixed(2)},light('intensity')),
    row(store,'Color',studioColorField(store,'Selected light color',light('color'))),
    showWhen(store,slider(store,'Cone',{min:5,max:80,step:1,format:deg},light('cone')),s=>selected(s).type==='Spot'),
    slider(store, forkLabel('azimuth'), { min: -180, max: 180, step: 1, format: v=>deg(Math.round(v)) }, light('azimuth')),
    slider(store, forkLabel('elevation'), { min: -90, max: 90, step: 1, format: v=>deg(Math.round(v)) }, light('elevation')),
    chips(store,LIGHT_PRESETS.map(p=>({value:p.id,label:tr(m=>m.light.presets[p.id])})),
      (s,id)=>{
        const p=LIGHT_PRESETS.find(x=>x.id===id)!.light;
        return selected(s).azimuth===p.azimuth && selected(s).elevation===p.elevation;
      },
      (s,id)=>Object.assign(selected(s),LIGHT_PRESETS.find(x=>x.id===id)!.light),3),
    slider(store,'Environment',{...RANGES.ambient,format:v=>v.toFixed(2)},{
      get:s=>s.light.ambient,set:(s,v)=>{s.light.ambient=v;}
    }),
    button(store,'Reset lighting',()=>store.update(resetStudioLighting)),
    displayControl(store,'shadows'),displayControl(store,'followLight'),
  ]);
}

function viewSection(store: S): HTMLElement {
  const view = <K extends keyof AppState['view']>(key: K): Binding<AppState, AppState['view'][K]> => ({
    get: (s) => s.view[key],
    set: (s, v) => (s.view[key] = v),
  });
  const fov = slider(
    store,
    forkLabel('fov'),
    { ...RANGES.fov, format: deg, ends: [tr((m) => m.view.telephoto), tr((m) => m.view.wide)] },
    view('fov'),
  );
  const backdropBind:Binding<AppState,HexColor>=view('background');
  const backgrounds=chips(store,BACKDROP_PRESETS.map(({label,color})=>({value:color,label})),(s,c)=>s.view.background===c,(s,c)=>backdropBind.set(s,c),3);
  backgrounds.classList.add('studio-backdrop-presets');
  for(const [i,b] of Array.from(backgrounds.querySelectorAll('button')).entries()){b.prepend(h('span',{class:'studio-preset-dot',style:'background:'+BACKDROP_PRESETS[i].color,'aria-hidden':'true'}));}
  return section(store, 'view', forkLabel('display'), [
    fov,displayControl(store,'orthographic'),displayControl(store,'autoOrbit'),displayControl(store,'grid'),showWhen(store,displayControl(store,'platform'),s=>s.subject==='lower'),
    h('div',{class:'studio-backdrop-label'},'Background'),backgrounds,
    row(store,'Custom',studioColorField(store,'Custom background color',backdropBind)),
    slider(store,'Background bounce',{min:0,max:100,step:1,format:v=>Math.round(v)+'%',ends:['Off','Strong']},{get:s=>s.studioColors.bounce,set:(s,v)=>{s.studioColors.bounce=v;}}),
    h('p',{class:'hint studio-bounce-hint'},'Approximate reflected light. The studio backdrop affects diffuse bounce; Notan and unshaded Line art remain tonal studies.'),
    button(store,'Reset background',()=>store.update(s=>{s.view.background=STUDIO_BACKGROUND;s.studioColors.bounce=STUDIO_COLORS_DEFAULTS.bounce;})),
  ]);
}
