import * as THREE from 'three';
import { damp } from '../config';
import { MAT, prop } from '../world/Builder';
import type { ActionAnim } from '../world/layout';
import { Rig } from './Rig';

export type DottieAnim = 'idle' | 'walk' | 'run' | 'crouch' | 'hide' | 'fear' | 'buried' | 'cheer' | ActionAnim;
type Tool = 'broom' | 'mop' | 'vacuum' | 'sponge' | 'cloth' | 'iron' | 'duster' | 'spoon';
const TOOL: Partial<Record<DottieAnim, Tool>> = { sweep: 'broom', mop: 'mop', vacuum: 'vacuum', wash: 'sponge', scrub: 'sponge', wipe: 'cloth', iron: 'iron', dust: 'duster', cook: 'spoon' };

/** The player character: big hair, bigger eyes, yellow rubber gloves. */
export class Dottie {
  readonly rig = new Rig({ hipY: 0.78, torso: 0.42, shoulder: 0.185, upperArm: 0.24, foreArm: 0.24, hipW: 0.085, thigh: 0.38, shin: 0.38 });
  anim: DottieAnim = 'idle';
  phase = 0;
  speed = 0;
  fear = 0;
  private face = { eyes: new THREE.Group(), pupils: new THREE.Group(), mouth: new THREE.Mesh(), browL: new THREE.Mesh(), browR: new THREE.Mesh() };
  private tools = {} as Record<Tool, THREE.Object3D>;
  private blink = 2;

