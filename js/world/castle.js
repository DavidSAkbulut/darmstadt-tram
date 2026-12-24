import * as THREE from 'three';
import { signedArea } from './geo.js';
import { facade, hipLayer, inset, speckle, std, stones, wall } from './masonry.js';
import { Parts } from './parts.js';
import { textTexture } from './text.js';

// ---- Residenzschloss, De-la-Fosse-Bau: açık sıva, kırmızı kumtaşı; köşelerde bir kat yüksek, mansart çatılı köşkler ----
const PLASTER = '#ddd2b4';
const RED = '#9a6a59';
const PALE_RED = '#b98472';
const [EAVE, TOP, BAY] = [17.2, 21.4, 4.2]; // metre: orta bölümün ve köşklerin saçağı, pencere aralığı
const JUT = 0.8; // köşkün cepheden çıkıntısı
const PX = 60; // doku noktası / metre
export const GATE = [869.5, -137.9]; // batı kapısının önünde bahçe duvarının açıldığı yer
const BRONZE = 0x4f7a68;

// Pencereler: eşik ve üst yüksekliği, genişlik (metre); isArch: basık kemer
const WINDOWS = [
  { sill: 1.1, head: 4.1, width: 1.6, isArch: true },
  { sill: 5, head: 6.1, width: 1.1 },
  { sill: 7.8, head: 11, width: 1.5, hasHood: true },
  { sill: 12.6, head: 15.7, width: 1.5, hasHood: true },
  { sill: 18.1, head: 20.2, width: 1.4 },
];

function drawWindow(c, pane, height, { sill, head, width, isArch, hasHood }) {
  const [w, h, y] = [width * PX, (head - sill) * PX, (height - head) * PX];
  const x = (BAY * PX - w) / 2;
  const [edge, bow] = [0.28 * PX, isArch ? 0.35 * PX : 0];
  const frame = (d) => { c.beginPath(); c.moveTo(x - d, y + h + d); c.lineTo(x - d, y - d); c.quadraticCurveTo(x + w / 2, y - d - bow * 2, x + w + d, y - d); c.lineTo(x + w + d, y + h + d); c.fill(); };
  c.fillStyle = RED; frame(edge); c.fillRect(x - edge * 1.5, y + h + edge * 0.6, w + edge * 3, edge * 0.7);
  if (hasHood) c.fillRect(x - edge * 1.6, y - edge * 1.9, w + edge * 3.2, edge * 0.7);
  c.fillStyle = PALE_RED; frame(edge * 0.45);
  pane(x, y, w, h);
  c.fillStyle = '#e9e6dc'; c.fillRect(x + w / 2 - 3, y, 6, h);
  const rows = Math.max(2, Math.round((head - sill) / 0.6));
  for (let k = 0; k <= rows; k++) c.fillRect(x, y + (k * h) / rows - 2, w, 3.5);
  for (const at of [0.25, 0.75]) c.fillRect(x + w * at - 1, y, 2.5, h);
}

const bay = (height) => facade(BAY * PX, height * PX, (c, pane) => {
  const [w, h] = [BAY * PX, height * PX];
  c.fillStyle = PLASTER; c.fillRect(0, 0, w, h); speckle(c, w, h, 130, 0.05);
  c.fillStyle = RED; c.fillRect(0, h - 0.9 * PX, w, 0.9 * PX);
  WINDOWS.filter((o) => o.head < height).forEach((o) => drawWindow(c, pane, height, o));
}, true);

const portalStone = () => textTexture(512, 512, (c) => {
  c.fillStyle = RED; c.fillRect(0, 0, 512, 512); speckle(c, 512, 512, 160, 0.06); stones(c, 512, 512, 42);
  c.strokeStyle = PALE_RED; c.lineWidth = 34; c.beginPath(); c.arc(256, 226, 134, Math.PI, 0); c.stroke();
  c.strokeStyle = 'rgba(60,35,28,.5)'; c.lineWidth = 3; for (let k = 0; k <= 10; k++) { const a = Math.PI + (k * Math.PI) / 10; c.beginPath(); c.moveTo(256 + Math.cos(a) * 112, 226 + Math.sin(a) * 112); c.lineTo(256 + Math.cos(a) * 168, 226 + Math.sin(a) * 168); c.stroke(); }
  c.fillStyle = '#1b1714'; c.beginPath(); c.moveTo(150, 512); c.lineTo(150, 226); c.arc(256, 226, 106, Math.PI, 0); c.lineTo(362, 512); c.fill();
  c.fillStyle = '#c98a72'; for (const x of [58, 414]) c.fillRect(x, 60, 40, 452); c.fillRect(36, 26, 440, 34);
});

