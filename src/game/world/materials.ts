import * as THREE from 'three';

// Lamps are bulbs, not points: soften the falloff up close so a head right under one does not blow out.
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace('max( pow( lightDistance, decayExponent ), 0.01 )', 'pow( lightDistance * lightDistance + 0.6, 0.5 * decayExponent )');

/** What a surface is made of. The id picks the procedural detail in the shader. */
export type Kind = 'paint' | 'wood' | 'metal' | 'fabric' | 'ceramic' | 'leather' | 'leaf' | 'gloss' | 'mirror' | 'skin' | 'hair' | 'floor';
export const SPEC: Record<Kind, [rough: number, metal: number, id: number]> = {
  paint: [0.52, 0, 0], wood: [0.46, 0, 1], metal: [0.27, 1, 2], fabric: [0.93, 0, 3], ceramic: [0.14, 0, 4], leather: [0.42, 0, 5],
  leaf: [0.55, 0, 6], gloss: [0.12, 0.1, 7], mirror: [0.03, 1, 8], skin: [0.5, 0, 9], hair: [0.38, 0, 10], floor: [0.4, 0, 11],
};
/** The palette is small, so a colour is enough to tell what most things are made of. */
const BY_COLOR: Record<string, Kind> = {};
const say = (k: Kind, colors: string) => colors.split(' ').forEach((c) => (BY_COLOR[c] = k));
say('wood', '#6e4326 #4a2b1b #865634 #8a5732 #a5703f #b98a52 #7b4a2a #5a3422 #6d4229 #4b2d1c #6b4429 #7d5233 #c79a5a #2a1811 #2a1d18 #8b7347');
say('metal', '#cfa046 #c9d0d0 #b9c0c0 #8b9396 #a5adb0 #d8dcdc #5a6668 #b38a43 #c79a45 #d6a848');
say('fabric', '#2f6764 #3d7f7a #a8443a #a4606a #8d4d58 #e9dfc8 #f0e8d2 #d9705a #7fa9c9 #8f6a9a #efe3c4 #c78188 #8c2f39');
say('ceramic', '#e9e4d6 #f2efe4 #f2ead6 #dcd5c2 #d8c9a4 #c7d3cf #a9bcbb'); say('leather', '#6b3f2a #b5533c'); say('leaf', '#4f7445 #3c5c38'); say('gloss', '#34424a #1f1a1d #241f1e #2c2624');
export const kindOf = (c: unknown): Kind => (typeof c === 'string' && BY_COLOR[c]) || 'paint';

export interface RoomEnv { min: THREE.Vector3; max: THREE.Vector3; pos: THREE.Vector3 }
interface Opts extends THREE.MeshStandardMaterialParameters { /** Omit when the geometry carries a `surf` attribute. */ kind?: Kind; box?: RoomEnv }

const NOISE = /* glsl */ `
  float sHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float sNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y), mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/**
 * A MeshStandardMaterial with procedural detail (grain, weave, brushed metal, pores) computed from the
 * object-space position, so nothing needs UVs. With `box`, reflections are corrected for the room's walls.
 */
export function surface({ kind, box, ...params }: Opts = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, ...params });
  const s = SPEC[kind ?? 'paint'], attr = !kind;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSurf = { value: new THREE.Vector4(s[0], s[1], s[2], 1) };
    if (box) { sh.uniforms.uBoxMin = { value: box.min }; sh.uniforms.uBoxMax = { value: box.max }; sh.uniforms.uBoxPos = { value: box.pos }; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${attr ? 'attribute vec4 surf;' : 'uniform vec4 uSurf;'} varying vec4 vSurf; varying vec3 vObj; ${box ? 'varying vec3 vWPos;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSurf = ${attr ? 'surf' : 'uSurf'}; vObj = position; ${box ? 'vWPos = (modelMatrix * vec4(position, 1.0)).xyz;' : ''}`);
    let f = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vSurf; varying vec3 vObj; float sH = 0.0, sR = 1.0; ${NOISE} ${box ? 'varying vec3 vWPos; uniform vec3 uBoxMin, uBoxMax, uBoxPos;' : ''}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          int k = int(vSurf.z + 0.5); vec3 q = vObj; float near = smoothstep(5.0, 1.0, length(vViewPosition)), d = 1.0;
          if (k == 1) { if (vSurf.w < 0.5) q.x *= 0.07; else if (vSurf.w < 1.5) q.y *= 0.07; else q.z *= 0.07;
            float a = sNoise(q * 26.0), b = sNoise(q * 120.0); d = 0.76 + 0.34 * a + 0.16 * (b - 0.5) * near; sH = b * 0.0007 * near; sR = 0.8 + 0.5 * a; }
          else if (k == 3) { float a = sNoise(q * 11.0), b = sNoise(q * 330.0); near *= smoothstep(2.6, 0.8, length(vViewPosition)); d = 0.93 + 0.1 * a + 0.12 * (b - 0.5) * near; sH = b * 0.0003 * near + a * 0.0025; }
          else if (k == 2) { sR = 0.75 + 0.6 * sNoise(q * vec3(9.0, 70.0, 9.0)); }
          else if (k == 5) { float b = sNoise(q * 85.0), a = sNoise(q * 9.0); d = 0.9 + 0.16 * a; sR = 0.75 + 0.6 * b; sH = b * 0.0011 * near; }
          else if (k == 9) { float b = sNoise(q * 420.0), a = sNoise(q * 14.0); d = 0.97 + 0.05 * a; sH = b * 0.00022 * near; sR = 0.85 + 0.3 * a; }
          else if (k == 10) { float b = sNoise(q * vec3(260.0, 24.0, 260.0)); d = 0.82 + 0.36 * b; sH = b * 0.0011 * near; }
          else if (k == 11) { float a = sNoise(q * 1.7), b = sNoise(q * 9.0); sR = 0.72 + 0.4 * a + 0.22 * b; }
          else if (k == 0) { float a = sNoise(q * 5.0), b = sNoise(q * 60.0); d = 0.95 + 0.07 * a; sR = 0.85 + 0.3 * a; sH = b * 0.00025 * near; }
          else if (k == 6) { d = 0.8 + 0.4 * sNoise(q * 30.0); }
          diffuseColor.rgb *= d;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(vSurf.x * sR, 0.03, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSurf.y;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          vec3 g = sign(det) * (dFdx(sH) * r1 + dFdy(sH) * r2); normal = normalize(abs(det) * normal + g);
        }`);
    if (box) {
      const chunk = THREE.ShaderChunk.envmap_physical_pars_fragment, at = 'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );';
      f = f.replace('#include <envmap_physical_pars_fragment>', chunk.replace(at, `{ vec3 a = (uBoxMax - vWPos) / reflectVec, b = (uBoxMin - vWPos) / reflectVec, c = max(a, b); reflectVec = vWPos + reflectVec * max(0.0, min(min(c.x, c.y), c.z)) - uBoxPos; }\n${at}`));
    }
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `surf${attr ? 1 : 0}${box ? 1 : 0}`;
  return m;
}
