import * as THREE from 'three';
import { damp } from '../config';
import { prop } from '../world/Builder';
import { Rig } from './Rig';

export type HaroldAnim = 'sit' | 'idle' | 'walk' | 'stomp' | 'chase' | 'look' | 'check' | 'gasp' | 'tantrum' | 'smug';

/** The antagonist: barrel belly, tiny legs, enormous moustache, one emotion. */
export class Harold {
  readonly rig = new Rig({ hipY: 0.72, torso: 0.68, shoulder: 0.36, upperArm: 0.33, foreArm: 0.32, hipW: 0.17, thigh: 0.35, shin: 0.35 });
  anim: HaroldAnim = 'idle';
  anger = 0;
  speed = 0;
  phase = 0;
  readonly flashlight = new THREE.SpotLight(0xfff0c4, 0, 11, 0.46, 0.55, 1.1);
  private torch: THREE.Mesh;
  private head: THREE.Mesh; private headMat: THREE.MeshLambertMaterial;
  private browL: THREE.Mesh; private browR: THREE.Mesh; private mouth: THREE.Mesh; private pupils = new THREE.Group(); private lids: THREE.Mesh;
  private steam: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[] = [];
  private mark: Record<'!' | '?' | 'z', THREE.Sprite>;

  constructor() {
    const r = this.rig, skin = '#e0a07a', vest = '#ece4cf', pants = '#59708a', stripe = '#c9d3d8', hair = '#2c211d';
    r.skin('hips', (b) => { b.sph(0, 0, 0, 0.36, pants, { sy: 0.62, seg: 18 }); b.torus(0, 0.12, 0, 0.36, 0.035, '#4a2b1b', { rx: Math.PI / 2, seg: 24 }); b.box(0, 0.08, 0.37, 0.1, 0.08, 0.03, '#cfa046'); });
    r.skin('torso', (b) => {
      b.sph(0, 0.26, 0.08, 0.42, vest, { sy: 0.92, seg: 22 }); b.sph(0, 0.5, 0, 0.34, vest, { sy: 0.62, sx: 1.1, seg: 18 }); b.sph(0, 0.14, 0.32, 0.13, '#cbb98c', { sy: 0.7, sz: 0.9 }); b.sph(0.14, 0.3, 0.42, 0.05, '#b5532c', { sz: 0.6 }); b.sph(-0.1, 0.4, 0.375, 0.035, '#c98f3d', { sz: 0.6 });
      b.sph(0, 0.62, 0.06, 0.2, skin, { sy: 0.7 }); for (let i = 0; i < 5; i++) b.sph(-0.06 + i * 0.03, 0.64 + (i % 2) * 0.03, 0.2, 0.018, hair, { seg: 5 }); b.cyl(0, 0.6, 0, 0.14, 0.17, 0.14, skin);
      for (const s of [-1, 1]) b.box(s * 0.13, 0.3, -0.34, 0.03, 0.5, 0.03, '#a8443a', { rx: 0.25 });
    });
    this.headMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.head = r.skin('head', (b) => {
      b.sph(0, 0.2, 0, 0.225, skin, { sy: 1.12, seg: 20 }); b.sph(0, 0.09, 0.05, 0.19, skin, { sy: 0.75, sx: 1.15 }); b.sph(0, 0.19, 0.245, 0.065, '#d9835c', { sx: 1.15 });
      for (const s of [-1, 1]) { b.sph(s * 0.235, 0.19, 0, 0.055, skin, { sx: 0.5 }); b.sph(s * 0.19, 0.27, -0.06, 0.09, hair, { sy: 1.1 }); b.sph(s * 0.085, 0.115, 0.225, 0.075, hair, { sx: 1.35, sy: 0.55, rz: s * -0.25 }); b.sph(s * 0.185, 0.085, 0.19, 0.04, hair, { sy: 0.7 }); b.sph(s * 0.085, 0.255, 0.18, 0.055, '#fffdf4', { sz: 0.55 }); }
      for (let i = 0; i < 4; i++) b.cyl(-0.08 + i * 0.05, 0.43 - Math.abs(i - 1.5) * 0.01, 0.0, 0.007, 0.007, 0.3, hair, { rx: 1.35, rz: 0.4, seg: 5 });
    });
    this.head.material = this.headMat;
    for (const [sh, el] of [['shL', 'elL'], ['shR', 'elR']] as const) {
      r.skin(sh, (b) => { b.sph(0, 0, 0, 0.115, skin); b.cyl(0, -0.33, 0, 0.1, 0.085, 0.33, skin); });
      r.skin(el, (b) => { b.sph(0, 0, 0, 0.088, skin); b.cyl(0, -0.28, 0, 0.095, 0.07, 0.28, skin); b.sph(0, -0.33, 0, 0.1, skin, { sy: 1.05 }); for (let i = 0; i < 6; i++) b.sph(Math.cos(i) * 0.085, -0.1 - (i % 3) * 0.05, Math.sin(i) * 0.085, 0.014, hair, { seg: 5 }); });
    }
    for (const [hp, kn] of [['hipL', 'knL'], ['hipR', 'knR']] as const) {
      r.skin(hp, (b) => { b.cyl(0, -0.35, 0, 0.17, 0.13, 0.36, pants); for (let i = 0; i < 5; i++) b.box(Math.cos(i * 1.26) * 0.142, -0.33, Math.sin(i * 1.26) * 0.142, 0.022, 0.31, 0.022, stripe); });
      r.skin(kn, (b) => { b.sph(0, 0, 0, 0.13, pants); b.cyl(0, -0.27, 0, 0.13, 0.14, 0.27, pants); b.cyl(0, -0.32, 0, 0.055, 0.055, 0.08, skin); b.box(0, -0.37, 0.08, 0.18, 0.11, 0.36, '#8c2f39', { r: 0.05 }); b.sph(0, -0.28, 0.17, 0.055, '#e4d6b0'); });
    }
    const h = r.j.head, brow = () => prop((b) => { b.box(0, 0, 0, 0.14, 0.045, 0.05, hair, { r: 0.018 }); }, false);
    this.browL = brow(); this.browR = brow(); this.browL.position.set(0.085, 0.33, 0.2); this.browR.position.set(-0.085, 0.33, 0.2);
    for (const s of [-1, 1]) { const p = prop((b) => { b.sph(0, 0, 0, 0.02, '#1d1512', { sz: 0.5 }); }, false); p.position.set(s * 0.08, 0.255, 0.21); this.pupils.add(p); }
    this.lids = prop((b) => { for (const s of [-1, 1]) b.sph(s * 0.085, 0.255, 0.182, 0.058, '#c98a66', { sz: 0.6 }); }, false);
    this.mouth = prop((b) => { b.sph(0, 0, 0, 0.07, '#4a1518', { sz: 0.5 }); b.box(0, 0.015, 0.025, 0.08, 0.025, 0.02, '#f2ead6'); }, false); this.mouth.position.set(0, 0.035, 0.205);
    h.add(this.browL, this.browR, this.pupils, this.lids, this.mouth);
    for (let i = 0; i < 10; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); s.visible = false; h.add(s); this.steam.push(s); }

