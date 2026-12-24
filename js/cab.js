import { FONT } from './world/text.js';

const W = 512;
const H = 288;
const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function dial(c, cx, cy, r, value, max, limit, analog) {
  const angle = (v) => Math.PI * 0.78 + (v / max) * Math.PI * 1.44;
  c.lineWidth = r * 0.07; c.strokeStyle = analog ? '#d8d4c4' : '#33486b';
  c.beginPath(); c.arc(cx, cy, r, angle(0), angle(max)); c.stroke();
  if (!analog) { c.strokeStyle = value > limit + 3 ? '#ff4a3a' : '#f2b21b'; c.beginPath(); c.arc(cx, cy, r, angle(0), angle(Math.min(max, value))); c.stroke(); }
  c.fillStyle = c.strokeStyle = analog ? '#e9e5d6' : '#c9d6ea'; c.font = `600 ${r * 0.21}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 2.5;
  for (let v = 0; v <= max; v += 5) {
    const a = angle(v); const long = v % 10 === 0;
    c.beginPath(); c.moveTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93); c.lineTo(cx + Math.cos(a) * r * (long ? 0.8 : 0.87), cy + Math.sin(a) * r * (long ? 0.8 : 0.87)); c.stroke();
    if (v % 20 === 0) c.fillText(String(v), cx + Math.cos(a) * r * 0.63, cy + Math.sin(a) * r * 0.63);
  }
  const l = angle(limit); c.fillStyle = '#ff4a3a'; c.beginPath(); c.arc(cx + Math.cos(l) * r * 1.07, cy + Math.sin(l) * r * 1.07, r * 0.055, 0, 7); c.fill();
  if (analog) {
    const a = angle(Math.min(max, value)); c.strokeStyle = '#ff6a2a'; c.lineWidth = 6; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); c.stroke();
    c.fillStyle = '#ddd'; c.beginPath(); c.arc(cx, cy, r * 0.08, 0, 7); c.fill();
  }
}

const begin = (screen, bg) => { const c = screen.ctx; c.fillStyle = bg; c.fillRect(0, 0, W, H); return c; };

function speedScreen(screen, s, isAnalog) {
  const c = begin(screen, isAnalog ? '#0c0c0b' : '#071226');
  dial(c, W / 2, 158, 122, s.kmh, 80, s.limit, isAnalog);
  if (!isAnalog) { c.fillStyle = '#fff'; c.font = `700 84px ${FONT}`; c.fillText(String(Math.round(s.kmh)), W / 2, 166); }
  c.fillStyle = '#8ea3c4'; c.font = `500 22px ${FONT}`; c.fillText('km/h', W / 2, 232);
}

const delay = (s) => `${s.delta > 0 ? '+' : '−'}${clock(Math.abs(s.delta))}`;

function tripScreen(screen, s) {
  const c = begin(screen, '#0a1a12'); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  const row = (label, value, y, color = '#d9ffe4') => { c.fillStyle = '#6fae86'; c.font = `500 22px ${FONT}`; c.fillText(label, 22, y - 34); c.fillStyle = color; c.font = `600 38px ${FONT}`; c.fillText(value, 22, y, W - 44); };
  row(`Linie ${s.line} · nächste Haltestelle`, s.next, 76); row('Entfernung', `${Math.max(0, Math.round(s.distance))} m`, 164);
  row('Fahrplan', delay(s), 252, Math.abs(s.delta) < 45 ? '#d9ffe4' : '#ffd05a');
}

// ST13/ST14 terminali: gri ekran, solda gecikme, sağda sıradaki duraklar
function terminalScreen(screen, s) {
  const c = begin(screen, '#7f8d86'); c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillStyle = '#17242c'; c.font = `700 46px ${FONT}`; c.fillText(delay(s), 14, 42);
  c.font = `500 26px ${FONT}`; c.fillText(`Linie ${s.line}`, 14, 92); c.fillText(`${Math.max(0, Math.round(s.distance))} m`, 14, 130);
  for (let i = 0; i < 4; i++) c.fillRect(18 + i * 13, 214 - i * 9, 9, 12 + i * 9);
  const from = Math.max(0, Math.min(s.progress.length - 5, s.nextIndex - 1));
  s.progress.slice(from, from + 5).forEach((stop, i) => {
    const isNext = from + i === s.nextIndex;
    c.fillStyle = isNext ? '#1d3f58' : 'rgba(23,36,44,.10)'; c.fillRect(184, 6 + i * 47, 322, 43);
    c.fillStyle = isNext ? '#dfe9e6' : '#17242c'; c.font = `600 29px ${FONT}`; c.fillText(stop.name, 196, 29 + i * 47, 300);
  });
  c.fillStyle = '#33433f'; c.fillRect(0, 246, W, 42);
}

// Sekiz renkli lamba; yanan parlar
function lampRow(screen, s) {
  const c = begin(screen, '#050505');
  const isFast = s.kmh > s.limit + 3;
  const lamps = [[s.emergency, '#ff3d2c', '#5c1712'], [s.headlights, '#ffffff', '#8b8d8c'], [s.doorsOpen, '#ff4836', '#6b1a14'], [!s.doorsOpen, '#25e08f', '#0c4a35'], [s.waiting > 0, '#fff04a', '#75701a'], [s.braking, '#fff04a', '#75701a'], [isFast, '#ff5a45', '#6e241b'], [s.signal?.aspect === 'F0', '#ff5a45', '#6e241b']];
  lamps.forEach(([on, lit, dark], i) => { c.fillStyle = on ? lit : dark; c.fillRect(i * 64 + 5, 16, 54, 256); });
}

function statusScreen(screen, s) {
  const c = begin(screen, '#121212'); c.textAlign = 'center'; c.textBaseline = 'middle';
  const lamp = (x, y, on, color, label) => { c.fillStyle = on ? color : '#26282b'; c.beginPath(); c.roundRect(x, y, 224, 74, 8); c.fill(); c.fillStyle = on ? '#0a0a0a' : '#7e848b'; c.font = `600 28px ${FONT}`; c.fillText(label, x + 112, y + 39); };
  lamp(22, 20, s.doorsOpen, '#ff5a3c', 'TÜREN'); lamp(266, 20, !s.doorsOpen, '#58d977', 'FAHRFREI');
  lamp(22, 107, s.braking, '#ffb52e', 'BREMSE'); lamp(266, 107, s.emergency, '#ff3b30', 'GEFAHR');
  lamp(22, 194, s.headlights, '#cfe4ff', 'LICHT'); lamp(266, 194, s.kmh > s.limit + 3, '#ff3b30', 'V MAX');
}

// dash: analog (ST12), mixed (ST13, ST14), screens (ST15)
export function drawScreens(screens, s, dash) {
  const isMixed = dash === 'mixed';
  const draw = [(x) => speedScreen(x, s, dash !== 'screens'), (x) => (isMixed ? terminalScreen : tripScreen)(x, s), (x) => (isMixed ? lampRow : statusScreen)(x, s)];
  screens.forEach((screen, i) => { if (!screen) return; draw[i](screen); screen.texture.needsUpdate = true; });
}
