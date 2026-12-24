import * as THREE from 'three';
import { hash } from './geo.js';
import { instanced } from './models.js';

// Ihlamurun iki biçimi ve dişbudak: [model dosyası, dosyadaki sıra]
const KINDS = [['trees', 0], ['trees', 1], ['ash', 0]];
const NEAR = 42; // metre; bundan uzaktaki ağaçlar seyreltilmiş modelle çizilir
const SHADED = 95; // metre; daha uzağın gölgesi zaten gölge haritasının dışında kalır
const STEP = 5;
const UP = new THREE.Vector3(0, 1, 0);

function leafMaterial(map, snow) {
  const material = new THREE.MeshStandardMaterial({ map, color: 0x9aa088, roughness: 0.95, alphaTest: 0.38, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.uniforms.uSnow = snow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp, vTall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y; vTall = position.y;');
    // Kartların arkası da taçtan dışarı bakan yönle aydınlanır; alt yapraklar gölgede kalır.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp, vTall; uniform float uSnow;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\ndiffuseColor.rgb *= 0.45 + 0.55*smoothstep(2.4,6.6,vTall); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8,0.84,0.9), uSnow*smoothstep(0.0,0.7,vUp)*0.8);');
  };
  return material;
}

// Ağaçlar: yakında ayrıntılı, uzakta hafif
export class Trees {
  constructor(map, models, snow) {
    this.group = new THREE.Group();
    this.near = NEAR;
    const bark = new THREE.MeshStandardMaterial({ map: models.trees.maps.bark, color: 0x9a9088, roughness: 0.95 });
    const leaves = { trees: leafMaterial(models.trees.maps.leaves, snow), ash: leafMaterial(models.ash.maps.ash, snow) };
    this.kinds = KINDS.map(([file, n], k) => {
      const materials = { bark, leaves: leaves[file] };
      const spots = map.trees.filter((_, i) => i % KINDS.length === k).map(([x, z]) => {
        const s = 0.8 + hash(x + z) * 0.55;
        return { x, z, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, hash(x) * 6.28), new THREE.Vector3(s, s * (0.92 + hash(z) * 0.25), s)) };
      });
      const make = (prefix, hasShadow) => ['bark', 'leaves'].map((part) => {
        const mesh = instanced(models[file].meshes[`${prefix}${part}${n}`].geometry, materials[part], spots.length, this.group);
        mesh.receiveShadow = true;
        mesh.castShadow = hasShadow;
        return mesh;
      });
      return { spots, near: make('', true), middle: make('far', true), far: make('far', false) };
    });
    this.last = null;
  }

  update({ x, z }) {
    if (this.last && Math.hypot(this.last.x - x, this.last.z - z) < STEP && this.last.near === this.near) return;
    this.last = { x, z, near: this.near };
    const bands = [['near', 0, this.near], ['middle', this.near, SHADED], ['far', SHADED, Infinity]];
    for (const kind of this.kinds) {
      const spots = kind.spots.map((t) => ({ t, d: Math.hypot(t.x - x, t.z - z) }));
      for (const [band, from, to] of bands) {
        const list = spots.filter(({ d }) => d >= from && d < to);
        kind[band].forEach((mesh) => { list.forEach(({ t }, i) => mesh.setMatrixAt(i, t.matrix)); mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; });
      }
    }
  }
}
