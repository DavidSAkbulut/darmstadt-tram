import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FONT, textTexture } from './world/text.js';
import { worn } from './world/worn.js';
import { upholstery } from './world/seats.js';
import { Windscreen } from './world/windscreen.js';
import { asset } from './assets.js';
import { VEHICLES } from './sim/vehicles.js';

const loader = new GLTFLoader();
const cache = new Map();
let layouts = null;

export async function loadTram(id) {
  layouts ??= await fetch(asset('models/trams.json')).then((r) => { if (!r.ok) throw new Error('models/trams.json yüklenemedi'); return r.json(); });
  if (!cache.has(id)) cache.set(id, loader.loadAsync(asset(`models/${id}.glb`)).catch((error) => { cache.delete(id); throw error; }));
  return { scene: (await cache.get(id)).scene, layout: layouts[id] };
}

const ROAD_LIGHT = Object.freeze({ cab: 480, outside: 90, snowDim: 0.88 });
const PAINT = new Set(['white', 'orange', 'blue', 'yellow', 'black', 'cream', 'red_line', 'green_grey', 'roof_grey']);
const WOODEN = new Set(['seat', 'seat_shell', 'wood']);
const FRONT_GLASS = ['glass_front', 'glass_wing']; // ön cam ve kabinin yan camları
const GLOW = { wood: 0.3, inner: 0.42, floor: 0.12, seat: 0.3, seat_shell: 0.3, pole: 0.35 };
const DOUBLE = new Set(['inner', 'bellow_in', 'rubber']);

// Adım 2-4: düz renk + kir dokusu + ıslaklığa göre parlaklık
function paint(source, uniforms) {
  const m = new THREE.MeshPhysicalMaterial({ name: source.name, color: source.color, roughness: source.roughness, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vG = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec2 vG; uniform sampler2D uGrime; uniform float uWet, uSnow; float gDirt = 0.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gr = texture2D(uGrime, vG*vec2(1.0,0.8)).rgb; vec3 g2 = texture2D(uGrime, vG*0.23+0.37).rgb;
        vec3 streak = texture2D(uGrime,vec2((vL.x+vL.z)*0.85,vL.y*0.092)).rgb;
        float skirt = 1.0-smoothstep(0.18,1.14,vL.y);
        float run = smoothstep(0.54,0.78,streak.g)*smoothstep(0.35,0.93,gr.r);
        gDirt = skirt*(0.15+gr.g*0.48) + run*0.22 + (1.0-g2.g)*0.07 + smoothstep(3.0,3.35,vL.y)*0.3*gr.g;
        diffuseColor.rgb *= 0.62+0.38*smoothstep(0.13,0.52,vL.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085,0.075,0.062), clamp(gDirt,0.0,0.72)*(1.0-uWet*0.35));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8,0.84,0.9), uSnow*smoothstep(3.15,3.4,vL.y)*0.9);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor,0.85,clamp(gDirt,0.0,1.0)), 0.16, uWet*0.7);');
  };
  m.defines = { ...m.defines, USE_UV: '' };
  return m;
}

