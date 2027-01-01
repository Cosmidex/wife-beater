import type { CollisionWorld } from '../physics/Collision';
import type { Door } from '../world/Door';
import { HOUSE } from '../world/layout';

export type Pt = { x: number; z: number };

/** Does the next stretch of this path go through the door? */
export function crosses(from: Pt, path: Pt[], q: Door): boolean {
  let a = from;
  for (const n of path.slice(0, 3)) {
    const h = q.def.wall === 'h', u0 = h ? a.z - q.z : a.x - q.x, u1 = h ? n.z - q.z : n.x - q.x;
    if (u0 * u1 <= 0 && u0 !== u1) { const t = u0 / (u0 - u1), v = h ? a.x + (n.x - a.x) * t - q.x : a.z + (n.z - a.z) * t - q.z; if (Math.abs(v) < q.def.w / 2 + 0.1) return true; }
    a = n;
  }
  return false;
}

/** Uniform grid + A* + string pulling. Doors count as walkable; the walker opens them. */
export class NavGrid {
  readonly cell = 0.2;
  readonly w = Math.round(HOUSE.w / this.cell);
  readonly h = Math.round(HOUSE.d / this.cell);
  private blocked = new Uint8Array(this.w * this.h);
  private g = new Float32Array(this.w * this.h);
  private from = new Int32Array(this.w * this.h);
  private closed = new Uint8Array(this.w * this.h);

  constructor(world: CollisionWorld, radius = 0.32) {
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const x = (i + 0.5) * this.cell, z = (j + 0.5) * this.cell;
      for (const b of world.boxes) {
        if (b.door || b.y0 > 1.5) continue;
        const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1));
        if (dx * dx + dz * dz < radius * radius) { this.blocked[j * this.w + i] = 1; break; }
      }
    }
    // Keep only what connects to the hallway: a sealed pocket must never be picked as a destination.
    const seen = new Uint8Array(this.w * this.h), stack = [this.idx(10, 7.4)];
    seen[stack[0]] = 1;
    while (stack.length) {
      const n = stack.pop()!;
      for (const m of [n - 1, n + 1, n - this.w, n + this.w]) if (m >= 0 && m < seen.length && !seen[m] && !this.blocked[m]) { seen[m] = 1; stack.push(m); }
    }
    for (let i = 0; i < seen.length; i++) if (!seen[i]) this.blocked[i] = 1;
  }

  private idx(x: number, z: number) {
    const i = Math.min(this.w - 1, Math.max(0, Math.floor(x / this.cell)));
    const j = Math.min(this.h - 1, Math.max(0, Math.floor(z / this.cell)));
    return j * this.w + i;
  }
  private pt(n: number): Pt { return { x: ((n % this.w) + 0.5) * this.cell, z: (Math.floor(n / this.w) + 0.5) * this.cell }; }
  walkable(x: number, z: number) { return !this.blocked[this.idx(x, z)]; }

  private nearest(n: number): number {
    if (!this.blocked[n]) return n;
    const ci = n % this.w, cj = Math.floor(n / this.w);
    let best = -1, bd = Infinity;
    for (let r = 1; r < 12 && best < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const a = ci + i, b = cj + j;
      if (a < 0 || b < 0 || a >= this.w || b >= this.h) continue;
      const m = b * this.w + a, d = i * i + j * j;
      if (!this.blocked[m] && d < bd) { bd = d; best = m; }
    }
    return best;
  }

  private sees(a: Pt, b: Pt) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.cell * 0.4));
    for (let s = 0; s <= steps; s++) {
      const t = steps ? s / steps : 0;
      if (this.blocked[this.idx(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)]) return false;
    }
    return true;
  }

  /** Walking distance in metres from a point to everywhere at once. Ask the result about any (x, z). */
  distances(x: number, z: number): (x: number, z: number) => number {
    const { w, h, blocked } = this, d = new Int32Array(w * h).fill(1 << 30), rings: number[][] = [], s = this.nearest(this.idx(x, z));
    if (s >= 0) { d[s] = 0; rings[0] = [s]; }
    for (let c = 0; c < rings.length; c++) for (const n of rings[c] ?? []) { // one ring per tenth of a cell: steps cost 10, diagonals 14
      if (d[n] !== c) continue;
      const ci = n % w, cj = Math.floor(n / w);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = ci + di, b = cj + dj, m = b * w + a; if ((!di && !dj) || a < 0 || b < 0 || a >= w || b >= h || blocked[m]) continue;
        if (di && dj && (blocked[cj * w + a] || blocked[b * w + ci])) continue;
        const e = c + (di && dj ? 14 : 10); if (e < d[m]) { d[m] = e; (rings[e] ??= []).push(m); }
      }
    }
    return (qx, qz) => { const n = this.nearest(this.idx(qx, qz)); return n < 0 ? 999 : (d[n] * this.cell) / 10; };
  }

  path(ax: number, az: number, bx: number, bz: number): Pt[] {
    const start = this.nearest(this.idx(ax, az)), goal = this.nearest(this.idx(bx, bz));
    if (start < 0 || goal < 0) return [];
    const { w, h, g, from, closed, blocked } = this;
    g.fill(Infinity); closed.fill(0); from.fill(-1);
    const gi = goal % w, gj = Math.floor(goal / w);
    const H = (n: number) => { const a = Math.abs((n % w) - gi), b = Math.abs(Math.floor(n / w) - gj); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const heap: [number, number][] = [];
    const push = (f: number, n: number) => {
      let i = heap.push([f, n]) - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let m = i; const l = i * 2 + 1, r = l + 1;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top[1];
    };
    g[start] = 0; push(H(start), start);
    while (heap.length) {
      const n = pop();
      if (n === goal) break;
      if (closed[n]) continue;
      closed[n] = 1;
      const ci = n % w, cj = Math.floor(n / w);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ci + di, b = cj + dj;
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const m = b * w + a;
        if (blocked[m] || closed[m]) continue;
        if (di && dj && (blocked[cj * w + a] || blocked[b * w + ci])) continue;
        const c = g[n] + (di && dj ? 1.414 : 1);
        if (c < g[m]) { g[m] = c; from[m] = n; push(c + H(m), m); }
      }
    }
    if (from[goal] < 0 && goal !== start) return [];
    const raw: Pt[] = [];
    for (let n = goal; n >= 0; n = from[n]) raw.push(this.pt(n));
    raw.reverse();
    const out: Pt[] = [];
    for (let i = 0; i < raw.length - 1;) {
      let j = raw.length - 1;
      while (j > i + 1 && !this.sees(raw[i], raw[j])) j--;
      out.push(raw[j]); i = j;
    }
    return out.length ? out : raw;
  }
}
