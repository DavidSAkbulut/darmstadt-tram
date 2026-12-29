import * as THREE from 'three';
import { Batch, Tiles, byTile, flatPolygon, hash, ribbon } from './geo.js';
import { trenches } from './grades.js';
import { textTexture } from './text.js';

const LAYERS = [
  { keys: ['road'], tex: 'asphalt', scale: 9, tint: 0x8b8d90, rough: 0.88 },
  { keys: ['lawn'], tex: 'grass', scale: 5, tint: 0xa3b088, rough: 0.95 }, // çimli ray yatağı
  { keys: ['apron'], tex: 'asphalt', scale: 7, tint: 0x9a9b98, rough: 0.9 }, // depo
  { keys: ['walk'], tex: 'paving', scale: 5.6, tint: 0xb9b1a6, rough: 0.8 },
  { keys: ['pave'], tex: 'paving', scale: 7.2, tint: 0x9d9a94, rough: 0.84 },
  { keys: ['square'], tex: 'fan', scale: 3.2, tint: 0xa5a09a, rough: 0.82 },
  { keys: ['setts'], tex: 'setts', scale: 2.4, tint: 0xb3b0a6, rough: 0.86 }, // Katharinenstraße durağının arkasındaki küçük parke
  { keys: ['yard'], tex: 'grass', scale: 8, tint: 0x9c9a80, rough: 0.95 },
  { keys: ['trackbed'], tex: 'cobble', scale: 3.4, tint: 0x9b9894, rough: 0.82 },
  { keys: ['ballast'], tex: 'cobble', scale: 2, tint: 0x6e655c, rough: 0.95 },
  { keys: ['green'], tex: 'grass', scale: 6, tint: 0xa9b09a, rough: 0.95 },
];

export function groundUniforms(textures) {
  return {
    uPuddle: { value: textures.puddle }, uGrime: { value: textures.grime }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() },
    uReflOn: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 },
  };
}

const COMMON = /* glsl */`
varying vec3 vW;
uniform sampler2D uPuddle, uGrime, uRefl; uniform mat4 uReflM;
uniform float uReflOn, uWet, uRain, uSnow, uTime;
float gPud = 0.0, gSnow = 0.0, gSplash = 0.0, gWear = 0.0; vec2 gRip = vec2(0.0);
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
// Yağmur halkaları: her hücrede kendi zamanında açılan bir daire
vec2 rings(vec2 p){ vec2 acc = vec2(0.0); for(int k=0;k<2;k++){ vec2 q = p*(k==0?2.3:3.7)+float(k)*7.7; vec2 c=floor(q); vec2 f=fract(q)-0.5;
  float t=fract(uTime*1.35+h21(c)); vec2 o=(vec2(h21(c+3.1),h21(c+9.2))-0.5)*0.24;
  vec2 d=f-o; float r=length(d); float wave=r-t*0.34;
  float w=sin(wave*85.0)*(1.0-smoothstep(0.0,0.065,abs(wave)))*(1.0-t);
  gSplash += (1.0-smoothstep(0.0,0.13,t))*(1.0-smoothstep(0.01,0.045,abs(wave)));
  acc+=normalize(d+1e-4)*w; } return acc; }
`;

