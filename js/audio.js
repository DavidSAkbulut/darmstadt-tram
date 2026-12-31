import { asset } from './assets.js';
import { DOOR_WARNING } from './sim/trip.js';

// Motor, yağmur ve sinyal sesleri WebAudio ile üretilir; zil, kapı, fren, viraj ve araç içi sesi ile anonslar kayıttır.
// Bir kayıt yüklenemezse üretilen ses ya da tarayıcının Almanca sesi devreye girer.
const SAMPLES = ['bell', 'door_open', 'door_close', 'brake', 'pass', 'arrive', 'ride', 'ride_fast', 'idle', 'squeal', 'city', 'city_busy', 'meow'];
const LOOPS = ['ride', 'ride_fast', 'idle', 'squeal', 'city', 'city_busy'];
const VOICES = ['welcome_schloss', 'welcome_hauptbahnhof', 'next_berliner', 'next_rhein', 'next_luisen', 'next_schloss', 'last_schloss', 'last_hauptbahnhof',
  'welcome3_lichtenbergschule', 'welcome3_hauptbahnhof', 'next_kirschen', 'next_kasino', 'next_klinikum', 'next_brandt', 'next_hauptbahnhof',
  'welcome1_eberstadt', 'welcome1_hauptbahnhof', 'welcome7_eberstadt', 'welcome7_lichtenbergschule', 'next_escholl', 'next_emil', 'next_bessung', 'next_landskron', 'next_lincoln', 'next_marien', 'next_ebert', 'next_ulrich', 'next_ketteler', 'next_katharinen', 'next_wartehalle', 'next_modau', 'next_kirche', 'next_friedhof', 'next_frankenstein', 'last_frankenstein',
  'next_kongress', 'next_schul', 'next_heinrich', 'next_goethe', 'next_freiberger', 'next_orangerie', 'next_knaben', 'next_ludwigs', 'next_lichtenbergschule', 'last_lichtenbergschule',
  'welcome9_griesheim', 'welcome9_schloss', 'welcome10_griesheim', 'welcome10_hauptbahnhof', 'next_tz', 'next_maria', 'next_waldfriedhof', 'next_otto', 'next_flughafen', 'next_stephan', 'next_kant', 'next_wagenhalle', 'next_markt', 'next_bar', 'last_bar',
  'welcome6_eberstadt', 'welcome6_arheilgen', 'welcome8_eberstadt', 'welcome8_arheilgen', 'next_pallas', 'next_rhoenring', 'next_nordbahnhof', 'next_merck', 'next_maulbeer', 'next_fiedlersee', 'next_fuchs', 'next_loewen', 'next_messeler', 'next_kolping', 'next_dreieichweg', 'last_dreieichweg'];
const VOICE_OF = { 'Berliner Allee': 'next_berliner', 'Rhein-/Neckarstraße': 'next_rhein', Luisenplatz: 'next_luisen', Schloss: 'next_schloss',
  Kirschenallee: 'next_kirschen', 'Kasinostraße': 'next_kasino', Klinikum: 'next_klinikum', 'Willy-Brandt-Platz': 'next_brandt', Hauptbahnhof: 'next_hauptbahnhof',
  'Eschollbrücker Straße': 'next_escholl', 'Prinz-Emil-Garten': 'next_emil', 'Bessunger Straße': 'next_bessung', 'Landskronstraße': 'next_landskron', 'Lincoln-Siedlung': 'next_lincoln', 'Marienhöhe': 'next_marien', 'Friedrich-Ebert-Straße': 'next_ebert', 'Carl-Ulrich-Straße': 'next_ulrich', 'Von-Ketteler-Straße': 'next_ketteler', 'Katharinenstraße': 'next_katharinen', Wartehalle: 'next_wartehalle', 'Modaubrücke': 'next_modau', Kirche: 'next_kirche', Friedhof: 'next_friedhof', Frankenstein: 'next_frankenstein',
  Kongresszentrum: 'next_kongress', 'Schulstraße': 'next_schul', 'Heinrichstraße': 'next_heinrich', 'Goethestraße': 'next_goethe', 'Freiberger Platz': 'next_freiberger', Orangerie: 'next_orangerie', Knabenschule: 'next_knaben', 'Ludwigshöhstraße': 'next_ludwigs', Lichtenbergschule: 'next_lichtenbergschule',
  'TZ Rhein Main': 'next_tz', 'Maria-Goeppert-Straße': 'next_maria', Waldfriedhof: 'next_waldfriedhof', 'Otto-Hesse-Straße': 'next_otto', 'Flughafenstraße': 'next_flughafen', 'Sankt Stephan': 'next_stephan', 'Kantstraße': 'next_kant', Wagenhalle: 'next_wagenhalle', 'Hans-Karl-Platz/Am Markt': 'next_markt', 'Platz Bar-le-Duc': 'next_bar',
  'Pallaswiesenstraße': 'next_pallas', 'Rhönring': 'next_rhoenring', Nordbahnhof: 'next_nordbahnhof', Merck: 'next_merck', Maulbeerallee: 'next_maulbeer', 'Im Fiedlersee': 'next_fiedlersee', 'Fuchsstraße': 'next_fuchs', 'Löwenplatz': 'next_loewen', 'Messeler Straße': 'next_messeler', Kolpingweg: 'next_kolping', Dreieichweg: 'next_dreieichweg' };
