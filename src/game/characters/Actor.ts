import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { damp } from '../config';
import { surface, type Kind } from '../world/materials';

const models: Record<string, GLTF> = {};
/** Fetches the Blender-made characters (see art/). Must finish before a Game is created. */
export async function loadModels() {
  const l = new GLTFLoader();
  await Promise.all(['dottie', 'harold'].map(async (n) => { models[n] ??= await l.loadAsync(`${import.meta.env.BASE_URL}models/${n}.glb`); }));
}

/** Bones the code drives itself; clips must not fight over them. */
const FACE = /^(eye_|lid_|brow_|bun|jaw|belly)/;
const HEAD = /^(head|eye_|lid_|brow_|bun|jaw)/;
const KIND: Record<string, Kind> = { skin: 'skin', eye: 'gloss', lips: 'gloss', hair: 'hair', fabric: 'fabric', dress: 'fabric', ribbed: 'fabric', stripe: 'fabric', rubber: 'gloss', leather: 'gloss', metal: 'metal' };
interface Bone { b: THREE.Bone; rest: THREE.Quaternion; local: THREE.Quaternion; pos: THREE.Vector3; before: THREE.Quaternion; touched: boolean }
const Q = new THREE.Quaternion(), E = new THREE.Euler();

/** A skinned character: blends its clips, and lets code turn single bones on top of them. */
export class Actor {
  readonly root = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly mats: Record<string, THREE.MeshStandardMaterial> = {};
  /** 1 = seen through her own eyes: the head is not drawn, but still casts its shadow. */
  readonly headless = { value: 0 };
  private bones: Record<string, Bone> = {};
  private mixer: THREE.AnimationMixer;
  private acts: Record<string, { a: THREE.AnimationAction; w: number; to: number; dur: number }> = {};
  private morph: { m: THREE.SkinnedMesh; i: Record<string, number> } | null = null;
  private once: { name: string; left: number; fade: number } | null = null;

