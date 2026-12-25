// Çalılar: yaprak kartlarından kısa, yayvan öbekler; bir bölümü güz renklidir
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './geo.js';
import { snowed } from './snowed.js';
import { textTexture } from './text.js';

const [CARDS, WIDE, TALL] = [46, 1.25, 1.7]; // kart sayısı; yarıçap ve boy, metre
const TINTS = [[0.75, 0.8, 0.72], [0.6, 0.75, 0.56], [0.95, 0.9, 0.6], [1.2, 0.8, 0.42], [1.25, 0.6, 0.4]];

export const leafTexture = () => textTexture(256, 256, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  for (let i = 0; i < 230; i++) {
    const [r, a] = [Math.sqrt(hash(i)) * w * 0.44, hash(i * 3 + 1) * 6.28]; const tone = hash(i * 7 + 2);
    c.fillStyle = `rgb(${62 + tone * 46},${84 + tone * 52},${38 + tone * 26})`;
    c.beginPath(); c.ellipse(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 11, 6, hash(i * 5) * 3.14, 0, 7); c.fill();
  }
});

function clump() {
  return mergeGeometries(Array.from({ length: CARDS }, (_, i) => {
    const [turn, up] = [i * 2.4, Math.acos(1 - hash(i * 2.7 + 1))]; const reach = 0.55 + hash(i * 5.1) * 0.45;
    const at = new THREE.Vector3(Math.sin(up) * Math.cos(turn) * WIDE * reach, 0.25 + Math.cos(up) * (TALL - 0.6) * reach, Math.sin(up) * Math.sin(turn) * WIDE * reach);
    const g = new THREE.PlaneGeometry(1.1, 1.1).rotateX((hash(i * 3.3) - 0.5) * 1.6).rotateY(-turn + Math.PI / 2 + (hash(i * 9.1) - 0.5)).translate(at.x, at.y, at.z);
    const n = new THREE.Vector3(at.x, 1.1, at.z).normalize();
    for (let k = 0; k < g.attributes.normal.count; k++) g.attributes.normal.setXYZ(k, n.x, n.y, n.z);
    return g;
  }));
}

export function buildShrubs(spots, snow) {
  const material = snowed(new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 }), snow, 0.75);
  const mesh = new THREE.InstancedMesh(clump(), material, spots.length);
  const [m, c] = [new THREE.Matrix4(), new THREE.Color()];
  spots.forEach(([x, z, y = 0], i) => {
    const s = 0.75 + hash(x * 1.3 + z) * 0.75;
    mesh.setMatrixAt(i, m.makeRotationY(hash(z) * 6.28).scale(new THREE.Vector3(s, s * (0.8 + hash(x) * 0.5), s)).setPosition(x, y, z));
    mesh.setColorAt(i, c.setRGB(...TINTS[Math.floor(hash(x * 3.1 + z * 1.7) * TINTS.length)]));
  });
  mesh.computeBoundingSphere(); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
