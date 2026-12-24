import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './geo.js';

const painted = (geometry, hex) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  g.deleteAttribute('uv');
  return g;
};

function treeGeometry(seed) {
  const parts = [painted(new THREE.CylinderGeometry(0.13, 0.22, 3.4, 7).translate(0, 1.7, 0), 0x4a3b2e)];
  for (let i = 0; i < 6; i++) {
    const r = 1.35 + hash(seed + i) * 0.8;
    const blob = new THREE.IcosahedronGeometry(r, 3);
    const p = blob.attributes.position;
    const a = (i / 6) * 6.28 + seed;
    const [ox, oy, oz] = i === 0 ? [0, 6.3, 0] : [Math.cos(a) * 1.35, 4 + hash(seed + i * 3) * 1.9, Math.sin(a) * 1.35];
    const [colors, normals] = [[], []];
    for (let k = 0; k < p.count; k++) {
      const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)];
      const f = 0.86 + 0.24 * Math.sin(x * 5.1 + seed) * Math.sin(y * 4.7) * Math.sin(z * 5.3) + 0.1 * Math.sin(x * 13 + z * 11);
      p.setXYZ(k, x * f + ox, y * f * 0.88 + oy, z * f + oz);
      // Top biçimli yumuşak yön + yaprak kırçılı; düz yüzeyli görünümü önler
      const j = () => (hash(k * 3.7 + i + seed) - 0.5) * 0.5;
      const nv = new THREE.Vector3(x + ox * 0.4 + j(), y + (oy - 4.6) * 0.5 + j(), z + oz * 0.4 + j()).normalize();
      normals.push(nv.x, nv.y, nv.z);
      // Alt yapraklar gölgede kalır.
      const shade = 0.42 + 0.58 * Math.min(1, Math.max(0, (y * f + oy - 2.6) / 4.6)) * (0.75 + 0.25 * f);
      const c = new THREE.Color(i % 2 ? 0x33491f : 0x3e5524).multiplyScalar(shade);
      colors.push(c.r, c.g, c.b);
    }
    blob.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    blob.deleteAttribute('uv');
    blob.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    parts.push(blob);
  }
  return mergeGeometries(parts);
}

function trees(map, snow) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  material.onBeforeCompile = (s) => {
    s.uniforms.uSnow = snow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; uniform float uSnow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8,0.84,0.9), uSnow*smoothstep(0.1,0.7,vUp)*0.85);');
  };
  const kinds = 3;
  for (let k = 0; k < kinds; k++) {
    const mine = map.trees.filter((_, i) => i % kinds === k);
    const mesh = new THREE.InstancedMesh(treeGeometry(k * 5 + 1), material, mine.length);
    const m = new THREE.Matrix4();
    mine.forEach(([x, z], i) => {
      const s = 0.75 + hash(x + z) * 0.6;
      m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(x) * 6.28), new THREE.Vector3(s, s * (0.9 + hash(z) * 0.3), s));
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

const softDisc = () => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.42)'); g.addColorStop(0.6, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
};

