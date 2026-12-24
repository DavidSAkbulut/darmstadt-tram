import * as THREE from 'three';
import { RHYTHM, initialWiper, stepWiper, sweepAt } from '../wiper.js';

// Ön cam: su damlaları, süzülen izler, kar taneleri ve camın eğrisine oturan silecek.
const GRID = [28, 22];
const SEGMENTS = 14;
const MARGIN = 0.05;
const STEEPEST = THREE.MathUtils.degToRad(26);
const CORNERS = [[-1, 0], [1, 0], [1, 1], [-1, 1]]; // kol kesiti: yana, dışa

const VERT = 'varying vec2 vP; uniform mat4 uToModule; void main(){ vP=(uToModule*vec4(position,1.0)).xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const FRAG = /* glsl */`
varying vec2 vP; uniform vec2 uPivot, uReach, uAngle, uSpan; uniform float uTime, uClock, uBefore, uSweep, uRain, uSnow; uniform vec3 uSky, uGround;
vec3 hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
// Silecek bu noktadan geçeli kaç saniye oldu
float sinceWipe(vec2 p){ vec2 d=p-uPivot; float r=length(d), q=(atan(d.y,d.x)-uAngle.x)/(uAngle.y-uAngle.x);
  if(r<uReach.x||r>uReach.y||q<0.0||q>1.0) return 60.0;
  float t1=uSweep*acos(clamp(1.0-2.0*q,-1.0,1.0))/3.14159265, t2=2.0*uSweep-t1;
  return uClock>=t2 ? uClock-t2 : uClock>=t1 ? uClock-t1 : uClock+uBefore-t2; }
// xy: damla içindeki yer (-1..1), z: örtme
vec3 drops(vec2 p, float cell, float size, float since, float fill, float amount, float seed, float soft){
  // Her katman kendi açısıyla döner, sütunlar kayar: ızgara göze çarpmaz
  float turn=0.5+seed; mat2 R=mat2(cos(turn),sin(turn),-sin(turn),cos(turn)); p=R*p; p.y+=cell*7.0*hash(vec2(floor(p.x/cell),seed)).y;
  vec2 id=floor(p/cell); vec3 h=hash(id+seed); float k=uTime/(8.0+h.z*13.0)+h.x; vec3 g=hash(id+seed+floor(k)*7.3);
  if(g.y>amount) return vec3(0.0);
  vec2 d=((fract(p/cell)-0.5-(g.xz-0.5)*0.3)*cell)*R; float a=atan(d.y,d.x);
  float r=0.0001+size*(0.4+0.6*h.y)*min(1.0,fract(k)*14.0)*(1.0+0.13*sin(a*3.0+g.z*6.3)+0.07*sin(a*5.0+h.y*6.3)); float need=g.z*fill;
  float l=length(d*vec2(1.0,0.86)); return vec3(d/max(r,0.0005),(1.0-smoothstep(r*soft,r,l))*smoothstep(need,need+0.12,since)); }
vec3 trickle(vec2 p, float since){ float w=0.085, id=floor(p.x/w), H=uSpan.y-uSpan.x+0.5; vec3 h=hash(vec2(id,3.7));
  float run=uTime*(0.05+h.y*0.09)/H+h.x; vec3 g=hash(vec2(id,floor(run)+9.1)); float y=uSpan.y+0.1-fract(run)*H;
  float x=(id+0.25+g.x*0.5)*w+0.006*sin(p.y*23.0+g.y*6.3)+0.003*sin(p.y*61.0); vec2 d=p-vec2(x,y); float head=1.0-smoothstep(0.6,1.0,length(d/vec2(0.0055,0.008)));
  float tail=step(0.0,d.y)*(1.0-smoothstep(0.0012,0.0026,abs(d.x)))*(1.0-smoothstep(0.0,0.3,d.y))*0.6;
  return vec3(d/vec2(0.0055,0.008),max(head,tail)*step(g.z,0.65)*smoothstep(0.7,1.1,since)); }