export function patchGround(material, uniforms, surface) {
  const isSoft = surface === 'grass';
  material.customProgramCacheKey = () => `ground-${surface}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix*vec4(position,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        vec3 big = texture2D(uGrime, vW.xz/41.0).rgb; vec4 pud = texture2D(uPuddle, vW.xz/27.0);
        diffuseColor.rgb *= 0.72 + big.g*0.55; diffuseColor.rgb *= 1.0 - big.b*0.35;
        vec3 grit = texture2D(uGrime, vW.xz/4.7+big.rg*0.024).rgb;
        gWear = smoothstep(0.46,0.84,grit.g*0.6+big.r*0.4);
        diffuseColor.rgb *= mix(vec3(1.0),vec3(0.75,0.69,0.61),gWear);
        ${surface === 'asphalt' ? `
          // Çatlaklar, aşınmış bölgelerde parçalı ince çizgiler halinde görünür.
          float seam = abs(pud.g+grit.r*0.08-0.54);
          float aa = max(fwidth(seam),0.002);
          float split = (1.0-smoothstep(0.001,0.005+aa,seam))*min(1.0,0.009/aa);
          diffuseColor.rgb *= 1.0-0.62*split*smoothstep(0.36,0.62,big.g);
        ` : ''}
        gPud = ${isSoft ? '0.0' : 'smoothstep(1.08-uWet*0.5, 1.5-uWet*0.5, pud.r*0.8+pud.g*0.55)*step(0.01,uWet)'};
        diffuseColor.rgb *= mix(1.0, 0.5, uWet*${isSoft ? '0.5' : '1.0'}); diffuseColor.rgb *= mix(1.0, 0.45, gPud);
        gSnow = uSnow*smoothstep(0.32,0.62,pud.g+big.g*0.35${isSoft ? '+0.25' : ''});
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78,0.82,0.88), gSnow); gPud *= 1.0-gSnow;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, ${isSoft ? '0.7' : '0.28'}+gWear*0.22, uWet*(1.0-gSnow)); roughnessFactor = mix(roughnessFactor, 0.07, gPud);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 flatN = normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz);
        float rainNear = uRain*(1.0-smoothstep(4.0,23.0,length(vW-cameraPosition)));
        if(rainNear>0.0 && ${!isSoft}) gRip = rings(vW.xz)*rainNear;
        normal = normalize(mix(normal, flatN, max(gPud, gSnow*0.8)) + (viewMatrix*vec4(gRip.x,0.0,gRip.y,0.0)).xyz*0.22*(0.35+gPud));`)
      .replace('#include <opaque_fragment>', /* glsl */`
        outgoingLight += vec3(0.20,0.24,0.28)*gSplash*rainNear*(0.35+gPud);
        if(uReflOn>0.5 && uWet>0.0){ vec3 V = normalize(cameraPosition-vW); float f = 0.035+0.965*pow(1.0-max(V.y,0.0),5.0);
          vec4 q = uReflM*vec4(vW,1.0); vec2 uv = q.xy/q.w; vec3 nW = inverseTransformDirection(normal, viewMatrix);
          float sm = 1.0-gPud; vec3 r = vec3(0.0); float j = h21(gl_FragCoord.xy);
          for(int i=0;i<6;i++){ float o=(float(i)+j)/6.0-0.5; r += min(texture2D(uRefl, uv+nW.xz*0.045+vec2(o*0.006, o*0.11)*sm).rgb, vec3(6.0)); }
          outgoingLight += r/6.0*f*uWet*mix(0.5,1.0,gPud)*(1.0-gSnow*0.9)*${isSoft ? '0.15' : '1.0'}; }
        #include <opaque_fragment>`);
  };
}

