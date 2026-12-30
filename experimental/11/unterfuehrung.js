// Eberstadt Bahnhof'taki demiryolu köprüsünün altı: kırmızı-kahverengi kesme taş duvarlar, çıkıntılı kaide, kemerli nişlerde çelik kapılar, perçinli kirişler.
import * as THREE from 'three';
import { Parts } from '../../js/world/parts.js';
import { hash } from '../../js/world/geo.js';
import { std } from '../../js/world/masonry.js';
import { textTexture } from '../../js/world/text.js';

const TILE = Object.freeze([6.4, 3.2]); // dokunun duvarda kapladığı yer, metre
const [OUT, SLAB, BASE] = [0.07, 0.75, 1.05]; // levhanın öne çıkışı, tablanın kalınlığı, kaidenin yüksekliği
const NICHES = Object.freeze([-4.6, 4.2]); // duvarın ortasına göre, metre
const STEEP = 0.7; // js/world/grades.js: bundan dik yamaç duvardır

const sandstone = (tones, courses) => {
  const map = textTexture(1024, 512, (c, w, h) => {
    c.fillStyle = '#4c3a31'; c.fillRect(0, 0, w, h);
    const step = h / courses;
    for (let y = 0, k = 0; k < courses; y += step, k++) for (let x = -90 * (k % 2), i = 0; x < w; i++) {
      const long = 96 + hash(k * 31 + i * 7) * 96;
      c.fillStyle = tones[Math.floor(hash(k * 13 + i * 5 + 3) * tones.length)]; c.fillRect(x + 2, y + 2, long - 4, step - 4);
      c.fillStyle = `rgba(20,14,10,${hash(k * 3 + i * 11) * 0.22})`; c.fillRect(x + 2, y + step * 0.6, long - 4, step * 0.4 - 2);
      x += long;
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return std(0xffffff, 0.95, { map, side: THREE.DoubleSide });
};

const materials = () => ({
  wall: sandstone(['#8c6b56', '#9a7862', '#7d5d4b', '#a3826a', '#86604c'], 9), base: sandstone(['#8a5a49', '#94614f', '#7c4e40', '#9c6b58'], 9), trim: std(0x86604f, 0.9), niche: std(0x5d5049, 0.95),
  door: std(0x4a3f3a, 0.6, { metalness: 0.4 }), girder: std(0x5a4a40, 0.7, { metalness: 0.3 }), plate: std(0xe8e6df, 0.6), lamp: std(0xf4efe0, 0.5, { emissive: 0xffdfae, emissiveIntensity: 0.1 }),
});

const at = ([x, z, , rx, rz], off) => [x + rx * off, z + rz * off];

// Dörtgen yüzey: taban çizgisi a–b, üst köşeler c ve d, iki uçtaki yükseklikler
function quad(a, b, ya, yb, c = a, d = b) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]); const g = new THREE.BufferGeometry();
  const [p0, p1, p2, p3] = [[a, 0, 0], [b, 0, long], [d, yb, long], [c, ya, 0]];
  const p = [p0, p1, p2, p0, p2, p3, ...(c === a ? [] : [p0, p1, p3, p1, p2, p3])]; // eğri yüzey iki köşegenden de bölünür: alttaki gri yüzey hiçbir yerde öne çıkmaz
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(([q, y]) => [q[0], y, q[1]]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap(([, y, s]) => [s / TILE[0], y / TILE[1]]), 2));
  g.computeVertexNormals();
  return g;
}

// Ayağın yanı ile yamacın eteği arasındaki üçgen
function gable(parts, m, row, [nx, nz]) {
  [[-1, 6], [1, 7]].filter(([, k]) => row[k] > 0.3).forEach(([s, k]) => {
    const [inner, foot, crest] = [row[5] - 0.2, row[5] + row[k] + OUT * 2, row[5] + OUT * 2].map((o) => at(row, s * o)).map(([x, z]) => [x + nx * OUT, z + nz * OUT]);
    parts.add(m.wall, quad(inner, foot, row[2], row[2], inner, crest));
  });
}

