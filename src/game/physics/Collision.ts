export interface Box {
  x0: number; z0: number; x1: number; z1: number; y0: number; y1: number;
  /** Disabled boxes are ignored (open doors). */
  on: boolean;
  /** Doors are passable for pathfinding, because Harold can open them. */
  door?: boolean;
}

/** Static AABB world. Characters are circles on the floor plane; sight and camera use 3D segments. */
export class CollisionWorld {
  boxes: Box[] = [];

  add(x0: number, z0: number, x1: number, z1: number, y1: number, y0 = 0, door = false): Box {
    const b: Box = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), y0, y1, on: true, door };
    this.boxes.push(b);
    return b;
  }

  /** Push a circle out of everything it overlaps. Sliding along walls falls out of this for free. */
  resolve(p: { x: number; z: number }, r: number) {
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const b of this.boxes) {
        if (!b.on || b.y0 > 1.5) continue;
        const cx = Math.max(b.x0, Math.min(p.x, b.x1));
        const cz = Math.max(b.z0, Math.min(p.z, b.z1));
        const dx = p.x - cx, dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
        } else {
          const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bt = b.z1 - p.z;
          const m = Math.min(l, rr, t, bt);
          if (m === l) p.x = b.x0 - r;
          else if (m === rr) p.x = b.x1 + r;
          else if (m === t) p.z = b.z0 - r;
          else p.z = b.z1 + r;
        }
      }
      if (!hit) return;
    }
  }

  /** Fraction (0..1) of the segment that is free of obstacles. 1 = nothing in the way. */
  cast(ax: number, ay: number, az: number, bx: number, by: number, bz: number, pad = 0): number {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    let best = 1;
    for (const b of this.boxes) {
      if (!b.on) continue;
      let t0 = 0, t1 = best;
      const axis = (o: number, d: number, lo: number, hi: number) => {
        if (Math.abs(d) < 1e-8) return o >= lo && o <= hi;
        let a = (lo - o) / d, c = (hi - o) / d;
        if (a > c) { const s = a; a = c; c = s; }
        t0 = Math.max(t0, a); t1 = Math.min(t1, c);
        return t0 <= t1;
      };
      if (axis(ax, dx, b.x0 - pad, b.x1 + pad) && axis(az, dz, b.z0 - pad, b.z1 + pad) && axis(ay, dy, b.y0 - pad, b.y1 + pad)) best = Math.min(best, t0);
    }
    return best;
  }

  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    return this.cast(ax, ay, az, bx, by, bz) >= 1;
  }
}
