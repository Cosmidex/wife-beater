import * as THREE from 'three';
import { angleDiff, clamp, damp } from '../config';
import type { Particles } from '../fx/Particles';
import { prop } from '../world/Builder';
import { Actor, clothTexture, Spring } from './Actor';

export type HaroldAnim = 'sit' | 'idle' | 'walk' | 'stomp' | 'chase' | 'look' | 'check' | 'gasp' | 'tantrum' | 'smug' | 'wheeze' | 'drink' | 'strike';
/** Metres covered by one full cycle (two steps). Has to match art/harold.py. */
const STRIDE: Partial<Record<HaroldAnim, number>> = { walk: 0.5 / 0.62, stomp: 0.6 / 0.58, chase: 0.74 / 0.42 };
const stripes = () => clothTexture(64, 8, (g) => { g.fillStyle = '#dfe3d8'; g.fillRect(0, 0, 64, 8); g.fillStyle = '#58718c'; g.fillRect(0, 0, 26, 8); g.fillStyle = '#a8433b'; g.fillRect(42, 0, 5, 8); });

/** The antagonist: barrel belly, tiny legs, enormous moustache, never without a bottle. Modelled in art/harold.py. */
export class Harold {
  readonly rig = new Actor('harold', { stripe: stripes() });
  anim: HaroldAnim = 'idle';
  anger = 0;
  speed = 0;
  /** Seconds of talking left: moves his mouth. */
  talk = 0;
  /** Out of breath after a sprint. */
  puffing = false;
  /** How unsteady he is. Less when the player looks through his eyes. */
  tipsy = 1;
  /** Called when he hiccups. */
  onHic: () => void = () => {};
  private hic = 4; private jolt = 0; private sway = 0;
  fx: Particles | null = null;
  look: THREE.Vector3 | null = null;
  readonly flashlight = new THREE.SpotLight(0xfff0c4, 0, 13, 0.46, 0.55, 1.1);
  private torch: THREE.Object3D; private beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private mark: Record<'!' | '?' | 'z', THREE.Sprite>;
  private shown = ''; private pop = 0; private half = 0; private blink = 3; private steamT = 0; private headY = 0; private aim = 0; private lid = 0;
  private belly = new Spring(130, 7); private v = new THREE.Vector3(); private lastY = 0;