  constructor() {
    const r = this.rig, skin = '#eebc94', dress = '#2f8f8a', dress2 = '#26746f', apron = '#f3e8cf', hair = '#8a3a22', glove = '#f0c23a', shoe = '#b5322f';
    r.skin('hips', (b) => {
      b.cyl(0, -0.4, 0, 0.13, 0.31, 0.45, dress, { seg: 18 }); b.cyl(0, -0.42, 0, 0.305, 0.315, 0.05, dress2, { seg: 18 });
      b.box(0, -0.36, 0.215, 0.27, 0.38, 0.02, apron, { rx: -0.37, r: 0.01 }); b.box(0.02, -0.2, 0.2, 0.13, 0.1, 0.02, '#e07a5f', { rx: -0.37 });
      b.cyl(0, 0.0, 0, 0.135, 0.14, 0.05, apron, { seg: 18 }); for (const s of [-1, 1]) b.sph(s * 0.07, 0.02, -0.16, 0.06, apron, { sz: 0.5 });
    });
    r.skin('torso', (b) => {
      b.cyl(0, 0, 0, 0.165, 0.125, 0.3, dress, { seg: 16, sz: 0.8 }); b.sph(0, 0.29, 0, 0.17, dress, { sy: 0.5, sz: 0.78 });
      b.box(0, 0.06, 0.105, 0.19, 0.24, 0.04, apron, { r: 0.015 }); b.cyl(0, 0.33, 0, 0.05, 0.055, 0.12, skin);
      b.torus(0, 0.36, 0, 0.075, 0.015, '#f7f1e0', { rx: Math.PI / 2 }); for (const s of [-1, 1]) b.sph(s * 0.175, 0.32, 0, 0.09, dress2);
    });
    r.skin('head', (b) => {
      b.sph(0, 0.17, 0, 0.19, skin, { sy: 1.06, seg: 20 }); b.sph(0, 0.23, -0.045, 0.205, hair, { seg: 18 }); b.sph(0, 0.4, -0.08, 0.125, hair); b.sph(0, 0.335, 0.09, 0.1, hair, { sx: 1.5, sy: 0.6 });
      b.torus(0, 0.27, -0.03, 0.207, 0.026, '#e0483a', { rx: 1.25, seg: 40 }); for (const s of [-1, 1]) { b.sph(s * 0.07, 0.42, 0.075, 0.055, '#e0483a', { sx: 1.4, rz: s * 0.5 }); b.sph(s * 0.18, 0.13, -0.02, 0.06, hair, { sy: 1.4 }); b.sph(s * 0.19, 0.12, 0.05, 0.02, '#f7f1e0'); b.sph(s * 0.105, 0.11, 0.145, 0.035, '#e78f78', { sz: 0.35 }); }
      b.sph(0, 0.155, 0.195, 0.026, '#e3a47b');
    });
    for (const [s, sh, el] of [[1, 'shL', 'elL'], [-1, 'shR', 'elR']] as const) {
      r.skin(sh, (b) => { b.cyl(0, -0.24, 0, 0.047, 0.04, 0.24, skin); b.sph(0, -0.03, 0, 0.075, dress2); });
      r.skin(el, (b) => { b.sph(0, 0, 0, 0.041, skin); b.cyl(0, -0.2, 0, 0.05, 0.04, 0.18, glove); b.torus(0, -0.03, 0, 0.045, 0.012, '#d9a51f', { rx: Math.PI / 2 }); b.sph(0, -0.235, 0.01, 0.055, glove, { sy: 1.15 }); b.sph(-s * 0.045, -0.22, 0.03, 0.022, glove); });
    }
    for (const [hp, kn] of [['hipL', 'knL'], ['hipR', 'knR']] as const) {
      r.skin(hp, (b) => { b.cyl(0, -0.38, 0, 0.065, 0.05, 0.38, skin); });
      r.skin(kn, (b) => { b.sph(0, 0, 0, 0.05, skin); b.cyl(0, -0.36, 0, 0.05, 0.036, 0.36, skin); b.cyl(0, -0.345, 0, 0.044, 0.042, 0.07, '#f7f1e0'); b.box(0, -0.4, 0.045, 0.09, 0.075, 0.21, shoe, { r: 0.035 }); });
    }
    const f = this.face, head = r.j.head, at = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
    for (const s of [-1, 1]) {
      f.eyes.add(at(prop((b) => { b.sph(0, 0, 0, 0.052, '#fffdf4', { sy: 1.25, sz: 0.5 }); }, false), s * 0.07, 0, 0));
      f.pupils.add(at(prop((b) => { b.sph(0, 0, 0, 0.026, '#22424a', { sz: 0.4 }); b.sph(0.008, 0.01, 0.009, 0.008, '#ffffff', { seg: 6 }); }, false), s * 0.066, 0, 0.024));
      const brow = prop((b) => { b.box(0, 0, 0, 0.075, 0.018, 0.02, '#6b2a17', { r: 0.008 }); }, false);
      if (s > 0) f.browL = brow; else f.browR = brow;
      head.add(at(brow, s * 0.072, 0.29, 0.175));
    }
    f.eyes.position.set(0, 0.2, 0.158); f.pupils.position.copy(f.eyes.position);
    f.mouth = prop((b) => { b.sph(0, 0, 0, 0.034, '#a32b2b', { sz: 0.4 }); }, false);
    head.add(f.eyes, f.pupils, at(f.mouth, 0, 0.082, 0.17));

    const stick = (fn: Parameters<typeof prop>[0]) => { const g = new THREE.Group(); g.add(prop(fn)); r.body.add(g); return g; };
    const hand = (fn: Parameters<typeof prop>[0]) => { const m = prop(fn); m.position.set(0, -0.26, 0.05); r.j.elR.add(m); return m; };
    this.tools.broom = stick((b) => { b.cyl(0, 0.2, 0, 0.014, 0.014, 1.15, '#c79a5a', { seg: 7 }); b.box(0, 0.02, 0, 0.32, 0.18, 0.07, '#e0b653'); b.box(0, 0.19, 0, 0.26, 0.05, 0.08, '#b5322f'); });
    this.tools.mop = stick((b) => { b.cyl(0, 0.15, 0, 0.014, 0.014, 1.2, '#7fa9c9', { seg: 7 }); for (let i = 0; i < 10; i++) b.cyl(Math.cos(i * 0.63) * 0.09, 0, Math.sin(i * 0.63) * 0.09, 0.02, 0.03, 0.17, i % 2 ? '#efe6d0' : '#d3c7a8', { seg: 6, rz: -Math.cos(i * 0.63) * 0.5, rx: Math.sin(i * 0.63) * 0.5 }); });
    this.tools.vacuum = stick((b) => { b.box(0, 0.02, 0.1, 0.32, 0.13, 0.28, '#c4473a', { r: 0.04 }); b.cyl(0, 0.13, 0, 0.09, 0.12, 0.52, '#2f6764', { rx: -0.35 }); b.cyl(0, 0.58, -0.24, 0.016, 0.016, 0.5, '#c9d0d0', { rx: -0.35, seg: 7 }); });
    this.tools.sponge = hand((b) => { b.box(0, -0.05, 0, 0.12, 0.05, 0.09, '#ffd84a', { r: 0.015 }); b.box(0, -0.065, 0, 0.12, 0.02, 0.09, '#5f9a52'); });
    this.tools.cloth = hand((b) => { b.box(0, -0.05, 0.02, 0.15, 0.03, 0.13, '#7fc0d8', { r: 0.012, rx: 0.2 }); });
    this.tools.iron = hand((b) => { b.box(0, -0.09, 0.02, 0.1, 0.05, 0.2, '#c9d0d0', { r: 0.02 }); b.box(0, -0.03, 0, 0.03, 0.04, 0.14, '#1f1a1d'); });
    this.tools.duster = hand((b) => { b.cyl(0, -0.1, 0.1, 0.01, 0.012, 0.3, '#6e4326', { rx: 1.2, seg: 6 }); for (let i = 0; i < 6; i++) b.sph(Math.sin(i * 2) * 0.04, 0.06 + Math.cos(i * 2) * 0.04, 0.27 + i * 0.015, 0.055, i % 2 ? '#e78fae' : '#f3b9cb', { seg: 7 }); });
    this.tools.spoon = hand((b) => { b.cyl(0, -0.16, 0.02, 0.012, 0.012, 0.3, '#a5703f', { seg: 6 }); });
  }

