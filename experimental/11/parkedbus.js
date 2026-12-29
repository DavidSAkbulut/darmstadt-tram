// Pfungstadt Bahnhof'taki otobüs adasında bekleyen otobüs: durakları tramvayla otobüs birlikte kullanır.
import * as THREE from 'three';
import { busSign } from '../../js/world/bussigns.js';

const MODEL = 5; // js/world/traffic.js: beş arabadan sonraki ilk otobüs
const BAY = Object.freeze({ x: -2433, z: 7310.1, dx: 0.952, dz: -0.305 }); // adanın kuzeyi, ray yolunun dışında
const YELLOW = 0xf5a000;

export function buildParkedBus({ street }) {
  const map = street.maps.street;
  const sign = busSign(0);
  const parts = [
    [street.meshes[`paint${MODEL}`].geometry, new THREE.MeshStandardMaterial({ map, color: YELLOW, roughness: 0.32, metalness: 0.25 })],
    [street.meshes[`rest${MODEL}`].geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.3 })],
    [sign.geometry, sign.material],
  ];
  const bus = new THREE.Group();
  parts.forEach(([geometry, material]) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; bus.add(mesh); });
  bus.position.set(BAY.x, 0, BAY.z);
  bus.rotation.y = Math.atan2(-BAY.dx, -BAY.dz);
  return bus;
}
