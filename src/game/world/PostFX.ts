import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fragmentShader: string, uniforms: Record<string, unknown>, extra: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, ...extra });
const LEVELS = 5;

/**
 * The scene is drawn to a multisampled HDR target, then graded and vignetted. Medium adds bloom. High also gets half-resolution ambient occlusion, blurred without crossing edges.
 */
export class PostFX {
  private main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
  private aoRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private mips = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private stage = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private aoMat = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 invProj, proj;
    vec3 at(vec2 uv){ vec4 p = invProj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main(){
      vec3 p = at(vUv); vec2 px = 1.0 / vec2(textureSize(tDepth, 0));
      // Pick the flatter neighbour on each axis so normals do not smear over silhouettes.
      vec3 r = at(vUv + vec2(px.x, 0.0)) - p, l = p - at(vUv - vec2(px.x, 0.0)), u = at(vUv + vec2(0.0, px.y)) - p, d = p - at(vUv - vec2(0.0, px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      float occ = 0.0, a0 = ign(gl_FragCoord.xy) * 6.2831, wide = clamp(0.55 * proj[1][1] * 0.5 / -p.z, 0.0, 0.22), aspect = proj[0][0] / proj[1][1];
      const int N = 18;
      for (int i = 0; i < N; i++) {
        float k = (float(i) + 0.5) / float(N), a = a0 + float(i) * 2.39996;
        vec3 v = at(vUv + vec2(cos(a) * aspect, sin(a)) * wide * k * sqrt(k)) - p; float q = length(v) + 1e-4;
        occ += max(0.0, dot(v / q, n) - 0.1) * smoothstep(0.75, 0.0, q);
      }
      gl_FragColor = vec4(clamp(1.0 - occ / float(N) * 2.3, 0.0, 1.0), -p.z, 0.0, 1.0);
    }`, { tDepth: null, invProj: new THREE.Matrix4(), proj: new THREE.Matrix4() });
  private down = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform float first;
    void main(){ vec2 p = 1.0 / vec2(textureSize(t, 0)); vec3 c = vec3(0.0); float w = 0.0;
      for (int i = 0; i < 4; i++) { vec2 o = vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0); vec3 s = min(texture2D(t, vUv + o * p).rgb, vec3(24.0)); float k = first > 0.5 ? 1.0 / (1.0 + max(s.r, max(s.g, s.b))) : 1.0; c += s * k; w += k; }
      c /= w; if (first > 0.5) { float b = max(c.r, max(c.g, c.b)); c *= smoothstep(0.75, 1.9, b); } gl_FragColor = vec4(c, 1.0); }`, { t: null, first: 0 });
  private up = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D t;
    void main(){ vec2 p = 1.0 / vec2(textureSize(t, 0)); vec3 c = texture2D(t, vUv).rgb * 4.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) if (x != 0 || y != 0) c += texture2D(t, vUv + vec2(x, y) * p).rgb * (x * y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(c / 16.0 * 0.85, 1.0); }`, { t: null }, { blending: THREE.AdditiveBlending, transparent: true });
  private out = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tColor, tBloom, tAO, tDepth; uniform mat4 invProj; uniform float useAO, bloom, time, dread, picture;
    vec3 grade(vec3 g){
      float l = dot(g, vec3(0.2126, 0.7152, 0.0722)); g = mix(vec3(l), g, 0.66 - dread * 0.18); // washed out
      g += vec3(-0.012, 0.002, 0.014) * (1.0 - l) * smoothstep(0.0, 0.12, l) + vec3(0.014, 0.004, -0.02) * l; // sick green-blue shadows, tallow lights
      return mix(g, g * g * (3.0 - 2.0 * g), 0.22);
    }
    float lin(float d){ vec4 p = invProj * vec4(0.0, 0.0, d * 2.0 - 1.0, 1.0); return -p.z / p.w; }
    void main(){
      vec3 c = texture2D(tColor, vUv).rgb;
      if (useAO > 0.5) {
        float z = lin(texture2D(tDepth, vUv).r), sum = 0.0, w = 1e-4; vec2 p = 1.0 / vec2(textureSize(tAO, 0));
        for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) { vec2 s = texture2D(tAO, vUv + (vec2(x, y) - 1.5) * p).rg; float k = 1.0 / (0.02 + abs(s.g - z) / z * 12.0); sum += s.r * k; w += k; }
        float ao = sum / w; c *= mix(mix(vec3(ao), vec3(1.0), vec3(0.12, 0.03, 0.05)), vec3(1.0), smoothstep(1.2, 4.0, dot(c, vec3(0.33))));
      }
      c += texture2D(tBloom, vUv).rgb * bloom;
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * (1.05 + dread * 0.6);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      gl_FragColor.rgb = picture * max(grade(clamp(gl_FragColor.rgb, 0.0, 1.0)), 0.0);
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.03;
    }`, { tColor: null, tBloom: null, tAO: null, tDepth: null, invProj: new THREE.Matrix4(), useAO: 0, bloom: 0, time: 0, dread: 0, picture: 1 });
  /** 0 to 1: drains colour and closes the vignette while Harold is near. */
  dread = 0;
  /** 0 = cut to black. */
  picture = 1;
  stats = { draws: 0, tris: 0 };

  private ao: boolean; private bloom: boolean;
  constructor(quality: 'low' | 'medium' | 'high') {
    this.ao = quality === 'high'; this.bloom = quality !== 'low'; if (!this.bloom) this.main.samples = 2;
    const ao = this.ao; this.out.uniforms.bloom.value = this.bloom ? 0.2 : 0;
    this.quad.frustumCulled = false; this.stage.add(this.quad);
    this.aoMat.uniforms.tDepth.value = this.out.uniforms.tDepth.value = this.main.depthTexture;
    this.out.uniforms.tColor.value = this.main.texture; this.out.uniforms.tBloom.value = this.mips[0].texture; this.out.uniforms.tAO.value = this.aoRT.texture; this.out.uniforms.useAO.value = ao ? 1 : 0;
  }
  setSize(w: number, h: number) {
    const f = (v: number, k: number) => Math.max(1, Math.floor(v / k));
    this.main.setSize(f(w, 1), f(h, 1)); this.aoRT.setSize(f(w, 2), f(h, 2)); this.mips.forEach((m, i) => m.setSize(f(w, 2 ** (i + 1)), f(h, 2 ** (i + 1))));
  }
  private draw(r: THREE.WebGLRenderer, m: THREE.Material, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(to); r.render(this.stage, this.cam); }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, t: number) {
    const auto = r.autoClear;
    r.setRenderTarget(this.main); r.render(scene, cam); this.stats = { draws: r.info.render.calls, tris: r.info.render.triangles };
    if (this.ao) { this.aoMat.uniforms.proj.value.copy(cam.projectionMatrix); this.aoMat.uniforms.invProj.value.copy(cam.projectionMatrixInverse); this.draw(r, this.aoMat, this.aoRT); }
    if (this.bloom) { this.mips.forEach((m, i) => { this.down.uniforms.t.value = i ? this.mips[i - 1].texture : this.main.texture; this.down.uniforms.first.value = i ? 0 : 1; this.draw(r, this.down, m); });
    r.autoClear = false;
    for (let i = LEVELS - 1; i > 0; i--) { this.up.uniforms.t.value = this.mips[i].texture; this.draw(r, this.up, this.mips[i - 1]); }
    r.autoClear = auto; }
    const u = this.out.uniforms; u.invProj.value.copy(cam.projectionMatrixInverse); u.time.value = t % 10; u.dread.value = this.dread; u.picture.value = this.picture;
    this.draw(r, this.out, null);
  }
  dispose() { this.main.depthTexture?.dispose(); for (const t of [this.main, this.aoRT, ...this.mips]) t.dispose(); for (const m of [this.aoMat, this.down, this.up, this.out]) m.dispose(); this.quad.geometry.dispose(); }
}
