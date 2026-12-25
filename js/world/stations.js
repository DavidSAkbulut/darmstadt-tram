// Hat boyundaki iki benzin istasyonu: Neckarstraße/Hügelstraße köşesi ve Prinz-Emil-Garten durağının karşısı. Marka adı ve logo kullanılmaz.
import * as THREE from 'three';
import { canopy, glow, island, materials, shop } from './fuel.js';
import { outward, std } from './masonry.js';
import { Parts } from './parts.js';
import { FONT, textTexture } from './text.js';

const BLUE = Object.freeze({ fascia: '#0b5fb8', stripe: '#5fb4ee', ink: '#fff', board: '#0b5fb8', pump: '#0b5fb8', shop: '#4c9a35', white: 0xe6e9ea, title: ['Tankstelle', 'Shop to go'] });
const RED = Object.freeze({ fascia: '#8b877f', stripe: '#c8261d', ink: '#d8281e', board: '#c8261d', pump: '#b9b5ac', shop: '#4a4642', white: 0xb9b5ac, title: ['Tankstelle', ''] });

// Fiyat tablosu yüksek bir direğin üstünde; iki yüzü okunur
function priceMast(parts, m, [x, z], [nx, nz]) {
  parts.at(x, 0, z, nx, nz).tube(m.white, 0.13, 8.2, 0, 0, 0, 10).box(m.blue, 1.7, 3.9, 0.3, 0.95, 5.9, 0);
  for (const turn of [0, Math.PI]) parts.add(m.price, new THREE.PlaneGeometry(1.6, 3.7).translate(0, 0, 0.17).rotateY(turn).translate(0.95, 5.9, 0));
}

const signMap = (text, ground, ink) => textTexture(512, 128, (c, w, h) => {
  c.fillStyle = ground; c.fillRect(0, 0, w, h); c.fillStyle = ink; c.font = `700 64px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 4);
});

// Saçak apartmana bitişir; apartmanın açık zemin katı ayaklar üstünde durur
function neckar({ canopy: roof, shop: walls }) {
  const [parts, m] = [new Parts(), materials(BLUE)]; const east = [0.977, -0.213];
  const plaster = std(0xe6d3a3); const glass = std(0x2e3942, 0.25, { metalness: 0.3 });
  canopy(parts, m, outward(roof));
  for (const [x, z] of [[251.6, 383.2], [243.6, 385]]) { parts.at(x, 0, z, ...east); island(parts, m); }
  shop(parts, m, outward(walls), east);
  for (const [x, z] of [[250.4, 376.3], [249.1, 370], [247.8, 363.8], [244.6, 377.5], [243.4, 371.2], [238.8, 378.7]]) parts.at(x, 0, z, ...east).box(m.white, 0.55, 4.35, 0.55, 0, 2.17, 0);
  parts.at(240.6, 0, 364.2, ...east).box(plaster, 3.6, 4.35, 11.6, 0, 2.17, 0).box(glass, 2.6, 2.1, 0.06, 0, 1.75, 5.8).box(m.white, 3, 0.5, 0.1, 0, 3.2, 5.82);
  priceMast(parts, m, [258.3, 375], [0.21, 0.977]);
  parts.at(242.2, 0, 395.2, -0.977, 0.213).box(m.blue, 1.3, 3.4, 0.3, 0, 1.7, 0);
  for (const turn of [0, Math.PI]) parts.add(m.price, new THREE.PlaneGeometry(1.2, 3).translate(0, 1.8, 0.17).rotateY(turn));
  return { parts, m };
}

// Uzun gri saçak yola dik uzanır; arabalar altından kuzey-güney yönünde geçer
function prinz({ canopy: roof, shop: walls }) {
  const [parts, m] = [new Parts(), materials(RED)]; const east = [0.999, 0.05];
  const red = std(0xc8261d, 0.5); const vacuum = std(0xffffff, 0.6, { map: signMap('Staubsauger', '#d9d4c8', '#c8261d') });
  canopy(parts, m, outward(roof));
  for (const x of [336.4, 341.9, 347.4, 352.6]) { parts.at(x, 0, 1176, ...east); island(parts, m); parts.box(red, 0.46, 0.5, 0.46, 0, 3.4, 0); }
  shop(parts, m, outward(walls), east);
  // Elektrikli süpürge köşesi güneydeki alçak yapının önündedir
  parts.at(340, 0, 1196.4, 0, -1).box(m.steel, 0.08, 2.5, 0.08, -1.5, 1.25, 0).box(m.steel, 0.08, 2.5, 0.08, 1.5, 1.25, 0).box(m.white, 3.2, 0.62, 0.1, 0, 2.6, 0).add(vacuum, new THREE.PlaneGeometry(3.1, 0.56).translate(0, 2.6, 0.07));
  for (const x of [-0.7, 0.9]) parts.box(m.white, 0.55, 1.5, 0.5, x, 0.75, -0.1).box(red, 0.57, 0.3, 0.52, x, 1.35, -0.1);
  priceMast(parts, m, [356.2, 1187.6], [0.05, -0.999]);
  return { parts, m };
}

export function buildStations(stations) {
  const built = [neckar(stations.neckar), prinz(stations.prinz)]; const group = new THREE.Group();
  group.add(...built.map(({ parts }) => parts.build()));
  return { group, setLamps(level) { built.forEach(({ m }) => glow(m, level)); } };
}