void main(){
  float since=sinceWipe(vP), px=max(fwidth(vP.x),fwidth(vP.y)), near=1.0-smoothstep(0.0018,0.0065,px); vec4 c=vec4(0.0);
  if(uRain>0.0){
    vec3 a=drops(vP,0.038,0.0105,since,11.0,0.62,0.0,0.8), b=drops(vP+0.013,0.017,0.0042,since,8.0,0.6,41.0,0.7), t=trickle(vP,since);
    vec3 s=a.z>0.02?a:t.z>0.02?t:b; float l=min(1.0,length(s.xy)), rim=smoothstep(0.45,1.0,l);
    // Damla görüntüyü ters çevirir: altı gök, üstü yer rengindedir
    vec3 col=mix(uGround,uSky*1.15,smoothstep(-0.55,0.6,-s.y))*(1.0-0.5*rim)+uSky*0.9*(1.0-smoothstep(0.12,0.34,length(s.xy-vec2(-0.32,0.38))));
    c=vec4(col,s.z*(0.42+0.4*rim)); float film=exp(-since*5.0)*0.14; c=mix(vec4(uSky,film),c,step(0.02,s.z));
  }
  if(uSnow>0.0){
    vec3 a=drops(vP,0.034,0.0098,since,11.0,0.85,17.0,0.25), b=drops(vP+0.011,0.016,0.005,since,8.0,0.7,71.0,0.3);
    float edge=min(vP.y-uSpan.x,0.6), bank=step(20.0,since)*(1.0-smoothstep(0.0,0.17,edge+0.05*hash(floor(vP*160.0)).x-0.03*sin(vP.x*9.0)));
    float m=max(max(a.z,b.z*0.8)*0.8,bank*0.85); c=vec4(uSky*1.25+0.04,m);
  }
  c.a*=near; if(c.a<0.004) discard; gl_FragColor=c;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Camın önden derinliği: ışınlarla ızgaraya ölçülür, boş gözler komşudan dolar
function measure(meshes, module) {
  const inverse = module.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  meshes.forEach((m) => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(m.matrixWorld))); });
  const [nx, ny] = GRID;
  const ray = new THREE.Raycaster();
  const direction = new THREE.Vector3(0, 0, 1).transformDirection(module.matrixWorld);
  const x = (i) => box.min.x + ((i + 0.5) / nx) * (box.max.x - box.min.x);
  const y = (j) => box.min.y + ((j + 0.5) / ny) * (box.max.y - box.min.y);
  const cast = (i, j) => {
    ray.set(module.localToWorld(new THREE.Vector3(x(i), y(j), box.min.z - 1)), direction);
    const hit = ray.intersectObjects(meshes, false)[0];
    return hit ? module.worldToLocal(hit.point).z : null;
  };
  let grid = Array.from({ length: ny }, (_, j) => Array.from({ length: nx }, (__, i) => cast(i, j)));
  const middle = grid.map((row, j) => (row[nx >> 1] === null ? null : y(j))).filter((v) => v !== null);
  const half = Math.max(...grid.flatMap((row) => row.map((v, i) => (v === null ? 0 : Math.abs(x(i))))));
  if (!middle.length) throw new Error('Ön cam ölçülemedi');
  for (let k = 0; k < nx && grid.some((row) => row.includes(null)); k++) {
    grid = grid.map((row, j) => row.map((v, i) => v ?? [row[i - 1], row[i + 1], grid[j - 1]?.[i], grid[j + 1]?.[i]].find((q) => q !== null && q !== undefined) ?? null));
  }
  const depth = (px, py) => {
    const u = THREE.MathUtils.clamp(((px - box.min.x) / (box.max.x - box.min.x)) * nx - 0.5, 0, nx - 1.001);
    const v = THREE.MathUtils.clamp(((py - box.min.y) / (box.max.y - box.min.y)) * ny - 0.5, 0, ny - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const mix = THREE.MathUtils.lerp;
    return mix(mix(grid[j][i], grid[j][i + 1], u - i), mix(grid[j + 1][i], grid[j + 1][i + 1], u - i), v - j);
  };
  return { depth, bottom: middle[0], top: middle.at(-1), half, box };
}

// Kolun boyu cama göre seçilir; park açısı bakışı kapatmayacak kadar alçak kalır
function layoutOf({ bottom, top, half }) {
  const widest = half * 0.92;
  const reach = Math.min(top - bottom - MARGIN, widest / Math.cos(STEEPEST));
  const from = Math.max(THREE.MathUtils.degToRad(9), reach > widest ? Math.acos(widest / reach) : 0);
  return { pivot: [0, bottom - 0.01], inner: reach * 0.24, outer: reach, from, to: Math.PI - from };
}