// Adım 5 ve 6: sokak lambası. Lamba, ışık havuzu ve siste görünen ışık konisi.
export class StreetLamps {
  constructor(map, clearOf) {
    const fromPoles = map.poles.filter((_, i) => i % 2 === 0).map(([x, z, tx, tz]) => ({ x, z, dx: tx - x, dz: tz - z, onPole: true }));
    const osm = map.lamps.filter(([x, z]) => clearOf(x, z)).map(([x, z]) => ({ x, z, dx: 1, dz: 0, onPole: false }));
    this.lamps = [...fromPoles, ...osm.filter((l) => !fromPoles.some((p) => Math.hypot(p.x - l.x, p.z - l.z) < 14))].map((l) => {
      const n = Math.hypot(l.dx, l.dz) || 1;
      const reach = l.onPole ? 1.3 : 0.7;
      return { ...l, hx: l.x + (l.dx / n) * reach, hz: l.z + (l.dz / n) * reach, y: l.onPole ? 7.0 : 5.4 };
    });
    const count = this.lamps.length;
    this.group = new THREE.Group();
    const color = new THREE.Color(0xffc27a);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2f3b38, roughness: 0.5, metalness: 0.4 });
    this.bulb = new THREE.MeshStandardMaterial({ color: 0xddd6c8, emissive: color, emissiveIntensity: 0 });
    const inst = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, count); m.frustumCulled = false; this.group.add(m); return m; };
    const posts = inst(new THREE.CylinderGeometry(0.05, 0.08, 1, 8).translate(0, 0.5, 0), dark);
    const arms = inst(new THREE.CylinderGeometry(0.03, 0.03, 1, 6).rotateZ(Math.PI / 2).translate(0.5, 0, 0), dark);
    const heads = inst(new THREE.BoxGeometry(0.62, 0.1, 0.24), dark);
    const bulbs = inst(new THREE.BoxGeometry(0.5, 0.05, 0.18), this.bulb);
    this.poolMat = new THREE.MeshBasicMaterial({ map: softDisc(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const pools = inst(new THREE.PlaneGeometry(19, 19).rotateX(-Math.PI / 2), this.poolMat);
    this.coneMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uPower: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying float vH, vD; varying vec3 vN, vV; void main(){ vH=position.y; vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.0); vN=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal); vD=length(p.xyz); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: 'varying float vH, vD; varying vec3 vN, vV; uniform vec3 uColor; uniform float uPower; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),2.2); float f=pow(clamp(1.0+vH,0.0,1.0),2.4); gl_FragColor=vec4(uColor*e*f*uPower*smoothstep(4.0,16.0,vD),1.0); }',
    });
    const cones = inst(new THREE.CylinderGeometry(0.12, 0.62, 1, 24, 8, true).translate(0, -0.5, 0), this.coneMat);
    this.haloMat = new THREE.PointsMaterial({ map: softDisc(), color, size: 3.4, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
    const pos = [];
    const [m, q, one] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)];
    const axis = new THREE.Vector3(0, 1, 0);
    this.lamps.forEach((l, i) => {
      q.setFromAxisAngle(axis, Math.atan2(-l.dz, l.dx));
      const reach = Math.hypot(l.hx - l.x, l.hz - l.z);
      posts.setMatrixAt(i, m.compose(new THREE.Vector3(l.x, 0, l.z), q, new THREE.Vector3(1, l.onPole ? 0.01 : l.y, 1)));
      arms.setMatrixAt(i, m.compose(new THREE.Vector3(l.x, l.y, l.z), q, new THREE.Vector3(reach, 1, 1)));
      const at = new THREE.Vector3(l.hx, l.y, l.hz);
      heads.setMatrixAt(i, m.compose(at, q, one));
      bulbs.setMatrixAt(i, m.compose(at.clone().setY(l.y - 0.06), q, one));
      pools.setMatrixAt(i, m.compose(new THREE.Vector3(l.hx, 0.03, l.hz), q, one));
      cones.setMatrixAt(i, m.compose(at.clone().setY(l.y - 0.08), q, new THREE.Vector3(5.2, l.y, 5.2)));
      pos.push(l.hx, l.y - 0.1, l.hz);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.halos = new THREE.Points(g, this.haloMat); this.halos.frustumCulled = false;
    this.group.add(this.halos);
    this.overlays = [pools, cones, this.halos];
    // En yakın lambalar gerçek ışık verir; diğerleri yalnız görüntüdür.
    this.real = Array.from({ length: 6 }, () => { const s = new THREE.SpotLight(color, 0, 24, 1.05, 0.7, 1.6); this.group.add(s, s.target); return s; });
    this.level = 0;
  }

  setLevel(level, fogDensity) {
    this.level = level;
    this.bulb.emissiveIntensity = level * 9;
    this.poolMat.opacity = level * 0.3;
    this.haloMat.opacity = level * Math.min(0.85, 0.2 + fogDensity * 60);
    this.coneMat.uniforms.uPower.value = level * Math.min(0.34, 0.015 + fogDensity * 26);
    this.overlays.forEach((o) => { o.visible = level > 0; });
  }

  update(focus) {
    if (this.level <= 0) { this.real.forEach((s) => { s.intensity = 0; }); return; }
    const near = this.lamps.map((l) => ({ l, d: (l.hx - focus.x) ** 2 + (l.hz - focus.z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, this.real.length);
    near.forEach(({ l, d }, i) => {
      const s = this.real[i];
      s.position.set(l.hx, l.y - 0.1, l.hz); s.target.position.set(l.hx, 0, l.hz);
      s.intensity = this.level * 130 * Math.max(0, 1 - Math.sqrt(d) / 95);
    });
  }
}

// Luisenplatz'ın simgesi Ludwigsmonument ("Langer Ludwig"), 39,15 m
function monument([x, z]) {
  const stone = new THREE.MeshStandardMaterial({ color: 0xa5644a, roughness: 0.85 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x3f6f62, roughness: 0.5, metalness: 0.6 });
  const g = new THREE.Group();
  const add = (geo, y, mat = stone) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; m.receiveShadow = true; g.add(m); };
  add(new THREE.BoxGeometry(9, 0.5, 9), 0.25); add(new THREE.BoxGeometry(7.6, 0.5, 7.6), 0.75); add(new THREE.BoxGeometry(5.4, 5, 5.4), 3.4); add(new THREE.BoxGeometry(6, 0.5, 6), 6.1);
  const shaft = [[2.1, 0], [2.1, 0.5], [1.75, 1], [1.62, 1.4], [1.6, 10], [1.42, 23.4], [1.7, 23.8], [2.0, 24.6], [2.3, 25]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(shaft, 28), 6.35); add(new THREE.BoxGeometry(4.6, 0.45, 4.6), 31.5); add(new THREE.CylinderGeometry(1.1, 1.3, 1.9, 20), 32.7);
  add(new THREE.CylinderGeometry(0.62, 0.95, 3.2, 12), 35.2, bronze); add(new THREE.CapsuleGeometry(0.75, 1.0, 4, 12), 37, bronze); add(new THREE.SphereGeometry(0.42, 14, 10), 38.7, bronze);
  g.position.set(x, 0, z);
  return g;
}

export function buildProps(map, clearOf) {
  const snow = { value: 0 };
  const group = new THREE.Group();
  const lamps = new StreetLamps(map, clearOf);
  group.add(trees(map, snow), lamps.group, monument(map.monument));
  return { group, lamps, snow };
}
