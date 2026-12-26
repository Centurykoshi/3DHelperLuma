import { MathUtils, Vector3, type Camera } from 'three';
import { lightAngles, lightDirection, wrapAzimuth } from '../render/Lighting';
import { MAX_LIGHTS, SKIRT_DISPLAY_DEFAULTS, type AppState, type Store } from '../state';
import { button, h, watch } from './controls';

type SourceIndex = number;

export class LightHandles {
  readonly controls: HTMLElement;
  private readonly overlay = h('div', { class: 'light-overlay' });
  private readonly handles;
  private readonly side = Array(MAX_LIGHTS).fill(1);
  private readonly flip;

  constructor(viewport: HTMLElement, private store: Store<AppState>, private camera: () => Camera) {
    this.overlay.hidden = true;
    viewport.append(this.overlay);
    this.handles = Array.from({length:MAX_LIGHTS}, (_,i) => this.makeHandle(i,i+1));
    this.flip = button(store,'Flip', () => {
      const i = store.get().light.selected;
      const v = this.direction(i);
      this.side[i] *= -1;
      v.z = -v.z;
      this.setDirection(i,v);
    });
    const toggle = button(store,'Move lights', () => show(!!this.overlay.hidden));
    const show = (visible:boolean) => {
      this.overlay.hidden = !visible;
      toggle.setAttribute('aria-pressed',String(visible));
      toggle.textContent = visible ? 'Done moving lights' : 'Move lights';
      this.update();
    };
    const bank = h('div',{class:'light-bank'});
    const picks = this.handles.map((_,i) => {
      const pick = button(store,'',() => {
        store.update(s=>{s.light.selected=i;});
        show(true);
      });
      bank.append(pick);
      return pick;
    });
    const add = button(store,'+ Add light',() => {
      store.update(({light})=>{
        if (light.sources.length >= MAX_LIGHTS) return;
        light.selected = light.sources.length;
        light.sources.push({type:'Sun',color:'#ffffff',on:true,intensity:1.5,cone:30,
          azimuth:wrapAzimuth(55+137*(light.selected-2)), elevation:light.selected%2 ? -25 : 20});
      });
      show(true);
    });
    const power = button(store,'Turn off',()=>store.update(({light})=>{
      const source = light.sources[light.selected];
      source.on = !source.on;
    }));
    const remove = button(store,'Remove',()=>store.update(({light})=>{
      if (light.sources.length === 1) return;
      light.sources.splice(light.selected,1);
      light.selected = Math.min(light.selected,light.sources.length-1);
    }));
    this.controls = h('div',{class:'light-controls'},toggle,bank,add,
      h('div',{class:'light-actions'},this.flip,power,remove));
    show(false);
    watch(store,({light})=>{
      picks.forEach((pick,i)=>{
        const source = light.sources[i];
        pick.hidden = !source;
        if (!source) return;
        const label = (i+1)+' · '+source.type+(source.on?'':' · Off');
        if (pick.textContent !== label) pick.textContent = label;
        pick.setAttribute('aria-pressed',String(i===light.selected));
        pick.style.setProperty('--lamp',source.color);
      });
      add.disabled = light.sources.length >= MAX_LIGHTS;
      remove.disabled = light.sources.length === 1;
      const label = light.sources[light.selected].on ? 'Turn off' : 'Turn on';
      if (power.textContent !== label) power.textContent = label;
      this.update();
    });
  }

  private get follows() {
    return (this.store.get().skirtDisplay ?? SKIRT_DISPLAY_DEFAULTS).followLight;
  }

  private direction(source: SourceIndex) {
    const s = this.store.get().light.sources[source];
    const v = lightDirection(s.azimuth, s.elevation, new Vector3());
    if (!this.follows) v.applyQuaternion(this.camera().quaternion.clone().invert());
    if (Math.abs(v.z) > 1e-6) this.side[source] = Math.sign(v.z);
    return v;
  }

  private setDirection(source: SourceIndex, v: Vector3) {
    if (!this.follows) v.applyQuaternion(this.camera().quaternion);
    const angles = lightAngles(v);
    this.store.update(s => {
      Object.assign(s.light.sources[source], angles);
    });
  }

  private get radius() {
    return Math.min(this.overlay.clientWidth, this.overlay.clientHeight) * .355;
  }

  private makeHandle(source: SourceIndex, number: number) {
    const lamp = h('button', { type:'button', class:'light-lamp', 'aria-label':'Move light ' + number }, String(number));
    const beam = h('div', { class:'light-beam' });
    this.overlay.append(beam, lamp);
    let drag: { id: number; x: number; y: number; sign: number } | undefined;
    lamp.onpointerdown = e => {
      if (drag || e.button !== 0) return;
      e.preventDefault();
      this.store.update(s=>{s.light.selected=source;});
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
    lamp.onclick = e => { if (!e.detail) this.store.update(s=>{s.light.selected=source;}); };
    const cancel=()=>{const id=drag?.id;drag=undefined;if(id!==undefined&&lamp.hasPointerCapture(id))lamp.releasePointerCapture(id)};
    return { lamp, beam, cancel };
  }

  cancelPointers(){for(const h of this.handles)h.cancel()}

  update() {
    if (this.overlay.hidden) return;
    const s = this.store.get(), radius = this.radius;
    const placed: [number,number][] = [];
    const width = this.overlay.clientWidth, height = this.overlay.clientHeight;
    this.handles.forEach(({lamp,beam},i) => {
      const source = s.light.sources[i];
      if (lamp.hidden !== !source?.on) lamp.hidden = beam.hidden = !source?.on;
      if (!source?.on) return;
      const v = this.direction(i);
      const x = v.x*radius, y = -v.y*radius;
      let left=x, top=y;
      for (let k=0;k<90 && placed.some(([a,b])=>Math.hypot(left-a,top-b)<43);k++) {
        const r = 46*(1+Math.floor(k/12));
        left = MathUtils.clamp(x+Math.cos(k*2.4)*r,22-width/2,width/2-22);
        top = MathUtils.clamp(y+Math.sin(k*2.4)*r,42-height/2,height/2-50);
      }
      placed.push([left,top]);
      const side = this.side[i] < 0 ? 'Back' : 'Front';
      const selected = i===s.light.selected;
      lamp.classList.toggle('selected',selected);
      const title = 'Light '+(i+1)+' · '+side;
      if (lamp.title !== title) lamp.title = title;
      lamp.style.borderColor = source.color;
      beam.style.setProperty('--ray',source.color);
      lamp.style.transform = 'translate(-50%,-50%) translate('+left+'px,'+top+'px)';
      beam.style.transform = 'translateY(-50%) rotate('+Math.atan2(top,left)+'rad)';
      const length = Math.hypot(left,top);
      beam.style.width = length+'px';
      const spread = source.type==='Spot' ? .15+source.cone/145 : source.type==='Point' ? .62 : .38;
      beam.style.height = Math.min(125,length*spread)+'px';
      beam.classList.toggle('behind',side==='Back');
      beam.style.opacity = String(Math.min(1,Math.sqrt(source.intensity/2))*(selected ? .92 : .65));
    });
  }
}
