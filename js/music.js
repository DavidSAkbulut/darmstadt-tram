// Menü müziği: yedi parça sırayla çalar. Sefer başlayınca susar; sürüşte müzik düğmesiyle yeniden açılır.
import { asset } from './assets.js';
const TRACKS = Array.from({ length: 7 }, (_, i) => asset(`sounds/music/m${i + 1}.mp3`));
const LEVEL = Object.freeze({ menu: 0.5, drive: 0.32 });
const DUCKED = 0.25; // anons ve kapı uyarısında kalan pay
const KEY = 'music';
const DEFAULTS = Object.freeze({ menu: true, drive: false });

function readWishes() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return { menu: typeof saved?.menu === 'boolean' ? saved.menu : DEFAULTS.menu, drive: DEFAULTS.drive };
  } catch { return { ...DEFAULTS }; }
}

export class Music {
  constructor(random = Math.random) {
    this.wishes = readWishes();
    this.place = 'menu';
    this.track = Math.floor(random() * TRACKS.length);
    this.level = 0;
    this.failures = 0;
    this.isHidden = false;
    this.isMuted = false;
  }

  get isOn() { return this.wishes[this.place]; }

  // Tarayıcı sesi ancak ilk dokunuştan sonra açar; bu yüzden ilk tıklama ve tuşta yeniden denenir.
  attach(target = document) {
    this.player = document.createElement('audio');
    this.player.preload = 'none';
    this.player.addEventListener('ended', () => this.skip());
    this.player.addEventListener('playing', () => { this.failures = 0; });
    this.player.addEventListener('error', () => { this.failures++; if (this.failures < TRACKS.length) this.skip(); });
    ['pointerdown', 'keydown'].forEach((name) => target.addEventListener(name, () => { this.connect(); this.sync(); }));
    this.sync();
  }

  // iPhone ses öğesinin düzeyini değiştirtmez; kısma işini bu yüzden kazanç düğümü yapar.
  connect() {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return;
    if (!this.context) {
      this.context = new Context();
      this.gain = this.context.createGain();
      this.gain.gain.value = this.level;
      this.context.createMediaElementSource(this.player).connect(this.gain).connect(this.context.destination);
      this.player.volume = 1;
    }
    if (this.context.state !== 'running') this.context.resume().catch(() => { /* sonraki dokunuşta yeniden denenir */ });
  }

  skip() { this.track = (this.track + 1) % TRACKS.length; this.player.src = TRACKS[this.track]; this.sync(); }

  goTo(place) { this.place = place; if (place === 'drive') this.wishes = { ...this.wishes, drive: false }; this.sync(); }

  toggle() {
    this.wishes = { ...this.wishes, [this.place]: !this.isOn };
    try { localStorage.setItem(KEY, JSON.stringify(this.wishes)); } catch { /* özel pencerede depolama kapalı olabilir */ }
    this.sync();
    return this.isOn;
  }

  setMuted(muted) { this.isMuted = muted; this.sync(); }
  setHidden(hidden) { this.isHidden = hidden; if (hidden) this.player?.pause(); else this.sync(); }

  sync() {
    if (!this.player || !this.isOn || this.isMuted || this.isHidden || !this.player.paused || this.failures >= TRACKS.length) return;
    if (!this.player.src) this.player.src = TRACKS[this.track];
    this.player.play().catch(() => { /* dokunuş bekleniyor; sync sonra yeniden dener */ });
  }

  update(dt, isDucked) {
    if (!this.player) return;
    const goal = this.isOn && !this.isMuted ? LEVEL[this.place] * (isDucked ? DUCKED : 1) : 0;
    this.level += (goal - this.level) * (1 - Math.exp(-dt * (goal < this.level ? 3.5 : 1.2)));
    const level = Math.max(0, Math.min(1, this.level));
    if (this.gain) this.gain.gain.value = level; else this.player.volume = level;
    if (goal === 0 && this.level < 0.01 && !this.player.paused) this.player.pause();
  }
}
