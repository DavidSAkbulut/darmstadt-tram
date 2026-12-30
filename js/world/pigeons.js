import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flockPlan } from '../sim/flocks.js';
import { deckTest } from './deck.js';
import { hash } from './geo.js';
import { PLATFORM_Y } from './track.js';

const COUNT = 5;
const smooth = THREE.MathUtils.smoothstep;

// Renkli parçaları birleştir; sürünün tamamı aynı geometrileri paylaşır.
function oval(color,x,y,z,w,h,d,tilt = 0) {
  const g = new THREE.SphereGeometry(1,10,7).scale(w,h,d).rotateX(tilt).translate(x,y,z);
  const rgb = new THREE.Color(color);
  const colors = new Float32Array(g.attributes.position.count*3);
  for (let i=0; i<colors.length; i+=3) rgb.toArray(colors,i);
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));
  return g;
}

function models(scene) {
  const mat = new THREE.MeshStandardMaterial({vertexColors:true, roughness:0.76});
  const batch = (parts,n=COUNT) => {
    const mesh = new THREE.InstancedMesh(mergeGeometries(parts),mat,n);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const body = batch([
    oval(0x8995a8,0,0,0,0.079,0.086,0.15,-0.23),
    oval(0x424859,0,-0.02,-0.158,0.066,0.016,0.105,0.08),
    oval(0x716985,0,0.035,0.079,0.068,0.079,0.078),
  ]);
  const head = batch([
    oval(0x345f60,0,0.032,0.006,0.052,0.076,0.048,-0.29),
    oval(0x48576a,0,0.098,0.032,0.049,0.051,0.056),
    oval(0xc5b6ae,0,0.088,0.094,0.017,0.014,0.037,0.17),
    ...[-1,1].flatMap(s=>[oval(0xf39432,s*0.045,0.104,0.047,0.007,0.01,0.01),
      oval(0x111217,s*0.05,0.104,0.047,0.004,0.006,0.006)]),
  ]);
  const feet = batch([-1,1].flatMap(s=>[oval(0xb95251,s*0.029,-0.092,0,0.007,0.053,0.007),
    oval(0xc9675a,s*0.029,-0.137,0.016,0.012,0.006,0.033)]));
  const wings = batch([
    oval(0x9ca9bb,0.105,0,0,0.14,0.027,0.091),
    ...[0,1].map(i=>oval(0x343a4b,0.134+i*0.044,0,0,0.014,0.028,0.084-i*0.01)),
    ...Array.from({length:6},(_,i)=>oval(0x465063,0.244-i*0.009,-0.008,0.047-i*0.026,0.127,0.01,0.021)),
  ],COUNT*2);
  const crumbs = batch([oval(0xdfb66f,0,0.006,0,0.012,0.006,0.009)],COUNT*8);
  crumbs.castShadow = false;
  return {body,head,feet,wings,crumbs};
}

export class Pigeons {
  constructor(scene,map) {
    this.meshes = models(scene);
    this.onDeck = deckTest(map.platforms);
    this.root = new THREE.Object3D();
    this.joint = new THREE.Object3D();
    this.root.add(this.joint);
    this.time = 0;
  }

  place(path,stop,s) {
    // İlk durakta sürü peronun ön ucunda, sonraki duraklarda girişte yemlenir.
    const start = stop.a ?? stop.s-28;
    const end = stop.b ?? stop.s;
    this.center = Math.min(end-1.6,Math.max(start+6,s+2));
    this.flight = null;
    this.birds = Array.from({length:COUNT},(_,i)=>{
      const seed = hash(i+stop.s);
      const along = this.center+(i-2)*0.63;
      const at = path.at(along);
      const off = (stop.side==='L' ? -1 : 1)*(1.77+(stop.gap??0)+seed*0.61);
      const x = at.x-at.dz*off, z = at.z+at.dx*off;
      const y = this.onDeck(x,z) ? PLATFORM_Y : 0;
      const yaw = Math.atan2(at.dx,at.dz);
      return {x,y,z,seed,yaw,delay:i*0.064,heading:yaw+(seed-0.5)*5,rate:5.4+seed*1.1};
    });
  }

  update(dt,runner,live) {
    const {s,v} = runner.trip.motion;
    this.takeoff = null;
    if (runner!==this.runner || s<this.lastS-10) {
      this.runner = runner;
      this.departed = new Set();
      this.hasFlock = flockPlan();
      this.stop = null;
    }
    this.lastS = s;
    this.time += dt;
    for (const mesh of Object.values(this.meshes)) mesh.count = 0;
    if (!this.stop) {
      const next = runner.route.stops.find(p=>!this.departed.has(p) && this.hasFlock(p.name) && (p.b??p.s)>=s-2 && (p.a??p.s-28)<s+85);
      if (!next) return;
      this.stop = next;
      this.place(runner.path,next,s);
    }
    const distance = this.center-s;
    if (live && this.flight===null && v>0.35 && distance<Math.min(18,8+v*0.65)) {
      this.flight = 0;
      this.takeoff = this.birds;
    }
    if (this.flight!==null && live) this.flight+=dt;
    if (this.flight>4 || distance < -55) {
      this.departed.add(this.stop);
      this.stop = null;
      return;
    }
    for (const b of this.birds) this.draw(b);
    for (const mesh of Object.values(this.meshes)) mesh.instanceMatrix.needsUpdate = true;
  }

  draw(b) {
    const {root,joint,meshes} = this;
    const {x,y,z,yaw,heading,seed,delay,rate} = b;
    const t = Math.max(0,(this.flight??0)-delay);
    const lift = smooth(t,0,0.32);
    const open = smooth(t,0,0.16);
    const peck = (1-open)*smooth(Math.sin(this.time*(5+seed*4)+seed*48),0.18,0.98);
    const angle = yaw+(seed-0.5)*0.86;
    const turn = Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading));
    const travel = 6.8*t*(1-Math.exp(-t*2));
    const beat = Math.sin(t*rate*Math.PI*2);
    const scale = (0.95+seed*0.18)*(1-smooth(t,3.1,3.7));
    root.position.set(x+travel*Math.sin(angle),y+0.143*scale+t*(2.5+seed)+lift*beat*0.028,z+travel*Math.cos(angle));
    root.rotation.set(0.33*peck-0.31*lift,heading+turn*lift,0,'YXZ');
    root.scale.setScalar(scale);
    root.updateMatrixWorld();
    meshes.body.setMatrixAt(meshes.body.count++,root.matrixWorld);
    const put = mesh => { joint.updateMatrixWorld(); mesh.setMatrixAt(mesh.count++,joint.matrixWorld); };
    joint.position.set(0,0.054,0.087);
    joint.rotation.set(1.48*peck+0.47*lift,0,0);
    joint.scale.setScalar(1);
    put(meshes.head);
    joint.position.set(0,0,0);
    joint.rotation.set(1.16*lift,0,0);
    put(meshes.feet);
    for (const side of [-1,1]) {
      joint.position.set(side*0.064,0.017,0.051);
      const fold = (1-open)*Math.PI/2;
      joint.rotation.set(0,side===1 ? fold : Math.PI-fold,side*((1-open)*0.11+open*(0.2+beat*1.06)),'ZYX');
      joint.scale.set(0.73+open*0.27,1,1);
      put(meshes.wings);
    }
    const grain = meshes.crumbs;
    for (let i=0;i<8;i++) {
      const a = heading+(hash(seed+i)-0.5)*1.6;
      const r = 0.16+hash(i+seed*13)*0.18;
      joint.matrix.makeTranslation(x+r*Math.sin(a),y+0.003,z+r*Math.cos(a));
      grain.setMatrixAt(grain.count++,joint.matrix);
    }
  }
}