function glazing(name, uniforms) {
  const m = new THREE.MeshPhysicalMaterial({
    name, color: 0x11232a, roughness: 0.065, transparent: true,
    opacity: name === 'glass' ? 0.48 : 0.36, clearcoat: 0.65,
    side: THREE.DoubleSide, depthWrite: false,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGrime = uniforms.uGrime;
    s.uniforms.uWet = uniforms.uWet;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPane;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane=vec2(position.x+position.z,position.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPane; uniform sampler2D uGrime; uniform float uWet;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float trail = smoothstep(0.53,0.78,texture2D(uGrime,vPane*vec2(1.5,0.135)).g);
        roughnessFactor += trail*(0.045+0.21*uWet);`)
      .replace('#include <opaque_fragment>', `
        float edge = pow(1.0-clamp(abs(dot(normal,normalize(vViewPosition))),0.0,1.0),3.0);
        diffuseColor.a = mix(diffuseColor.a,0.88,step(0.1,opacity)*(edge+0.08*trail*uWet));
        #include <opaque_fragment>`);
  };
  return m;
}

function convert(source, uniforms, textures, id) {
  const { name } = source;
  if (WOODEN.has(name)) return upholstery(source, id === 'ST15' || id === 'W57');
  if (PAINT.has(name)) return paint(source, uniforms);
  if (name === 'glass' || FRONT_GLASS.includes(name)) return glazing(name, uniforms);
  if (name.startsWith('cab_') && name !== 'cab_blind') return worn(source, uniforms);
  const m = source.clone();
  m.side = DOUBLE.has(name) ? THREE.DoubleSide : m.side;
  if (name === 'metal') { m.roughnessMap = textures.grime; m.roughness = 0.82; m.metalness = 0.78; }
  return m;
}

export class TramView {
  constructor({ scene, layout }, id, textures, destination) {
    this.layout = layout;
    this.id = id;
    this.uniforms = { uGrime: { value: textures.grime }, uWet: { value: 0 }, uSnow: { value: 0 } };
    this.group = scene.clone(true);
    this.materials = {};
    this.isSeen = true;
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      const { name } = o.material;
      this.materials[name] ??= convert(o.material, this.uniforms, textures, id);
      o.material = this.materials[name];
      const see = name.startsWith('glass');
      o.castShadow = !see; o.receiveShadow = !see;
      if (see) o.renderOrder = 3;
    });
    const find = (n) => this.group.getObjectByName(n);
    this.modules = layout.modules.map((m, i) => ({ ...m, mid: (m.front + m.rear) / 2, node: find(`mod${i}`) }));
    // Mafsallarda gölge de araçla birlikte dönsün.
    this.shade = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `varying vec2 vAt;
        void main(){ vAt=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vAt;
        void main(){
          float falloff = (1.0-smoothstep(0.5,1.0,abs(vAt.x)))*(1.0-smoothstep(0.78,1.0,abs(vAt.y)));
          gl_FragColor=vec4(0.0,0.0,0.0,falloff*0.66);
        }`,
    });
    this.shadePlane = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
    this.modules.forEach(({ node, front, rear }) => {
      const shade = new THREE.Mesh(this.shadePlane, this.shade);
      shade.position.y = 0.024;
      shade.scale.set(3.2,1,rear-front+0.65);
      node.add(shade);
    });
    this.bellows = layout.modules.slice(1).map((m, i) => ({ node: find(`bellow${i}`), at: (layout.modules[i].rear + m.front) / 2 }));
    this.bogies = layout.bogies.map((at, i) => ({ at, node: find(`bogie${i}`) }));
    this.doors = layout.doors.flatMap((d, i) => ['f', 'r'].map((k) => ({ node: find(`door${i}_${k}`), k, d, mid: this.modules[d.module].mid })).filter((x) => x.node)).map((x) => this.hinge(x));
    this.lever = find('lever');
    this.eye = new THREE.Object3D();
    this.eye.position.set(layout.eye[0], layout.eye[1], layout.eye[2] - this.modules[0].mid);
    this.modules[0].node.add(this.eye);
    this.seat = new THREE.Object3D();
    const cabin = this.modules[Math.min(2, this.modules.length - 1)];
    const sitAt = cabin.front + (layout.sit ?? 2.6);
    const sitFloor = layout.floorZones?.find(([a, b]) => sitAt >= a && sitAt <= b)?.[2] ?? layout.floor;
    this.seat.position.set(layout.sitX ?? 0.5, sitFloor + 1.3, -(cabin.rear - cabin.front) / 2 + (layout.sit ?? 2.6));
    cabin.node.add(this.seat);
    this.beam = this.makeBeam();
    this.windscreen = new Windscreen(this.group, this.modules[0].node);
    this.setDestination(destination);
    this.screens = [0, 1, 2].map((i) => this.makeScreen(`screen${i}`));
    this.lamps = 0;
    this.inCab = false;
    this.headOn = false;
  }

  // Gerçek ışıkları yalnız oyuncunun tramvayı taşır (js/world/tramlights.js)
  carry(lights) {
    const [front, eye] = [-this.modules[0].mid, this.eye.position];
    this.lights = lights;
    lights.attach(this, this.modules[0].node, [0, 1.3, front - 0.4], [0, 0.1, front - 20], [0.35, eye.y + 0.32, eye.z + 0.15]);
  }

  // Yansımada ön gövde gizlenir; ışıklar açık kalır ki ışık sayısı kare içinde değişmesin
  get frontMeshes() {
    if (!this.front) { this.front = []; this.modules[0].node.traverse((o) => { if (o.isMesh) this.front.push(o); }); }
    return this.front;
  }

  hinge(x) {
    const fold = this.group.getObjectByName(`${x.node.name}b`);
    if (fold) return { ...x, fold };
    if (this.id !== 'ST12') return { ...x, base: x.node.position.clone() };
    const pivot = new THREE.Group();
    const edge = x.d.y + (x.k === 'f' ? -1 : 1) * (x.d.w / 2) - x.mid;
    pivot.position.set(1.2, 0, edge);
    x.node.parent.add(pivot);
    pivot.add(x.node);
    x.node.position.sub(pivot.position);
    return { ...x, pivot };
  }

  makeBeam() {
    // Adım 6: farın siste görünen hüzmesi
    const m = new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying float vZ; varying vec3 vN, vV; void main(){ vZ=-position.z; vec4 p=modelViewMatrix*vec4(position,1.0); vN=normalMatrix*normal; vV=-p.xyz; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'varying float vZ; varying vec3 vN, vV; uniform float uPower; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),2.0); gl_FragColor=vec4(vec3(1.0,0.93,0.8)*e*pow(1.0-vZ/22.0,2.0)*uPower*smoothstep(3.0,20.0,length(vV)),1.0); }',
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 0.5, 22, 28, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -11), m);
    beam.position.set(0, 1.1, -this.modules[0].mid);
    beam.rotation.x = -0.05;
    this.modules[0].node.add(beam);
    return beam;
  }

  setDestination(sign) { if (VEHICLES[this.id].isHistoric) this.paintSign(sign.name); else this.lightSign(sign); }

  // Tarihi araçta tabela: açık gri levhaya siyah yazı
  paintSign(name) {
    if (!this.materials.dest) return;
    const map = textTexture(512, 100, (c) => {
      c.fillStyle = '#c9c8bf'; c.fillRect(0, 0, 512, 100); c.strokeStyle = '#3a3a38'; c.lineWidth = 6; c.strokeRect(3, 3, 506, 94);
      c.fillStyle = '#15161a'; c.font = `600 64px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, 256, 54);
    });
    map.flipY = false;
    Object.assign(this.materials.dest, { map, emissiveMap: map, emissiveIntensity: 0.35, needsUpdate: true });
    this.materials.dest.color.set(0xffffff);
    this.materials.dest.emissive.set(0xffffff);
  }

  lightSign({ line, name: end }) {
    const text = end.toLocaleUpperCase('de');
    const led = this.id === 'ST15' ? '#fff4dc' : '#ffa62b';
    const draw = (w, h) => textTexture(w, h, (c) => {
      c.fillStyle = '#060606'; c.fillRect(0, 0, w, h); c.fillStyle = led; c.font = `600 ${h * 0.68}px ${FONT}`; c.textBaseline = 'middle';
      c.fillText(String(line), h * 0.3, h * 0.54); c.fillText(text, h * 1.15, h * 0.54, w - h * 1.4);
      c.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < w; i += 4) c.fillRect(i, 0, 1, h); for (let i = 0; i < h; i += 4) c.fillRect(0, i, w, 1);
    });
    for (const [name, w, h] of [['dest', 640, 124], ['dest_side', 512, 104]]) {
      if (!this.materials[name]) continue;
      const map = draw(w, h);
      if (this.materials[name].emissiveMap) this.materials[name].map?.dispose();
      map.flipY = false; // glTF UV'leri üstten başlar
      Object.assign(this.materials[name], { map, emissiveMap: map, emissiveIntensity: 1.5 });
      this.materials[name].emissive.set(0xffffff);
      this.materials[name].side = THREE.FrontSide;
      this.materials[name].needsUpdate = true;
    }
  }

  makeScreen(name) {
    if (!this.materials[name]) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 288;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    Object.assign(this.materials[name], { map: texture, emissiveMap: texture, emissiveIntensity: 0.7, roughness: 0.3 });
    this.materials[name].color.set(0x333333);
    this.materials[name].emissive.set(0xffffff);
    return { ctx: canvas.getContext('2d'), texture };
  }

  setConditions({ lamps, weather, fogDensity, fog }) {
    this.windscreen.setConditions({ weather, fog, lamps });
    this.lamps = lamps;
    this.uniforms.uWet.value = weather.wet;
    this.uniforms.uSnow.value = weather.snow;
    for (const [name, k] of Object.entries(GLOW)) if (this.materials[name]) { this.materials[name].emissive.copy(this.materials[name].color); this.materials[name].emissiveIntensity = lamps * k; }
    const light = (name, color, power) => { if (this.materials[name]) { this.materials[name].emissive.set(color); this.materials[name].emissiveIntensity = power; } };
    light('ceiling_light', 0xfff1d8, 0.5 + lamps * 2.6);
    light('lamp_tail', 0xff1208, 0.6 + lamps * 3);
    light('lamp_head', 0xfff0d2, 1.5 + lamps * 5);
    this.fogDensity = fogDensity;
    this.setHeadlights(true);
  }

  setHeadlights(on) {
    this.headOn = on;
    this.materials.lamp_head.emissiveIntensity = on ? 1.5 + this.lamps * 5 : 0;
    this.aimLight();
    this.beam.material.uniforms.uPower.value = on ? this.lamps * Math.min(0.05, this.fogDensity * 4) : 0;
    this.beam.visible = this.beam.material.uniforms.uPower.value > 0.01;
  }

  setBraking(on) { this.materials.lamp_tail.emissiveIntensity = (on ? 3.5 : 0.6) + this.lamps * 3; }

  pose(path, s) {
    const joint = (d) => path.at(s - d);
    const heading = (a, b) => Math.atan2(-(a.x - b.x), -(a.z - b.z));
    this.modules.forEach((m) => {
      const [a, b] = [joint(m.front), joint(m.rear)];
      m.node.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
      m.node.rotation.y = heading(a, b);
    });
    this.bellows.forEach((b, i) => {
      const c = joint(b.at);
      const [r0, r1] = [this.modules[i].node.rotation.y, this.modules[i + 1].node.rotation.y];
      b.node.position.set(c.x, 0, c.z);
      b.node.rotation.y = r0 + Math.atan2(Math.sin(r1 - r0), Math.cos(r1 - r0)) / 2;
    });
    this.bogies.forEach(({ node, at }) => {
      if (!node) return;
      const c = path.at(s - at);
      node.rotation.y = Math.atan2(-c.dx, -c.dz) - node.parent.rotation.y;
    });
  }

  setDoors(t) {
    const e = t * t * (3 - 2 * t);
    this.doors.forEach((x) => {
      if (x.d.driver) return; // sürücü kapısı durakta açılmaz
      const dir = x.k === 'f' ? -1 : 1;
      if (x.fold) { x.node.rotation.y = dir * e * 1.45; x.fold.rotation.y = -dir * e * 2.9; return; }
      if (x.pivot) { x.pivot.rotation.y = dir * e * 1.5; return; }
      const width = x.d.w > 1 ? x.d.w / 2 : x.d.w;
      x.node.position.set(x.base.x + Math.min(1, e * 4) * 0.075, x.base.y, x.base.z + dir * width * 0.97 * Math.max(0, e * 1.2 - 0.2));
    });
  }

  // Eski araçta kumanda kolu bir çark gibi döner
  setLever(value) {
    if (!this.lever) return;
    const isCranked = Boolean(VEHICLES[this.id].isCranked);
    this.lever.rotation[isCranked ? 'y' : 'x'] = -value * (isCranked ? 1.7 : 0.5);
  }

  get isLit() { return this.lights?.owner === this; }

  // Dışarıdan bakınca yola vuran ışık kameraya yansıyıp patlar; bu yüzden orada kısılır. Beyaz kar da ışığı geri verir.
  aimLight() { if (this.isLit) this.lights.spot.intensity = this.headOn ? this.lamps * (this.inCab ? ROAD_LIGHT.cab : ROAD_LIGHT.outside) * (1 - this.uniforms.uSnow.value * ROAD_LIGHT.snowDim) : 0; }

  setCabView(on) {
    this.inCab = on;
    this.aimLight();
    FRONT_GLASS.forEach((n) => { if (this.materials[n]) this.materials[n].opacity = on ? 0.05 : 0.36; });
    this.beam.scale.setScalar(on ? 0.001 : 1);
    if (this.isLit) this.lights.cab.intensity = on ? 0.5 + this.lamps * 0.35 : 0;
  }

  dispose() {
    this.lights?.release(this);
    this.group.removeFromParent();
    this.windscreen.dispose();
    this.shade.dispose();
    this.shadePlane.dispose();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    Object.values(this.materials).forEach((m) => { if (['dest', 'dest_side', 'screen0', 'screen1', 'screen2'].includes(m.name)) m.map?.dispose(); m.dispose(); });
  }
}