  constructor(name: 'dottie' | 'harold', maps: Record<string, THREE.Texture> = {}) {
    const src = models[name]; if (!src) throw new Error(`Model "${name}" is not loaded`);
    this.model = clone(src.scene); this.root.add(this.model);
    this.model.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      const slot = (o.material as THREE.Material).name;
      o.material = this.mats[slot] ??= this.cutaway(surface({ kind: KIND[slot] ?? 'fabric', vertexColors: true, map: maps[slot] ?? null, side: slot === 'dress' || slot === 'ribbed' ? THREE.DoubleSide : THREE.FrontSide }));
      if (!o.geometry.attributes.headW) { // how much each vertex belongs to the head
        const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, on = o.skeleton.bones.map((b) => HEAD.test(b.name)), w = new Float32Array(si.count);
        for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (on[si.getComponent(i, k)]) w[i] += sw.getComponent(i, k);
        o.geometry.setAttribute('headW', new THREE.BufferAttribute(w, 1));
      }
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      if (o.morphTargetDictionary && o.morphTargetInfluences) this.morph = { m: o, i: o.morphTargetDictionary };
      o.skeleton.bones.forEach((b, i) => {
        if (this.bones[b.name]) return;
        const pos = new THREE.Vector3(), rest = new THREE.Quaternion(); o.skeleton.boneInverses[i].clone().invert().decompose(pos, rest, new THREE.Vector3());
        this.bones[b.name] = { b, rest, pos, local: b.quaternion.clone(), before: new THREE.Quaternion(), touched: false };
      });
    });
    // The file stores whatever pose was exported last, so work out the true rest pose from the skeleton.
    for (const n in this.bones) { const o = this.bones[n], p = o.b.parent && this.bones[o.b.parent.name]; o.local.copy(p ? p.rest : Q.identity()).invert().multiply(o.rest); if (FACE.test(n)) o.b.quaternion.copy(o.local); }
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const c of src.animations) {
      const clip = new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => !FACE.test(t.name)));
      this.acts[c.name] = { a: this.mixer.clipAction(clip), w: 0, to: 0, dur: c.duration };
    }
  }

  private cutaway(m: THREE.MeshStandardMaterial) {
    const base = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => {
      base.call(m, sh, r); sh.uniforms.uHeadless = this.headless;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float headW; varying float vHead;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = headW;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHead; uniform float uHeadless;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uHeadless * vHead > 0.2) discard;');
    };
    m.customProgramCacheKey = () => `${key}head`; return m;
  }
  bone(n: string) { return this.bones[n].b; }
  /** Hangs an object on a bone, positioned in the character's own rest-pose axes (y up, z forward). */
  mount(n: string, o: THREE.Object3D, offset = new THREE.Vector3(), axes?: THREE.Matrix4) {
    const { b, rest } = this.bones[n], inv = rest.clone().invert();
    o.quaternion.copy(inv); if (axes) o.quaternion.multiply(Q.setFromRotationMatrix(axes)); o.position.copy(offset).applyQuaternion(inv); b.add(o);
  }
  /** Axes of a closed hand: x out of the palm, -y along the fingers, z toward the thumb. */
  handAxes(n: string) {
    const f = new THREE.Vector3(0, 1, 0).applyQuaternion(this.bones[n].rest), t = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3().crossVectors(t, f).normalize();
    return { fingers: f, palm: p, thumb: t, matrix: new THREE.Matrix4().makeBasis(p, f.clone().negate(), t) };
  }
  /** Rotates a bone about the character's own axes. `add` stacks on the clip, otherwise it replaces it. */
  turn(n: string, x: number, y = 0, z = 0, add = false) {
    const o = this.bones[n]; if (!o) return;
    if (add && !o.touched) { o.before.copy(o.b.quaternion); o.touched = true; }
    if (!add && !FACE.test(n) && !o.touched) { o.before.copy(o.b.quaternion); o.touched = true; }
    const base = add ? o.b.quaternion : o.b.quaternion.copy(o.local);
    base.multiply(Q.copy(o.rest).invert()).multiply(Q.setFromEuler(E.set(x, y, z))).multiply(o.rest);
  }
  mouth(o: { open?: number; smile?: number; scared?: number }, dt: number) {
    const m = this.morph; if (!m) return;
    for (const k of ['open', 'smile', 'scared'] as const) { const i = m.i[k], w = m.m.morphTargetInfluences!; w[i] = damp(w[i], o[k] ?? 0, 16, dt); }
  }

  /** Blend towards these clips. `sync` keeps every listed clip at the same point of its cycle, for gaits. */
  play(want: Record<string, number>, rate = 1, sync = false) {
    for (const k in this.acts) this.acts[k].to = 0;
    let phase = -1, best = 0;
    if (sync) for (const k in this.acts) { const c = this.acts[k]; if (GAITS.has(k) && c.w > best) { best = c.w; phase = (c.a.time / c.dur) % 1; } }
    for (const k in want) {
      const c = this.acts[k]; if (want[k] <= 0) continue; c.to = want[k];
      if (c.w === 0) { c.a.reset().play(); c.a.setLoop(THREE.LoopRepeat, Infinity); c.a.time = 0; c.w = 1e-4; if (phase >= 0) c.a.time = phase * c.dur; }
      else if (sync && phase >= 0) c.a.time = phase * c.dur;
      c.a.timeScale = sync ? rate * c.dur : rate;
    }
  }
  /** Plays a clip through once on top of whatever is going on. */
  shot(name: string, fade = 12) {
    const c = this.acts[name]; c.a.reset().play(); c.a.setLoop(THREE.LoopOnce, 1); c.a.clampWhenFinished = true; c.a.timeScale = 1; c.w = Math.max(c.w, 1e-4);
    this.once = { name, left: c.dur, fade };
  }
  get busy() { return this.once?.name ?? ''; }
  stopShot() { this.once = null; }
  phaseOf(n: string) { const c = this.acts[n]; return (c.a.time / c.dur) % 1; }

  update(dt: number, k: number) {
    for (const n in this.bones) { const o = this.bones[n]; if (o.touched) { o.b.quaternion.copy(o.before); o.touched = false; } }
    let sum = 0; const s = this.once;
    if (s && (s.left -= dt) <= 0.12) this.once = null;
    for (const n in this.acts) {
      const c = this.acts[n], to = this.once ? (n === this.once.name ? 1 : 0) : c.to;
      if (c.w === 0) continue;
      c.w = damp(c.w, to, this.once ? this.once.fade : k, dt);
      if (c.w < 0.004 && to === 0) { c.w = 0; c.a.stop(); } else sum += c.w;
    }
    for (const n in this.acts) { const c = this.acts[n]; if (c.w > 0) c.a.setEffectiveWeight(c.w / sum); }
    this.mixer.update(dt);
  }
  dispose() { this.mixer.stopAllAction(); for (const k in this.mats) { this.mats[k].map?.dispose(); this.mats[k].dispose(); } this.model.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); }); }
}
const GAITS = new Set(['walk', 'run', 'sneak', 'stomp', 'chase', 'fpwalk', 'fprun']);

/** Small repeating cloth patterns, drawn once. */
export function clothTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.flipY = false; return t;
}
/** A damped spring, for buns and bellies. */
export class Spring {
  x = 0; private v = 0;
  constructor(private stiff: number, private damping: number) {}
  update(target: number, dt: number) { for (let t = Math.min(dt, 0.1); t > 0; t -= 0.016) { const h = Math.min(t, 0.016); this.v += ((target - this.x) * this.stiff - this.v * this.damping) * h; this.x += this.v * h; } return this.x; }
}
