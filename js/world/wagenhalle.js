// Wagenhalle Griesheim: eski tramvay salonu. Koyu kırmızı tuğla, üçlü yüksek pencereler, yayvan gri çatı. Linie 10 çevresinden dolaşır.
import * as THREE from 'three';
import { Batch } from './geo.js';
import { facade, outward, std } from './masonry.js';
import { Parts } from './parts.js';
import { FONT, textTexture } from './text.js';

const [EAVES, RIDGE, OVER] = [5.6, 8.2, 0.7]; // metre: saçak, mahya, çatının taşması
const BAY = 7.2; // metre; bir pencere üçlüsünün boyu
const SIGN = Object.freeze([5.4, 0.8]);

// Bir pencere üçlüsü: ince çıtalı camlar, altta taş denizlik, üstte ve altta tuğla kuşak
function brick() {
  const [w, h] = [512, 400]; const sx = w / BAY; const y = (m) => h - (m / EAVES) * h;
  return facade(w, h, (c, pane) => {
    c.fillStyle = '#7d3b2c'; c.fillRect(0, 0, w, h);
    for (let row = 0; row * 7 < h; row++) for (let k = 0; k < 28; k++) { c.fillStyle = ['#8a4231', '#74352a', '#93493a', '#6b3126'][(k * 7 + row * 5 + ((k * row) % 3)) % 4]; c.fillRect(((k + (row % 2) / 2) * w) / 27 - 10, row * 7, w / 27 - 1.6, 5.6); }
    c.fillStyle = '#8e8174'; c.fillRect(0, y(0.45), w, h - y(0.45));
    [1.5, 3.05, 4.6].forEach((x) => {
      const [left, wide, top, high] = [(x - 0.5) * sx, 1.05 * sx, y(4.35), y(1.55) - y(4.35)];
      pane(left, top, wide, high);
      c.strokeStyle = '#d8cda4'; c.lineWidth = 3;
      for (let i = 0; i <= 3; i++) { c.beginPath(); c.moveTo(left + (i * wide) / 3, top); c.lineTo(left + (i * wide) / 3, top + high); c.stroke(); }
      for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(left, top + (i * high) / 6); c.lineTo(left + wide, top + (i * high) / 6); c.stroke(); }
    });
    c.fillStyle = '#a89c88'; c.fillRect(0.7 * sx, y(1.55), 4.9 * sx, 9);
  }, true);
}

const lettering = () => textTexture(768, 114, (c, w, h) => {
  c.fillStyle = '#23372f'; c.fillRect(0, 0, w, h); c.fillStyle = '#efe6cd'; c.font = `700 78px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Wagenhalle', w / 2, h / 2 + 4);
});

// Salonun uzun ekseni: en uzun duvarın yönü
function frameOf(ring) {
  const edges = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return { p, q, l: Math.hypot(q[0] - p[0], q[1] - p[1]) }; });
  const { p, q, l } = edges.reduce((a, b) => (b.l > a.l ? b : a));
  const [ux, uz] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  const flat = ring.map(([x, z]) => [(x - p[0]) * ux + (z - p[1]) * uz, -(x - p[0]) * uz + (z - p[1]) * ux]);
  const range = (k) => [Math.min(...flat.map((v) => v[k])), Math.max(...flat.map((v) => v[k]))];
  const [[a0, a1], [b0, b1]] = [range(0), range(1)];
  return { edges, to: (a, b) => [p[0] + ux * a - uz * b, p[1] + uz * a + ux * b], a0, a1, b0, b1, ux, uz };
}

function walls(batch, edges) {
  edges.filter((e) => e.l > 0.1).forEach(({ p, q, l }) => {
    const n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l];
    const bays = Math.max(1, Math.round(l / BAY)); const u = l < BAY * 0.7 ? 0.05 : bays; // dar duvarda pencere yoktur
    batch.quad([[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], EAVES, q[1]], [p[0], EAVES, p[1]]], n, { uv: [[0, 0], [u, 0], [u, 1], [0, 1]] });
  });
}

function roof(batch, gable, { to, a0, a1, b0, b1 }) {
  const mid = (b0 + b1) / 2;
  const point = (a, b, y) => { const [x, z] = to(a, b); return [x, y, z]; };
  const drop = (OVER * (RIDGE - EAVES)) / ((b1 - b0) / 2);
  [[b0 - OVER, -1], [b1 + OVER, 1]].forEach(([edge]) => {
    const [p, q, r, s] = [point(a0 - OVER, edge, EAVES - drop), point(a1 + OVER, edge, EAVES - drop), point(a1 + OVER, mid, RIDGE), point(a0 - OVER, mid, RIDGE)];
    const n = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).cross(new THREE.Vector3(...s).sub(new THREE.Vector3(...p))).normalize();
    batch.quad([p, q, r, s], (n.y < 0 ? n.negate() : n).toArray(), { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
  });
  [a0, a1].forEach((a) => {
    const [x0, z0] = to(a, b0); const [x1, z1] = to(a, b1); const l = Math.hypot(x1 - x0, z1 - z0); const s = a === a0 ? -1 : 1;
    const n = [((z1 - z0) / l) * s, 0, (-(x1 - x0) / l) * s];
    gable.quad([point(a, b0, EAVES), point(a, b1, EAVES), point(a, mid, RIDGE), point(a, mid, RIDGE)], n, { uv: [[0, 0.02], [0.05, 0.02], [0.03, 0.2], [0.03, 0.2]] });
  });
}

export function buildWagenhalle(ring) {
  const frame = frameOf(outward(ring)); const parts = new Parts(); const group = new THREE.Group();
  const [wall, top, gable] = [new Batch({ uv: 2 }), new Batch({ uv: 2 }), new Batch({ uv: 2 })];
  walls(wall, frame.edges); roof(top, gable, frame);
  const skin = brick(); skin.side = THREE.DoubleSide;
  const slate = std(0x565b5e, 0.85, { side: THREE.DoubleSide }); const dark = std(0x3c4245, 0.6);
  // Mahyadaki uzun ışıklık ve güneş panelleri, uydu görüntüsündeki gibi
  const [cx, cz] = frame.to((frame.a0 + frame.a1) / 2, (frame.b0 + frame.b1) / 2);
  parts.at(cx, 0, cz, -frame.uz, frame.ux).box(dark, (frame.a1 - frame.a0) * 0.55, 0.5, 1.8, 0, RIDGE + 0.1, 0);
  const sign = std(0xffffff, 0.6, { map: lettering(), emissive: 0xffffff, emissiveIntensity: 0 }); sign.emissiveMap = sign.map;
  // Yazı, caddeye (güneye) bakan en uzun duvardadır
  const south = frame.edges.filter((e) => e.q[0] !== e.p[0] && -(e.q[0] - e.p[0]) / e.l > 0.5).reduce((a, b) => (b.l > a.l ? b : a));
  const [nx, nz] = [(south.q[1] - south.p[1]) / south.l, -(south.q[0] - south.p[0]) / south.l];
  parts.at((south.p[0] + south.q[0]) / 2, 0, (south.p[1] + south.q[1]) / 2, nx, nz).add(sign, new THREE.PlaneGeometry(...SIGN).translate(0, EAVES - 0.62, 0.06));
  [[wall, skin], [gable, skin], [top, slate]].forEach(([batch, material]) => { const mesh = new THREE.Mesh(batch.build(), material); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); });
  group.add(parts.build());
  return { group, setLamps(level) { skin.emissiveIntensity = level * 0.35; sign.emissiveIntensity = level * 0.6; } };
}
