import * as THREE from 'three';
import { hash } from './geo.js';
import { Trees } from './trees.js';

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

export function buildProps(map, clearOf, models) {
  const snow = { value: 0 };
  const group = new THREE.Group();
  const lamps = new StreetLamps(map, clearOf);
  const trees = new Trees(map, models, snow);
  group.add(trees.group, lamps.group, monument(map.monument));
  return { group, lamps, snow, trees };
}