const strip = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEGMENTS + 1) * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const index = [];
  for (let i = 0; i < SEGMENTS; i++) for (let k = 0; k < 4; k++) { const [a, b] = [i * 4 + k, i * 4 + ((k + 1) % 4)]; index.push(a, b, a + 4, b, b + 4, a + 4); }
  g.setIndex(index);
  return g;
};

export class Windscreen {
  constructor(group, module) {
    group.updateMatrixWorld(true);
    const panes = [];
    group.traverse((o) => { if (o.isMesh && o.material.name === 'glass_front') panes.push(o); });
    this.shape = measure(panes, module);
    this.layout = layoutOf(this.shape);
    this.rhythm = RHYTHM.dry;
    this.state = initialWiper();
    this.time = 0;
    const { pivot, inner, outer, from, to } = this.layout;
    const inverse = module.matrixWorld.clone().invert();
    this.uniforms = {
      uTime: { value: 0 }, uClock: { value: 60 }, uBefore: { value: 60 }, uSweep: { value: 1 }, uRain: { value: 0 }, uSnow: { value: 0 }, uPivot: { value: new THREE.Vector2(...pivot) }, uReach: { value: new THREE.Vector2(inner, outer) },
      uAngle: { value: new THREE.Vector2(from, to) }, uSpan: { value: new THREE.Vector2(this.shape.bottom, this.shape.top) }, uSky: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
    };
    this.materials = [];
    this.water = panes.map((pane) => {
      const material = new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, uToModule: { value: inverse.clone().multiply(pane.matrixWorld) } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(pane.geometry, material);
      mesh.renderOrder = 4; mesh.visible = false;
      this.materials.push(material);
      pane.add(mesh);
      return mesh;
    });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.55, flatShading: true, side: THREE.DoubleSide });
    this.materials.push(rubber);
    this.arms = [[0, outer * 0.62, 0.011, 0.02, 0.034], [inner, outer, 0.008, 0.004, 0.022]].map(([r0, r1, width, near, far]) => {
      const mesh = new THREE.Mesh(strip(), rubber);
      mesh.frustumCulled = false; mesh.castShadow = false;
      module.add(mesh);
      return { mesh, r0, r1, width, near, far };
    });
    this.place();
  }

  get isOn() { return this.state.isOn; }

  toggle() {
    // Kapanan silecek turunu bitirip park eder
    this.state = this.isOn ? { ...this.state, isOn: false } : { ...this.state, isOn: true, ...(this.sweeping ? {} : { clock: 0, before: this.state.clock }) };
  }

  get sweeping() { return this.state.clock < 2 * this.rhythm.sweep; }

  setConditions({ weather, fog, lamps }) {
    const { rain, snow } = weather;
    this.rhythm = rain ? RHYTHM.rain : snow ? RHYTHM.snow : RHYTHM.dry;
    this.state = initialWiper(rain + snow > 0);
    this.uniforms.uSweep.value = this.rhythm.sweep;
    this.uniforms.uRain.value = rain;
    this.uniforms.uSnow.value = snow;
    this.uniforms.uSky.value.copy(fog).multiplyScalar(1 + lamps * 0.5);
    this.uniforms.uGround.value.copy(fog).multiplyScalar(0.12);
    this.water.forEach((w) => { w.visible = rain + snow > 0; });
    this.place();
  }

  update(dt, isSeen = true) {
    const moved = this.sweeping;
    this.time += dt;
    this.state = stepWiper(this.state, this.rhythm, dt);
    if (isSeen && (moved || this.sweeping)) this.place();
    this.uniforms.uTime.value = this.time;
    this.uniforms.uClock.value = this.state.clock;
    this.uniforms.uBefore.value = this.state.before;
  }

  place() {
    const { pivot, from, to } = this.layout;
    const angle = from + (to - from) * sweepAt(this.state, this.rhythm);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    this.arms.forEach(({ mesh, r0, r1, width, near, far }) => {
      const at = mesh.geometry.attributes.position;
      for (let i = 0; i <= SEGMENTS; i++) {
        const r = r0 + ((r1 - r0) * i) / SEGMENTS;
        for (let k = 0; k < 4; k++) {
          const w = CORNERS[k][0] * width;
          const x = pivot[0] + c * r - s * w;
          const y = pivot[1] + s * r + c * w;
          at.setXYZ(i * 4 + k, x, y, this.shape.depth(x, y) - (CORNERS[k][1] ? far : near));
        }
      }
      at.needsUpdate = true;
    });
  }

  dispose() {
    this.arms.forEach(({ mesh }) => mesh.geometry.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
