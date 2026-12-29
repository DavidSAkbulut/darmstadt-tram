import * as THREE from 'three';

// Adım 7: kameranın çevresindeki kutuda sürekli dönen yağmur çizgileri ya da kar taneleri.
const BOX = 36;
const VERT = /* glsl */`
attribute vec3 aSeed; attribute float aEnd; uniform float uTime, uFall, uLen, uSway; uniform vec3 uCam, uWind; varying float vA;
void main(){ vec3 p = aSeed*${BOX}.0; p.y -= uTime*uFall*(0.85+aSeed.x*0.3); p.xz += uWind.xz*uTime + uSway*vec2(sin(uTime*1.3+aSeed.y*40.0), cos(uTime*1.1+aSeed.z*40.0));
  p = mod(p-uCam, ${BOX}.0)-${BOX / 2}.0; vA = (1.0-smoothstep(6.0,${BOX / 2}.0,length(p)))*smoothstep(0.7,2.2,length(p)); p += uCam;
  p += aEnd*uLen*(0.32+0.62*aSeed.y)*normalize(vec3(uWind.x,-uFall,uWind.z));
  if(uLen>0.0) vA *= 0.4+0.6*aSeed.x;
  vec4 mv = viewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(95.0/-mv.z, 1.0, 9.0)*(0.5+aSeed.z); }`;

export class Precipitation {
  constructor(scene) {
    this.uniforms = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3(1.2, 0, 0.6) }, uFall: { value: 14 }, uLen: { value: 0.42 }, uSway: { value: 0 }, uColor: { value: new THREE.Color() } };
    const make = (count, perItem) => {
      const [seed, end] = [[], []];
      for (let i = 0; i < count; i++) {
        const s = [Math.random(), Math.random(), Math.random()];
        for (let k = 0; k < perItem; k++) { seed.push(...s); end.push(k); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(seed, 3));
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3));
      g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
      return g;
    };
    const material = (fragmentShader) => new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader, transparent: true, depthWrite: false });
    this.rain = new THREE.LineSegments(make(5200, 2), material('varying float vA; uniform vec3 uColor; void main(){ gl_FragColor=vec4(uColor, vA*0.3); }'));
    this.snow = new THREE.Points(make(5200, 1), material('varying float vA; uniform vec3 uColor; void main(){ float d=length(gl_PointCoord-0.5); gl_FragColor=vec4(uColor*1.25, vA*smoothstep(0.5,0.15,d)*0.85); }'));
    [this.rain, this.snow].forEach((o) => { o.frustumCulled = false; o.visible = false; scene.add(o); });
  }

  apply({ rain, snow }, tint) {
    this.rain.visible = rain > 0;
    this.snow.visible = snow > 0;
    this.uniforms.uFall.value = snow ? 1.5 : 14;
    this.uniforms.uLen.value = snow ? 0 : 0.42;
    this.uniforms.uSway.value = snow ? 0.6 : 0;
    this.uniforms.uColor.value.copy(tint).lerp(new THREE.Color(0xffffff), 0.35);
  }

  update(time, camera) { this.uniforms.uTime.value = time; this.uniforms.uCam.value.copy(camera); }
}
