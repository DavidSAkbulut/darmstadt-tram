import * as THREE from 'three';
import { Batch } from './geo.js';
import { FONT, textTexture } from './text.js';

const WALL_TOP = 0.35; // beton duvarın zeminden yüksekliği
const RAIL_TOP = 1.25; // koyu korkuluğun üstü
const CLEAR = 3.9; // tünel ağzının serbest yüksekliği
const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide, ...extra });
// tools/streets.py depth_at ile aynı iniş eğrisi
const drop = (depth, t) => -depth * (t * t * (3 - 2 * t) * 0.35 + t * 0.65);

// Kırık çizgiyi eşit aralıkla örnekler: nokta, sağ yön ve toplam içindeki oran
function sample(line, step) {
  const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const count = Math.max(2, Math.ceil(total / step));
  return Array.from({ length: count + 1 }, (_, n) => {
    let d = (n / count) * total;
    let i = 0;
    while (i < lengths.length - 1 && d > lengths[i]) d -= lengths[i++];
    const [a, b] = [line[i], line[i + 1]];
    const [dx, dz] = [(b[0] - a[0]) / lengths[i], (b[1] - a[1]) / lengths[i]];
    return { x: a[0] + dx * d, z: a[1] + dz * d, rx: -dz, rz: dx, t: n / count, s: (n / count) * total };
  });
}

// İki kenar arasında, uzunluk boyunca giden yüzey; edge(nokta) = [yana kayma, yükseklik]
function sheet(batch, points, edgeA, edgeB) {
  for (let i = 0; i < points.length - 1; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const at = (o, [off, y]) => new THREE.Vector3(o.x + o.rx * off, y, o.z + o.rz * off);
    const [a, b, c, d] = [at(p, edgeA(p)), at(q, edgeA(q)), at(q, edgeB(q)), at(p, edgeB(p))];
    const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    const v = a.distanceTo(d);
    const corners = [[a, [p.s, 0]], [b, [q.s, 0]], [c, [q.s, v]], [d, [p.s, v]]];
    // Yatay yüzey hep yukarı bakar; köşe sırası da dönmezse arka yüzden ışık alıp kararır
    if (n.y < -0.5) { n.negate(); corners.reverse(); }
    batch.quad(corners.map(([x]) => x.toArray()), n.toArray(), { uv: corners.map(([, uv]) => uv) });
  }
}

const tiles = () => textTexture(256, 256, (c) => {
  // Tünel ağzındaki yatay karo şeritleri: gri, koyu gri ve mavi
  ['#8d9296', '#5c6267', '#8d9296', '#4d7fa3', '#2b5ea8', '#8d9296', '#5c6267', '#a5a9ab'].forEach((color, i) => { c.fillStyle = color; c.fillRect(0, i * 32, 256, 32); });
  c.strokeStyle = 'rgba(20,22,24,.35)'; c.lineWidth = 1.5;
  for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo(0, i * 32); c.lineTo(256, i * 32); c.moveTo(i * 32, 0); c.lineTo(i * 32, 256); c.stroke(); }
});

const signs = () => textTexture(1536, 256, (c, w, h) => {
  const panel = (x, width) => { c.fillStyle = '#f4f4f0'; c.beginPath(); c.roundRect(x, 8, width, h - 16, 14); c.fill(); c.strokeStyle = '#15171a'; c.lineWidth = 6; c.beginPath(); c.roundRect(x + 10, 18, width - 20, h - 36, 8); c.stroke(); c.fillStyle = '#15171a'; };
  const ring = (x, y, text) => { c.fillStyle = '#c8201c'; c.beginPath(); c.arc(x, y, 42, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 31, 0, 7); c.fill(); c.fillStyle = '#15171a'; c.font = `700 ${text.length > 2 ? 24 : 38}px ${FONT}`; c.textAlign = 'center'; c.fillText(text, x, y + 2); c.textAlign = 'left'; };
  c.fillStyle = '#a9aaa6'; c.fillRect(0, 0, w, h); c.textBaseline = 'middle';
  panel(10, 460); c.font = `600 54px ${FONT}`; c.fillText('LKW-Ladehof', 50, 70); c.font = `700 90px ${FONT}`; c.fillText('↖', 60, 170); ring(270, 168, '30'); ring(380, 168, '3,9m');
  panel(520, 500); c.font = `600 66px ${FONT}`; c.fillText('City-Ring', 560, 70); c.font = `600 46px ${FONT}`; c.fillText('Staatstheater', 560, 140); c.fillStyle = '#1c5ab0'; c.fillRect(562, 176, 46, 46); c.fillStyle = '#fff'; c.font = `700 40px ${FONT}`; c.fillText('P', 573, 201); c.fillStyle = '#15171a'; c.font = `600 34px ${FONT}`; c.fillText('Ludwigsplatz', 624, 201); c.font = `700 130px ${FONT}`; c.fillText('↑', 930, 130);
  panel(1070, 456); c.fillStyle = '#1c5ab0'; c.fillRect(1100, 46, 70, 70); c.fillStyle = '#fff'; c.font = `700 60px ${FONT}`; c.fillText('P', 1116, 84); c.fillStyle = '#15171a'; c.font = `600 42px ${FONT}`; c.fillText('Luisencenter', 1190, 62); c.fillText('Rathaus', 1190, 112); ring(1290, 186, '1,9m');
});