const materials = () => ({
  main: bay(EAVE), tall: bay(TOP), red: std(0x936353), slate: std(0x3b4048, 0.6, { side: THREE.DoubleSide }), dark: std(0x1c2328, 0.2), iron: std(0x24272a, 0.5),
  arch: std(0xffffff, 0.85, { map: portalStone() }), lead: std(0x6d7276, 0.7),
});

// Düz duvar: kat silmeleri, saçak, köşe taşları
function face(parts, m, skin, length, height, z) {
  parts.add(skin, wall(length, height, Math.max(1, Math.round(length / BAY)), 1).translate(0, 0, z));
  for (const y of [6.9, 11.9]) parts.box(m.red, length + 0.2, 0.24, 0.26, 0, y, z + 0.06);
  if (height > EAVE) parts.box(m.red, length + 0.4, 0.4, 0.5, 0, EAVE, z + 0.12);
  parts.box(m.red, length + 0.7, 0.55, 0.8, 0, height - 0.1, z + 0.2);
  for (const s of length > 5 ? [-1, 1] : [-1]) parts.box(m.red, 0.95, height, 0.22, s * (length / 2 - 0.45), height / 2, z + 0.06);
}

function balustrade(parts, m, length) {
  parts.box(m.red, length, 0.16, 0.34, 0, EAVE + 1.12, 0);
  const n = Math.max(1, Math.round(length / 0.75));
  for (let i = 0; i < n; i++) { const isPost = i % 6 === 0; parts.box(m.red, isPost ? 0.5 : 0.2, 0.9, isPost ? 0.34 : 0.2, ((i + 0.5) / n - 0.5) * length, EAVE + 0.6, 0); }
}

// frame: orta nokta ve dışa bakan yön; w yüz boyunca, d derinlik
function pavilion(parts, m, [x, z], [nx, nz], w, d) {
  const sides = [[nx, nz, w, d], [nz, -nx, d, w], [-nx, -nz, w, d], [-nz, nx, d, w]];
  for (const [ax, az, length, depth] of sides) {
    parts.at(x, 0, z, ax, az); face(parts, m, m.tall, length, TOP, depth / 2);
    for (let k = -1; k <= 1; k++) {
      const at = [k * length * 0.29, TOP + 1.9];
      const disc = (r, t, front) => new THREE.CylinderGeometry(r, r, t, 18).rotateX(Math.PI / 2).translate(at[0], at[1], depth / 2 + front);
      parts.add(m.red, disc(0.82, 1.7, -0.95)).add(m.dark, disc(0.52, 0.08, -0.1));
    }
  }
  parts.at(x, 0, z, nx, nz);
  for (const [a, y0, b, y1] of [[-0.6, TOP + 0.15, 0.7, TOP + 2.7], [0.7, TOP + 2.7, 2.4, TOP + 4.7], [2.4, TOP + 4.7, Math.min(w, d) / 2, TOP + 6.1]]) parts.add(m.slate, hipLayer(w - 2 * a, d - 2 * a, y0, w - 2 * b, d - 2 * b, y1));
}

// Korkuluğun arkasındaki yatık çatı
function lowRoof(parts, m, ring) {
  const rings = [[-0.2, EAVE + 0.2], [0.7, EAVE + 0.35], [5.4, EAVE + 3.1]].map(([d, y]) => inset(ring, d).map(([x, z]) => new THREE.Vector3(x, y, z)));
  const slope = [0, 1].flatMap((k) => rings[k].flatMap((v, i) => { const j = (i + 1) % ring.length; return [v, rings[k + 1][i], rings[k][j], rings[k][j], rings[k + 1][i], rings[k + 1][j]]; }));
  const cap = THREE.ShapeUtils.triangulateShape(rings[2].map((v) => new THREE.Vector2(v.x, v.z)), []).flatMap(([a, b, c]) => [rings[2][a], rings[2][c], rings[2][b]]);
  const g = new THREE.BufferGeometry().setFromPoints([...slope, ...cap]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((slope.length + cap.length) * 2), 2)); g.computeVertexNormals();
  parts.frame.identity(); parts.add(m.slate, g);
}