// Köprünün bir ayağı: row kesitinin altındaki duvar, [nx, nz] yola bakar
function abutment(parts, m, row, [nx, nz]) {
  const [half, top] = [row[5], row[2] - SLAB]; const [a, b] = [-half, half].map((o) => at(row, o)).map(([x, z]) => [x + nx * OUT, z + nz * OUT]);
  parts.frame.identity(); parts.add(m.wall, quad(a, b, top, top)); gable(parts, m, row, [nx, nz]);
  parts.at(row[0], 0, row[1], nx, nz).box(m.base, half * 2, BASE, 0.24, 0, BASE / 2, 0.12).box(m.trim, half * 2, 0.16, 0.3, 0, BASE + 0.05, 0.13).box(m.trim, half * 2, 0.34, 0.4, 0, top - 0.55, 0.16);
  NICHES.forEach((s) => {
    parts.box(m.niche, 1.5, 2.3, 0.1, s, 1.15, 0.22).add(m.niche, new THREE.CylinderGeometry(0.75, 0.75, 0.1, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(s, 2.3, 0.22));
    parts.box(m.door, 0.9, 2.05, 0.08, s, 1.03, 0.3).box(m.plate, 0.08, 0.16, 0.05, s + 0.32, 1.05, 0.36);
  });
  for (const s of [-6.5, 0, 6.5]) parts.box(m.girder, 0.06, 0.06, 0.8, s, top - 1, 0.5).box(m.lamp, 0.7, 0.12, 0.24, s, top - 1.06, 0.95);
}

// Kanat duvarları: yamacın dik kesildiği kesitler; js/world/grades.js'teki yüzeyin hemen önündedir
function wings(parts, m, rows) {
  parts.frame.identity();
  rows.slice(1).forEach((q, i) => {
    const p = rows[i];
    if (p[8] && q[8]) return;
    [[-1, 6], [1, 7]].forEach(([s, k]) => {
      if (Math.max(p[k], q[k]) >= Math.abs(p[2]) * STEEP || p[2] < 1.5) return;
      const [a, b] = [p, q].map((r) => at(r, s * (r[5] + r[k] + OUT * 2)));
      const [c, d] = [p, q].map((r) => at(r, s * (r[5] + OUT * 2)));
      parts.add(m.wall, quad(a, b, p[2], q[2], c, d));
    });
  });
}

function girders(parts, m, deck) {
  const [first, last] = [deck[0], deck.at(-1)]; const long = Math.hypot(last[0] - first[0], last[1] - first[1]);
  const mid = [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2]; const [, , top, rx, rz, half] = deck[Math.floor(deck.length / 2)];
  [-1, 1].forEach((s) => { // dış yüzdeki kiriş, köşebentleri ve yükseklik levhası
    parts.at(mid[0] + rx * half * s, 0, mid[1] + rz * half * s, rx * s, rz * s).box(m.girder, long, SLAB + 0.1, 0.12, 0, top - SLAB / 2 - 0.03, 0.08).box(m.trim, long, 0.12, 0.3, 0, top + 0.05, 0.1).box(m.plate, long * 0.62, 0.34, 0.05, 0, top - SLAB / 2, 0.17);
    for (let u = -long / 2 + 0.4; u < long / 2; u += 1.3) parts.box(m.girder, 0.08, SLAB, 0.1, u, top - SLAB / 2, 0.16);
  });
  for (let o = -half + 1; o < half; o += 1.9) parts.at(mid[0] + rx * o, 0, mid[1] + rz * o, rx, rz).box(m.girder, long, 0.24, 0.16, 0, top - SLAB - 0.12, 0);
}

export function buildUnterfuehrung(grades) {
  const [parts, m] = [new Parts(), materials()];
  const { rows } = grades.find((g) => g.name === 'Bahn'); const deck = rows.filter((r) => r[8]);
  const [first, last] = [deck[0], deck.at(-1)]; const long = Math.hypot(last[0] - first[0], last[1] - first[1]); const u = [(last[0] - first[0]) / long, (last[1] - first[1]) / long];
  abutment(parts, m, first, u); abutment(parts, m, last, u.map((v) => -v));
  wings(parts, m, rows); girders(parts, m, deck);
  return { group: parts.build(), setLamps(level) { m.lamp.emissiveIntensity = 0.1 + level * 5; } };
}