function plate(size, draw) {
  const map = textTexture(256, Math.round((256 * size[1]) / size[0]), draw);
  return new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshStandardMaterial({ map, roughness: 0.5, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
}
const limitSign = () => plate([0.7, 1.05], (c) => {
  c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, 256, 110); c.fillStyle = '#15171a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 46px ${FONT}`; c.fillText('Citytunnel', 128, 34); c.fillText('540 m', 128, 82);
  c.fillStyle = '#c8201c'; c.beginPath(); c.arc(128, 252, 122, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(128, 252, 92, 0, 7); c.fill(); c.fillStyle = '#15171a'; c.font = `700 120px ${FONT}`; c.fillText('30', 128, 260);
});
const arrowSign = () => plate([0.7, 0.7], (c) => {
  c.fillStyle = '#fff'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.fillStyle = '#1c5ab0'; c.beginPath(); c.arc(128, 128, 116, 0, 7); c.fill();
  c.translate(128, 128); c.rotate(Math.PI / 4); c.fillStyle = '#fff'; c.fillRect(-70, -16, 90, 32); c.beginPath(); c.moveTo(10, -52); c.lineTo(80, 0); c.lineTo(10, 52); c.fill();
});

function ramp(group, materials, { p: line, w }, depth) {
  const points = sample(line, 3);
  const y = (o) => drop(depth, o.t);
  const half = w / 2;
  const [road, concrete, rail, tile, marks] = Array.from({ length: 5 }, () => new Batch({ uv: 2 }));
  sheet(road, points, (o) => [-half, y(o)], (o) => [half, y(o)]);
  for (const side of [-1, 1]) {
    sheet(concrete, points, (o) => [side * half, y(o)], () => [side * half, WALL_TOP]);
    sheet(concrete, points, () => [side * half, WALL_TOP], () => [side * (half + 0.35), WALL_TOP]);
    sheet(concrete, points, () => [side * (half + 0.35), WALL_TOP], () => [side * (half + 0.35), 0]);
    sheet(rail, points, () => [side * (half + 0.12), WALL_TOP + 0.05], () => [side * (half + 0.12), RAIL_TOP]);
    sheet(tile, points.filter((o) => o.t >= 0.72), (o) => [side * (half - 0.02), y(o) + 0.5], (o) => [side * (half - 0.02), y(o) + 2.6]);
    sheet(marks, points, (o) => [side * (half - 0.45), y(o) + 0.015], (o) => [side * (half - 0.57), y(o) + 0.015]);
  }
  for (let i = 0; i < points.length - 1; i += 3) sheet(marks, points.slice(i, i + 2), (o) => [-0.07, y(o) + 0.015], (o) => [0.07, y(o) + 0.015]);
  [[road, materials.road], [concrete, materials.concrete], [rail, materials.rail], [tile, materials.tile], [marks, materials.marks]].forEach(([b, m]) => { const mesh = new THREE.Mesh(b.build(), m); mesh.receiveShadow = true; mesh.castShadow = m === materials.concrete; group.add(mesh); });

  // Ağız: üç levhalı kiriş ve üstünde parmaklık. Yerel z, rampaya (gelen araca) bakar.
  const end = points.at(-1);
  const mouth = new THREE.Group();
  mouth.position.set(end.x, 0, end.z); mouth.rotation.y = Math.atan2(-end.rz, end.rx);
  const box = (size, at, material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material); m.position.set(...at); mouth.add(m); return m; };
  const bottom = CLEAR - depth;
  box([w + 0.7, WALL_TOP - bottom, 0.8], [0, (WALL_TOP + bottom) / 2, -0.4], materials.concrete);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, (w * 0.94) / 6), materials.signs);
  board.position.set(0, bottom + 0.75, 0.02); mouth.add(board);
  for (const y0 of [0.5, RAIL_TOP]) box([w + 0.7, 0.05, 0.05], [0, y0, -0.1], materials.rail);
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.8, 0.025), materials.rail, Math.floor(w / 0.14));
  for (let i = 0; i < bars.count; i++) bars.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-w / 2 + i * 0.14, 0.88, -0.1));
  mouth.add(bars);

  // Başlangıç: kırmızı-beyaz uyarı direkleri, hız ve yön levhası
  const first = points[0];
  const begin = new THREE.Group();
  begin.position.set(first.x, 0, first.z); begin.rotation.y = mouth.rotation.y;
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 0.08), materials.warn);
    post.position.set(side * (half - 0.1), 0.6, 0.3); begin.add(post);
  }
  const stand = (sign, x, height) => { const g = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, height, 8).translate(0, height / 2, 0), materials.rail); sign.position.set(0, height - 0.4, 0.06); g.add(pole, sign); g.position.set(x, 0, 0.8); begin.add(g); };
  stand(limitSign(), half + 0.7, 3.2); stand(arrowSign(), -half - 0.6, 1.7);
  group.add(mouth, begin);
}

