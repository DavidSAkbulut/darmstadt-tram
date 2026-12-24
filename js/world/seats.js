import * as THREE from 'three';

// Koltuklar: eski araçlarda mavi-lacivert kumaş ve lacivert kabuk, TINA'da ahşap.
const FABRIC = /* glsl */`
  vec2 q = vec2(vS.x + vS.z, vS.y + vS.z*0.7)*38.0; vec2 cell = floor(q); float pick = fract(sin(dot(cell, vec2(12.99,78.23)))*43758.5);
  float weave = 0.93 + 0.07*sin(q.x*12.0)*sin(q.y*12.0); vec2 f = abs(fract(q)-0.5);
  tone = mix(vec3(1.0), vec3(0.26,0.3,0.42), step(0.55,pick)*step(max(f.x,f.y),0.36)); tone = mix(tone, vec3(1.7,1.75,1.5), step(0.93,pick)*step(max(f.x,f.y),0.2)); tone *= weave;`;
const WOOD = /* glsl */`
  float across = vS.x*(1.0-abs(vN.x)) + vS.z*abs(vN.x), along = vS.y + vS.z*0.6; float seat = floor(vS.z*1.2)*1.7;
  float wave = across*42.0 + 1.6*sin(along*5.0+seat) + 0.7*sin(along*13.0+across*20.0); float ring = 0.5+0.5*sin(wave*2.4); float fine = 0.5+0.5*sin(across*520.0+3.0*sin(along*7.0));
  tone = mix(vec3(0.66,0.56,0.46), vec3(1.12,1.1,1.05), ring*0.75+fine*0.25);`;

export function upholstery(source, isWood) {
  const m = new THREE.MeshPhysicalMaterial({ name: source.name, color: source.color, roughness: isWood ? 0.42 : 0.92, metalness: 0, clearcoat: isWood ? 0.35 : 0, clearcoatRoughness: 0.35 });
  if (!isWood && source.name !== 'seat') return m;
  m.customProgramCacheKey = () => `seat-${isWood}`;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vS, vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = position; vN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vS, vN;')
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 tone; {${isWood ? WOOD : FABRIC}} diffuseColor.rgb *= tone;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= tone;');
  };
  return m;
}