const WARNING = { tone: 2140, gap: 0.27, count: 8 }; // kayıt yüklenemezse çalan uyarı
const LOOP = [0.1, 0.4]; // döngü kaydının başındaki ve sonundaki pay, saniye

// Anonsun kaydı ve yazısı
const WELCOME = { 1: 'welcome1', 2: 'welcome', 3: 'welcome3', 6: 'welcome6', 7: 'welcome7', 8: 'welcome8', 9: 'welcome9', 10: 'welcome10' };
const LAST = { 'Platz Bar-le-Duc': 'last_bar' }; // öteki uçların kaydı durağın adını taşır
export const welcome = (terminal, line = '2') => ({ clip: `${WELCOME[line]}_${terminal.toLowerCase()}`, text: `Willkommen in der Linie ${line}, Richtung ${terminal}.` });
export const nextStop = (name, isLast) => (isLast
  ? { clip: LAST[name] ?? `last_${name.toLowerCase()}`, text: `Nächste Haltestelle: ${name}. Endstation. Bitte alle aussteigen.` }
  : { clip: VOICE_OF[name], text: `Nächste Haltestelle: ${name}.` });

const MOTOR = { ST12: [38, 9.5, 'sawtooth'], ST13: [52, 12, 'triangle'], ST14: [58, 13, 'triangle'], ST15: [70, 15, 'sine'], W57: [31, 8, 'sawtooth'], ST7: [36, 9, 'sawtooth'] };

export class Audio {
  constructor() { this.ctx = null; this.muted = false; this.clips = {}; this.pending = {}; this.turn = 0; this.braked = 0; this.passed = -99; this.arrived = -99; this.quiet = 0; this.loops = {}; this.closing = []; }

