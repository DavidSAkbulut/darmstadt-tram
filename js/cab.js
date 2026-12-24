import { FONT } from './world/track.js';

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

export function drawScreens(screens, s, isAnalog) {
  const [a, b, d] = screens;
  const begin = (screen, bg) => { const c = screen.ctx; c.fillStyle = bg; c.fillRect(0, 0, W, H); return c; };
  if (a) {
    const c = begin(a, isAnalog ? '#141310' : '#071226');
    dial(c, W / 2, 158, 122, s.kmh, 80, s.limit, isAnalog);
    if (!isAnalog) { c.fillStyle = '#fff'; c.font = `700 84px ${FONT}`; c.fillText(String(Math.round(s.kmh)), W / 2, 166); }
    c.fillStyle = '#8ea3c4'; c.font = `500 22px ${FONT}`; c.fillText('km/h', W / 2, 232);
    a.texture.needsUpdate = true;
  }
  if (b) {
    const c = begin(b, '#0a1a12'); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const row = (label, value, y, color = '#d9ffe4') => { c.fillStyle = '#6fae86'; c.font = `500 22px ${FONT}`; c.fillText(label, 22, y - 34); c.fillStyle = color; c.font = `600 38px ${FONT}`; c.fillText(value, 22, y, W - 44); };
    row('Linie 2 · nächste Haltestelle', s.next, 76); row('Entfernung', `${Math.max(0, Math.round(s.distance))} m`, 164);
    row('Fahrplan', `${s.delta > 0 ? '+' : '−'}${clock(Math.abs(s.delta))}`, 252, Math.abs(s.delta) < 45 ? '#d9ffe4' : '#ffd05a');
    b.texture.needsUpdate = true;
  }
  if (d) {
    const c = begin(d, '#121212'); c.textAlign = 'center'; c.textBaseline = 'middle';
    const lamp = (x, y, on, color, label) => { c.fillStyle = on ? color : '#26282b'; c.beginPath(); c.roundRect(x, y, 224, 74, 8); c.fill(); c.fillStyle = on ? '#0a0a0a' : '#7e848b'; c.font = `600 28px ${FONT}`; c.fillText(label, x + 112, y + 39); };
    lamp(22, 20, s.doorsOpen, '#ff5a3c', 'TÜREN'); lamp(266, 20, !s.doorsOpen, '#58d977', 'FAHRFREI');
    lamp(22, 107, s.braking, '#ffb52e', 'BREMSE'); lamp(266, 107, s.emergency, '#ff3b30', 'GEFAHR');
    lamp(22, 194, s.headlights, '#cfe4ff', 'LICHT'); lamp(266, 194, s.kmh > s.limit + 3, '#ff3b30', 'V MAX');
    d.texture.needsUpdate = true;
  }
}
