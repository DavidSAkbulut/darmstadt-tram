import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Aynı malzemeden kutu ve boruları tek ağda toplar; yerel eksen: x yana, z öne (n yönüne)
export class Parts {
  constructor() { this.lists = new Map(); this.frame = new THREE.Matrix4(); }

  at(x, y, z, nx, nz) { this.frame.makeRotationY(Math.atan2(nx, nz)).setPosition(x, y, z); return this; }

  add(material, geometry) {
    const list = this.lists.get(material) ?? [];
    this.lists.set(material, [...list, geometry.applyMatrix4(this.frame)]);
    return this;
  }

  box(material, w, h, d, x, y, z) { return this.add(material, new THREE.BoxGeometry(w, h, d).translate(x, y, z)); }
  tube(material, r, h, x, y, z, sides = 10) { return this.add(material, new THREE.CylinderGeometry(r, r, h, sides).translate(x, y + h / 2, z)); }

  build({ shadow = true } = {}) {
    const group = new THREE.Group();
    this.lists.forEach((list, material) => {
      const mesh = new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), material);
      mesh.castShadow = shadow && !material.transparent; mesh.receiveShadow = !material.transparent;
      group.add(mesh);
    });
    return group;
  }
}
