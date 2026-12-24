import { Vector3, type Camera } from 'three';
import { lightAngles, lightDirection, rimDirection, wrapAzimuth } from '../render/Lighting';
import { SKIRT_DISPLAY_DEFAULTS, type AppState, type Store } from '../state';
import { button, h, watch } from './controls';

type Source = 'key' | 'rim';

export class LightHandles {
  readonly controls: HTMLElement;
  private readonly overlay = h('div', { class: 'light-overlay' });
  private readonly handles;
  private readonly flips;
  private readonly sources = ['key', 'rim'] as const;
  private readonly side = { key: 1, rim: -1 };

  constructor(viewport: HTMLElement, private store: Store<AppState>, private camera: () => Camera) {
    this.overlay.hidden = true;
    viewport.append(this.overlay);
    this.handles = this.sources.map((source, i) => this.makeHandle(source, i + 1));
    this.flips = this.sources.map((source, i) => button(store, 'Flip ' + (i + 1), () => {
      const v = this.direction(source);
      this.side[source] *= -1;
      v.z = -v.z;
      this.setDirection(source, v);
    }));
    const auto = button(store, 'Auto rim', () => store.update(s => { delete s.light.rimAngles; }));
    const options = h('div', { class: 'light-options' },
      h('p', { class: 'hint' }, 'Drag 1 for key or 2 for rim. Flip switches front and back.'),
      h('div', {}, ...this.flips, auto));
    options.hidden = true;
    const toggle = button(store, 'Move lights', () => {
      this.overlay.hidden = options.hidden = !options.hidden;
      toggle.setAttribute('aria-pressed', String(!options.hidden));
      toggle.textContent = options.hidden ? 'Move lights' : 'Done moving lights';
      this.update();
    });
    toggle.setAttribute('aria-pressed','false');
    watch(store, s => {
      auto.setAttribute('aria-pressed', String(!s.light.rimAngles));
      this.flips[1].disabled = !s.light.rim;
      this.flips[0].disabled = !s.light.intensity;
    });
    this.controls = h('div', { class: 'light-controls' }, toggle, options);
  }

  private get follows() {
    return (this.store.get().skirtDisplay ?? SKIRT_DISPLAY_DEFAULTS).followLight;
  }

  private direction(source: Source) {
    const s = this.store.get().light;
    const v = source === 'key' ? lightDirection(s.azimuth, s.elevation, new Vector3()) : rimDirection(s, new Vector3());
    if (!this.follows) v.applyQuaternion(this.camera().quaternion.clone().invert());
    if (Math.abs(v.z) > 1e-6) this.side[source] = Math.sign(v.z);
    return v;
  }

  private setDirection(source: Source, v: Vector3) {
    if (!this.follows) v.applyQuaternion(this.camera().quaternion);
    const angles = lightAngles(v);
    this.store.update(s => {
      if (source === 'key') Object.assign(s.light, angles);
      else s.light.rimAngles = angles;
    });
  }

  private get radius() {
    return Math.min(this.overlay.clientWidth, this.overlay.clientHeight) * .355;
  }

  private makeHandle(source: Source, number: number) {
    const lamp = h('button', { type:'button', class:'light-lamp', 'aria-label':'Move ' + source + ' light' }, String(number));
    const beam = h('div', { class:'light-beam' });
    this.overlay.append(beam, lamp);
    let drag: { id: number; x: number; y: number; sign: number } | undefined;
    lamp.onpointerdown = e => {
      if (drag || e.button !== 0) return;
      e.preventDefault();
      lamp.setPointerCapture(e.pointerId);
      const v = this.direction(source);
      drag = { id:e.pointerId, x:e.clientX-v.x*this.radius, y:e.clientY+v.y*this.radius, sign:this.side[source] };
    };
    lamp.onpointermove = e => {
      if (!drag || drag.id !== e.pointerId || !this.radius) return;
      const x = (e.clientX-drag.x)/this.radius, y = (drag.y-e.clientY)/this.radius;
      const scale = Math.max(1, Math.hypot(x,y));
      this.setDirection(source, new Vector3(x/scale, y/scale, drag.sign*Math.sqrt(Math.max(0,1-x*x-y*y))));
    };
    lamp.onlostpointercapture = lamp.onpointercancel = lamp.onpointerup = e => {
      if (drag?.id === e.pointerId) drag = undefined;
    };
    lamp.onkeydown = e => {
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      const a = lightAngles(this.direction(source));
      const az = wrapAzimuth(a.azimuth + (e.key === 'ArrowLeft' ? -5 : e.key === 'ArrowRight' ? 5 : 0));
      const el = a.elevation + (e.key === 'ArrowDown' ? -5 : e.key === 'ArrowUp' ? 5 : 0);
      this.setDirection(source, lightDirection(az, Math.max(-90,Math.min(90,el)),new Vector3()));
    };
    lamp.onclick = e => { if (!e.detail) this.flips[number-1].click(); };
    return { lamp, beam };
  }

  update() {
    if (this.overlay.hidden) return;
    const s = this.store.get(), radius = this.radius;
    let key: Vector3 | undefined;
    this.sources.forEach((source,i) => {
      const { lamp, beam } = this.handles[i];
      lamp.hidden = beam.hidden = !(i ? s.light.rim : s.light.intensity);
      if (lamp.hidden) return;
      const v = this.direction(source);
      const x = v.x*radius, y = -v.y*radius;
      // Keep both grab targets accessible even when the sources line up.
      let offset = 0;
      if (key && Math.hypot(v.x-key.x,v.y-key.y)*radius < 44) {
        const keyX = key.x*radius;
        offset = keyX + (keyX > 0 ? -46 : 46) - x;
      }
      if (!i) key = v;
      const side = this.side[source] < 0 ? 'Back' : 'Front';
      const label = 'Flip ' + (i+1) + ' · ' + side;
      if (this.flips[i].textContent !== label) this.flips[i].textContent = label;
      const title = source + ' · ' + side;
      if (lamp.title !== title) lamp.title = title;
      lamp.style.borderColor = beam.style.borderColor = s.studioColors[source];
      lamp.style.transform = 'translate(-50%,-50%) translate('+ (x+offset) +'px,'+y+'px)';
      beam.style.transform = 'rotate('+Math.atan2(y,x)+'rad)';
      beam.style.width = Math.hypot(x,y)+'px';
      beam.style.borderTopStyle = side === 'Back' ? 'dashed' : 'solid';
    });
  }
}
