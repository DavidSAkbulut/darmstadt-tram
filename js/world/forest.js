// Hattın iki yanındaki korular. Ağaçlar 160 metrelik öbekler hâlinde çizilir: görüş dışındaki öbek hiç, uzaktaki seyrek modelle.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './geo.js';
import { pineCrown, pineMaterials, pineTrunk } from './pines.js';
import { leafTexture } from './shrubs.js';
import { snowed } from './snowed.js';
import { textTexture } from './text.js';

const CHUNK = 160; // metre
const [NEAR, FAR] = [130, 1000]; // metre: ayrıntılı modelin ve görünürlüğün sınırı
const STEP = 8;
const [TALL, CROWN, SPREAD] = [16, 5, 4]; // metre: boy, tacın başladığı yer, yarıçap
const TINTS = [[0.62, 0.78, 0.55], [0.7, 0.85, 0.55], [0.55, 0.7, 0.5], [0.95, 0.95, 0.5], [1.25, 0.95, 0.42], [1.25, 0.72, 0.36], [1.0, 0.62, 0.38]]; // yeşilden güz renklerine

// Yaprak öbekleri yumurta biçimli bir tacın kabuğuna yakın durur
function leafyCrown(count, size) {
  return mergeGeometries(Array.from({ length: count }, (_, i) => {
    const [turn, up] = [i * 2.4, 1 - (2 * (i + 0.5)) / count]; const reach = 0.6 + hash(i * 5.3) * 0.4; const ring = Math.sqrt(1 - up * up) * SPREAD * reach;
    const at = new THREE.Vector3(Math.cos(turn) * ring, (TALL + CROWN) / 2 + up * reach * ((TALL - CROWN) / 2), Math.sin(turn) * ring);
    const g = new THREE.PlaneGeometry(size, size).rotateX((hash(i * 3.1) - 0.5) * 1.8).rotateY(hash(i * 7.7) * 6.28).translate(at.x, at.y, at.z);
    const n = new THREE.Vector3(at.x, (at.y - CROWN) * 0.5 + 1, at.z).normalize();
    for (let k = 0; k < g.attributes.normal.count; k++) g.attributes.normal.setXYZ(k, n.x, n.y, n.z);
    return g;
  }));
}

// Gövde ve kışın çıplak görünen ana dallar
function leafyTrunk(sides, branches) {
  const limbs = Array.from({ length: branches }, (_, i) => new THREE.CylinderGeometry(0.02, 0.09, 5, 4).translate(0, 2.5, 0).rotateZ(0.55 + hash(i) * 0.35).rotateY(i * 2.4).translate(0, 5 + i * 0.9, 0));
  return mergeGeometries([new THREE.CylinderGeometry(0.07, 0.24, TALL - 2, sides).translate(0, (TALL - 2) / 2, 0), ...limbs]);
}

const chunked = (spots) => spots.reduce((map, spot) => {
  const key = `${Math.floor(spot[0] / CHUNK)},${Math.floor(spot[1] / CHUNK)},${spot[2]}`;
  return map.set(key, [...(map.get(key) ?? []), spot]);
}, new Map());

const matrixOf = ([x, z, , y]) => { const s = 0.82 + hash(x * 1.9 + z) * 0.5; return new THREE.Matrix4().makeRotationY(hash(z) * 6.28).scale(new THREE.Vector3(s, s * (0.9 + hash(x) * 0.25), s)).setPosition(x, y, z); };

// Yükseklik ağından yamaç; düz kalan köşeler zeminin altına iner ki etek çizgisi yumuşak bitsin
function hillMesh({ x, z, cell, cols, h }, snow) {
  const rows = h.length / cols; const y = (i, j) => h[j * cols + i] || -0.25; const points = []; const uv = [];
  const corner = (i, j) => { points.push(x + i * cell, y(i, j), z + j * cell); uv.push((x + i * cell) / 6, (z + j * cell) / 6); };
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    if (![[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => h[(j + b) * cols + i + a] > 0)) continue;
    [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b]) => corner(i + a, j + b));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const smooth = mergeVertices(g); smooth.computeVertexNormals();
  const mesh = new THREE.Mesh(smooth, snowed(new THREE.MeshStandardMaterial({ map: litter(), roughness: 1 }), snow)); mesh.receiveShadow = true;
  return mesh;
}

// Orman tabanı: yosun, ot ve düşmüş yapraklar
const litter = () => {
  const t = textTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#39452a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = ['#4a5a30', '#5d5230', '#6b4f2c', '#2f3b22', '#51662f'][Math.floor(hash(i * 1.7) * 5)];
      c.beginPath(); c.ellipse(hash(i * 3.3) * w, hash(i * 5.9) * h, 3 + hash(i) * 7, 2 + hash(i * 2.2) * 3, hash(i * 7.1) * 3.14, 0, 7); c.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
};


export class Forest {
  constructor(spots, hill, snow) {
    this.group = new THREE.Group(); this.snow = snow; this.last = null;
    this.hill = hillMesh(hill, snow); this.group.add(this.hill);
    const pine = pineMaterials();
    const leafy = { bark: new THREE.MeshStandardMaterial({ color: 0x5b5046, roughness: 1 }), leaf: new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 }) };
    const kinds = [
      { ...leafy, tinted: true, near: [leafyTrunk(7, 7), leafyCrown(130, 2.5)], far: [leafyTrunk(4, 3), leafyCrown(26, 4.6)] },
      { ...pine, tinted: false, near: [pineTrunk(7), pineCrown(150, 1.2)], far: [pineTrunk(4), pineCrown(34, 2.1)] },
    ];
    this.chunks = [...chunked(spots).values()].map((list) => this.#chunk(list, kinds[list[0][2]], !!list[0][2]));
  }

  #chunk(list, kind, isPine) {
    const matrices = list.map(matrixOf); const color = new THREE.Color();
    const make = (geometry, material, isNear) => {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      if (kind.tinted && material === kind.leaf) list.forEach(([x, z], i) => mesh.setColorAt(i, color.setRGB(...TINTS[Math.floor(hash(x * 2.1 + z * 0.7) * TINTS.length)])));
      mesh.computeBoundingSphere(); mesh.castShadow = isNear; mesh.visible = false; this.group.add(mesh);
      return mesh;
    };
    const [near, far] = [kind.near, kind.far].map(([trunk, crown], i) => [make(trunk, kind.bark, !i), make(crown, kind.leaf, !i)]);
    const centre = near[0].boundingSphere.center;
    return { near, far, isPine, x: centre.x, z: centre.z };
  }

  update({ x, z }) {
    const isBare = this.snow.value >= 0.5; // kar yağarken yapraklı ağaçlar çıplaktır
    if (this.last && this.last.isBare === isBare && Math.hypot(this.last.x - x, this.last.z - z) < STEP) return;
    this.last = { x, z, isBare };
    this.chunks.forEach((c) => {
      const d = Math.hypot(c.x - x, c.z - z); const [isNear, isFar] = [d < NEAR, d >= NEAR && d < FAR];
      [[c.near, isNear], [c.far, isFar]].forEach(([[trunks, crowns], isOn]) => { trunks.visible = isOn; crowns.visible = isOn && (c.isPine || !isBare); });
    });
  }
}
