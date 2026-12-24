import * as THREE from 'three';
import { edges, facade, flat, outward, std } from './masonry.js';
import { Parts } from './parts.js';
import { FONT, textTexture } from './text.js';

// Friedensplatz'daki petek biçimli alçak yapı (INTeF): camlı zemin kat, beyaz kuşak, teras, geriye çekilmiş üst kat
const [PLINTH, GLASS_TOP, TERRACE] = [0.5, 3.1, 4.05]; // metre
const [UPPER_TOP, ROOF] = [6.2, 7];
const GLAZED_FROM = 862; // bu x değerinin doğusundaki kenarlar camlıdır, batısı beyaz duvar
const PANE = 1.25;

const glazing = () => facade(256, 256, (c, pane) => {
  c.fillStyle = '#5a3f38'; c.fillRect(0, 0, 256, 256);
  for (const x of [0, 128]) { pane(x + 8, 60, 112, 188); pane(x + 8, 8, 112, 42); }
}, true);
const lettering = () => textTexture(512, 128, (c, w, h) => { c.fillStyle = '#e9e7e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#3d4247'; c.font = `700 104px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('INTeF', w / 2, h / 2 + 4); });

function sheet(w, h, y, z) {
  const g = new THREE.PlaneGeometry(w, h).translate(0, y + h / 2, z); const { uv } = g.attributes; const u = Math.max(1, Math.round(w / PANE / 2));
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * u);
  return g;
}

function groundFloor(parts, m, ring) {
  parts.frame.identity(); parts.add(m.white, flat(ring, GLASS_TOP - 0.02)).add(m.white, flat(ring, TERRACE - GLASS_TOP).translate(0, GLASS_TOP, 0));
  edges(ring).forEach(({ x, z, l, nx, nz }) => {
    parts.at(x, 0, z, nx, nz).box(m.white, l + 0.1, TERRACE - GLASS_TOP + 0.05, 0.1, 0, (TERRACE + GLASS_TOP) / 2, 0.02);
    if (x > GLAZED_FROM && l > 1) parts.add(m.panes, sheet(l, GLASS_TOP - PLINTH, PLINTH, 0.03));
    else if (l > 2.5) parts.box(m.dark, l * 0.7, 0.45, 0.04, 0, 2.5, 0.02);
    if (x > GLAZED_FROM && l > 3 && nz < 0.3) parts.add(m.letters, new THREE.PlaneGeometry(2.6, 0.65).translate(0, (TERRACE + GLASS_TOP) / 2, 0.08));
  });
}

function railing(parts, m, ring) {
  edges(ring).forEach(({ x, z, l, nx, nz }) => {
    const n = Math.max(1, Math.round(l / 1.4)); parts.at(x, TERRACE, z, nx, nz);
    for (const y of [0.3, 0.55, 0.8, 1.02]) parts.box(m.dark, l, 0.035, 0.035, 0, y, -0.08);
    for (let i = 0; i <= n; i++) parts.box(m.dark, 0.05, 1.05, 0.05, (i / n - 0.5) * l, 0.52, -0.08);
  });
}

function upperFloor(parts, m, ring) {
  parts.frame.identity(); parts.add(m.white, flat(ring, UPPER_TOP - TERRACE).translate(0, TERRACE, 0)).add(m.roof, flat(ring, ROOF - UPPER_TOP + 0.12).translate(0, UPPER_TOP, 0));
  edges(ring).forEach(({ x, z, l, nx, nz }) => {
    parts.at(x, 0, z, nx, nz).box(m.band, l + 0.5, 0.55, 0.5, 0, UPPER_TOP + 0.3, 0.2).box(m.white, l + 0.5, 0.12, 0.54, 0, UPPER_TOP + 0.02, 0.2);
    if (l > 1.2) parts.add(m.panes, sheet(l - 0.2, UPPER_TOP - TERRACE - 0.2, TERRACE + 0.1, 0.03));
  });
}

export function buildPavilion({ ring, upper }, lit) {
  const panes = glazing(); lit.push(panes);
  const m = { panes, white: std(0xe9e7e2), dark: std(0x33302f, 0.5), band: std(0x3a4252, 0.6), roof: std(0x6d6f70), letters: std(0xffffff, 0.8, { map: lettering() }) };
  const parts = new Parts();
  groundFloor(parts, m, outward(ring)); railing(parts, m, outward(ring)); upperFloor(parts, m, outward(upper));
  return parts.build();
}
