import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Adım 8: ışıma, kontrast, film greni
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.045 }, uContrast: { value: 1.08 }, uCool: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uGrain, uContrast, uCool;
    float r(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(0.2126,0.7152,0.0722));
      c=mix(c,c*vec3(0.9,0.99,1.13),uCool*(1.0-smoothstep(0.1,0.7,l))); c=(c-0.22)*uContrast+0.22; c=mix(vec3(l),c,1.06);
      vec2 d=vUv-0.5; c*=1.0-dot(d,d)*0.42; float g=r(gl_FragCoord.xy+fract(uTime)*917.0)+r(gl_FragCoord.yx+fract(uTime*1.7)*613.0)-1.0;
      c+=g*uGrain*(1.0-l*0.6); gl_FragColor=vec4(c,1.0); }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.enabled = true;
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 1.0);
    this.grade = new ShaderPass(GRADE);
    [new RenderPass(scene, camera), this.bloom, new OutputPass(), this.grade].forEach((p) => this.composer.addPass(p));
  }

  apply(time) {
    this.bloom.strength = time.bloom * 0.68;
    this.bloom.radius = 0.36;
    this.grade.uniforms.uCool.value = time.lamps > 0 ? 0.58 : 0;
    this.grade.uniforms.uGrain.value = 0.009 + time.lamps * 0.008;
    this.grade.uniforms.uContrast.value = 1.045;
    this.renderer.toneMappingExposure = time.exposure;
  }

  resize(w, h, ratio) { this.composer.setPixelRatio(ratio); this.composer.setSize(w, h); }

  render(time) {
    if (!this.enabled) { this.renderer.render(this.scene, this.camera); return; }
    this.grade.uniforms.uTime.value = time;
    this.composer.render();
  }
}