  start(vehicleId) {
    try {
      this.ctx ??= new AudioContext();
      this.ctx.resume();
    } catch (error) { console.warn('Ses açılamadı:', error); return; }
    if (!this.master) this.build();
    this.load();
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

  // Kayıtlar arka planda gelir; inemeyen kayıt sonraki seferde yeniden denenir.
  load() {
    const files = [...SAMPLES.map((n) => [n, asset(`sounds/${n}.mp3`)]), ...VOICES.map((n) => [n, asset(`sounds/voice/${n}.mp3`)])];
    files.filter(([name]) => !this.clips[name] && !this.pending[name]).forEach(([name, url]) => {
      this.pending[name] = this.fetchClip(name, url).catch((error) => console.warn('Ses kaydı yüklenemedi:', error)).finally(() => { delete this.pending[name]; });
    });
  }

  async fetchClip(name, url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    this.clips[name] = await this.ctx.decodeAudioData(await r.arrayBuffer());
    if (LOOPS.includes(name)) this.loops[name] = this.loop(this.clips[name]);
  }

  loop(buffer) {
    const source = this.ctx.createBufferSource(); const gain = this.ctx.createGain();
    Object.assign(source, { buffer, loop: true, loopStart: LOOP[0], loopEnd: buffer.duration - LOOP[1] + LOOP[0] });
    gain.gain.value = 0; source.connect(gain).connect(this.master); source.start(0, LOOP[0]);
    return { source, gain };
  }

  // Kaydı bir kez çalar; kayıt yoksa null döner.
  play(name, volume, { rate = 1, delay = 0 } = {}) {
    if (!this.master || !this.clips[name]) return null;
    const source = this.ctx.createBufferSource(); const gain = this.ctx.createGain();
    source.buffer = this.clips[name]; source.playbackRate.value = rate; gain.gain.value = volume;
    source.connect(gain).connect(this.master); source.start(this.ctx.currentTime + delay);
    return source;
  }

  // Kalkıştaki kanat vuruşları, animasyonla aynı gecikme ve frekansta.
  wings(birds, inside) {
    if (!this.master || this.muted) return;
    const ctx = this.ctx;
    this.flutters ??= new Set();
    for (const {delay,rate,seed} of birds) {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const rustle = ctx.createBiquadFilter();
      rustle.type = 'bandpass';
      rustle.frequency.value = 600+seed*550;
      rustle.Q.value = 0.62;
      const pan = ctx.createStereoPanner();
      pan.pan.value = (seed-0.5)*0.85;
      const gain = ctx.createGain();
      const start = ctx.currentTime+delay;
      gain.gain.value = 0;
      for (let i=0;i<11;i++) {
        const t = start+(i+0.4)/rate;
        const level = (inside ? 0.115 : 0.185)*Math.exp(-i*0.25);
        gain.gain.setValueAtTime(0,t);
        gain.gain.linearRampToValueAtTime(level,t+0.021);
        gain.gain.exponentialRampToValueAtTime(0.0001,t+0.106);
      }
      source.connect(rustle).connect(gain).connect(pan).connect(this.master);
      this.flutters.add(source);
      source.onended = () => this.flutters.delete(source);
      source.start(start,seed);
      source.stop(start+11/rate+0.12);
    }
  }

  // Kedi miyavlar; kayıt yüklenemediyse sentezlenen ses çalar
  meow(inside) {
    if (this.muted || this.play('meow', inside ? 0.5 : 0.75)) return;
    this.synthMeow(inside);
  }

  // Miyavlama: yükselip alçalan temel ses ve ağız açılıp kapanırken kayan iki rezonans.
  synthMeow(inside) {
    if (!this.master || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const voice = ctx.createOscillator();
    voice.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(11),
      new Float32Array([0,1,0.65,0.49,0.34,0.24,0.18,0.13,0.09,0.06,0.04])));
    const shape = (param, values) => {
      param.setValueAtTime(values[0], t);
      [0.08,0.22,0.36,0.51,0.69,0.78].forEach((dt,i) => param.exponentialRampToValueAtTime(values[i+1], t+dt));
    };
    shape(voice.frequency, [438,575,728,682,605,393,321]);
    const mouth = ctx.createBiquadFilter();
    const nose = ctx.createBiquadFilter();
    for (const filter of [mouth,nose]) {
      filter.type = 'peaking';
      filter.Q.value = 2.2;
      filter.gain.value = 6;
    }
    shape(mouth.frequency, [490,660,1080,1270,970,565,410]);
    shape(nose.frequency, [2350,2830,2650,2020,1510,1140,930]);
    const level = ctx.createGain();
    const volume = inside ? 0.145 : 0.21;
    shape(level.gain, [0.0001,0.42,1,0.86,0.75,0.23,0.0001].map(x => x*volume));
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(inside ? -0.14 : 0, t);
    pan.pan.linearRampToValueAtTime(inside ? 0.29 : 0, t+0.78);
    voice.connect(mouth).connect(nose).connect(level).connect(pan).connect(this.master);
    this.catVoice = voice;
    voice.onended = () => { if (this.catVoice === voice) this.catVoice = null; };
    voice.start(t);
    voice.stop(t+0.8);
  }

