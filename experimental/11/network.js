// Duraklardaki ağ haritasına Linie 11'i ekler; normal çizimin üstüne boyanır.
import { networkTexture as base } from 'base/js/world/network.js';
import { FONT } from '../../js/world/text.js';

const [COLOR, INK, PAPER] = ['#a5673f', '#1e283a', '#e6e9ec'];
const PATH = [[156, 462], [156, 500], [230, 500], [230, 992], [34, 992], [34, 1336]];
const CORNER = 16;
const STOPS = [1046, 1104, 1162, 1220, 1278, 1336]; // Thüringer Straße'den Pfungstadt Bahnhof'a
// Katharinenstraße'ye kadar ortak duraklar; Linie 6 ile 8'in de durduğu iki durağın kutusu geniştir
const SHARED = Array.from({ length: 10 }, (_, i) => ({ y: 574 + i * 44, width: [2, 3].includes(i) ? 42 : 34 }));
const LEGEND = Object.freeze({ x: 300, y: 1350 });

export function networkTexture() {
  const texture = base();
  const c = texture.image.getContext('2d');
  c.strokeStyle = COLOR; c.lineWidth = 7; c.beginPath(); c.moveTo(...PATH[0]);
  for (let i = 1; i < PATH.length - 1; i++) c.arcTo(...PATH[i], ...PATH[i + 1], CORNER);
  c.lineTo(...PATH.at(-1)); c.stroke();
  c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 2.5;
  SHARED.forEach(({ y, width }) => { c.beginPath(); c.roundRect(226, y - 6, width, 12, 6); c.fill(); c.stroke(); });
  STOPS.forEach((y) => { c.beginPath(); c.roundRect(24, y - 6, 20, 12, 6); c.fill(); c.stroke(); });
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = `700 21px ${FONT}`; c.lineWidth = 5; c.strokeStyle = PAPER; c.fillStyle = INK;
  c.strokeText('Pfungstadt Bahnhof', 54, 1346); c.fillText('Pfungstadt Bahnhof', 54, 1346);
  c.fillStyle = COLOR; c.beginPath(); c.roundRect(LEGEND.x, LEGEND.y - 17, 42, 34, 7); c.fill();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 26px ${FONT}`; c.fillText('11', LEGEND.x + 21, LEGEND.y + 1);
  c.fillStyle = INK; c.textAlign = 'left'; c.font = `500 21px ${FONT}`; c.fillText('Pfungstadt – Hauptbahnhof', LEGEND.x + 54, LEGEND.y, 294);
  texture.needsUpdate = true;
  return texture;
}
