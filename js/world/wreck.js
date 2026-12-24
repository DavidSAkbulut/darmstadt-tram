import * as THREE from 'three';

// Şehir çıkışındaki yol kenarında bırakılmış hurda araç: hat üzerindeki yeri ve raydan uzaklığı
const SPOT = Object.freeze({ s: 590, off: 18, turn: 0.7 });

export function buildWreck(models, path) {
  const { meshes, maps } = models.wreck;
  const mesh = new THREE.Mesh(meshes.wreck.geometry, new THREE.MeshStandardMaterial({ map: maps.wreck, roughness: 0.6, side: THREE.DoubleSide }));
  const at = path.at(SPOT.s);
  mesh.position.set(at.x - at.dz * SPOT.off, 0.02, at.z + at.dx * SPOT.off);
  mesh.rotation.y = Math.atan2(-at.dx, -at.dz) + SPOT.turn;
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
