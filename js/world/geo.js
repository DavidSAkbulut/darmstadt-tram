import * as THREE from 'three';

// Çok parçalı geometriyi tek ağda toplar; her öznitelik adı için bir dizi tutar.
export class Batch {
  constructor(sizes) {
    this.sizes = { position: 3, normal: 3, ...sizes };
    this.data = Object.fromEntries(Object.keys(this.sizes).map((k) => [k, []]));
    this.index = [];
    this.count = 0;
  }

  vertex(values) {
    for (const k of Object.keys(this.sizes)) this.data[k].push(...values[k]);
    return this.count++;
  }

  quad(points, normal, extras) {
    const ids = points.map((position, i) => this.vertex({ position, normal, ...Object.fromEntries(Object.entries(extras).map(([k, v]) => [k, v[i]])) }));
    this.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  }

  build() {
    const g = new THREE.BufferGeometry();
    for (const [k, n] of Object.entries(this.sizes)) g.setAttribute(k, new THREE.Float32BufferAttribute(this.data[k], n));
    g.setIndex(this.index);
    return g;
  }
}

const TILE = 400; // metre

// Haritayı karelere böler: yalnız kameranın gördüğü kareler çizilir
export class Tiles {
  constructor(sizes) { this.sizes = sizes; this.cells = new Map(); }

  at(x, z) {
    const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    if (!this.cells.has(key)) this.cells.set(key, new Batch(this.sizes));
    return this.cells.get(key);
  }

  meshes(material, name = '') {
    return [...this.cells.values()].map((batch) => Object.assign(new THREE.Mesh(batch.build(), material), { name }));
  }
}

const v2 = ([x, z]) => new THREE.Vector2(x, z);
export const signedArea = (ring) => ring.reduce((sum, [x, z], i) => {
  const [a, b] = ring[(i + 1) % ring.length];
  return sum + x * b - a * z;
}, 0) / 2;

// Düz çokgeni (delikli olabilir) yukarı bakan üçgenlere böler.
export function flatPolygon(batch, rings, y, extras = () => ({})) {
  const [outer, ...holes] = rings;
  const faces = THREE.ShapeUtils.triangulateShape(outer.map(v2), holes.map((h) => h.map(v2)));
  const all = rings.flat();
  const ids = all.map(([x, z]) => batch.vertex({ position: [x, y, z], normal: [0, 1, 0], ...extras(x, z) }));
  for (const [a, b, c] of faces) {
    const [p, q, r] = [all[a], all[b], all[c]];
    const up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0;
    batch.index.push(...(up ? [ids[a], ids[b], ids[c]] : [ids[a], ids[c], ids[b]]));
  }
}

// Kırık çizgi boyunca, eksenden `off` kaymış şerit.
export function ribbon(batch, line, off, width, y, extras = () => ({})) {
  let prev = null;
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [rx, rz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const pair = [off - width / 2, off + width / 2].map((o) => {
      const [x, z] = [p[0] + rx * o, p[1] + rz * o];
      return batch.vertex({ position: [x, y, z], normal: [0, 1, 0], ...extras(x, z) });
    });
    if (prev) batch.index.push(prev[0], prev[1], pair[0], prev[1], pair[1], pair[0]);
    prev = pair;
  });
}

// Uzun çizgiyi kare sınırlarında böler; komşu parçalar ortak noktada birleşir
export function byTile(line) {
  const cell = ([x, z]) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
  const cuts = line.flatMap((p, i) => (i > 0 && i < line.length - 1 && cell(p) !== cell(line[i - 1]) ? [i] : []));
  return [0, ...cuts].map((from, k) => line.slice(from, (cuts[k] ?? line.length - 1) + 1));
}

export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
