import type { LoopSound } from '../world/layout';

type Voice = { stop(): void };

/** Everything is synthesised with Web Audio, so there are no sound files to download or license. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private music!: GainNode; private sfx!: GainNode;
  private noiseBuf!: AudioBuffer;
  private loop: { kind: string; v: Voice } | null = null;
  private washer: { v: Voice; g: GainNode; pan: StereoPannerNode } | null = null;
  private pad!: { g: GainNode; f: BiquadFilterNode };
  /** Chore sounds pass through here, so they can come from across the house. */
  private job!: { g: GainNode; p: StereoPannerNode };
  private creaks = 9; private next = 0; private beat = 0; private heart = 0;
  private vol = { master: 0.8, music: 0.6, sfx: 0.9 };
  intensity = 0; chasing = false; playing = false;

  /** Must be called from a click: browsers refuse to start audio otherwise. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.music = c.createGain(); this.sfx = c.createGain();
    const comp = c.createDynamicsCompressor();
    this.music.connect(this.master); this.sfx.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.volumes(this.vol);
    this.job = { g: c.createGain(), p: c.createStereoPanner() }; this.job.g.connect(this.job.p); this.job.p.connect(this.sfx);
    const g = c.createGain(), f = c.createBiquadFilter(); g.gain.value = 0.05; f.type = 'lowpass'; f.frequency.value = 260;
    for (const [hz, det] of [[55, -6], [55, 7], [82.4, 0], [130.8, 5]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = det; o.connect(f); o.start(); }
    f.connect(g); g.connect(this.music); this.pad = { g, f }; this.next = c.currentTime + 0.1;
  }
  volumes(v: { master: number; music: number; sfx: number }) {
    this.vol = { master: v.master, music: v.music, sfx: v.sfx };
    if (!this.ctx) return;
    this.master.gain.value = v.master; this.music.gain.value = v.music * 0.8; this.sfx.gain.value = v.sfx;
  }
  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }

  close() { void this.ctx?.close(); this.ctx = null; }

  // ------------------------------------------------------------- primitives
  private tone(hz: number, dur: number, vol: number, o: { type?: OscillatorType; to?: number; at?: number; pan?: number; out?: AudioNode; lp?: number; attack?: number } = {}) {
    const c = this.ctx; if (!c) return;
    const t = o.at ?? c.currentTime, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(hz, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (o.attack ?? 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n: AudioNode = osc; if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; n.connect(f); n = f; }
    n.connect(g); this.out(g, o.pan, o.out); osc.start(t); osc.stop(t + dur + 0.03);
  }
  private noise(hz: number, dur: number, vol: number, o: { type?: BiquadFilterType; q?: number; to?: number; at?: number; pan?: number; out?: AudioNode; attack?: number } = {}) {
    const c = this.ctx; if (!c) return;
    const t = o.at ?? c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1; f.frequency.setValueAtTime(hz, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (o.attack ?? 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); this.out(g, o.pan, o.out); s.start(t, Math.random()); s.stop(t + dur + 0.03);
  }
  private out(n: AudioNode, pan?: number, to?: AudioNode) {
    if (pan) { const p = this.ctx!.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; }
    n.connect(to ?? this.sfx);
  }
  private get now() { return this.ctx?.currentTime ?? 0; }

  // ------------------------------------------------------------- one-shots
  step(kind: 'walk' | 'run' | 'crouch', tiled: boolean, vol = 1, pan = 0) { const v = (kind === 'run' ? 0.3 : kind === 'walk' ? 0.13 : 0.03) * vol; if (v < 0.004) return; this.noise(tiled ? 1500 : 480, 0.07, v, { q: 0.8, pan }); this.tone(tiled ? 190 : 105, 0.07, v * 0.7, { to: 60, pan }); }
  haroldStep(vol: number, pan: number, fast: boolean) { if (vol < 0.01) return; this.tone(fast ? 82 : 68, 0.2, vol * 1.1, { to: 34, pan }); this.noise(170, 0.12, vol * 0.8, { type: 'lowpass', pan }); this.noise(2600, 0.03, vol * 0.1, { pan }); }
  door(open: boolean, vol = 1, pan = 0) { const c = this.now; for (let i = 0; i < 5; i++) this.tone(290 + i * (open ? 38 : -22) + Math.random() * 30, 0.09, 0.035 * vol, { type: 'sawtooth', at: c + i * 0.055, lp: 1100, pan }); if (!open) { this.tone(95, 0.16, 0.4 * vol, { to: 42, at: c + 0.26, pan }); this.noise(420, 0.09, 0.3 * vol, { at: c + 0.26, pan }); } else this.noise(2200, 0.03, 0.12 * vol, { at: c, pan }); }
  squeak(vol = 1, pan = 0) { this.tone(610, 0.24, 0.1 * vol, { type: 'sawtooth', to: 930, lp: 2400, pan }); this.tone(415, 0.28, 0.07 * vol, { type: 'square', to: 560, lp: 1500, pan }); }
  click() { this.tone(520, 0.06, 0.12, { type: 'triangle', to: 700 }); }
  chore() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 0.13, { type: 'triangle', at: this.now + i * 0.07 })); }
  hide(vol = 1, pan = 0) { this.noise(700, 0.3, 0.16 * vol, { to: 240, pan }); this.tone(130, 0.12, 0.2 * vol, { to: 70, at: this.now + 0.2, pan }); }
  gasp(vol = 1, pan = 0) { this.noise(1500, 0.32, 0.22 * vol, { to: 3200, q: 2, attack: 0.15, pan }); }
  power(off: boolean) { this.tone(off ? 220 : 60, 0.6, 0.25, { type: 'sawtooth', to: off ? 28 : 120, lp: 700 }); this.noise(3000, 0.06, 0.3); }
  /** Harold talks in cartoon mumbles; the subtitles carry the meaning. */
  mumble(angry: boolean, vol: number, pan: number) { const n = angry ? 6 : 4; for (let i = 0; i < n; i++) { const f = (angry ? 135 : 92) * (0.85 + Math.random() * 0.4); this.tone(f, 0.13, vol * (angry ? 0.42 : 0.26), { type: 'sawtooth', to: f * (0.8 + Math.random() * 0.35), at: this.now + i * 0.125, lp: angry ? 1150 : 620, pan, attack: 0.02 }); } }
  snore(vol: number, pan: number) { this.tone(58, 1.0, vol * 0.4, { type: 'sawtooth', to: 74, lp: 330, pan, attack: 0.35 }); this.noise(520, 0.75, vol * 0.14, { at: this.now + 1.15, pan, attack: 0.3 }); }
  hic(vol: number, pan: number) { this.tone(210, 0.09, vol * 0.4, { type: 'sawtooth', to: 520, lp: 1300, pan }); this.noise(900, 0.05, vol * 0.2, { at: this.now + 0.07, pan }); }
  /** Three swallows and the clink of the bottle coming down. */
  gulp(vol: number, pan: number) { const c = this.now; for (let i = 0; i < 3; i++) this.tone(230 - i * 18, 0.12, vol * 0.3, { to: 95, at: c + 0.65 + i * 0.24, pan }); this.tone(1900, 0.12, vol * 0.05, { type: 'triangle', at: c + 1.75, pan }); }
  /** The house settling: a long creak or a knock in the walls. */
  creak() { const c = this.now, pan = Math.random() * 1.6 - 0.8, f = 70 + Math.random() * 60; if (Math.random() < 0.6) for (let i = 0; i < 9; i++) this.tone(f + i * 5 + Math.random() * 12, 0.11, 0.028, { type: 'sawtooth', lp: 520, at: c + i * (0.07 + Math.random() * 0.05), pan }); else for (let i = 0; i < 2; i++) this.tone(64, 0.2, 0.1, { to: 36, at: c + i * 0.42, pan }); }
  spotted() { for (const f of [311, 330, 466, 494]) this.tone(f, 0.85, 0.14, { type: 'sawtooth', lp: 2400, to: f * 1.06 }); this.tone(62, 0.6, 0.5, { to: 30 }); }
  /** A low, sinking chord. */
  caught() { const c = this.now; for (const f of [55, 58.3, 82.4]) this.tone(f, 3.2, 0.16, { type: 'sawtooth', lp: 320, to: f * 0.84, at: c, attack: 0.25 }); }
  /** A dull thud, as if heard through a wall. */
  blow() { this.tone(74, 0.32, 0.75, { to: 30 }); this.noise(150, 0.2, 0.5, { type: 'lowpass', to: 60 }); }
  win() { const c = this.now; [523, 659, 784, 659, 784, 1047].forEach((f, i) => { this.tone(f, 0.4, 0.16, { type: 'triangle', at: c + i * 0.13 }); this.tone(f / 2, 0.4, 0.09, { type: 'square', lp: 900, at: c + i * 0.13 }); }); for (const f of [523, 659, 784, 1047]) this.tone(f, 1.5, 0.1, { type: 'triangle', at: c + 0.85 }); }
  tick() { this.tone(1300, 0.03, 0.09, { type: 'square' }); }
  thunder() { this.noise(110, 2.4, 0.6, { type: 'lowpass', to: 45, attack: 0.06 }); }

  // ------------------------------------------------------------- loops
  /** Where the chore sounds come from, as heard by the player. */
  place(vol: number, pan: number) { if (!this.ctx) return; const t = this.ctx.currentTime; this.job.g.gain.setTargetAtTime(vol, t, 0.08); this.job.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.08); }
  /** Continuous sound for the chore in progress. */
  work(kind: LoopSound | null, rush = false) {
    const key = kind && kind !== 'none' ? kind + rush : '';
    if ((this.loop?.kind ?? '') === key) return;
    this.loop?.v.stop(); this.loop = null;
    if (!key || !this.ctx) return;
    const m = rush ? 1.6 : 1;
    const layer: Record<Exclude<LoopSound, 'none'>, () => Voice> = {
      water: () => this.bed(1900, 0.09, 0.6, 9 * m), broom: () => this.bed(2500, 0.17, 0.9, 1.05 * m), mop: () => this.bed(650, 0.2, 0.9, 1.05 * m), cloth: () => this.bed(1300, 0.07, 0.9, 1.8 * m), squeak: () => this.bed(3000, 0.03, 0.8, 2 * m), sizzle: () => this.bed(5200, 0.08, 0.35, 13), vacuum: () => this.motor(118 * (rush ? 1.18 : 1), 0.12, 1700, 0.13, this.job.g), steam: () => this.bed(3900, 0.08, 0.95, 0.8 * m), clink: () => this.bed(900, 0.03, 0.9, 1.5 * m),
    };
    const v = layer[kind as 'water'](); let alive = true;
    const accent = () => {
      if (!alive) return;
      if (this.ctx?.state !== 'running') { setTimeout(accent, 300); return; }
      if (kind === 'water' || kind === 'clink' || kind === 'sizzle') this.tone(1500 + Math.random() * 1700, 0.16, 0.05, { type: 'triangle', out: this.job.g });
      if (kind === 'squeak') this.tone(1100 + Math.random() * 400, 0.17, 0.055, { to: 1900, out: this.job.g });
      if (kind === 'steam') this.noise(5200, 0.4, 0.09, { attack: 0.08, out: this.job.g });
      setTimeout(accent, (kind === 'squeak' ? 330 : 420 + Math.random() * 420) / m);
    };
    accent();
    this.loop = { kind: key, v: { stop: () => { alive = false; v.stop(); } } };
  }
  /** Filtered noise with a tremolo: covers water, brooms, cloths and steam. */
  private bed(hz: number, vol: number, depth: number, rate: number): Voice {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 0.7; g.gain.value = vol * (1 - depth / 2); l.frequency.value = rate; lg.gain.value = (vol * depth) / 2;
    l.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(this.job.g); s.start(); l.start();
    return { stop: () => { g.gain.cancelScheduledValues(c.currentTime); lg.gain.value = 0; g.gain.setTargetAtTime(0, c.currentTime, 0.05); s.stop(c.currentTime + 0.4); l.stop(c.currentTime + 0.4); } };
  }
  private motor(hz: number, vol: number, lp: number, hiss: number, out: AudioNode = this.sfx): Voice {
    const c = this.ctx!, g = c.createGain(), f = c.createBiquadFilter(), o = c.createOscillator(), o2 = c.createOscillator(), s = c.createBufferSource(), sg = c.createGain();
    f.type = 'lowpass'; f.frequency.value = lp; o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(hz * 0.4, c.currentTime); o.frequency.exponentialRampToValueAtTime(hz, c.currentTime + 0.5); o2.frequency.value = hz * 2.02; s.buffer = this.noiseBuf; s.loop = true; sg.gain.value = hiss * 5; g.gain.value = vol;
    o.connect(f); o2.connect(f); s.connect(sg); sg.connect(f); f.connect(g); g.connect(out); o.start(); o2.start(); s.start();
    return { stop: () => { g.gain.setTargetAtTime(0, c.currentTime, 0.12); for (const n of [o, o2, s]) n.stop(c.currentTime + 0.8); } };
  }
  machine(on: boolean, vol = 0, pan = 0) {
    if (!this.ctx) return;
    if (on && !this.washer) { const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); g.connect(p); p.connect(this.sfx); this.washer = { v: this.motor(46, 0.35, 420, 0.08, g), g, pan: p }; }
    if (!on && this.washer) { this.washer.v.stop(); this.washer = null; }
    if (this.washer) { this.washer.g.gain.value = vol * (0.75 + 0.25 * Math.sin(this.now * 9)); this.washer.pan.pan.value = Math.max(-1, Math.min(1, pan)); }
  }

  // ------------------------------------------------------------- adaptive score
  update(dt: number, danger: number) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const k = this.intensity;
    this.pad.g.gain.setTargetAtTime(0.045 + k * 0.07, c.currentTime, 0.4); this.pad.f.frequency.setTargetAtTime(220 + k * 900, c.currentTime, 0.4);
    if (this.playing && danger > 0.15) { this.heart -= dt; if (this.heart <= 0) { this.heart = 1.15 - danger * 0.68; const v = 0.2 + danger * 0.55; this.tone(60, 0.15, v, { to: 38 }); this.tone(52, 0.17, v * 0.75, { to: 34, at: c.currentTime + 0.17 }); } }
    if (this.playing && (this.creaks -= dt) <= 0) { this.creaks = 11 + Math.random() * 20; this.creak(); }
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime;
    while (this.next < c.currentTime + 0.15) { this.score(this.next, this.beat++, k); this.next += this.chasing ? 0.148 : 0.29 - k * 0.07; }
  }
  private score(t: number, b: number, k: number) {
    const out = this.music, root = [110, 110, 87.3, 82.4][Math.floor(b / 32) % 4];
    if (this.chasing) {
      if (b % 4 === 0) this.tone(105, 0.17, 0.5, { to: 38, at: t, out }); if (b % 4 === 2) this.noise(1900, 0.09, 0.16, { at: t, out }); if (b % 2) this.noise(7500, 0.03, 0.06, { at: t, out });
      this.tone(root * [1, 1, 1.19, 1, 1.5, 1, 1.41, 1.19][b % 8], 0.14, 0.17, { type: 'sawtooth', lp: 1000, at: t, out }); if (b % 16 === 0) for (const m of [2, 2.38, 2.83]) this.tone(root * m, 0.55, 0.06, { type: 'sawtooth', lp: 2100, at: t, out });
      return;
    }
    // A wind-up music box that is not quite in tune.
    const mel = [0, 3, 7, 12, 11, 7, 3, 2, 0, 3, 8, 12, 14, 11, 8, 7];
    if ((b % 2 === 0 && (b * 7) % 5 < 3) || b % 16 === 0) this.tone(440 * 2 ** (mel[(b >> 1) % 16] / 12) * (1 + Math.sin(b) * 0.004), 0.95, 0.04 * (1 - k * 0.4), { type: 'triangle', at: t, out });
    if (b % 8 === 0) this.tone(root, 0.7, 0.12, { type: 'triangle', at: t, out, attack: 0.02 });
    if (k > 0.3 && b % 2 === 0) this.tone(root * (b % 4 ? 1.06 : 1), 0.18, 0.11 * k, { type: 'sawtooth', lp: 600, at: t, out });
    if (k > 0.55 && b % 4 === 0) this.tone(72, 0.2, 0.3 * k, { to: 40, at: t, out });
  }
}
