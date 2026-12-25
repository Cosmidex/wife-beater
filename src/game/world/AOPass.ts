import * as THREE from 'three';

/**
 * Single-pass screen-space ambient occlusion for the High preset. The scene is drawn to an HDR
 * target with a depth texture, then composited with AO, tone mapping and sRGB conversion.
 */
export class AOPass {
  private target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
  private geo = new THREE.PlaneGeometry(2, 2);
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: null }, tDepth: { value: null }, invProj: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D tColor, tDepth; uniform mat4 invProj, proj;
      vec3 viewPos(vec2 uv){ vec4 p = invProj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){
        vec3 p = viewPos(vUv), n = normalize(cross(dFdx(p), dFdy(p)));
        float occ = 0.0, a0 = ign(gl_FragCoord.xy) * 6.2831;
        const int N = 16; const float R = 0.38;
        float r = clamp(R * proj[1][1] * 0.5 / -p.z, 0.0, 0.18), aspect = proj[1][1] / proj[0][0];
        for (int i = 0; i < N; i++) {
          float k = (float(i) + 0.5) / float(N), a = a0 + float(i) * 2.39996;
          vec3 d = viewPos(vUv + vec2(cos(a) / aspect, sin(a)) * r * sqrt(k)) - p;
          float l = length(d) + 1e-4;
          occ += max(0.0, dot(d / l, n) - 0.12) * smoothstep(R * 1.6, 0.0, l);
        }
        float ao = clamp(1.0 - occ / float(N) * 1.9, 0.25, 1.0);
        gl_FragColor = vec4(texture2D(tColor, vUv).rgb * ao, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });

  constructor() {
    const quad = new THREE.Mesh(this.geo, this.mat); quad.frustumCulled = false; this.scene.add(quad);
    this.mat.uniforms.tColor.value = this.target.texture; this.mat.uniforms.tDepth.value = this.target.depthTexture;
  }
  setSize(w: number, h: number) { this.target.setSize(Math.max(1, Math.floor(w)), Math.max(1, Math.floor(h))); }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    this.mat.uniforms.proj.value.copy(cam.projectionMatrix); this.mat.uniforms.invProj.value.copy(cam.projectionMatrixInverse);
    r.setRenderTarget(this.target); r.render(scene, cam); r.setRenderTarget(null); r.render(this.scene, this.cam);
  }
  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); this.mat.dispose(); this.geo.dispose(); }
}
