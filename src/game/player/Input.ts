/** Keyboard + mouse. `pressed` is edge-triggered and consumed once per frame. */
export class Input {
  private keys = new Set<string>();
  private edge = new Set<string>();
  dx = 0; dy = 0;
  private dragging = false;
  /** Space was held when play stopped. Ignore it until released, or it would click a focused menu button. */
  private staleSpace = false;
  onUnlock = () => {};
  onEscape = () => {};
  enabled = false;
  private ac = new AbortController();

  constructor(private el: HTMLElement) {
    const o = { signal: this.ac.signal };
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.onEscape(); return; }
      if (e.code === 'Space') { if (this.enabled) this.staleSpace = true; else if (this.staleSpace) e.preventDefault(); }
      if (!this.enabled) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.press(e.code);
    }, o);
    window.addEventListener('keyup', (e) => { if (e.code === 'Space' && this.staleSpace) { e.preventDefault(); this.staleSpace = false; } this.release(e.code); }, o);
    window.addEventListener('blur', () => { this.keys.clear(); if (this.enabled) this.onUnlock(); }, o);
    window.addEventListener('mousemove', (e) => { if (this.enabled && (this.locked || this.dragging)) { this.dx += e.movementX; this.dy += e.movementY; } }, o);
    el.addEventListener('mousedown', () => { if (!this.enabled) return; this.dragging = true; this.lock(); }, o);
    window.addEventListener('mouseup', () => { this.dragging = false; }, o);
    document.addEventListener('pointerlockchange', () => { if (!this.locked && this.enabled) this.onUnlock(); }, o);
  }
  get locked() { return document.pointerLockElement === this.el; }
  /** Pointer lock can be refused (cooldown after Esc, embedded frames); drag-to-look still works then. */
  lock() { if (this.locked) return; try { Promise.resolve(this.el.requestPointerLock()).catch(() => {}); } catch { /* unsupported */ } }
  unlock() { if (this.locked) document.exitPointerLock(); }
  press(c: string) { this.keys.add(c); this.edge.add(c); }
  release(c: string) { this.keys.delete(c); }
  down(...c: string[]) { return c.some((k) => this.keys.has(k)); }
  hit(c: string) { return this.edge.has(c); }
  endFrame() { this.edge.clear(); this.dx = this.dy = 0; }
  clear() { this.keys.clear(); this.endFrame(); }
  dispose() { this.ac.abort(); }
}