    this.torch = prop((b) => { b.cyl(0, 0, 0, 0.03, 0.03, 0.2, '#1f1a1d', { rx: Math.PI / 2 }); b.cyl(0, 0, 0.12, 0.055, 0.035, 0.07, '#cfa046', { rx: Math.PI / 2 }); b.cyl(0, 0.02, 0.165, 0.045, 0.045, 0.02, '#fff6d0', { rx: Math.PI / 2 }); });
    this.torch.position.set(-0.36, 1.2, 0.5); this.torch.visible = false;
    this.flashlight.position.set(-0.3, 1.35, 0.55); this.flashlight.target.position.set(0, 0.55, 5);
    this.flashlight.visible = false;
    r.root.add(this.torch, this.flashlight, this.flashlight.target);
    this.mark = { '!': sprite('!', '#ff4a36'), '?': sprite('?', '#ffc94a'), z: sprite('Z', '#d8e6ff') };
    for (const k in this.mark) { const s = this.mark[k as '!']; s.position.y = 2.3; s.visible = false; r.root.add(s); }
  }

  setMark(m: '' | '!' | '?' | 'z') { for (const k in this.mark) this.mark[k as '!'].visible = k === m; }
  setTorch(on: boolean) { this.torch.visible = on; this.flashlight.intensity = on ? 34 : 0; }

  update(dt: number, t: number): boolean {
    const r = this.rig, a = this.anim, before = Math.floor(this.phase / Math.PI);
    this.phase += (this.speed * Math.PI * dt) / (a === 'chase' ? 0.8 : 0.62);
    const stepped = this.speed > 0.25 && Math.floor(this.phase / Math.PI) !== before;
    const p = this.phase, s = Math.sin(p);
    r.clear();
    r.set('shL', 0.05, 0, 0.35); r.set('shR', 0.05, 0, -0.35); r.set('elL', -0.4); r.set('elR', -0.4);
    switch (a) {
      case 'sit': { const br = Math.sin(t * 1.6); r.set('hipL', -1.5, 0, 0.12); r.set('hipR', -1.5, 0, -0.12); r.set('knL', 1.35); r.set('knR', 1.35); r.set('torso', -0.2 + br * 0.04); r.set('head', 0.35 + br * 0.09, 0, 0.18); r.set('shL', -0.6, 0, 0.35); r.set('shR', -0.6, 0, -0.35); r.set('elL', -0.7); r.set('elR', -0.7); r.lift(0, -0.18); break; }
      case 'idle': r.set('torso', Math.sin(t * 2) * 0.02); r.set('head', 0, Math.sin(t * 0.8) * 0.4); break;
      case 'walk': r.stride(p, 0.5, 0.35, 0.04); r.set('shL', s * 0.35, 0, 0.4); r.set('shR', -s * 0.35, 0, -0.4); r.set('elL', -0.45); r.set('elR', -0.45); r.set('torso', 0.02, s * 0.1, Math.cos(p) * 0.09); r.set('head', 0.05, -s * 0.1); break;
      case 'stomp': r.stride(p, 0.65, 0.6, 0.06); r.set('elL', -0.9); r.set('elR', -0.9); r.set('torso', 0.18, s * 0.12, Math.cos(p) * 0.07); r.set('head', -0.05, Math.sin(t * 2.2) * 0.45); break;
      case 'chase': { r.stride(p, 0.9, 0.2, 0.1); const w = Math.sin(t * 15) * 0.14; r.set('shL', -1.55 + w, 0, 0.15); r.set('shR', -1.55 - w, 0, -0.15); r.set('elL', -0.35); r.set('elR', -0.35); r.set('torso', 0.3, s * 0.12, Math.cos(p) * 0.12); r.set('head', -0.25); break; }
      case 'look': r.set('torso', 0.12, Math.sin(t * 1.9) * 0.5); r.set('head', 0.05, Math.sin(t * 1.9) * 0.75); r.set('shR', -2.0, 0, 0.55); r.set('elR', -1.5); r.set('shL', 0.3, 0, 0.6); r.set('elL', -1.5, 0, -0.6); break;
      case 'check': { const k = Math.sin(t * 8) * 0.1; r.set('torso', 0.45); r.set('head', -0.15, Math.sin(t * 5) * 0.3); r.set('shL', -1.4 + k, 0, 0.5); r.set('shR', -1.4 - k, 0, -0.5); r.set('elL', -0.4); r.set('elR', -0.4); r.set('knL', 0.35); r.set('knR', 0.35); r.set('hipL', -0.35); r.set('hipR', -0.35); r.lift(0, -0.04); break; }
      case 'gasp': r.set('torso', -0.22); r.set('head', -0.1); r.set('shL', -1.2, 0, 0.9); r.set('shR', -1.2, 0, -0.9); r.set('elL', -1.0); r.set('elR', -1.0); r.lift(0, Math.abs(Math.sin(t * 16)) * 0.1); break;
      case 'tantrum': { const st = Math.sin(t * 15); r.set('hipL', -Math.max(0, st) * 1.1); r.set('hipR', -Math.max(0, -st) * 1.1); r.set('knL', Math.max(0, st) * 1.2); r.set('knR', Math.max(0, -st) * 1.2); r.set('shL', -2.7 + st * 0.3, 0, 0.5); r.set('shR', -2.7 - st * 0.3, 0, -0.5); r.set('elL', -0.7); r.set('elR', -0.7); r.set('head', -0.2, Math.sin(t * 22) * 0.2); r.lift(0, Math.abs(st) * 0.1); break; }
      case 'smug': r.set('shL', -0.7, 0, -0.35); r.set('shR', -0.7, 0, 0.35); r.set('elL', -1.5, 0, -0.9); r.set('elR', -1.5, 0, 0.9); r.set('torso', -0.12); r.set('head', -0.1, 0, Math.sin(t * 3) * 0.08); if (Math.sin(t * 9) > 0) r.set('hipR', -0.2); break;
    }
    if (this.torch.visible && a !== 'sit') { r.set('shR', -1.15, 0, -0.1); r.set('elR', -0.35); }
    r.update(dt, a === 'chase' ? 16 : 10);

    const an = this.anger, sit = a === 'sit';
    this.headMat.color.setRGB(1 + an * 0.25, 1 - an * 0.5, 1 - an * 0.55);
    this.browL.rotation.z = 0.12 + an * 0.45; this.browR.rotation.z = -this.browL.rotation.z; this.browL.position.y = this.browR.position.y = 0.335 - an * 0.025;
    this.lids.scale.y = damp(this.lids.scale.y, sit ? 1.02 : 0.001, 9, dt); this.lids.visible = this.lids.scale.y > 0.1;
    const shout = a === 'tantrum' || a === 'chase' || a === 'gasp' ? 0.75 + Math.sin(t * 17) * 0.35 : sit ? 0.35 + Math.sin(t * 1.6) * 0.25 : 0.14;
    this.mouth.scale.set(1, damp(this.mouth.scale.y, shout, 14, dt), 1);
    this.steam.forEach((m, i) => {
      m.visible = an > 0.75; if (!m.visible) return;
      const k = (t * 1.6 + i * 0.2) % 1, side = i % 2 ? 1 : -1;
      m.position.set(side * (0.25 + k * 0.45), 0.2 + k * 0.28, 0); m.scale.setScalar(0.4 + k * 1.3); m.material.opacity = 0.75 * (1 - k);
    });
    const bob = 2.3 + Math.sin(t * 5) * 0.05; for (const k in this.mark) this.mark[k as '!'].position.y = sit ? bob - 0.35 : bob;
    return stepped;
  }
}

function sprite(ch: string, color: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; g.font = '110px "Bowlby One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 16; g.strokeStyle = '#1b1420'; g.lineJoin = 'round'; g.strokeText(ch, 64, 68); g.fillStyle = color; g.fillText(ch, 64, 68);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  s.scale.setScalar(0.5); return s;
}

