import * as THREE from 'three';
import { Batch, flatPolygon, ribbon } from './geo.js';

const LAYERS = [
  { keys: ['road'], tex: 'asphalt', scale: 9, tint: 0x8b8d90, rough: 0.88 },
  { keys: ['walk'], tex: 'paving', scale: 5.6, tint: 0xb9b1a6, rough: 0.8 },
  { keys: ['pave'], tex: 'paving', scale: 7.2, tint: 0x9d9a94, rough: 0.84 },
  { keys: ['trackbed'], tex: 'cobble', scale: 3.4, tint: 0x9b9894, rough: 0.82 },
  { keys: ['ballast'], tex: 'cobble', scale: 2, tint: 0x6e655c, rough: 0.95 },
  { keys: ['green'], tex: 'grass', scale: 6, tint: 0xa9b09a, rough: 0.95, soft: true },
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
float gPud = 0.0, gSnow = 0.0; vec2 gRip = vec2(0.0);
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
// Yağmur halkaları: her hücrede kendi zamanında açılan bir daire
vec2 rings(vec2 p){ vec2 acc = vec2(0.0); for(int k=0;k<2;k++){ vec2 q = p*(k==0?2.3:3.7)+float(k)*7.7; vec2 c=floor(q); vec2 f=fract(q)-0.5;
  float t=fract(uTime*0.9+h21(c)); vec2 o=(vec2(h21(c+3.1),h21(c+9.2))-0.5)*0.4; vec2 d=f-o; float r=length(d); float w=sin((r-t*0.45)*70.0)*smoothstep(0.06,0.0,abs(r-t*0.45))*(1.0-t); acc+=normalize(d+1e-4)*w; } return acc; }
`;

function patch(material, uniforms, isSoft) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix*vec4(position,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        vec3 big = texture2D(uGrime, vW.xz/41.0).rgb; vec4 pud = texture2D(uPuddle, vW.xz/27.0);
        diffuseColor.rgb *= 0.72 + big.g*0.55; diffuseColor.rgb *= 1.0 - big.b*0.35;
        gPud = ${isSoft ? '0.0' : 'smoothstep(1.08-uWet*0.5, 1.5-uWet*0.5, pud.r*0.8+pud.g*0.55)*step(0.01,uWet)'};
        diffuseColor.rgb *= mix(1.0, 0.5, uWet*${isSoft ? '0.5' : '1.0'}); diffuseColor.rgb *= mix(1.0, 0.45, gPud);
        gSnow = uSnow*smoothstep(0.32,0.62,pud.g+big.g*0.35${isSoft ? '+0.25' : ''});
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78,0.82,0.88), gSnow); gPud *= 1.0-gSnow;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, ${isSoft ? '0.7' : '0.34'}, uWet*(1.0-gSnow)); roughnessFactor = mix(roughnessFactor, 0.05, gPud);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 flatN = normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz);
        if(uRain>0.0) gRip = rings(vW.xz)*uRain*smoothstep(45.0,5.0,length(vW-cameraPosition));
        normal = normalize(mix(normal, flatN, max(gPud, gSnow*0.8)) + (viewMatrix*vec4(gRip.x,0.0,gRip.y,0.0)).xyz*0.22*(0.35+gPud));`)
      .replace('#include <opaque_fragment>', /* glsl */`
        if(uReflOn>0.5 && uWet>0.0){ vec3 V = normalize(cameraPosition-vW); float f = 0.035+0.965*pow(1.0-max(V.y,0.0),5.0);
          vec4 q = uReflM*vec4(vW,1.0); vec2 uv = q.xy/q.w; vec3 nW = inverseTransformDirection(normal, viewMatrix);
          float sm = 1.0-gPud; vec3 r = vec3(0.0); float j = h21(gl_FragCoord.xy);
          for(int i=0;i<6;i++){ float o=(float(i)+j)/6.0-0.5; r += min(texture2D(uRefl, uv+nW.xz*0.045+vec2(o*0.006, o*0.11)*sm).rgb, vec3(6.0)); }
          outgoingLight += r/6.0*f*uWet*mix(0.5,1.0,gPud)*(1.0-gSnow*0.9)*${isSoft ? '0.15' : '1.0'}; }
        #include <opaque_fragment>`);
  };
}

export function buildGround(map, textures, uniforms) {
  const group = new THREE.Group();
  for (const layer of LAYERS) {
    const batch = new Batch({ uv: 2 });
    layer.keys.forEach((k) => map.ground[k].forEach((rings) => flatPolygon(batch, rings, 0, (x, z) => ({ uv: [x / layer.scale, z / layer.scale] }))));
    const material = new THREE.MeshStandardMaterial({ map: textures[layer.tex], color: layer.tint, roughness: layer.rough, normalMap: textures[`${layer.tex}_n`] ?? null });
    if (material.normalMap) material.normalScale.set(0.9, 0.9);
    patch(material, uniforms, Boolean(layer.soft));
    const mesh = new THREE.Mesh(batch.build(), material);
    mesh.receiveShadow = true;
    mesh.name = `ground_${layer.tex}`;
    group.add(mesh);
  }
  const water = new Batch({});
  map.ground.water.forEach((rings) => flatPolygon(water, rings, 0.01));
  group.add(new THREE.Mesh(water.build(), new THREE.MeshStandardMaterial({ color: 0x15303a, roughness: 0.06 })));
  const marks = new Batch({});
  map.marks.forEach((line) => dashes(line).forEach((d) => ribbon(marks, d, 0, 0.13, 0.008)));
  group.add(new THREE.Mesh(marks.build(), decal({ color: 0xb9bab5, roughness: 0.7 })));
  const base = new THREE.Mesh(new THREE.CircleGeometry(2600, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3c4038, roughness: 1 }));
  base.position.y = -0.4;
  group.add(base);
  return group;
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
