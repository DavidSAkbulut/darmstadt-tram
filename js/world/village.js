// Eberstadt'ın ana caddesi: dükkân yazıları, tenteler ve kuğu boyunlu yeşil lambalar. Yazılar türü söyler, gerçek işletme adı yoktur.
import * as THREE from 'three';
import { Batch, hash } from './geo.js';
import { FONT, textTexture } from './text.js';
import { Parts } from './parts.js';

const LABELS = ['Apotheke', 'Bäckerei', 'Bücher', 'Friseur', 'Blumen', 'Café', 'Metzgerei', 'Optik', 'Eiscafé', 'Schuhe', 'Kiosk', 'Uhren'];
const [ROW, WIDE] = [84, 700];
const AWNINGS = [0xd9d4c6, 0xd98a2b, 0x9c2f2a, 0x2f5a45, 0xc9c5ba, 0x38506e];
const [SIGN_Y, SIGN_H] = [3.16, 0.62];
const LAMP_GAP = 27; // metre
const std = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });

const atlas = () => textTexture(WIDE, ROW * LABELS.length, (c) => {
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 62px ${FONT}`; c.fillStyle = '#f7f3e8';
  LABELS.forEach((name, i) => c.fillText(name, WIDE / 2, (i + 0.52) * ROW, WIDE - 20));
});

// f: caddeye bakan yüz [orta x, orta z, dışa bakan yön x, z, boy]
function sign(batch, [x, z, nx, nz, long], label) {
  const w = Math.min(long * 0.8, (SIGN_H * WIDE) / ROW); const h = (w * ROW) / WIDE;
  const [tx, tz] = [nz, -nx]; const [ox, oz] = [x + nx * 0.05, z + nz * 0.05];
  const at = (s, y) => [ox + (tx * w * s) / 2, SIGN_Y + (h * y) / 2, oz + (tz * w * s) / 2];
  const [v0, v1] = [1 - (label + 1) / LABELS.length, 1 - label / LABELS.length];
  batch.quad([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], [nx, 0, nz], { uv: [[0, v0], [1, v0], [1, v1], [0, v1]] });
}

function awning(parts, material, trim, [x, z, nx, nz, long]) {
  const w = Math.min(long - 0.7, 7);
  parts.at(x, 0, z, nx, nz);
  parts.add(material, new THREE.BoxGeometry(w, 0.03, 1.5).rotateX(0.36).translate(0, 2.56, 0.72)).box(material, w, 0.2, 0.03, 0, 2.2, 1.42);
  for (const s of [-1, 1]) parts.box(trim, 0.03, 0.03, 1.4, (s * w) / 2, 2.34, 0.7);
}

// Yeşil direk, öne eğilen boyun, çan biçimli başlık
function swanNeck(parts, m, [x, z, nx, nz]) {
  parts.at(x + nx * 0.7, 0, z + nz * 0.7, nx, nz).tube(m.green, 0.055, 4.6, 0, 0, 0).tube(m.green, 0.09, 0.9, 0, 0, 0);
  parts.add(m.green, new THREE.TorusGeometry(0.42, 0.032, 6, 14, Math.PI).rotateY(Math.PI / 2).translate(0, 4.6, 0.42));
  parts.add(m.green, new THREE.ConeGeometry(0.3, 0.3, 14, 1, true).translate(0, 4.5, 0.84)).tube(m.bulb, 0.13, 0.06, 0, 4.34, 0.84, 12);
}

export function buildVillage(buildings) {
  const shops = buildings.filter((b) => b.f);
  const [parts, letters, group] = [new Parts(), new Batch({ uv: 2 }), new THREE.Group()];
  const m = { green: std(0x24503f, 0.45), bulb: new THREE.MeshStandardMaterial({ color: 0xf2ead8, emissive: 0xffc27a, emissiveIntensity: 0 }), trim: std(0x55585a) };
  m.green.side = THREE.DoubleSide;
  const cloths = AWNINGS.map((c) => std(c, 0.9));
  const lit = [];
  shops.forEach(({ f, shop }, i) => {
    if (shop) sign(letters, f, Math.floor(hash(f[0] * 1.3 + f[1]) * LABELS.length * 0.999 + i) % LABELS.length);
    if (shop && hash(f[1] * 2.1 + 5) < 0.45) awning(parts, cloths[Math.floor(hash(f[0] + 3) * cloths.length)], m.trim, f);
    if (lit.every(([x, z]) => Math.hypot(x - f[0], z - f[1]) > LAMP_GAP)) { lit.push(f); swanNeck(parts, m, [f[0] + f[3] * (f[4] / 2), f[1] - f[2] * (f[4] / 2), f[2], f[3]]); }
  });
  const text = new THREE.MeshStandardMaterial({ map: atlas(), transparent: true, alphaTest: 0.2, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0 });
  text.emissiveMap = text.map;
  if (shops.length) group.add(new THREE.Mesh(letters.build(), text), parts.build());
  return { group, setLamps(level) { m.bulb.emissiveIntensity = level * 6; text.emissiveIntensity = level * 0.5; } };
}