  /** Returns true on the frame a foot lands. */
  update(dt: number, t: number, busy = 1): boolean {
    const r = this.rig, w = t * 6.5 * busy, a = this.anim;
    const step = a === 'run' ? 0.92 : a === 'crouch' ? 0.5 : 0.62, before = Math.floor(this.phase / Math.PI);
    this.phase += (this.speed * Math.PI * dt) / step;
    const stepped = this.speed > 0.3 && Math.floor(this.phase / Math.PI) !== before;
    r.clear();
    const both = (x: number, el: number, inw = 0.25) => { r.set('shL', x, 0, -inw); r.set('shR', x, 0, inw); r.set('elL', el); r.set('elR', el); };
    const sway = Math.sin(w);
    switch (a) {
      case 'idle': {
        const br = Math.sin(t * 2.1); r.set('torso', 0.02 + br * 0.015); r.set('head', 0, Math.sin(t * 0.6) * 0.35); r.set('shL', 0.05, 0, 0.16 + br * 0.02); r.set('shR', 0.05, 0, -0.16 - br * 0.02); r.set('elL', -0.35); r.set('elR', -0.35); r.lift(0, br * 0.004); break;
      }
      case 'walk': r.stride(this.phase, 0.55, 0.5, 0.025); r.set('elL', -0.5); r.set('elR', -0.5); r.set('torso', 0.05, Math.sin(this.phase) * 0.09); r.set('hips', 0, -Math.sin(this.phase) * 0.12, Math.cos(this.phase) * 0.04); break;
      case 'run': r.stride(this.phase, 0.95, 0.95, 0.075); r.set('elL', -1.6); r.set('elR', -1.6); r.set('torso', 0.32, Math.sin(this.phase) * 0.18); r.set('head', -0.2); break;
      case 'crouch': {
        r.stride(this.phase, Math.min(0.35, this.speed * 0.4), 0.15, 0); const s = Math.sin(this.phase) * Math.min(0.3, this.speed * 0.4);
        r.set('hipL', -1.25 - s); r.set('hipR', -1.25 + s); r.set('knL', 1.75); r.set('knR', 1.75); r.set('torso', 0.55); r.set('head', -0.45, Math.sin(t * 1.4) * 0.3); both(-0.8, -1.5, 0.15); r.lift(0, -0.27); break;
      }
      case 'fear': case 'hide': {
        const sh = Math.sin(t * 46) * 0.03; r.set('torso', -0.1, sh); r.set('head', -0.05, Math.sin(t * 3) * 0.25, sh); both(-1.2, -2.25, 0.32); r.set('hipL', -0.25, 0, -0.06); r.set('hipR', -0.25, 0, 0.06); r.set('knL', 0.5); r.set('knR', 0.5); r.lift(sh * 0.2, -0.04);
        if (a === 'hide') { r.set('hipL', -1.3); r.set('hipR', -1.3); r.set('knL', 1.9); r.set('knR', 1.9); r.lift(0, -0.3); } break;
      }
      case 'wash': r.set('torso', 0.32); r.set('head', 0.2); both(-0.95, -0.55, 0.18); r.set('shR', -0.95 + Math.cos(w * 1.4) * 0.16, 0, 0.18 + sway * 0.2); r.set('elR', -0.55 + sway * 0.12); r.set('hips', 0, sway * 0.05); break;
      case 'cook': r.set('torso', 0.16); r.set('head', 0.25); both(-1.05, -0.7, 0.1); r.set('shR', -1.05 + Math.cos(w) * 0.14, 0, 0.1 + sway * 0.16); r.set('shL', 0, 0, 0.7); r.set('elL', -1.4, 0, -1.2); break;
      case 'scrub': r.set('torso', 0.75); r.set('head', -0.2); r.set('hipL', -1.45); r.set('hipR', -1.1); r.set('knL', 2.1); r.set('knR', 2.2); both(-1.1, -0.2, 0.05); r.set('shR', -1.05 + sway * 0.25, 0, 0.1 + Math.cos(w) * 0.25); r.lift(0, -0.4); break;
      case 'wipe': r.set('torso', -0.03, sway * 0.12); r.set('head', -0.2); r.set('shR', -1.9 + Math.cos(w) * 0.22, 0, sway * 0.4); r.set('elR', -0.35); r.set('shL', -0.2, 0, 0.5); r.set('elL', -1.5, 0, -0.9); r.lift(0, Math.abs(sway) * 0.02); break;
      case 'dust': r.set('torso', -0.08, sway * 0.22); r.set('head', -0.3); r.set('shR', -2.25 + Math.cos(w * 0.5) * 0.45, 0, sway * 0.35); r.set('elR', -0.3 + sway * 0.25); r.set('shL', 0.1, 0, 0.25); break;
      case 'sweep': case 'mop': case 'vacuum': {
        r.set('torso', a === 'vacuum' ? 0.22 : 0.16, sway * 0.28); r.set('head', 0.22); r.set('shL', -1.0 - sway * 0.14, 0, -0.3); r.set('shR', -0.75 + sway * 0.14, 0, 0.32); r.set('elL', -0.75); r.set('elR', -0.65);
        r.set('hipL', -0.2 + sway * 0.12); r.set('hipR', 0.15 - sway * 0.12); r.lift(sway * 0.03, 0); break;
      }
      case 'tidy': r.set('torso', 0.45 + sway * 0.28); r.set('head', 0.05); both(-1.15 - sway * 0.35, -0.35, 0.05); r.set('hipL', -0.35 - sway * 0.15); r.set('hipR', -0.35 - sway * 0.15); r.set('knL', 0.6 + sway * 0.3); r.set('knR', 0.6 + sway * 0.3); r.lift(0, -0.05 - (sway + 1) * 0.035); break;
      case 'fold': { const o = Math.sin(w * 0.55); r.set('torso', 0.2); r.set('head', 0.28); r.set('shL', -1.0, 0, 0.2 + o * 0.42 - 0.2); r.set('shR', -1.0, 0, -0.2 - o * 0.42 + 0.2); r.set('elL', -0.7 - o * 0.3); r.set('elR', -0.7 - o * 0.3); break; }
      case 'iron': r.set('torso', 0.22, sway * 0.16); r.set('head', 0.25); r.set('shR', -0.95, 0, sway * 0.42); r.set('elR', -0.5); r.set('shL', -0.8, 0, -0.1); r.set('elL', -0.6); break;
      case 'press': r.set('torso', 0.35); r.set('shR', -1.25 + Math.max(0, sway) * 0.2, 0, 0.15); r.set('elR', -0.25); r.set('shL', -0.9); r.set('elL', -0.6); break;
      case 'buried': r.set('hipL', -1.5, 0, 0.2); r.set('hipR', -1.5, 0, -0.2); r.set('head', Math.sin(t * 5) * 0.12, 0, Math.sin(t * 4) * 0.28); r.lift(0, -0.72); break;
      case 'cheer': { const h = Math.abs(Math.sin(t * 5)); r.set('shL', -2.9, 0, 0.25 + h * 0.2); r.set('shR', -2.9, 0, -0.25 - h * 0.2); r.set('elL', -0.2); r.set('elR', -0.2); r.set('head', -0.15); r.set('knL', (1 - h) * 0.3); r.set('knR', (1 - h) * 0.3); r.lift(0, h * 0.13); break; }
    }
    if (this.fear > 0.3 && (a === 'walk' || a === 'crouch')) r.set('head', a === 'crouch' ? -0.45 : 0, Math.sin(t * 4) * 0.7);
    r.update(dt, a === 'run' || a === 'walk' ? 18 : 12);

    const tool = TOOL[a];
    for (const k in this.tools) this.tools[k as Tool].visible = k === tool;
    if (a === 'sweep') { this.tools.broom.position.set(sway * 0.3, 0.01, 0.48); this.tools.broom.rotation.set(-0.3, 0, -sway * 0.32); }
    if (a === 'mop') { this.tools.mop.position.set(sway * 0.34, 0.01, 0.52 + Math.cos(w * 2) * 0.05); this.tools.mop.rotation.set(-0.33, 0, -sway * 0.34); }
    if (a === 'vacuum') { this.tools.vacuum.position.set(0, 0, 0.62 + sway * 0.18); this.tools.vacuum.rotation.set(0, 0, 0); }

    const f = this.face, fr = this.fear;
    this.blink -= dt; if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3;
    const lid = this.blink < 0 ? 0.1 : 1, e = 1 + fr * 0.35;
    f.eyes.scale.set(e, e * lid, e); f.pupils.scale.set(e, 1, 1); for (const p of f.pupils.children) p.scale.set(1 - fr * 0.45, lid * (1 - fr * 0.4), 1 - fr * 0.4);
    f.pupils.position.x = damp(f.pupils.position.x, Math.sin(t * 1.3) * 0.01, 8, dt);
    f.pupils.position.z = 0.158 + fr * 0.014; // stay in front of the widened eyes
    f.browL.position.y = f.browR.position.y = 0.29 + fr * 0.035; f.browL.rotation.z = -0.1 - fr * 0.4; f.browR.rotation.z = 0.1 + fr * 0.4;
    const open = a === 'cheer' ? 1.1 : fr; f.mouth.scale.set(a === 'cheer' ? 1.6 : 1.1 - open * 0.2, 0.28 + open * 0.95, 1);
    return stepped;
  }
  dispose() { this.rig.root.traverse((o) => { if (o instanceof THREE.Mesh && o.material !== MAT.solid) (o.material as THREE.Material).dispose(); }); }
}