  constructor() {
    const r = this.rig, H = r.handAxes('hand_R');
    this.torch = prop((b) => { b.cyl(0, -0.11, 0, 0.026, 0.026, 0.2, '#1f1a1d'); b.cyl(0, 0.09, 0, 0.05, 0.028, 0.06, '#cfa046'); b.cyl(0, 0.145, 0, 0.044, 0.044, 0.008, '#fff6d0', { m: 'gloss' }); });
    const g = new THREE.Group(); this.torch.rotation.x = Math.PI / 2; g.add(this.torch); // drawing's +y runs along the thumb
    // The bottle never leaves his left hand. Its neck points along his thumb.
    const L_ = r.handAxes('hand_L'), bottle = new THREE.Group(), glass = prop((b) => {
      const c = '#4f3413', o = { seg: 28, m: 'gloss' as const };
      b.lathe(0, -0.08, 0, [[0, 0], [0.036, 0], [0.041, 0.008], [0.041, 0.155], [0.034, 0.185], [0.017, 0.215], [0.0145, 0.28], [0.018, 0.283], [0.018, 0.296], [0.0125, 0.3], [0.0125, 0.285], [0, 0.28]], c, o);
      b.lathe(0, -0.08, 0, [[0.0417, 0.035], [0.0424, 0.037], [0.0424, 0.118], [0.0417, 0.12]], '#cdb98a', { seg: 28, m: 'paint' }); b.lathe(0, -0.08, 0, [[0.0425, 0.066], [0.043, 0.067], [0.043, 0.092], [0.0425, 0.093]], '#8e2f35', { seg: 28, m: 'paint' });
    }); glass.rotation.x = Math.PI / 2; bottle.add(glass); r.mount('hand_L', bottle, L_.fingers.clone().multiplyScalar(0.13).addScaledVector(L_.palm, -0.035));
    r.mount('hand_R', g, H.fingers.clone().multiplyScalar(0.13).addScaledVector(H.palm, 0.045)); this.torch.visible = false;
    this.flashlight.position.set(-0.3, 1.32, 0.6); this.flashlight.target.position.set(0, 0.55, 5);
    this.flashlight.castShadow = true; this.flashlight.shadow.mapSize.set(512, 512); this.flashlight.shadow.bias = -0.002; this.flashlight.shadow.camera.near = 0.25;
    const L = 5, cone = new THREE.ConeGeometry(Math.tan(0.36) * L, L, 32, 1, true).translate(0, -L / 2, 0).rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float vL; varying vec3 vN, vV; void main(){ vL = position.z / 5.0; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float vL; varying vec3 vN, vV; void main(){ float a = pow(abs(dot(normalize(vN), normalize(vV))), 2.0) * pow(1.0 - vL, 2.0) * smoothstep(0.0, 0.05, vL); gl_FragColor = vec4(vec3(1.0, 0.9, 0.65) * a * 0.32, 1.0); }' }));
    this.beam.position.copy(this.flashlight.position); this.beam.lookAt(this.flashlight.target.position); this.beam.visible = false;
    r.root.add(this.flashlight, this.flashlight.target, this.beam);
    this.mark = { '!': sprite('!', '#ff4a36'), '?': sprite('?', '#ffc94a'), z: sprite('Z', '#d8e6ff') };
    for (const k in this.mark) { const s = this.mark[k as '!']; s.visible = false; r.root.add(s); }
    r.play({ sit: 1 }); r.update(0, 100);
  }

  /** World position of a point between his eyes, clear of his nose. */
  eye(v: THREE.Vector3) { const y = this.rig.root.rotation.y; this.rig.bone('head').getWorldPosition(v); v.x += Math.sin(y) * 0.12; v.z += Math.cos(y) * 0.12; v.y += 0.15; return v; }
  setMark(m: '' | '!' | '?' | 'z') { if (m !== this.shown) { this.shown = m; this.pop = 0; } for (const k in this.mark) this.mark[k as '!'].visible = k === m; }
  setTorch(on: boolean) {
    this.flashlight.shadow.autoUpdate = on; this.torch.visible = this.beam.visible = on; this.flashlight.intensity = on ? 46 : 0; }

  update(dt: number, t: number): boolean {
    const r = this.rig, a = this.anim, sp = this.speed, stride = STRIDE[a]; let stepped = false;
    // Unsteady on his feet: the whole of him drifts and tips. Where he really stands does not change.
    const loose = a === 'sit' || a === 'check' || a === 'strike' ? 0 : a === 'chase' || a === 'gasp' || a === 'tantrum' ? 0.45 : 1; this.sway = damp(this.sway, loose * this.tipsy, 4, dt);
    r.model.position.x = this.sway * 0.06 * Math.sin(t * 1.13); r.model.rotation.set(this.sway * 0.03 * Math.sin(t * 0.83 + 1), this.sway * 0.09 * Math.sin(t * 0.71), this.sway * 0.05 * Math.sin(t * 1.13 + 0.6));
    if (stride) {
      if (sp < 0.15) r.play({ idle: 1 }); else r.play({ [a]: 1 }, sp / stride, true);
    } else r.play({ [a]: 1 });
    r.update(dt, a === 'gasp' ? 20 : a === 'sit' ? 5 : 9);
    if (stride && sp > 0.25) { const h = Math.floor(r.phaseOf(a) * 2); stepped = h !== this.half; this.half = h; }

    // Holding the torch out in front of him, whatever the rest of him is doing.
    this.aim = damp(this.aim, this.torch.visible && a !== 'check' && a !== 'gasp' ? 1 : 0, 8, dt);
    if (this.aim > 0.5) { r.turn('upper_R', -0.55, 0, 0.42); r.turn('delt_R', -0.275, 0, 0.21); /* the shoulder turns half as far as the arm */ r.turn('fore_R', -1.05, 0.25, 0); r.turn('hand_R', 0.1, 0, 0); }

    // Hiccups.
    if (a !== 'drink' && (this.hic -= dt) <= 0) { this.hic = 4 + Math.random() * 7; this.jolt = 1; this.onHic(); if (this.fx && a !== 'sit') { const h = r.bone('head').getWorldPosition(this.v), y = r.root.rotation.y; this.fx.emit('bubble', h.x + Math.sin(y) * 0.24, h.y + 0.05, h.z + Math.cos(y) * 0.24, 2, 0.03, 0.6); } }
    this.jolt = Math.max(0, this.jolt - dt * 3.2); if (this.jolt > 0) { const j = Math.sin(this.jolt * Math.PI); r.turn('chest', -0.09 * j, 0, 0, true); r.turn('head', -0.12 * j, 0, 0, true); }
    const an = this.anger, sit = a === 'sit'; this.talk = Math.max(0, this.talk - dt);
    r.mats.skin.color.setRGB(1.1 + an * 0.1, 0.96 - an * 0.32, 0.9 - an * 0.34); // flushed even when calm
    let hy = 0;
    if (this.look && !sit && (a === 'walk' || a === 'stomp' || a === 'chase' || a === 'idle')) { const p = r.root.position; hy = clamp(angleDiff(r.root.rotation.y, Math.atan2(this.look.x - p.x, this.look.z - p.z)), -0.8, 0.8); }
    this.headY = damp(this.headY, hy, 6, dt); if (Math.abs(this.headY) > 0.003) r.turn('head', 0, this.headY, 0, true);
    this.blink -= dt; if (this.blink < -0.16) this.blink = 2 + Math.random() * 3.5;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0; this.lid = damp(this.lid, sit ? 1.08 : a === 'gasp' ? -0.12 : a === 'smug' ? 0.6 : a === 'drink' ? 0.3 : 0.46 - an * 0.22, 8, dt);
    for (const s of ['L', 'R']) { { const l = Math.min(1.08, this.lid + (s === 'L' ? 0.16 : 0)); r.turn(`lid_${s}`, l + (1.08 - l) * shut); } r.turn(`eye_${s}`, 0.03, clamp(this.headY * 0.4, -0.3, 0.3) + (s === 'L' ? -0.07 : 0.05) + 0.06 * Math.sin(t * 0.9) + (a === 'look' || a === 'drink' ? Math.sin(t * 2.6) * 0.3 : 0)); }
    for (const [s, k] of [['L', 1], ['R', -1]] as const) r.turn(`brow_${s}`, a === 'gasp' ? -0.2 : an * 0.1, 0, k * (an * 0.34 + (a === 'smug' && k > 0 ? -0.35 : 0)));
    const shout = a === 'tantrum' || a === 'gasp' ? 0.75 + Math.sin(t * 19) * 0.25 : a === 'chase' ? 0.55 + Math.sin(t * 15) * 0.25 : this.puffing ? 0.55 + Math.sin(t * 6.3) * 0.35 : sit ? 0.3 + Math.sin(t * 1.61) * 0.25 : 0;
    r.mouth({ open: Math.max(shout, this.jolt * 0.7, a === 'drink' ? 0.3 : 0, this.talk > 0 ? Math.abs(Math.sin(t * 13) * Math.sin(t * 5.1)) : 0), smile: a === 'smug' ? 0.9 : 0 }, dt);
    const y = r.bone('hips').getWorldPosition(this.v).y, vy = dt > 0 ? clamp((y - this.lastY) / dt, -2, 2) : 0; this.lastY = y;
    r.turn('belly', this.belly.update(vy * 0.24, dt));

    if (this.fx && (an > 0.78 || this.puffing) && (this.steamT -= dt) <= 0) { // steam out of the ears, or puffing for breath
      this.steamT = this.puffing ? 0.28 : 0.09; const h = r.bone('head').getWorldPosition(this.v), s = Math.random() < 0.5 ? 1 : -1, yaw = r.root.rotation.y, cx = Math.cos(yaw), sx = Math.sin(yaw);
      if (this.puffing) this.fx.emit('puff', h.x + sx * 0.25, h.y + 0.02, h.z + cx * 0.25, 2, 0.03, 0.5, sx * 0.6, 0, cx * 0.6);
      else this.fx.emit('smoke', h.x + cx * s * 0.2, h.y + 0.13, h.z - sx * s * 0.2, 1, 0.02, 1, cx * s * 1.1, 0.1, -sx * s * 1.1);
    }
    this.pop = damp(this.pop, 1, 12, dt); const top = sit ? 1.75 : a === 'wheeze' ? 1.95 : 2.12, m = this.shown ? this.mark[this.shown as '!'] : null;
    if (m) { m.position.set(this.shown === 'z' ? Math.sin(t * 1.4) * 0.12 : 0, top + Math.sin(t * 5) * 0.03, 0); m.scale.setScalar(0.42 * (this.pop + Math.sin(this.pop * Math.PI) * 0.5)); }
    return stepped;
  }
  dispose() { this.rig.dispose(); }
}

function sprite(ch: string, color: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; g.font = '110px "Bowlby One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 16; g.strokeStyle = '#1b1420'; g.lineJoin = 'round'; g.strokeText(ch, 64, 68); g.fillStyle = color; g.fillText(ch, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
}
