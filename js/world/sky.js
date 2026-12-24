import * as THREE from 'three';
import { TIMES, WEATHERS } from './presets.js';

const FRAG = /* glsl */`
varying vec3 vD; uniform vec3 uTop, uHor, uGnd, uSun, uSunDir; uniform float uCloud, uStars, uSunI;
float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=0.5; } return s; }
void main(){ vec3 d=normalize(vD); float y=max(d.y,0.0);
  vec3 c=mix(uHor,uTop,pow(smoothstep(0.0,0.75,y),0.6)); if(d.y<0.0) c=mix(uHor,uGnd,smoothstep(0.0,-0.12,d.y));
  float s=max(dot(d,normalize(uSunDir)),0.0); c+=uSun*uSunI*(pow(s,900.0)*4.0+pow(s,14.0)*0.07);
  vec2 q=d.xz/(d.y+0.22)*1.5; float cl=smoothstep(0.72-uCloud*0.42,1.0-uCloud*0.25,fbm(q)+fbm(q*2.7)*0.25)*smoothstep(0.0,0.16,d.y);
  vec3 cc=mix(uHor,uTop,0.35)*1.12+uSun*uSunI*0.05; c=mix(c,cc*(0.72+0.45*fbm(q*1.7+3.0)),cl*0.85);
  vec2 g=floor(d.xz/(d.y+0.3)*260.0); c+=vec3(0.8,0.88,1.0)*step(0.9982,h(g))*uStars*(1.0-cl)*smoothstep(0.08,0.4,d.y)*h(g+3.0);
  gl_FragColor=vec4(c,1.0); }`;

export class Atmosphere {
  constructor(scene, renderer) {
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.uniforms = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uCloud: { value: 0 }, uStars: { value: 0 }, uSunI: { value: 1 } };
    const material = new THREE.ShaderMaterial({ uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: FRAG });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 320 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.dome, this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.FogExp2(0xffffff, 0.001);
  }

  apply(timeId, weatherId) {
    const t = TIMES[timeId];
    const w = WEATHERS[weatherId];
    const u = this.uniforms;
    const grey = new THREE.Color(t.fog);
    const dull = w.cloud * 0.55;
    u.uTop.value.set(t.top).lerp(grey, dull);
    u.uHor.value.set(t.horizon).lerp(grey, dull);
    u.uGnd.value.set(t.ground);
    u.uSun.value.set(t.sun);
    u.uSunDir.value.set(...t.sunDir);
    u.uCloud.value = w.cloud;
    u.uStars.value = t.stars * (1 - w.cloud);
    u.uSunI.value = t.sunI * w.sun;
    this.sun.color.set(t.sun);
    this.sun.intensity = t.sunI * w.sun;
    this.hemi.color.set(t.horizon);
    this.hemi.groundColor.set(t.ground);
    this.hemi.intensity = t.hemi * (0.75 + 0.25 * w.sun);
    this.dir = new THREE.Vector3(...t.sunDir).normalize();
    this.scene.fog.color.copy(u.uHor.value).lerp(grey, 0.4);
    this.scene.fog.density = Math.min(0.0135, t.fogD * w.fog);
    const envScene = new THREE.Scene();
    const probe = new THREE.Mesh(this.dome.geometry, this.dome.material);
    envScene.add(probe);
    this.env?.dispose();
    this.env = this.pmrem.fromScene(envScene, 0, 1, 2000);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = t.env;
    return { time: t, weather: w };
  }

  follow(target, camera) {
    this.dome.position.copy(camera);
    // Gölge haritasını metreye oturt, yoksa araç ilerlerken gölge kenarı titrer.
    const snapped = new THREE.Vector3(Math.round(target.x / 2) * 2, 0, Math.round(target.z / 2) * 2);
    this.sun.target.position.copy(snapped);
    this.sun.position.copy(snapped).addScaledVector(this.dir, 160);
  }
}
