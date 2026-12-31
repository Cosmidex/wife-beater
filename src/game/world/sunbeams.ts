import * as THREE from 'three';
import { OPENINGS } from './layout';
import { SUN } from './sky';

/** Slanting light and drifting dust inside every window the moon shines through. */
export function sunbeams() {
  const pos: number[] = [], fade: number[] = [], idx: number[] = [], dust: number[] = [], group = new THREE.Group(), REACH = 5.2;
  let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const o of OPENINGS) {
    if (o.kind !== 'window' || o.at !== 0) continue; // the moon is in the north-west
    const at = (a: number, y: number) => (o.wall === 'h' ? new THREE.Vector3(a, y, 0.12) : new THREE.Vector3(0.12, y, a));
    const sheet = (p: THREE.Vector3, q: THREE.Vector3) => { // four corners; `fade` = distance travelled, position across the sheet
      const i = pos.length / 3; for (const [v, e] of [[p, 0], [q, 1]] as const) { const len = Math.min(REACH, v.y / SUN.y), f = v.clone().addScaledVector(SUN, -len); pos.push(...v.toArray(), ...f.toArray()); fade.push(0, e, len / REACH, e); }
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    };
    const l = o.c - o.w / 2 + 0.05, r = o.c + o.w / 2 - 0.05, n = Math.round(o.w / 0.09);
    for (let i = 0; i <= n; i++) { const a = l + ((r - l) * i) / n; sheet(at(a, o.y0 + 0.04), at(a, o.y1 - 0.04)); }
    for (let i = 0; i <= 10; i++) { const y = o.y0 + 0.04 + ((o.y1 - o.y0 - 0.08) * i) / 10; sheet(at(l, y), at(r, y)); }
    for (let i = 0; i < 70; i++) { const p = at(l + (r - l) * rnd(), o.y0 + (o.y1 - o.y0) * rnd()); p.addScaledVector(SUN, -rnd() * Math.min(REACH, p.y / SUN.y)); dust.push(...p.toArray()); }
  }
  const u = { k: { value: 1 }, t: { value: 0 }, col: { value: new THREE.Color() } };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec2 fade; varying vec2 vF; varying vec3 vP; void main(){ vF = fade; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vF; varying vec3 vP; uniform float k, t; uniform vec3 col; void main(){ float a = pow(max(0.0, 1.0 - vF.x), 1.6) * smoothstep(0.0, 0.12, vF.y) * smoothstep(1.0, 0.88, vF.y); a *= 0.8 + 0.2 * sin(vP.x * 3.0 + vP.y * 5.0 + t * 0.4); gl_FragColor = vec4(col * a * k * 0.017, 1.0); }' }));
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
  const p = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform float t; varying float vA; void main(){ vec3 q = position; float h = fract(sin(dot(position, vec3(12.9, 78.2, 37.7))) * 43758.5); q += 0.12 * vec3(sin(t * 0.21 + h * 40.0), sin(t * 0.13 + h * 70.0), cos(t * 0.17 + h * 55.0)); vA = 0.35 + 0.65 * abs(sin(t * 0.7 + h * 90.0)); vec4 v = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp((4.0 + 5.0 * h) / -v.z, 1.0, 6.0); }',
    fragmentShader: 'uniform float k; uniform vec3 col; varying float vA; void main(){ float r = length(gl_PointCoord * 2.0 - 1.0); gl_FragColor = vec4(col * max(0.0, 1.0 - r) * vA * k * 0.9, 1.0); }' }));
  m.renderOrder = p.renderOrder = 4; m.frustumCulled = p.frustumCulled = false; group.add(m, p);
  return { group, set(t: number, k: number, c: THREE.Color) { u.t.value = t; u.k.value = k; u.col.value.copy(c); group.visible = k > 0.01; } };
}
