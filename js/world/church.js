// Christuskirche, Eberstadt: alçak tuğla yan nefler, ortada düz çatılı yüksek nef, doğuda yarım daire apsis ve ayrı duran saatli çan kulesi.
// Ölçüler haritadaki taban alanından, kuş bakışı görüntüden ve fotoğraftan gelir; koordinatlar haritanın metreleridir.
import * as THREE from 'three';
import { Batch } from './geo.js';
import { Parts } from './parts.js';
import { textTexture } from './text.js';

const AISLE = 6.6; // metre; yan neflerin yüksekliği
const BAND = Object.freeze({ from: 6.3, to: 9, period: 2.9 }); // üçgen pencereli beyaz kuşak
const NAVE = Object.freeze({ west: [122.4, 5229.3], apse: [141.2, 5233], half: 5 });
const TOWER = Object.freeze({ x: 121.2, z: 5248.6, size: 4.5, brick: 19.4, clock: 22.4, panel: 3.05, turn: 0.06 });
const BRICK = 2.4; // metre; tuğla dokusunun bir karesi
const std = (color, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function brickTexture() {
  const [size, rows, columns] = [512, 28, 10];
  const [h, w] = [size / rows, size / columns];
  const t = textTexture(size, size, (c) => {
    c.fillStyle = '#b3a08c'; c.fillRect(0, 0, size, size);
    for (let r = 0; r < rows; r++) for (let k = -1; k < columns; k++) {
      const tone = Math.abs(Math.sin(r * 91.7 + ((k + columns) % columns) * 47.3) * 43758.5) % 1;
      c.fillStyle = `hsl(${18 + tone * 9} ${22 + tone * 11}% ${45 + ((tone * 7) % 1) * 15}%)`;
      c.fillRect((k + (r % 2) / 2) * w + 1.5, r * h + 1.5, w - 3, h - 3);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / BRICK, 1 / BRICK); t.anisotropy = 8;
  return t;
}

// Bir taban üstte, bir taban altta duran üçgenler. isGlow: yalnız gece parlayan camlar
const bandTexture = (isGlow) => {
  const t = textTexture(512, 512, (c, w, h) => {
    c.fillStyle = isGlow ? '#000' : '#e9e7df'; c.fillRect(0, 0, w, h);
    const [top, low, gap] = [h * 0.17, h * 0.83, w * 0.035];
    const triangle = (points, sky) => {
      c.beginPath(); points.forEach(([x, y]) => c.lineTo(x, y)); c.closePath();
      c.fillStyle = isGlow ? '#ffc985' : sky; c.fill();
      if (!isGlow) { c.strokeStyle = '#8d939a'; c.lineWidth = 6; c.stroke(); }
    };
    triangle([[gap, low], [w * 0.5 - gap, low], [w * 0.25, top]], '#39424c');
    triangle([[w * 0.5 + gap, top], [w - gap, top], [w * 0.75, low]], '#4b5661');
  });
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
};

// Yan nefin doğu ucundaki yüksek pencere: beyaz betonda düzensiz dikdörtgen camlar
const gridTexture = (isGlow) => textTexture(192, 512, (c, w, h) => {
  c.fillStyle = isGlow ? '#000' : '#eceae2'; c.fillRect(0, 0, w, h);
  c.fillStyle = isGlow ? '#ffc985' : '#37414b';
  const rows = 7; const cell = h / rows;
  for (let r = 0; r < rows; r++) {
    const cut = [0.36, 0.62, 0.5, 0.3, 0.68, 0.42, 0.58][r];
    c.fillRect(12, r * cell + 9, w * cut - 20, cell - 18); c.fillRect(w * cut + 8, r * cell + 9, w * (1 - cut) - 20, cell - 18);
  }
});

const PANEL = 512;
// Kulenin beton kafesi: sekiz kollu yıldız, arası açık
const starTexture = () => textTexture(PANEL, PANEL, (c, w, h) => {
  c.clearRect(0, 0, w, h); c.strokeStyle = '#cfc5a9'; c.lineWidth = 74; c.strokeRect(37, 37, w - 74, h - 74);
  c.lineWidth = 34; c.beginPath();
  [[0, 0, w, h], [w, 0, 0, h], [w / 2, 0, w / 2, h], [0, h / 2, w, h / 2]].forEach(([a, b, d, e]) => { c.moveTo(a, b); c.lineTo(d, e); });
  c.stroke(); c.fillStyle = '#cfc5a9'; c.beginPath(); c.arc(w / 2, h / 2, 40, 0, 7); c.fill();
});

const clockTexture = () => textTexture(PANEL, PANEL, (c, w, h) => {
  c.fillStyle = '#cfc5a9'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8e0c8';
  for (let i = 0; i < 12; i++) {
    const [x, y] = [w / 2 + Math.sin((i * Math.PI) / 6) * 178, h / 2 - Math.cos((i * Math.PI) / 6) * 178];
    c.shadowColor = 'rgba(60,50,30,.7)'; c.shadowBlur = 8; c.shadowOffsetY = 6; c.beginPath(); c.arc(x, y, 21, 0, 7); c.fill();
  }
  c.shadowColor = 'transparent'; c.strokeStyle = '#3b3a34'; c.lineCap = 'round';
  [[150, -1.05, 13], [104, 1.95, 19]].forEach(([long, turn, thick]) => { c.lineWidth = thick; c.beginPath(); c.moveTo(w / 2 - Math.sin(turn) * 26, h / 2 + Math.cos(turn) * 26); c.lineTo(w / 2 + Math.sin(turn) * long, h / 2 - Math.cos(turn) * long); c.stroke(); });
});

function materials() {
  const glow = (map, emissiveMap) => new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6, side: THREE.DoubleSide });
  return {
    brick: new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.95 }), concrete: std(0xcfc5a9), white: std(0xe9e7df), roof: std(0xdad8d0), dark: std(0x3a3632), felt: std(0x6d6257, 0.95), gold: std(0xc79a3a, 0.35, 0.7),
    band: glow(bandTexture(false), bandTexture(true)), grid: glow(gridTexture(false), gridTexture(true)),
    star: new THREE.MeshStandardMaterial({ map: starTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), clock: new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.9 }),
  };
}

