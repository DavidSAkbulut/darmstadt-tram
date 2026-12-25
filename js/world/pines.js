// Karaçamlar: Christuskirche'nin önündeki yüksek çamlar. Yaprak dökmezler, kışın da yeşildirler.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './geo.js';
import { textTexture } from './text.js';

const [TALL, CROWN, SPREAD] = [17, 4.2, 4.6]; // metre: boy, tacın başladığı yer, en geniş yarıçap
const CARDS = 250;

// İğne demeti: ortadan dışa açılan ince çizgiler
const needles = () => textTexture(256, 256, (c, w, h) => {
  c.clearRect(0, 0, w, h); c.lineCap = 'round';
  for (let i = 0; i < 620; i++) {
    const at = [w / 2 + (hash(i) - 0.5) * w * 0.8 * Math.sqrt(hash(i * 13.7)), h / 2 + (hash(i * 3 + 1) - 0.5) * h * 0.72];
    const turn = hash(i * 7 + 2) * Math.PI * 2; const long = 10 + hash(i * 5) * 22; const tone = hash(i * 11);
    c.strokeStyle = `rgb(${52 + tone * 52},${76 + tone * 56},${44 + tone * 32})`; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(...at); c.lineTo(at[0] + Math.cos(turn) * long, at[1] + Math.sin(turn) * long); c.stroke();
  }
});

export function pineCrown(count = CARDS, grow = 1) {
  const cards = Array.from({ length: count }, (_, i) => {
    const t = (i + hash(i)) / count; const reach = SPREAD * (1 - t * 0.78) * (0.35 + 0.65 * Math.sqrt(hash(i * 2.3 + 9)));
    const turn = i * 2.4; const size = (2.6 - t * 1.1) * grow;
    const g = new THREE.PlaneGeometry(size, size * 0.72).rotateX(-Math.PI / 2 + (hash(i * 4.1) - 0.5) * 1.5).rotateZ((hash(i * 6.7) - 0.5) * 0.9).rotateY(-turn);
    const at = new THREE.Vector3(Math.cos(turn) * reach, CROWN + t * (TALL - CROWN - 0.6) + hash(i * 8.3) * 0.8, Math.sin(turn) * reach);
    g.translate(at.x, at.y, at.z);
    const normal = new THREE.Vector3(at.x, 2.2, at.z).normalize();
    for (let k = 0; k < g.attributes.normal.count; k++) g.attributes.normal.setXYZ(k, normal.x, normal.y, normal.z);
    return g;
  });
  return mergeGeometries(cards);
}

export const pineTrunk = (sides = 8) => new THREE.CylinderGeometry(0.08, 0.27, TALL - 1.2, sides).translate(0, (TALL - 1.2) / 2, 0);
export const pineMaterials = () => {
  const leaf = new THREE.MeshStandardMaterial({ map: needles(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x6a4a38, roughness: 1 });
  return { leaf, bark };
};

export function buildPines(spots) {
  const group = new THREE.Group();
  const { leaf, bark } = pineMaterials();
  const m = new THREE.Matrix4();
  [[pineTrunk(), bark], [pineCrown(), leaf]].forEach(([geometry, material]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    spots.forEach(([x, z], i) => { const s = 0.82 + hash(x + z) * 0.34; mesh.setMatrixAt(i, m.makeRotationY(hash(x) * 6.28).scale(new THREE.Vector3(s, s, s)).setPosition(x, 0, z)); });
    mesh.computeBoundingSphere(); mesh.castShadow = true; mesh.receiveShadow = material === bark;
    group.add(mesh);
  });
  return group;
}