// Yelpaze dizili küçük parke: taş sıraları yay biçiminde kayar, doku her yöne dikişsiz yinelenir
function fanTexture() {
  const [SIZE, ARCS, ROWS] = [1024, 3, 26];
  const [width, h] = [SIZE / ARCS, SIZE / ROWS];
  const t = textTexture(SIZE, SIZE, (c) => {
    c.fillStyle = '#4b4744'; c.fillRect(0, 0, SIZE, SIZE);
    const n = 8; const w = width / n;
    const bend = (x) => -Math.sin(((x % width) / width) * Math.PI) * h * 2.1;
    for (let arc = 0; arc < ARCS; arc++) for (let row = -1; row < ROWS + 6; row++) for (let k = 0; k < n; k++) {
      const x = arc * width + k * w; const [y0, y1] = [bend(x + 0.01), bend(x + w - 0.01)];
      const tone = hash(((row + ROWS) % ROWS) * 37 + k * 5 + arc * 91);
      const base = 128 + tone * 62; c.fillStyle = `rgb(${base + 7},${base + 1},${base - 3})`;
      c.beginPath(); c.moveTo(x + 2.5, row * h + y0 + 2.5); c.lineTo(x + w - 2.5, row * h + y1 + 2.5); c.lineTo(x + w - 2.5, (row + 1) * h + y1 - 2.5); c.lineTo(x + 2.5, (row + 1) * h + y0 - 2.5); c.fill();
      c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(x + 6, row * h + (y0 + y1) / 2 + 6, w - 14, h * 0.3);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// Yarım kaydırmalı küçük gri beton parke
function settsTexture() {
  const [SIZE, ROWS, COLUMNS] = [512, 24, 12];
  const [h, w] = [SIZE / ROWS, SIZE / COLUMNS];
  const t = textTexture(SIZE, SIZE, (c) => {
    c.fillStyle = '#6c6a62'; c.fillRect(0, 0, SIZE, SIZE);
    for (let r = 0; r < ROWS; r++) for (let k = -1; k < COLUMNS; k++) {
      const tone = 132 + hash(r * 31 + ((k + COLUMNS) % COLUMNS) * 7) * 38; c.fillStyle = `rgb(${tone + 2},${tone},${tone - 7})`;
      c.fillRect((k + (r % 2) / 2) * w + 1.5, r * h + 1.5, w - 3, h - 3);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

export function buildGround(map, images, uniforms) {
  const textures = { ...images, fan: fanTexture(), setts: settsTexture() };
  const group = new THREE.Group();
  for (const layer of LAYERS) {
    const tiles = new Tiles({ uv: 2 });
    layer.keys.forEach((k) => map.ground[k].forEach((rings) => flatPolygon(tiles.at(...rings[0][0]), rings, 0, (x, z) => ({ uv: [x / layer.scale, z / layer.scale] }))));
    const material = new THREE.MeshStandardMaterial({ map: textures[layer.tex], color: layer.tint, roughness: layer.rough, normalMap: textures[`${layer.tex}_n`] ?? null });
    if (material.normalMap) material.normalScale.set(0.9, 0.9);
    patchGround(material, uniforms, layer.tex);
    tiles.meshes(material, `ground_${layer.tex}`).forEach((mesh) => { mesh.receiveShadow = true; group.add(mesh); });
  }
  const water = new Batch({});
  map.ground.water.forEach((rings) => flatPolygon(water, rings, 0.01));
  group.add(new THREE.Mesh(water.build(), new THREE.MeshStandardMaterial({ color: 0x15303a, roughness: 0.06 })));
  const marks = new Tiles({});
  map.marks.forEach((line) => dashes(line).forEach((d) => ribbon(marks.at(...d[0]), d, 0, 0.13, 0.008)));
  const pits = [map.modau.hole, ...trenches(map.grades)];
  if (map.railway) pits.push(map.railway.hole);
  group.add(...marks.meshes(decal({ color: 0xb9bab5, roughness: 0.7 })), ...kerbs(map.kerbs), horizon(map.tunnel.ramps, pits));
  return group;
}

// Kaldırım taşı: yolun kenarında alçak, açık renk bir şerit
function kerbs(lines) {
  const [HEIGHT, WIDTH] = [0.09, 0.17];
  const tiles = new Tiles({});
  for (const line of lines.flatMap(byTile)) {
    const stone = tiles.at(...line[0]);
    ribbon(stone, line, 0, WIDTH, HEIGHT);
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      for (const side of [-1, 1]) {
        const [ox, oz] = [(nx * WIDTH * side) / 2, (nz * WIDTH * side) / 2];
        const face = [[a[0] + ox, 0, a[1] + oz], [b[0] + ox, 0, b[1] + oz], [b[0] + ox, HEIGHT, b[1] + oz], [a[0] + ox, HEIGHT, a[1] + oz]];
        stone.quad(side > 0 ? face : [face[1], face[0], face[3], face[2]], [nx * side, 0, nz * side], {});
      }
    }
  }
  const meshes = tiles.meshes(new THREE.MeshStandardMaterial({ color: 0x96948d, roughness: 0.85, side: THREE.DoubleSide }));
  meshes.forEach((mesh) => { mesh.receiveShadow = true; });
  return meshes;
}

const [RIM, HORIZON_X, HORIZON_Z] = [7600, -2100, 3300]; // metre; düzlüğün yarıçapı ve ortası
// Haritanın dışındaki düzlük; tünel rampalarının yeri açıktır
function horizon(ramps, pits) {
  const circle = Array.from({ length: 48 }, (_, i) => [HORIZON_X + Math.cos((i / 48) * Math.PI * 2) * RIM, HORIZON_Z + Math.sin((i / 48) * Math.PI * 2) * RIM]);
  const holes = ramps.map(({ p, w }) => {
    const [a, b] = [p[0], p.at(-1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const [ox, oz] = [(-(b[1] - a[1]) / l) * (w / 2 + 1), ((b[0] - a[0]) / l) * (w / 2 + 1)];
    return [[a[0] + ox, a[1] + oz], [b[0] + ox, b[1] + oz], [b[0] - ox, b[1] - oz], [a[0] - ox, a[1] - oz]];
  });
  const base = new Batch({});
  flatPolygon(base, [circle, ...holes, ...pits], -0.4);
  return new THREE.Mesh(base.build(), new THREE.MeshStandardMaterial({ color: 0x3c4038, roughness: 1 }));
}

export const decal = (options) => new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...options });

// Çizgiyi 3 m dolu, 5 m boş parçalara böler.
function dashes(line) {
  const out = [];
  let travelled = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const at = (d) => [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len];
    for (let d = -(travelled % 8); d < len; d += 8) {
      const [s, e] = [Math.max(0, d), Math.min(len, d + 3)];
      if (e - s > 0.3) out.push([at(s), at(e)]);
    }
    travelled += len;
  }
  return out;
}

// Islak zemindeki yansıma: sahneyi y = 0 düzleminde aynalayıp yarım çözünürlükte çizer.
export class GroundMirror {
  constructor(uniforms) {
    this.uniforms = uniforms;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.camera = new THREE.PerspectiveCamera();
    uniforms.uRefl.value = this.target.texture;
  }

  resize(width, height) { this.target.setSize(Math.max(4, width >> 1), Math.max(4, height >> 1)); }

  render(renderer, scene, camera, hidden) {
    const cam = this.camera;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const pos = camera.getWorldPosition(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    cam.position.set(pos.x, -pos.y, pos.z);
    cam.up.set(up.x, -up.y, up.z);
    cam.lookAt(pos.x + dir.x, -pos.y - dir.y, pos.z + dir.z);
    cam.near = camera.near; cam.far = 420;
    cam.fov = camera.fov; cam.aspect = camera.aspect;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // Yansıtılmış yukarı vektörü ve lookAt görüntüyü yatayda çevirir; örnekleme aynı matrisle yapıldığından düzelir.
    this.uniforms.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const visible = hidden.filter((o) => o?.visible);
    visible.forEach((o) => { o.visible = false; });
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
    visible.forEach((o) => { o.visible = true; });
  }
}
