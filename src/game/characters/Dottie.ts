import * as THREE from 'three';
import { angleDiff, clamp, damp, PLAYER } from '../config';
import type { Particles } from '../fx/Particles';
import { prop } from '../world/Builder';
import type { ActionAnim } from '../world/layout';
import { surface } from '../world/materials';
import { Actor, clothTexture, Spring } from './Actor';

export type DottieAnim = 'idle' | 'walk' | 'run' | 'crouch' | 'hide' | 'fear' | 'buried' | 'cheer' | ActionAnim;
type Tool = 'broom' | 'mop' | 'vacuum' | 'sponge' | 'cloth' | 'iron' | 'duster' | 'spoon';
const TOOL: Partial<Record<DottieAnim, Tool>> = { sweep: 'broom', mop: 'mop', vacuum: 'vacuum', wash: 'sponge', scrub: 'sponge', wipe: 'cloth', iron: 'iron', dust: 'duster', cook: 'spoon' };
/** Metres covered by one full cycle (two steps) of each gait. Has to match art/dottie_clips.py. */
const STRIDE = { walk: 0.52 / 0.6, run: 0.62 / 0.36, sneak: 0.4 / 0.66 };
const dots = () => clothTexture(128, 128, (g) => { g.fillStyle = '#1f7f7c'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fbf3e2'; for (const [x, y] of [[32, 32], [96, 96]]) { g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); } });

/** A hanging cloth one unit wide: sags between the hands and ripples toward the hem. */
function drape() {
  const g = new THREE.PlaneGeometry(1, 0.3, 24, 14).translate(0, -0.15, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = -p.getY(i) / 0.3; p.setY(i, p.getY(i) - 0.045 * (1 - 4 * x * x)); p.setZ(i, (0.008 + 0.028 * k) * Math.sin(x * 17 + k) + 0.03 * k); }
  g.computeVertexNormals(); return g;
}

/** The player character: big hair, bigger eyes, yellow rubber gloves. Modelled in art/dottie.py. */
export class Dottie {
  readonly rig = new Actor('dottie', { dress: dots() });
  anim: DottieAnim = 'idle';
  speed = 0;
  fear = 0;
  /** Seen through her own eyes: gloves up where the camera can see them. */
  first = false;
  /** Walking backwards. */
  back = false;
  fx: Particles | null = null;
  /** World position her eyes are drawn to, if any. */
  look: THREE.Vector3 | null = null;
  /** Hangs between her hands while she folds. */
  private sheet = new THREE.Mesh(drape(), surface({ kind: 'fabric', color: 0xa9bfcc, side: THREE.DoubleSide })); private w = new THREE.Vector3();
  private tools = {} as Record<Tool, THREE.Object3D>;
  private blink = 2; private bored = 6; private half = 0; private gaze = { x: 0, y: 0, t: 0 }; private head = { x: 0, y: 0 };
  private bun = new Spring(190, 9); private lastY = 0; private v = new THREE.Vector3();

  constructor() {
    const r = this.rig, H = r.handAxes('hand_R'), grip = H.fingers.clone().multiplyScalar(0.085).addScaledVector(H.palm, 0.03);
    const stick = (fn: Parameters<typeof prop>[0]) => { const m = prop(fn); r.mount('prop', m); return m; };
    // Hand tools are drawn with x out of the palm, y back up the arm and z toward the thumb.
    const hand = (fn: Parameters<typeof prop>[0]) => { const m = prop(fn); r.mount('hand_R', m, grip, H.matrix); return m; };
    const t = this.tools;
    t.broom = stick((b) => {
      b.cyl(0, 0.2, 0, 0.0125, 0.0125, 0.98, '#c79a5a', { seg: 12 }); b.box(0, 0.17, 0, 0.27, 0.055, 0.075, '#b5322f', { r: 0.02 }); b.cyl(0, 0.2, 0, 0.02, 0.028, 0.08, '#c9d0d0', { seg: 14 });
      for (let i = 0; i < 26; i++) { const x = (i % 13) / 12 - 0.5, z = i < 13 ? -0.016 : 0.016; b.cyl(x * 0.27, 0, z * 1.2, 0.011, 0.017, 0.19, i % 3 ? '#dcb45c' : '#c39a45', { rz: -x * 0.5, rx: -z * 5, seg: 6, m: 'fabric' }); }
    });
    t.mop = stick((b) => {
      b.cyl(0, 0.12, 0, 0.0125, 0.0125, 1.02, '#7fa9c9', { seg: 12, m: 'paint' }); b.cyl(0, 0.13, 0, 0.03, 0.05, 0.06, '#c9d0d0', { seg: 16 });
      for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.03 + 0.075 * Math.sqrt(i / 26); b.sph(Math.cos(a) * q, 0.07, Math.sin(a) * q, 0.017, i % 3 ? '#efe6d0' : '#cfc3a4', { sy: 4.6, rz: Math.cos(a) * q * 6, rx: -Math.sin(a) * q * 6, seg: 3, m: 'fabric' }); }
    });
    t.vacuum = stick((b) => {
      b.box(0, 0.01, 0.07, 0.32, 0.09, 0.22, '#c4473a', { r: 0.035, m: 'gloss' }); b.box(0, 0.035, 0.185, 0.3, 0.03, 0.02, '#c9d0d0'); b.cyl(0, 0.08, 0.02, 0.07, 0.095, 0.1, '#c4473a', { m: 'gloss' });
      for (const s of [-1, 1]) b.cyl(s * 0.165, 0, 0, 0.035, 0.035, 0.03, '#1f1a1d', { rz: Math.PI / 2 }); b.sph(0, 0.05, 0.19, 0.022, '#ffe9b0', { m: 'gloss' });
      const lean = -0.225; b.sph(0, 0.42, -0.085, 0.09, '#2f6764', { sy: 2.6, rx: lean }); b.cyl(0, 0.13, -0.14, 0.011, 0.011, 0.9, '#c9d0d0', { rx: lean, seg: 12 }); b.cyl(0, 0.93, -0.235, 0.017, 0.017, 0.16, '#1f1a1d', { rx: lean, seg: 14 });
    });
    t.sponge = hand((b) => { b.box(0.018, -0.03, 0, 0.034, 0.062, 0.11, '#ffd84a', { r: 0.012, m: 'fabric' }); b.box(0.038, -0.03, 0, 0.012, 0.062, 0.11, '#5f9a52', { r: 0.005, m: 'fabric' }); });
    t.cloth = hand((b) => { b.box(0.016, -0.075, 0, 0.014, 0.15, 0.17, '#e8a24a', { r: 0.006, m: 'fabric' }); b.box(0.004, -0.02, 0.07, 0.03, 0.05, 0.06, '#e8a24a', { r: 0.012, rx: 0.5, m: 'fabric' }); });
    t.iron = hand((b) => { // sole plate faces away from the palm, nose toward the thumb
      b.cyl(0, -0.075, 0, 0.0135, 0.0135, 0.15, '#1f1a1d', { rx: Math.PI / 2, seg: 14 }); for (const s of [-0.06, 0.07]) b.box(0.03, -0.014, s, 0.06, 0.026, 0.02, '#1f1a1d', { r: 0.006 });
      const g = new THREE.Shape(); g.moveTo(-0.05, -0.1); g.lineTo(0.05, -0.1); g.quadraticCurveTo(0.058, 0.05, 0, 0.14); g.quadraticCurveTo(-0.058, 0.05, -0.05, -0.1);
      const plate = (x: number, d: number, k: number, c: string) => b.add(new THREE.ExtrudeGeometry(g, { depth: d, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 14 }).scale(k, k, 1).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))), x, 0, 0, c);
      plate(0.058, 0.03, 0.88, '#c4473a'); plate(0.092, 0.012, 1, '#c9d0d0');
    });
    const along = (dir: THREE.Vector3) => { const g = new THREE.Group(), m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.clone().negate(), new THREE.Vector3(0.01, 1, 0.02)); r.mount('hand_R', g, grip, m); return g; };
    const rod = (dir: THREE.Vector3, fn: Parameters<typeof prop>[0]) => { const g = along(dir), m = prop(fn); m.rotation.x = Math.PI / 2; g.add(m); return g; }; // +y of the drawing runs along dir
    const mix = (f: number, p: number, th: number) => H.fingers.clone().multiplyScalar(f).addScaledVector(H.palm, p).addScaledVector(H.thumb, th).normalize();
    t.duster = rod(mix(0.95, 0.15, 0.45), (b) => { b.cyl(0, -0.09, 0, 0.009, 0.011, 0.26, '#6e4326', { seg: 12 }); b.cyl(0, 0.15, 0, 0.016, 0.012, 0.03, '#cfa046', { seg: 14 }); for (let i = 0; i < 34; i++) { const a = i * 2.4, u = i / 34, q = 0.03 + 0.03 * Math.sin(u * 3); b.sph(Math.cos(a) * q, 0.19 + u * 0.17, Math.sin(a) * q, 0.02, i % 3 ? '#e78fae' : '#f7c6d6', { sy: 2.3, rz: -Math.cos(a) * 0.6, rx: Math.sin(a) * 0.6, seg: 3, m: 'fabric' }); } });
    t.spoon = rod(mix(0.84, 0, -0.54), (b) => { b.cyl(0, -0.12, 0, 0.0085, 0.0085, 0.3, '#a5703f', { seg: 12 }); b.sph(0, 0.2, 0, 0.026, '#a5703f', { sy: 1.4, sz: 0.4 }); });
    for (const k in t) t[k as Tool].visible = false;
    this.sheet.castShadow = this.sheet.receiveShadow = true; this.sheet.visible = false; this.sheet.frustumCulled = false; r.root.add(this.sheet);
    r.play({ idle: 1 }); r.update(0, 100);
  }

  /** World position of a point between her eyes, just clear of her nose. */
  eye(v: THREE.Vector3) { const y = this.rig.root.rotation.y; this.rig.bone('head').getWorldPosition(v); v.x += Math.sin(y) * 0.075; v.z += Math.cos(y) * 0.075; v.y += 0.15; return v; }
  /** One-off gestures. */
  act(a: 'reach' | 'climb') { this.rig.shot(a, a === 'climb' ? 16 : 12); }
  /** World position of the business end of whatever she is holding. */
  toolTip(v: THREE.Vector3) { const k = TOOL[this.anim]; return (k ? this.tools[k] : this.rig.bone('hand_R')).getWorldPosition(v); }

  /** Returns true on the frame a foot lands. */
  update(dt: number, t: number, busy = 1): boolean {
    const r = this.rig, a = this.anim, sp = this.speed, moving = a === 'walk' || a === 'run' || (a === 'crouch' && sp > 0.2);
    const fp = this.first, W = fp ? 'fpwalk' : 'walk', R = fp ? 'fprun' : 'run', dir = this.back ? -1 : 1;
    let stepped = false;
    if (moving) {
      if ((r.busy === 'reach' || r.busy === 'climb') && sp > 1) r.stopShot();
      if (a === 'crouch') r.play({ sneak: 1 }, (dir * sp) / STRIDE.sneak, true);
      else { // a brisk walk already borrows from the run
        const k = clamp((sp - 1.1) / (PLAYER.run - 1.1), 0, 1), run = a === 'run' ? 0.97 : Math.min(0.55, k * 1.25); // walk keeps a sliver, so its phase can count footsteps
        r.play({ [W]: 1 - run, [R]: run }, (dir * sp) / (STRIDE.walk + (STRIDE.run - STRIDE.walk) * run), true);
      }
    } else if (fp && (a === 'idle' || a === 'fear')) r.play({ fpidle: 1 });
    else if (a === 'idle') { r.play({ idle: 1 }); if ((this.bored -= dt) < 0) { this.bored = 7 + Math.random() * 8; if (!r.busy) r.shot('fidget', 7); } }
    else r.play({ [a]: 1 }, a === 'hide' || a === 'fear' || a === 'buried' || a === 'cheer' || a === 'crouch' ? 1 : busy);
    if (a !== 'idle' || fp) { this.bored = Math.max(this.bored, 4); if (r.busy === 'fidget') r.stopShot(); }
    r.update(dt, a === 'run' || a === 'walk' ? 14 : 9);
    if (moving && sp > 0.3) { const h = Math.floor(r.phaseOf(a === 'crouch' ? 'sneak' : W) * 2); stepped = h !== this.half; this.half = h; }

    const tool = r.busy ? undefined : TOOL[a];
    for (const k in this.tools) this.tools[k as Tool].visible = k === tool;
    this.sheet.visible = a === 'fold' && !r.busy;
    if (this.sheet.visible) { // stretched from palm to palm, so it narrows as her hands meet
      r.root.updateWorldMatrix(true, false); const s = this.sheet, L = r.root.worldToLocal(r.bone('fingers_L').getWorldPosition(this.v)), R = r.root.worldToLocal(r.bone('fingers_R').getWorldPosition(this.w));
      s.position.addVectors(L, R).multiplyScalar(0.5); s.position.y += 0.012; s.position.z += 0.02; L.sub(R); s.scale.set(Math.max(0.12, L.length()) + 0.05, 1, 1); s.rotation.set(0, -Math.atan2(L.z, L.x), Math.asin(clamp(L.y / (L.length() || 1), -0.6, 0.6)));
    }
    this.expression(dt, t);
    return stepped;
  }

  private expression(dt: number, t: number) {
    const r = this.rig, a = this.anim, fr = this.fear, g = this.gaze, happy = a === 'cheer', working = a in TOOL || a === 'tidy' || a === 'gather' || a === 'fold' || a === 'press';
    // Eyes dart about on their own, or lock on to trouble. The head follows part of the way.
    if ((g.t -= dt) < 0) { g.t = (fr > 0.4 ? 0.35 : 1.2) + Math.random() * (fr > 0.4 ? 0.6 : 2.2); g.x = (Math.random() - 0.5) * (0.5 + fr * 0.7); g.y = (Math.random() - 0.5) * 0.25; }
    let ex = working ? 0 : g.x, ey = working ? 0.18 : g.y, hy = 0;
    if (this.look && !working && a !== 'buried' && a !== 'cheer' && a !== 'run') {
      const p = r.root.position, yaw = angleDiff(r.root.rotation.y, Math.atan2(this.look.x - p.x, this.look.z - p.z));
      if (Math.abs(yaw) < 2.2) { hy = clamp(yaw, -1.05, 1.05) * clamp(fr * 1.6 + 0.25, 0, 0.9); ex = clamp(yaw - hy, -0.5, 0.5); ey = -0.05; }
    }
    this.head.y = damp(this.head.y, hy, 7, dt); this.head.x = damp(this.head.x, ex, 22, dt);
    if (Math.abs(this.head.y) > 0.003) r.turn('head', 0, this.head.y, 0, true);
    for (const s of ['L', 'R']) r.turn(`eye_${s}`, ey, this.head.x);
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.4 + Math.random() * 3.2;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.13) * Math.PI) : 0, lid = a === 'buried' ? 0.5 + 0.2 * Math.sin(t * 3) : happy ? 0.5 : (working ? 0.42 : 0.24) - fr * 0.4;
    for (const s of ['L', 'R']) r.turn(`lid_${s}`, lid + (1.42 - lid) * shut);
    for (const [s, k] of [['L', 1], ['R', -1]] as const) r.turn(`brow_${s}`, -fr * 0.16 - (happy ? 0.12 : 0), 0, -k * fr * 0.42);
    r.mouth({ scared: happy ? 0 : clamp(fr * 1.3 - 0.2, 0, 1), smile: happy ? 1 : a === 'cook' || a === 'dust' ? 0.35 : 0, open: a === 'buried' ? 0.5 + 0.3 * Math.sin(t * 7) : happy ? 0.25 : r.busy === 'fidget' ? 0.12 : 0 }, dt);
    const y = r.bone('hips').getWorldPosition(this.v).y, vy = dt > 0 ? clamp((y - this.lastY) / dt, -2, 2) : 0; this.lastY = y;
    r.turn('bun', this.bun.update(vy * 0.5, dt));
  }
  dispose() { this.rig.dispose(); }
}