// Kemerli kapı, üstünde balkon ve taçlı pencere
function portal(parts, m, z) {
  parts.box(m.red, 6.4, 6.8, 0.7, 0, 3.4, z + 0.1).add(m.arch, new THREE.PlaneGeometry(6.4, 6.8).translate(0, 3.4, z + 0.47));
  parts.box(m.red, 7, 0.35, 1.9, 0, 6.95, z + 0.7).box(m.iron, 6.6, 0.07, 0.07, 0, 8.1, z + 1.55);
  for (let i = 0; i <= 26; i++) parts.box(m.iron, 0.035, 1, 0.035, -3.3 + i * 0.254, 7.6, z + 1.55);
  for (const s of [-1, 1]) parts.box(m.iron, 0.07, 0.07, 1.4, s * 3.3, 8.1, z + 0.85).box(m.red, 0.45, 4.1, 0.3, s * 1.25, 9.1, z + 0.1);
  parts.box(m.dark, 2, 3.5, 0.1, 0, 9.05, z + 0.06).box(m.lead, 0.1, 3.5, 0.06, 0, 9.05, z + 0.14); for (let k = 0; k < 5; k++) parts.box(m.lead, 2, 0.06, 0.06, 0, 7.6 + k * 0.72, z + 0.14);
  const crown = new THREE.Shape(); crown.moveTo(-1.8, 0); crown.lineTo(1.8, 0); crown.quadraticCurveTo(0, 2.1, -1.8, 0);
  parts.add(m.red, new THREE.ExtrudeGeometry(crown, { depth: 0.4, bevelEnabled: false }).translate(0, 11.15, z));
}

// Marktplatz tarafındaki orta çıkıntı: kapı ve üçgen alınlık
function marketGate(parts, m) {
  parts.box(m.red, 12.5, EAVE, 0.74, 0, EAVE / 2, 0.37);
  face(parts, m, m.main, 12.6, EAVE, 0.75);
  portal(parts, m, 0.75);
  parts.box(m.red, 13.2, 0.7, 1.7, 0, EAVE + 0.5, 0.4);
  const pediment = new THREE.Shape([new THREE.Vector2(-6.5, 0), new THREE.Vector2(6.5, 0), new THREE.Vector2(0, 3.3)]);
  parts.add(m.red, new THREE.ExtrudeGeometry(pediment, { depth: 0.9, bevelEnabled: false }).translate(0, EAVE + 0.85, 0.1));
}

// Glockenbau'nun çan kulesi: avlunun üstünden görünen arduvaz başlık
function bellTower(parts, m) {
  const [stone, height] = [std(0xd4ccb8), 27];
  parts.at(980.1, 0, -166.5, 0.24, 0.97).box(stone, 5.4, height, 5.4, 0, height / 2, 0).box(m.red, 6, 0.5, 6, 0, height, 0);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) parts.box(m.dark, dx ? 0.1 : 1.6, 2.8, dz ? 0.1 : 1.6, dx * 2.7, height - 3, dz * 2.7);
  const profile = [[3.9, 0.2], [3.4, 1.2], [2.9, 2.6], [1.7, 3.8], [1.4, 4.2], [1.4, 6.2], [1.8, 6.5], [1.5, 7.6], [0.5, 8.6], [0.12, 9.4], [0.04, 12]].map(([r, y]) => new THREE.Vector2(r, height + y));
  parts.add(m.slate, new THREE.LatheGeometry(profile, 8).rotateY(Math.PI / 8));
}

