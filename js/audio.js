// Bütün sesler WebAudio ile üretilir; dosya yoktur. Anons, tarayıcının Almanca sesiyle okunur.
const MOTOR = { ST12: [38, 9.5, 'sawtooth'], ST13: [52, 12, 'triangle'], ST14: [58, 13, 'triangle'], ST15: [70, 15, 'sine'] };

export class Audio {
  constructor() { this.ctx = null; this.muted = false; }

  start(vehicleId) {
    try {
      this.ctx ??= new AudioContext();
      this.ctx.resume();
    } catch (error) { console.warn('Ses açılamadı:', error); return; }
    if (!this.master) this.build();
    [this.base, this.rise, this.wave] = MOTOR[vehicleId];
    this.oscs.forEach((o) => { o.type = this.wave; });
    this.setMuted(this.muted);
  }

  build() {
    const { ctx } = this;
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = noise;
    const loop = (type, freq, q) => { const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; n.connect(f).connect(g).connect(this.master); n.start(); return { f, g }; };
    this.roll = loop('lowpass', 180, 0.7); this.squeal = loop('bandpass', 2600, 14); this.rain = loop('highpass', 2400, 0.4); this.air = loop('lowpass', 420, 0.3);
    this.motorGain = ctx.createGain(); this.motorGain.gain.value = 0;
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1100;
    this.motorGain.connect(soft).connect(this.master);
    this.oscs = [1, 2.01, 5.98].map((k, i) => { const o = ctx.createOscillator(); const g = ctx.createGain(); g.gain.value = [0.5, 0.24, 0.07][i]; o.connect(g).connect(this.motorGain); o.start(); o.ratio = k; return o; });
  }

  setMuted(muted) { this.muted = muted; if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.05); if (muted) this.hush(); }

  hush() { clearTimeout(this.speech); globalThis.speechSynthesis?.cancel(); }

  // Gizli sekmede kareler durur; ses de bağlamıyla birlikte durdurulur.
  setHidden(hidden) { if (hidden) { this.hush(); this.ctx?.suspend(); } else this.ctx?.resume(); }

  update({ v, effort, curvature, rain, active }) {
    if (!this.master) return;
    const t = this.ctx.currentTime;
    const set = (p, x) => p.setTargetAtTime(x, t, 0.08);
    const on = active ? 1 : 0;
    this.oscs.forEach((o) => set(o.frequency, (this.base + v * this.rise) * o.ratio));
    set(this.motorGain.gain, on * Math.min(0.2, 0.012 + Math.abs(effort) * 0.085 * Math.min(1, v + 0.35) + v * 0.002));
    set(this.roll.g.gain, on * Math.min(0.5, v * 0.03)); set(this.roll.f.frequency, 120 + v * 26);
    set(this.squeal.g.gain, on * Math.min(0.09, Math.max(0, Math.abs(curvature) - 0.012) * v * 0.55));
    set(this.rain.g.gain, on * rain * 0.035); set(this.air.g.gain, on * 0.03);
  }

  tone(freq, start, length, volume, type = 'sine') {
    if (!this.master) return;
    const t = this.ctx.currentTime + start; const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + length + 0.05);
  }

  bell() { [0, 0.17].forEach((s) => [1180, 2370, 3560, 4890].forEach((f, i) => this.tone(f, s, 0.75 - i * 0.12, 0.17 / (i + 1)))); }
  doors(opening) { for (let i = 0; i < (opening ? 2 : 5); i++) this.tone(opening ? 880 + i * 220 : 1040, i * 0.2, 0.14, 0.07, 'triangle'); }
  alert() { [0, 0.16].forEach((s) => this.tone(420, s, 0.13, 0.1, 'square')); }

  announce(text) {
    const synth = globalThis.speechSynthesis;
    if (this.muted || !synth) return;
    [660, 528].forEach((f, i) => this.tone(f, i * 0.28, 0.7, 0.08));
    const say = new SpeechSynthesisUtterance(text);
    say.lang = 'de-DE'; say.rate = 0.95; say.volume = 0.85;
    say.voice = synth.getVoices().find((v) => v.lang.startsWith('de')) ?? null;
    this.hush();
    this.speech = setTimeout(() => synth.speak(say), 750);
  }
}
