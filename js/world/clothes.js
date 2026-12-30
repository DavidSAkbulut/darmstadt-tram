import * as THREE from 'three';

// Giysiyi yeniden boyar: kumaşın kıvrımı ve gölgesi dokudan, rengi kişiden gelir; ten, yüz, saç ve ayakkabı değişmez.
// Ölçüler dokudan ve modelden: kumaşın ortalama parlaklığı (üst, alt), üst giysinin bittiği ve ayakkabının başladığı yükseklik (metre).
// neck: taramalarda giysinin bittiği boyun; skin: tenin en koyu tonu; koyu tende ve uzun koyu saçta DARK
const DARK = 0.15;
const look = (top, low, waist, shoes, neck = 9, skin = 0.38) => Object.freeze({ top, low, waist, shoes, neck, skin });
export const FABRIC = Object.freeze({
  walk: [
    look(0.486, 0.054, 0.95, 0.1),
    look(0.311, 0.018, 0.89, 0.1),
    look(0.029, 0.077, 0.92, 0.36),
    look(0.073, 0.16, 0.93, 0.1, 9, DARK),
    look(0.1, 0.073, 0.38, 0.1),
    look(0.062, 0.006, 0.8, 0.1),
    look(0.191, 0.021, 0.92, 0.22),
    look(0.191, 0.036, 0.86, 0.12),
  ],
  sit: [
    look(0.417, 0.026, 0.17, -0.36),
    look(0.03, 0.068, 0.16, -0.08),
    look(0.071, 0.197, 0.19, -0.36, 9, DARK),
    look(0.099, 0.067, -0.03, -0.36),
    look(0.065, 0.016, 0.16, -0.36),
    look(0.195, 0.025, 0.16, -0.22),
    look(0.189, 0.064, 0.16, -0.34),
  ],
  stand: [
    look(0.191, 0.024, 0.95, 0.1, 1.42),
    look(0.249, 0.02, 0.9, 0.1, 1.47),
    look(0.039, 0.004, 0.95, 0.1, 1.59, DARK),
    look(0.388, 0.038, 1.02, 0.1, 1.53, DARK),
    look(0.301, 0.026, 0.93, 0.1, 1.47),
    look(0.418, 0.025, 0.95, 0.12, 1.52),
  ],
});
const ARM = Object.freeze({ people: [0.2, 0.8], scan: [0.27, 0.75] }); // sarkan kol: gövdeden bu kadar yanda, yerden bu kadar yukarıda

const VERTEX = `
  #include <begin_vertex>
  vWear = position;
  vTop = wearTop;
  vLow = wearLow;
  vCut = wearCut;`;

// Kişi dokusunda gövde alttaki gözlerdedir; taramalarda baş yükseklikle ayrılır.
const CLOTH = {
  people: `
    float hairCell = step(0.8, vMapUv.y) * step(0.3334, vMapUv.x);
    float cloth = step(0.6, vMapUv.y) * (1.0 - hairCell);
    float white = smoothstep(0.42, 0.55, min(tone.r, min(tone.g, tone.b))) * (1.0 - smoothstep(0.08, 0.16, tone.r - tone.b));
    float inScarf = step(0.3, vMapUv.y) * step(vMapUv.y, 0.6) * step(vMapUv.x, 0.25) * (1.0 - step(0.53, vMapUv.y) * step(vMapUv.x, 0.09));
    float veil = step(0.8, vMapUv.y) * step(0.6667, vMapUv.x) * step(vMapUv.x, 0.75);
    float scarf = white * max(inScarf, veil);`,
  scan: `
    float cloth = 1.0 - smoothstep(vCut.w - 0.03, vCut.w + 0.01, vWear.y);
    float scarf = 0.0;`,
};

const fragment = (atlas, pose) => `
  #include <map_fragment>
  if (vTop.w > 0.0) {
    vec3 tone = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.4545));
    float skin = smoothstep(vCut.z, vCut.z + 0.1, tone.r) * smoothstep(vCut.z * 0.26, vCut.z * 0.42, tone.r - tone.b) * (1.0 - smoothstep(0.78, 0.84, tone.g / max(tone.r, 0.01)));
    ${CLOTH[atlas]}
    float below = 1.0 - smoothstep(vCut.x - 0.008, vCut.x + 0.008, vWear.y);
    ${pose === 'up' ? `below *= 1.0 - step(${ARM[atlas][0]}, abs(vWear.x)) * step(${ARM[atlas][1]}, vWear.y);` : ''}
    vec4 dye = mix(vTop, vLow, below);
    float light = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    float amount = cloth * (1.0 - skin) * smoothstep(vCut.y, vCut.y + 0.02, vWear.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, dye.rgb * clamp(light * dye.w, 0.3, 1.7), amount);
    diffuseColor.rgb = mix(diffuseColor.rgb, vLow.rgb * clamp(light * 1.5, 0.4, 1.4), scarf);
  }
  ${pose === 'up' ? 'diffuseColor.rgb *= 0.6 + 0.4 * smoothstep(0.0, 0.42, vWear.y);' : ''}`;

// atlas: 'people' | 'scan', pose: 'up' ayakta | 'sit' oturan
export function wearing(material, atlas, pose) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = `attribute vec4 wearTop;\nattribute vec4 wearLow;\nattribute vec4 wearCut;\nvarying vec4 vCut;\nvarying vec3 vWear;\nvarying vec4 vTop;\nvarying vec4 vLow;\n${s.vertexShader}`.replace('#include <begin_vertex>', VERTEX);
    s.fragmentShader = `varying vec4 vCut;\nvarying vec3 vWear;\nvarying vec4 vTop;\nvarying vec4 vLow;\n${s.fragmentShader}`.replace('#include <map_fragment>', fragment(atlas, pose));
  };
  material.customProgramCacheKey = () => `wear-${atlas}-${pose}`;
  return material;
}

const linear = new Map();
const rgb = (hex) => { if (!linear.has(hex)) linear.set(hex, new THREE.Color(hex)); return linear.get(hex); };

// Bir havuzdaki kişilerin giysi renkleri; fabric verilmezse giysi olduğu gibi kalır
export class Wardrobe {
  constructor(geometry, limit, fabric) {
    const add = (name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4).setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a; };
    this.fabric = fabric;
    const { waist, shoes, skin, neck } = fabric ?? { waist: 0, shoes: 0, skin: 0, neck: 0 };
    geometry.setAttribute('wearCut', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: limit }, () => [waist, shoes, skin, neck]).flat()), 4));
    [this.top, this.low] = [add('wearTop'), add('wearLow')];
  }

  dress(i, outfit) {
    if (!this.fabric || !outfit) { this.top.setW(i, 0); return; }
    [[this.top, outfit.top, this.fabric.top], [this.low, outfit.low, this.fabric.low]].forEach(([a, hex, mean]) => { const c = rgb(hex); a.setXYZW(i, c.r, c.g, c.b, 1 / mean); });
  }

  flush() { this.top.needsUpdate = true; this.low.needsUpdate = true; }
}
