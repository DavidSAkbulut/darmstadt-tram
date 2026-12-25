import * as THREE from 'three';
import { hash } from './geo.js';
import { instanced } from './models.js';

const KINDS = 4; // meşe, dişbudak ve ıhlamurun iki biçimi
const NEAR = 42; // metre; bundan uzaktaki ağaçlar seyreltilmiş modelle çizilir
const SHADED = 95; // metre; daha uzağın gölgesi zaten gölge haritasının dışında kalır
const STEP = 5;
const UP = new THREE.Vector3(0, 1, 0);
const GREEN = new THREE.Color(1, 1, 1);
const AUTUMN = [new THREE.Color(1.9, 1.15, 0.45), new THREE.Color(1.8, 0.85, 0.4), new THREE.Color(1.5, 1.2, 0.6)]; // altın, bakır, solgun yeşil

// Yan yana duran ağaçlar çoğunlukla aynı türdendir, arada başka tür çıkar
const kindOf = (x, z) => (hash(x * 1.7 + z) < 0.7 ? Math.floor(hash(Math.floor(x / 90) * 7 + Math.floor(z / 90) * 13) * KINDS) : Math.floor(hash(x - z * 2.3) * KINDS));

function leafMaterial(map, snow) {
  const material = new THREE.MeshStandardMaterial({ map, color: 0xc4c9b0, roughness: 0.95, alphaTest: 0.38, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.uniforms.uSnow = snow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp, vTall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y; vTall = position.y;');
    // Kartların arkası da taçtan dışarı bakan yönle aydınlanır; alt yapraklar gölgede kalır.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp, vTall; uniform float uSnow;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\ndiffuseColor.rgb *= 0.5 + 0.5*smoothstep(2.6,8.0,vTall); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8,0.84,0.9), uSnow*smoothstep(0.0,0.7,vUp)*0.8);');
  };
  return material;
}

const HORIZON = 1100; // metre; daha uzaktaki ağaç binaların ve sisin arkasında kalır

// Ağaçlar: yakında ayrıntılı, uzakta hafif
export class Trees {
  constructor(map, models, snow) {
    this.group = new THREE.Group();
    this.near = NEAR;
    this.snow = snow;
    const bark = new THREE.MeshStandardMaterial({ map: models.trees.maps.bark, color: 0xa39c92, roughness: 0.95 });
    const materials = { bark, leaves: leafMaterial(models.trees.maps.leaves, snow) };
    const all = [...map.trees.map(([x, z]) => [x, z, GREEN]), ...map.autumn.map(([x, z]) => [x, z, AUTUMN[Math.floor(hash(x + z * 3) * AUTUMN.length)]])];
    this.kinds = Array.from({ length: KINDS }, (_, k) => {
      const spots = all.filter(([x, z]) => kindOf(x, z) === k).map(([x, z, tint]) => {
        const s = 0.82 + hash(x + z) * 0.38;
        return { x, z, tint, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, hash(x) * 6.28), new THREE.Vector3(s, s * (0.92 + hash(z) * 0.25), s)) };
      });
      const make = (prefix, hasShadow) => ['bark', 'leaves'].map((part) => {
        const mesh = instanced(models.trees.meshes[`${prefix}${part}${k}`].geometry, materials[part], spots.length, this.group);
        mesh.receiveShadow = part === 'bark'; // yaprak ışığı geçirir; tacın kendi gölgesi onu karartmasın
        mesh.castShadow = hasShadow;
        if (part === 'leaves' && spots.length) mesh.setColorAt(0, GREEN); // renk tamponu baştan kurulur, gölgelendirici sürüşte yeniden derlenmez
        return mesh;
      });
      return { spots, near: make('', true), middle: make('far', true), far: make('dot', false) };
    });
    this.last = null;
  }

  update({ x, z }) {
    // Kar kışın yağar: yaprak dökülmüştür, çıplak dallar kalır
    this.kinds.forEach((kind) => [kind.near, kind.middle, kind.far].forEach(([, leaves]) => { leaves.visible = this.snow.value < 0.5; }));
    if (this.last && Math.hypot(this.last.x - x, this.last.z - z) < STEP && this.last.near === this.near) return;
    this.last = { x, z, near: this.near };
    const bands = [['near', 0, this.near], ['middle', this.near, SHADED], ['far', SHADED, HORIZON]];
    for (const kind of this.kinds) {
      const spots = kind.spots.map((t) => ({ t, d: Math.hypot(t.x - x, t.z - z) }));
      for (const [band, from, to] of bands) {
        const list = spots.filter(({ d }) => d >= from && d < to);
        kind[band].forEach((mesh, part) => { list.forEach(({ t }, i) => { mesh.setMatrixAt(i, t.matrix); if (part) mesh.setColorAt(i, t.tint); }); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; });
      }
    }
  }
}