  // Kısa, değişken frekanslı serçe ötüşleri. Anons sırasında yeni ötüş başlamaz.
  birds(distance, inside, rain) {
    if (!this.master) return;
    const now = this.ctx.currentTime;
    const near = Math.max(0, 1 - distance / 85);
    if (!this.birdBus) {
      this.birdBus = this.ctx.createGain();
      this.birdBus.gain.value = 0;
      this.birdBus.connect(this.master);
      this.nextBird = now + 0.6;
    }
    this.birdBus.gain.setTargetAtTime(near * (inside ? 0.033 : 0.08) * (1 - rain * 0.45), now, 0.08);
    if (!near || this.muted || this.isTalking || now < this.nextBird) return;
    this.nextBird = now + 3 + Math.random() * 5;
    const base = 2150 + 850 * Math.random();
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const start = now + 0.21 * i + Math.random() * 0.04;
      const length = 0.085 + 0.065 * Math.random();
      const f = base * (0.91 + Math.random() * 0.2);
      const tone = this.ctx.createOscillator();
      const envelope = this.ctx.createGain();
      tone.frequency.setValueAtTime(f, start);
      tone.frequency.exponentialRampToValueAtTime(f * 1.48, start + length * 0.36);
      tone.frequency.exponentialRampToValueAtTime(f * 0.85, start + length);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(0.55 + Math.random() * 0.4, start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
      tone.connect(envelope).connect(this.birdBus);
      tone.start(start);
      tone.stop(start + length);
    }
  }

