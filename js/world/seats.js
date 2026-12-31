import * as THREE from 'three';

// Koltuklar: eski HEAG araçlarında lacivert "Verkehrsmoquette" (zemin lacivert, üstünde sık
// beyaz/pembe/turkuaz çizgili desen), TINA'da ahşap. Zemin beyaz kabul edilir; renk tamamen tone'dan gelir.
const FABRIC = /* glsl */`
  vec2 q = vec2(vS.x + vS.z, vS.y + vS.z*0.7)*40.0;
  vec3 navy = vec3(0.07, 0.08, 0.26);
  float a = sin(q.x*2.7 + 1.9*sin(q.y*1.3));
  float b = sin(q.y*2.3 + 1.9*sin(q.x*1.1) + 2.1);
  float c = sin((q.x*0.8 + q.y*0.9)*2.0 + 4.2);
  vec2 cell = floor(q*0.35); float pick = fract(sin(dot(cell, vec2(12.99,78.23)))*43758.5);
  vec3 fleck = pick < 0.38 ? vec3(0.82,0.86,0.95) : pick < 0.68 ? vec3(0.86,0.38,0.58) : vec3(0.20,0.66,0.70);
  float streak = smoothstep(0.55, 0.95, max(max(abs(a),abs(b)),abs(c)));
  tone = mix(navy, fleck, streak);
  float weave = 0.93 + 0.07*sin(q.x*15.0)*sin(q.y*15.0); tone *= weave;`;
const WOOD = /* glsl */`
  float across = vS.x*(1.0-abs(vN.x)) + vS.z*abs(vN.x), along = vS.y + vS.z*0.6; float seat = floor(vS.z*1.2)*1.7;
  float wave = across*42.0 + 1.6*sin(along*5.0+seat) + 0.7*sin(along*13.0+across*20.0); float ring = 0.5+0.5*sin(wave*2.4); float fine = 0.5+0.5*sin(across*520.0+3.0*sin(along*7.0));
  tone = mix(vec3(0.66,0.56,0.46), vec3(1.12,1.1,1.05), ring*0.75+fine*0.25);`;

export function upholstery(source, isWood) {
  const isSeat = !isWood && source.name === 'seat';
  const m = new THREE.MeshPhysicalMaterial({ name: source.name, color: isSeat ? 0xffffff : source.color, roughness: isWood ? 0.42 : 0.92, metalness: 0, clearcoat: isWood ? 0.35 : 0, clearcoatRoughness: 0.35 });
  if (!isWood && !isSeat) return m;
  m.customProgramCacheKey = () => `seat-${isWood}`;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vS, vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = position; vN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vS, vN;')
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 tone; {${isWood ? WOOD : FABRIC}} diffuseColor.rgb *= tone;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= tone;');
  };
  return m;
}
