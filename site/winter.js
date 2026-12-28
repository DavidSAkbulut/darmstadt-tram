// Kış süsü: 1 Aralık – 6 Ocak arasında kar yağar ve ilk tıklamada kısa bir çan melodisi çalar.
const SEASON = Object.freeze({ from: [11, 1], to: [0, 6] }); // ay (0'dan başlar), gün
export const isWinter = (date) => {
  const [month, day] = [date.getMonth(), date.getDate()];
  return (month === SEASON.from[0] && day >= SEASON.from[1]) || (month === SEASON.to[0] && day <= SEASON.to[1]);
};

// Jingle Bells, James Pierpont, 1857 (telifsiz): [nota (MIDI), dörtlük sayısı]
const BEAT = 0.29; // saniye
export const TUNE = Object.freeze([[76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 1], [79, 1], [79, 1], [77, 1], [74, 1], [72, 4]]);
const PARTIALS = [[1, 1, 1.5], [2, 0.45, 0.9], [2.76, 0.3, 0.6], [5.4, 0.12, 0.25]]; // çanın sesleri: kat, güç, sönme (saniye)
const VOLUME = 0.12;
const MUTED = 'glocken-aus';

const saved = (store, key) => { try { return store.getItem(key); } catch { return null; } }; // depolama kapalı olabilir
const save = (store, key, value) => { try { store.setItem(key, value); } catch { /* tercih yalnız bu sayfada geçerli kalır */ } };

function strike(ctx, out, note, at) {
  const pitch = 440 * 2 ** ((note - 69) / 12);
  PARTIALS.forEach(([ratio, level, fade]) => {
    const [tone, gain] = [ctx.createOscillator(), ctx.createGain()];
    tone.frequency.value = pitch * ratio;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + fade);
    tone.connect(gain).connect(out);
    tone.start(at);
    tone.stop(at + fade);
  });
}

function playTune() {
  const ctx = new AudioContext();
  const out = ctx.createGain();
  out.gain.value = VOLUME;
  out.connect(ctx.destination);
  const end = TUNE.reduce((at, [note, beats]) => { strike(ctx, out, note, at); return at + beats * BEAT; }, ctx.currentTime + 0.05);
  const timer = setTimeout(() => ctx.close(), (end - ctx.currentTime + 1) * 1000);
  return () => { clearTimeout(timer); if (ctx.state !== 'closed') ctx.close(); };
}

// Tarayıcı, ziyaretçi sayfaya dokunmadan ses çaldırmaz: melodi ilk tıklamayı bekler ve ziyaret başına bir kez çalar.
function ring(button, label) {
  let stop = () => {};
  let isOn = saved(localStorage, MUTED) === null;
  const show = () => { button.textContent = label(isOn); button.setAttribute('aria-pressed', String(isOn)); };
  const begin = () => { stop(); stop = playTune(); save(sessionStorage, MUTED, 'gespielt'); };
  const first = (event) => {
    if (button.contains(event.target) || event.target.closest?.('#film, a:not([href^="#"]), [type="submit"]')) return; // sayfadan ayrılırken ya da fragman açılırken çalmaz
    document.removeEventListener('click', first);
    if (isOn && !saved(sessionStorage, MUTED)) begin();
  };
  button.addEventListener('click', () => {
    isOn = !isOn;
    if (isOn) { try { localStorage.removeItem(MUTED); } catch { /* yukarıdaki gibi */ } begin(); } else { save(localStorage, MUTED, '1'); stop(); }
    show();
  });
  document.addEventListener('click', first);
  document.getElementById('film')?.addEventListener('click', () => stop());
  new MutationObserver(show).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  show();
}

const flake = (width, height) => ({ x: Math.random() * width, y: Math.random() * height, r: 0.8 + Math.random() * 2.2, v: 18 + Math.random() * 34, sway: Math.random() * 6.3 });

function snow(canvas) {
  const pen = canvas.getContext('2d');
  let flakes = [];
  let before = 0;
  const fit = () => {
    [canvas.width, canvas.height] = [innerWidth, innerHeight];
    flakes = Array.from({ length: Math.min(150, Math.round(innerWidth / 8)) }, () => flake(canvas.width, canvas.height));
    pen.fillStyle = getComputedStyle(canvas).color;
  };
  const draw = (now) => {
    requestAnimationFrame(draw); // gizli sekmede tarayıcı durdurur
    const dt = Math.min(0.1, (now - before) / 1000);
    if (dt < 0.03) return; // saniyede en çok 30 kare
    before = now;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    flakes = flakes.map((f) => ({ ...f, y: f.y > canvas.height + 4 ? -4 : f.y + f.v * dt, x: (f.x + Math.sin(now / 1600 + f.sway) * 9 * dt + canvas.width) % canvas.width }));
    flakes.forEach(({ x, y, r }) => { pen.beginPath(); pen.arc(x, y, r, 0, 6.3); pen.fill(); });
  };
  fit();
  addEventListener('resize', fit);
  requestAnimationFrame(draw);
}

export function startWinter(label, today = new Date()) {
  if (!isWinter(today)) return;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const canvas = Object.assign(document.createElement('canvas'), { className: 'snow', ariaHidden: 'true' });
    document.body.append(canvas);
    snow(canvas);
  }
  if (!('AudioContext' in window)) return;
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'bells' });
  document.body.append(button);
  ring(button, label);
}
