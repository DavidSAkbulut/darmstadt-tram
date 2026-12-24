import * as THREE from 'three';

// Kabindeki boyalı parçalar: kenarlarda dökülmüş boya, birkaç küçük pas lekesi, el değen yerlerde kararma.
// uv1 = yüz içindeki yer, uv2 = yüzün ölçüsü (metre); tools/blender/build_trams.py yazar.
export function worn(source, uniforms) {
  const m = new THREE.MeshStandardMaterial({ name: source.name, color: source.color, roughness: source.roughness, metalness: 0, side: THREE.DoubleSide });
  const isFloor = source.name === 'cab_floor';
  m.customProgramCacheKey = () => `worn-${isFloor}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGrime: uniforms.uGrime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1; attribute vec2 uv2; varying vec3 vL; varying vec2 vAt, vSize;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vAt = uv1; vSize = uv2;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec2 vAt, vSize; uniform sampler2D uGrime; float gBare = 0.0, gRust = 0.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = vL.xy*0.9 + vL.zy*vec2(1.0,0.35) + vL.zx*0.45;
        vec3 fine = texture2D(uGrime, p*1.7).rgb; vec3 wide = texture2D(uGrime, p*0.33+0.21).rgb;
        vec2 toEdge = min(vAt, vSize-vAt); float edge = vSize.x < 0.03 || vSize.y < 0.03 ? 1.0 : min(toEdge.x, toEdge.y);
        float ragged = fine.g*0.6 + fine.r*0.5;
        float chip = smoothstep(0.0, 0.004, 0.012*smoothstep(0.5,0.9,ragged) - edge);
        chip = max(chip, smoothstep(0.93,0.96, fine.g*0.7+wide.g*0.45)*${isFloor ? '0.0' : '0.75'});
        gRust = smoothstep(0.68,0.86, wide.r*0.75+fine.b*0.45)*smoothstep(0.045,0.0,edge)*0.8; gBare = chip;
        diffuseColor.rgb *= 0.80 + fine.g*0.28;
        diffuseColor.rgb = mix(diffuseColor.rgb, ${isFloor ? 'vec3(0.16,0.155,0.145)' : 'vec3(0.33,0.31,0.27)'}, gBare*0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20,0.075,0.022)*(0.7+fine.r*0.6), gRust);
        diffuseColor.rgb *= 1.0 - 0.28*smoothstep(0.5,0.9,wide.g*0.6+fine.r*0.35) - 0.3*smoothstep(0.06,0.0,edge);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.42, gBare), 0.95, gRust);');
  };
  return m;
}