// Friedensplatz'taki atlı anıt (Ludwig IV.)
function rider(parts) {
  const [granite, bronze] = [std(0x8a7068, 0.7), std(BRONZE, 0.55, { metalness: 0.35 })];
  const limb = (r0, r1, a, b) => { const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]; const g = new THREE.CylinderGeometry(r1, r0, p.distanceTo(q), 10); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())).translate(...p.add(q).multiplyScalar(0.5).toArray()); };
  const ball = (r, [x, y, z], [sx, sy, sz]) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z);
  parts.at(849.5, 0, -160.4, -0.17, 0.985).box(granite, 3.6, 0.5, 5.6, 0, 0.25, 0).box(granite, 2.6, 3.2, 4.4, 0, 1.9, 0).box(granite, 3, 0.35, 4.8, 0, 3.6, 0);
  parts.add(bronze, ball(0.62, [0, 5.75, 0], [0.85, 0.95, 2.15]));
  for (const [x, z, knee, foot] of [[-0.3, 1, 1.15, 1.05], [0.3, 1, 1.6, 1.3], [-0.3, -1, -0.95, -1.15], [0.3, -1, -1.2, -1.4]]) parts.add(bronze, limb(0.16, 0.24, [x, 4.65, knee], [x, 5.6, z])).add(bronze, limb(0.1, 0.13, [x, 3.8 + (z > 0 && x > 0 ? 0.45 : 0), foot], [x, 4.68, knee]));
  parts.add(bronze, limb(0.4, 0.2, [0, 5.95, 1], [0, 7.05, 1.75])).add(bronze, limb(0.21, 0.13, [0, 7.1, 1.65], [0, 6.75, 2.35])).add(bronze, limb(0.13, 0.05, [0, 5.95, -1.25], [0, 4.7, -1.75]));
  parts.add(bronze, limb(0.33, 0.27, [0, 6.2, 0], [0, 7.4, 0.05])).add(bronze, ball(0.19, [0, 7.72, 0.08], [1, 1.2, 1])).add(bronze, limb(0.2, 0.03, [0, 7.85, 0.08], [0, 8.2, 0.08]));
  for (const s of [-1, 1]) parts.add(bronze, limb(0.13, 0.2, [s * 0.62, 5.4, 0.35], [s * 0.2, 6.3, 0])).add(bronze, limb(0.09, 0.1, [s * 0.6, 4.8, 0.2], [s * 0.62, 5.4, 0.35])).add(bronze, limb(0.08, 0.12, [s * 0.3, 6.55, 0.6], [s * 0.36, 7.2, 0.05]));
}

const nearest = (ring, [x, z]) => ring.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a));
const unit = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { l, x: (q[0] - p[0]) / l, z: (q[1] - p[1]) / l }; };

function gatePosts(parts, m, west) {
  for (const s of [-1, 1]) {
    parts.at(GATE[0] + west.x * s * 2.9, 0, GATE[1] + west.z * s * 2.9, -west.z, west.x).box(m.red, 1.1, 2.4, 1.1, 0, 1.2, 0).box(m.red, 1.4, 0.2, 1.4, 0, 2.45, 0);
    parts.add(m.lead, new THREE.ConeGeometry(0.85, 0.6, 4).rotateY(Math.PI / 4).translate(0, 2.85, 0));
  }
}

export function buildCastle({ r }, lit) {
  const ring = signedArea(r) > 0 ? r : [...r].reverse();
  const [parts, m] = [new Parts(), materials()];
  lit.push(m.main, m.tall);
  ring.forEach((p, i) => {
    const e = unit(p, ring[(i + 1) % ring.length]);
    parts.at(p[0] + (e.x * e.l) / 2, 0, p[1] + (e.z * e.l) / 2, e.z, -e.x);
    face(parts, m, m.main, e.l, EAVE, 0); balustrade(parts, m, e.l);
  });
  lowRoof(parts, m, ring);
  const [north, corner, east] = [[875.4, -173.7], [890.4, -106.7], [1002.5, -132.3]].map((p) => nearest(ring, p));
  const [west, south] = [unit(north, corner), unit(corner, east)];
  // Köşk, köşeden cephe boyunca w, içeri doğru d kadar uzanır
  const place = (p, along, inward, w, d) => pavilion(parts, m, [p[0] + along[0] * (w / 2 - JUT) + inward[0] * (d / 2 - JUT), p[1] + along[1] * (w / 2 - JUT) + inward[1] * (d / 2 - JUT)], [-inward[0], -inward[1]], w, d);
  place(north, [west.x, west.z], [south.x, south.z], 14.6, 19.2);
  place(corner, [-west.x, -west.z], [south.x, south.z], 16, 19.2);
  place(east, [-south.x, -south.z], [-west.x, -west.z], 15, 18.2);
  parts.at((north[0] + corner[0]) / 2, 0, (north[1] + corner[1]) / 2, -west.z, west.x); portal(parts, m, 0);
  parts.at(corner[0] + south.x * south.l * 0.53, 0, corner[1] + south.z * south.l * 0.53, -south.z, south.x); marketGate(parts, m);
  bellTower(parts, m); rider(parts); gatePosts(parts, m, west);
  return { group: parts.build(), slate: m.slate };
}