function tube(group, materials, line, depth, width) {
  const points = sample(line, 4);
  const half = width / 2;
  const [shell, lamp, road] = Array.from({ length: 3 }, () => new Batch({ uv: 2 }));
  const [low, high] = [-depth, CLEAR - depth];
  sheet(road, points, () => [-half, low], () => [half, low]);
  sheet(shell, points, () => [-half, high], () => [half, high]);
  for (const side of [-1, 1]) sheet(shell, points, () => [side * half, low], () => [side * half, high]);
  for (let i = 0; i < points.length - 1; i += 2) for (const side of [-1, 1]) sheet(lamp, points.slice(i, i + 2), () => [side * (half - 1), high - 0.05], () => [side * (half - 1.25), high - 0.05]);
  group.add(new THREE.Mesh(shell.build(), materials.dark), new THREE.Mesh(road.build(), materials.darkRoad), new THREE.Mesh(lamp.build(), materials.lamp));
}

// Citytunnel: Rheinstraße ve Wilhelminenstraße'den inen iki rampa
export function buildTunnel({ depth, ramps, tubes }, textures) {
  const group = new THREE.Group();
  const stripes = textTexture(64, 256, (c) => { c.fillStyle = '#f2f2ee'; c.fillRect(0, 0, 64, 256); c.fillStyle = '#c8201c'; for (let i = -1; i < 5; i++) { c.beginPath(); c.moveTo(0, i * 64 + 32); c.lineTo(64, i * 64); c.lineTo(64, i * 64 + 32); c.lineTo(0, i * 64 + 64); c.fill(); } });
  const tile = tiles();
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(0.4, 0.476);
  const asphalt = textures.asphalt.clone();
  asphalt.repeat.set(0.14, 0.14);
  const materials = {
    road: std(0x7c7e82, 0.85, { map: asphalt }), concrete: std(0xb4b1a8, 0.9), rail: std(0x25282b, 0.5, { metalness: 0.4 }), tile: std(0xffffff, 0.35, { map: tile }),
    marks: std(0xc9cac5, 0.7), warn: std(0xffffff, 0.6, { map: stripes }), signs: new THREE.MeshStandardMaterial({ map: signs(), roughness: 0.5 }),
    dark: new THREE.MeshBasicMaterial({ color: 0x15171a, side: THREE.DoubleSide }), darkRoad: new THREE.MeshBasicMaterial({ color: 0x0c0d0f, side: THREE.DoubleSide }), lamp: new THREE.MeshBasicMaterial({ color: 0xffe2b0, side: THREE.DoubleSide }),
  };
  ramps.forEach((r) => ramp(group, materials, r, depth));
  tubes.forEach((line, i) => tube(group, materials, line, depth, ramps[i].w));
  return group;
}