// Haritadaki taban (x, z) çizgisini yukarı doğru örer; dokular metre ölçeğinde kalır
const prism = (ring, height, base = 0) => new THREE.ExtrudeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, base, 0);

// Orta nefin çevresi: güney duvarı, apsisin yayı, kuzey duvarı. grow: dışa taşma
function naveOutline(grow = 0) {
  const { west, apse, half } = NAVE; const r = half + grow;
  const long = Math.hypot(apse[0] - west[0], apse[1] - west[1]);
  const [ux, uz] = [(apse[0] - west[0]) / long, (apse[1] - west[1]) / long];
  const at = (along, side) => [west[0] + ux * along - uz * side, west[1] + uz * along + ux * side];
  const arc = Array.from({ length: 25 }, (_, i) => { const a = Math.PI / 2 - (i / 24) * Math.PI; return at(long + Math.cos(a) * r, Math.sin(a) * r); });
  return [at(-grow, r), ...arc, at(-grow, -r)];
}

function band(parts, m) {
  const line = naveOutline(0.12); const strip = new Batch({ uv: 2 });
  let from = 0;
  line.slice(1).forEach((q, i) => {
    const p = line[i]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [u0, u1] = [from / BAND.period, (from + l) / BAND.period]; from += l;
    strip.quad([[p[0], BAND.from, p[1]], [q[0], BAND.from, q[1]], [q[0], BAND.to, q[1]], [p[0], BAND.to, p[1]]], [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l], { uv: [[u0, 0], [u1, 0], [u1, 1], [u0, 1]] });
  });
  parts.add(m.band, strip.build());
}

function hall(parts, m, ring) {
  parts.frame.identity();
  parts.add(m.brick, prism(ring, AISLE)).add(m.felt, prism(ring, 0.12, AISLE));
  parts.add(m.brick, prism(naveOutline(), BAND.from)).add(m.white, prism(naveOutline(), BAND.to - BAND.from, BAND.from));
  parts.add(m.dark, prism(naveOutline(0.42), 0.16, BAND.to)).add(m.roof, prism(naveOutline(0.36), 0.08, BAND.to + 0.16));
  band(parts, m);
  // Yan neflerin apsise bakan uçlarındaki yüksek pencereler
  [[142.32, 5238.65, 0.993, 0.12], [143.42, 5227.95, 0.98, 0.2]].forEach(([x, z, nx, nz]) => parts.at(x, 0, z, nx, nz)
    .box(m.white, 2.3, 5.5, 0.14, 0, 3.6, 0.04).add(m.grid, new THREE.PlaneGeometry(2.05, 5.2).translate(0, 3.6, 0.13)));
}

function tower(parts, m) {
  const { x, z, size, brick, clock, panel, turn } = TOWER; const half = size / 2;
  const top = clock + panel * 3;
  const core = [[-half, -half], [half, -half], [half, half], [-half, half]];
  parts.at(x, 0, z, Math.sin(turn), Math.cos(turn)).add(m.brick, prism(core, brick)).box(m.concrete, size + 0.1, 0.4, size + 0.1, 0, brick + 0.1, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.box(m.concrete, 0.42, top, 0.42, sx * (half - 0.12), top / 2, sz * (half - 0.12));
  for (let k = 0; k < 4; k++) {
    const face = (geometry) => geometry.rotateY((k * Math.PI) / 2);
    parts.add(m.clock, face(new THREE.PlaneGeometry(size - 0.5, clock - brick).translate(0, (clock + brick) / 2, half + 0.02)));
    for (let i = 0; i < 3; i++) for (const depth of [0.02]) parts.add(m.star, face(new THREE.PlaneGeometry(size - 0.5, panel).translate(0, clock + panel * (i + 0.5), half + depth)));
    for (let i = 0; i < 4; i++) for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.add(m.dark, face(new THREE.PlaneGeometry(0.24, 0.24).translate(dx * 0.17, 4.2 + i * 4 + dy * 0.17, half + 0.015)));
  }
  parts.box(m.dark, size - 0.6, 0.1, size - 0.6, 0, clock, 0);
  parts.box(m.dark, 0.1, panel * 3, 0.1, 0, clock + panel * 1.5, 0).box(m.concrete, size + 0.14, 0.42, size + 0.14, 0, top + 0.16, 0).box(m.dark, size - 0.2, 0.08, size - 0.2, 0, top + 0.41, 0);
  // İki çan ve tepedeki horoz
  for (const y of [1.5, 4.6]) parts.add(m.dark, new THREE.CylinderGeometry(0.42, 0.86, 1.25, 16).translate(0, clock + y, 0));
  parts.tube(m.dark, 0.035, 1.5, 0, top + 0.4, 0, 6).box(m.gold, 0.62, 0.2, 0.05, 0, top + 1.95, 0).box(m.gold, 0.14, 0.34, 0.05, 0.28, top + 2.12, 0).box(m.gold, 0.26, 0.36, 0.05, -0.3, top + 2.1, 0);
}

export function buildChurch(ring) {
  const [parts, m] = [new Parts(), materials()];
  hall(parts, m, ring);
  tower(parts, m);
  return { group: parts.build(), setLamps(level) { m.band.emissiveIntensity = level * 0.55; m.grid.emissiveIntensity = level * 0.45; } };
}
