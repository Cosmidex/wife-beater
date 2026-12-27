import * as THREE from 'three';

export type FxKind = 'bubble' | 'drop' | 'dust' | 'steam' | 'spark' | 'puff' | 'smoke' | 'lint';
interface Spec { shape: 0 | 1 | 2; life: number; size: [number, number]; alpha: number; colors: number[]; gravity: number; drag: number; speed: number; up: number }
const SPEC: Record<FxKind, Spec> = {
  bubble: { shape: 1, life: 1.6, size: [0.03, 0.055], alpha: 0.9, colors: [0xdff6ff, 0xffe6f6, 0xe9fff0], gravity: -0.18, drag: 1.4, speed: 0.35, up: 0.35 },
  drop: { shape: 0, life: 0.5, size: [0.022, 0.012], alpha: 0.75, colors: [0xcfeaf5], gravity: 6, drag: 0.4, speed: 0.8, up: 1.3 },
  dust: { shape: 0, life: 1.3, size: [0.05, 0.24], alpha: 0.2, colors: [0xb79f7e, 0x9d8768], gravity: -0.02, drag: 2.2, speed: 0.6, up: 0.25 },
  steam: { shape: 0, life: 1.7, size: [0.07, 0.36], alpha: 0.16, colors: [0xfff6ea], gravity: -0.35, drag: 0.9, speed: 0.1, up: 0.45 },
  spark: { shape: 2, life: 0.95, size: [0.13, 0.02], alpha: 1, colors: [0xffe27a, 0xfff6d0, 0xffb84a], gravity: 0.9, drag: 1.6, speed: 1.3, up: 1.1 },
  puff: { shape: 0, life: 0.55, size: [0.05, 0.2], alpha: 0.28, colors: [0xe8dcc4], gravity: -0.1, drag: 3, speed: 0.5, up: 0.15 },
  smoke: { shape: 0, life: 0.6, size: [0.04, 0.22], alpha: 0.5, colors: [0xffffff], gravity: -0.6, drag: 1.6, speed: 0.2, up: 0.3 },
  lint: { shape: 0, life: 2.4, size: [0.014, 0.01], alpha: 0.8, colors: [0xf3ead2, 0xd9705a, 0x7fa9c9], gravity: 0.12, drag: 2.6, speed: 0.7, up: 0.7 },
};
const N = 520;
interface P { s: Spec; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; k: number; c: THREE.Color }

/** One pooled point cloud for every effect in the game. */
export class Particles {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private list: P[] = [];
  private pos = new Float32Array(N * 3); private data = new Float32Array(N * 3); private col = new Float32Array(N * 3);
  /** Room brightness, so smoke does not glow in a blackout. */
  light = 1;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('data', new THREE.BufferAttribute(this.data, 3)); g.setAttribute('tint', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { px: { value: 600 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 data, tint; uniform float px; varying vec3 vD, vT; void main(){ vD = data; vT = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(300.0, data.x * px / -p.z); }',
      fragmentShader: /* glsl */ `varying vec3 vD, vT; void main(){
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q), a; vec3 c = vT;
        if (vD.z < 0.5) a = pow(max(0.0, 1.0 - r), 1.4);
        else if (vD.z < 1.5) { a = smoothstep(1.0, 0.9, r) * (0.14 + 0.75 * pow(r, 5.0)); a += smoothstep(0.24, 0.0, length(q - vec2(-0.38, -0.42))); }
        else { a = max(0.0, 1.0 - r) * 0.35 + max(0.0, 1.0 - abs(q.x) * 9.0) * (1.0 - abs(q.y)) + max(0.0, 1.0 - abs(q.y) * 9.0) * (1.0 - abs(q.x)); c *= 2.2; }
        a = min(1.0, a) * vD.y; if (a < 0.003) discard; gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 5; this.points.geometry.setDrawRange(0, 0);
  }
  /** Pixels covered by one metre at one metre away. */
  scale(px: number) { this.points.material.uniforms.px.value = px; }
  clear() { this.list.length = 0; }
  emit(kind: FxKind, x: number, y: number, z: number, n = 1, spread = 0.05, power = 1, vx = 0, vy = 0, vz = 0) {
    const s = SPEC[kind];
    for (let i = 0; i < n && this.list.length < N; i++) {
      const a = Math.random() * 6.283, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), v = s.speed * power * (0.4 + Math.random() * 0.8), r = spread * Math.random();
      this.list.push({ s, life: s.life * (0.7 + Math.random() * 0.6), x: x + Math.cos(a) * q * r, y: y + u * r * 0.6, z: z + Math.sin(a) * q * r, vx: Math.cos(a) * q * v + vx, vy: (s.up + u * 0.3 * v) * (0.6 + Math.random() * 0.7) + vy, vz: Math.sin(a) * q * v + vz, k: 0.7 + Math.random() * 0.7, c: new THREE.Color(s.colors[Math.floor(Math.random() * s.colors.length)]) });
    }
  }
  update(dt: number) {
    const l = this.list; let n = 0;
    for (const p of l) {
      const s = p.s; if ((p.life -= dt) <= 0) continue;
      const d = Math.exp(-s.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - s.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.01) { p.y = 0.01; p.vy = 0; }
      const u = 1 - Math.min(1, p.life / s.life), i = n * 3, lit = s.shape === 2 ? 1 : 0.12 + 0.88 * this.light;
      this.pos[i] = p.x; this.pos[i + 1] = p.y; this.pos[i + 2] = p.z;
      this.data[i] = (s.size[0] + (s.size[1] - s.size[0]) * u) * p.k; this.data[i + 1] = s.alpha * Math.min(1, u * 8) * Math.min(1, (1 - u) * (s.shape === 1 ? 14 : 1.6)); this.data[i + 2] = s.shape;
      this.col[i] = p.c.r * lit; this.col[i + 1] = p.c.g * lit; this.col[i + 2] = p.c.b * lit;
      l[n++] = p;
    }
    l.length = n;
    const g = this.points.geometry; g.setDrawRange(0, n);
    if (n) for (const k of ['position', 'data', 'tint']) g.attributes[k].needsUpdate = true;
  }
}