  setMuted(muted) { this.muted = muted; if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.05); if (muted) this.hush(); }

  hush() { this.turn++; this.cancelDoors(); clearTimeout(this.speech); this.voice?.stop(); this.voice = null; globalThis.speechSynthesis?.cancel(); }

  // Duraklatınca ya da menüye dönünce süren kayıtlar da kesilir
  rest() {
    this.hush(); this.arriving?.stop(); this.arriving = null; this.catVoice?.stop();
    this.flutters?.forEach(source => source.stop());
  }

  // Gizli sekmede kareler durur; ses de bağlamıyla birlikte durdurulur.
  setHidden(hidden) { if (hidden) { this.hush(); this.ctx?.suspend(); } else this.ctx?.resume(); }

  // Anons ya da kapı uyarısı sürerken müzik kısılır.
  get isTalking() { return Boolean(this.ctx) && this.ctx.currentTime < this.quiet; }
  hold(seconds) { if (this.ctx) this.quiet = Math.max(this.quiet, this.ctx.currentTime + seconds); }

  update({ v, effort, curvature, rain, active, inside = true, busy = 0, oncoming = Infinity, toStop = Infinity }) {
    if (!this.master) return;
    const t = this.ctx.currentTime;
    const set = (p, x) => p.setTargetAtTime(x, t, 0.08);
    const on = active ? 1 : 0;
    this.oscs.forEach((o) => set(o.frequency, (this.base + v * this.rise) * o.ratio));
    set(this.motorGain.gain, on * Math.min(0.2, 0.012 + Math.abs(effort) * 0.085 * Math.min(1, v + 0.35) + v * 0.002));
    set(this.roll.g.gain, on * Math.min(0.5, v * 0.03)); set(this.roll.f.frequency, 120 + v * 26);
    const curve = Math.max(0, Math.abs(curvature) - 0.012) * v;
    set(this.squeal.g.gain, this.loops.squeal ? 0 : on * Math.min(0.09, curve * 0.55));
    const level = (name, x) => { if (this.loops[name]) set(this.loops[name].gain.gain, on * x); };
    level('squeal', Math.min(0.16, curve * 0.9));
    // Sürüş kayıtları hıza göre birbirine geçer; dururken yardımcı makinelerin uğultusu kalır.
    const fast = Math.max(0, Math.min(1, (v - 6.5) / 5));
    const near = inside ? 1 : 0.5;
    level('ride', 0.42 * near * Math.min(1, v / 9) * (1 - fast * 0.7));
    level('ride_fast', 0.4 * near * fast);
    level('idle', 0.2 * near * Math.max(0, 1 - v / 4));
    if (this.loops.ride) set(this.loops.ride.source.playbackRate, 0.8 + Math.min(0.35, v * 0.022));
    const outside = inside ? 0.13 : 0.42;
    level('city', outside * (1 - busy)); level('city_busy', outside * busy);
    if (active && oncoming < 26 && t - this.passed > 25) { this.passed = t; this.play('pass', inside ? 0.28 : 0.5); }
    // Durağa yanaşma: yavaşlarken bir kez, dışarıda daha belirgin
    if (active && toStop < 70 && effort < -0.12 && v < 8.5 && v > 4 && t - this.arrived > 20) { this.arrived = t; this.arriving = this.play('arrive', inside ? 0.16 : 0.45); }
    // Fren gıcırtısı: durağa girerken bir kez
    if (active && effort < -0.2 && v < 3.2 && v > 1.2 && t - this.braked > 12) { this.braked = t; this.play('brake', 0.22); }
    set(this.rain.g.gain, on * rain * 0.035); set(this.air.g.gain, on * 0.03);
  }

  tone(freq, start, length, volume, type = 'sine') {
    if (!this.master) return null;
    const t = this.ctx.currentTime + start; const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + length + 0.05);
    return o;
  }

  // Çarpma: gürültü darbesi ve pes bir gövde sesi
  crash(speed) {
    if (!this.master) return;
    const t = this.ctx.currentTime; const level = Math.min(0.6, 0.12 + speed * 0.05); const length = 0.7;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * length, this.ctx.sampleRate);
    buffer.getChannelData(0).forEach((_, i, data) => { data[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / data.length); });
    const source = this.ctx.createBufferSource(); const filter = this.ctx.createBiquadFilter(); const gain = this.ctx.createGain();
    source.buffer = buffer; filter.type = 'lowpass'; filter.frequency.value = 1500; gain.gain.setValueAtTime(level, t);
    source.connect(filter).connect(gain).connect(this.master); source.start(t);
    this.tone(62, 0, 0.5, level);
  }

  bell() {
    if (this.play('bell', 0.5)) { this.play('bell', 0.42, { rate: 1.01, delay: 0.3 }); return; }
    [0, 0.17].forEach((s) => [1180, 2370, 3560, 4890].forEach((f, i) => this.tone(f, s, 0.75 - i * 0.12, 0.17 / (i + 1))));
  }

  // Uyarı sırasında vazgeçilirse kalan sesler çalmaz
  cancelDoors() { this.closing.forEach((source) => source?.stop()); this.closing = []; }

  // Kapanırken önce uyarı çalar, kapılar DOOR_WARNING sonra hareket eder.
  doors(opening) {
    this.cancelDoors();
    if (opening) { [880, 1100].forEach((f, i) => this.tone(f, i * 0.2, 0.14, 0.05, 'triangle')); this.play('door_open', 0.9, { delay: 0.15 }); return; }
    // Kayıtta sinyal var, hava DOOR_WARNING anında boşalır, kapı DOOR_TIME sonra oturur (tools/cut_sounds.py)
    const whole = this.play('door_close', 0.8);
    const beeps = whole ? [whole] : Array.from({ length: WARNING.count }, (_, i) => this.tone(WARNING.tone, i * WARNING.gap, 0.13, 0.1, 'triangle'));
    this.closing = beeps;
    this.hold(DOOR_WARNING + 2.4);
  }

  alert() { [0, 0.16].forEach((s) => this.tone(420, s, 0.13, 0.1, 'square')); }

  announce({ clip, text }) {
    if (this.muted || !this.master) return;
    this.hush();
    [660, 528].forEach((f, i) => this.tone(f, i * 0.28, 0.7, 0.08));
    const { turn } = this;
    this.hold(6);
    this.speech = setTimeout(async () => {
      await Promise.race([this.pending[clip], new Promise((done) => setTimeout(done, 4000))]);
      if (turn !== this.turn) return; // bu arada susturuldu ya da yeni anons geldi
      this.voice = this.play(clip, 0.85);
      this.hold(this.voice ? this.voice.buffer.duration + 0.3 : 5);
      if (!this.voice) this.speak(text);
    }, 750);
  }

  speak(text) {
    const synth = globalThis.speechSynthesis;
    if (!synth) return;
    const say = new SpeechSynthesisUtterance(text);
    say.lang = 'de-DE'; say.rate = 0.95; say.volume = 0.85;
    say.voice = synth.getVoices().find((v) => v.lang.startsWith('de')) ?? null;
    synth.speak(say);
  }
}
