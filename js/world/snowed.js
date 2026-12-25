// Kar yağınca dokulu yüzeyin yukarı bakan yerleri beyazlar; karanlık yönler kendi renginde kalır.
export function snowed(material, snow, amount = 1) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uSnow = snow; s.uniforms.uSnowAmount = { value: amount };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; uniform float uSnow; uniform float uSnowAmount;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.92), uSnow * uSnowAmount * smoothstep(0.2, 0.75, abs(vUp)));');
  };
  material.customProgramCacheKey = () => 'snowed';
  return material;
}
