// Eberstadt mezarlığı: hattan görünen mezar taşları, ağaçların altında sıra sıra
import * as THREE from 'three';
import { hash } from './geo.js';

const STONES = [0x8f8c86, 0x6d6a68, 0xa7a196, 0x4c4a4b];

export function buildGraves(spots) {
  const shape = new THREE.Shape().moveTo(-0.34, 0).lineTo(-0.34, 0.75).quadraticCurveTo(0, 1.12, 0.34, 0.75).lineTo(0.34, 0);
  const mesh = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false, curveSegments: 5 }), new THREE.MeshStandardMaterial({ roughness: 0.7 }), spots.length);
  const [m, c] = [new THREE.Matrix4(), new THREE.Color()];
  spots.forEach(([x, z], i) => {
    const s = 0.8 + hash(x + z * 3) * 0.6;
    mesh.setMatrixAt(i, m.makeRotationY(-Math.PI / 2 + (hash(x * 7) - 0.5) * 0.08).scale(new THREE.Vector3(s, s, 1)).setPosition(x, 0, z)); mesh.setColorAt(i, c.setHex(STONES[Math.floor(hash(x * 5 + z) * STONES.length)]));
  });
  mesh.computeBoundingSphere(); mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
