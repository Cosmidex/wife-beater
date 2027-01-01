import { dist2D } from '../config';

/** Collects everything in reach and keeps the best thing to press E on: close by, and in front of the camera. */
export function nearest(from: { x: number; z: number }, camYaw: number) {
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw); let score = Infinity;
  const r = {
    best: null as { text: string; run: () => void } | null,
    /** (ax, az) is what the player would look at, if that is not where they would stand. */
    add(x: number, z: number, reach: number, bias: number, text: string, run: () => void, ax = x, az = z) {
      const d = dist2D(x, z, from.x, from.z); if (d > reach) return;
      const l = dist2D(ax, az, from.x, from.z) || 1, s = d + bias - (((ax - from.x) * fx + (az - from.z) * fz) / l) * 0.35;
      if (s < score) { score = s; r.best = { text, run }; }
    },
  };
  return r;
}
