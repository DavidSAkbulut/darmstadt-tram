import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './geo.js';
import { Pigeons } from './pigeons.js';

const sphere = new THREE.SphereGeometry(1, 12, 8);
const CROSS_MID = 1.1;
const MEOW_AT = CROSS_MID - 0.22; // Sesin en güçlü anı rayların ortasına denk gelir.
const black = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.83 });
function part(parent, x, y, z, a, b, c, material = black, shape = sphere) {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(x,y,z);
  mesh.scale.set(a,b,c);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function catModel() {
  const cat = new THREE.Group();
  const body = part(cat,0,0.235,0,0.255,0.105,0.093);
  part(cat,0.233,0.326,0,0.099,0.09,0.091);
  part(cat,0.305,0.304,0,0.049,0.04,0.053);
  const amber = new THREE.MeshStandardMaterial({ color: 0xd7b455, emissive: 0x604311 });
  const ear = new THREE.ConeGeometry(1,1,5);
  const legs = [];
  for (const side of [-1,1]) {
    part(cat,0.211,0.413,0.054*side,0.042,0.095,0.031,black,ear);
    part(cat,0.307,0.344,side*0.055,0.011,0.011,0.01,amber);
    for (const end of [-1,1]) {
      const hip = new THREE.Group();
      hip.position.set(0.151*end,0.235,0.052*side);
      cat.add(hip);
      part(hip,0,-0.05,0,0.046,0.103,0.037).rotation.z = -end*0.26;
      const knee = new THREE.Group();
      hip.add(knee);
      knee.position.set(-end*0.03,-0.119,0);
      part(knee,0,-0.049,0,0.023,0.058,0.022);
      part(knee,0.014,-0.098,0,0.038,0.02,0.024);
      legs.push({ hip,knee,end,side });
    }
  }
  const tail = new THREE.Group();
  tail.position.set(-0.2,0.257,0);
  cat.add(tail);
  for (let i=0;i<9;i++) part(tail,-i*0.043,0.05*Math.sin(i*0.52),0,0.046,0.026-i*0.0009,0.024);
  cat.visible = false;
  return { cat, run(t) {
    const phase = t*22;
    body.rotation.z = 0.09*Math.sin(phase);
    tail.rotation.z = -0.23+0.14*Math.sin(phase-0.8);
    for (const {hip,knee,end,side} of legs) {
      const a = phase+side*0.4;
      hip.rotation.z = end*0.93*Math.sin(a);
      knee.rotation.z = end*0.27-0.69*Math.max(0,Math.cos(a));
    }
  } };
}

// Gövde, baş, gaga ve kuyruk tek geometri. İki kanat omuzdan ayrı döner.
function flock(parent) {
  const oval = (x,y,z,a,b,c) => new THREE.SphereGeometry(1,8,6).scale(a,b,c).translate(x,y,z);
  const body = mergeGeometries([oval(0,0,0,0.067,0.069,0.15),oval(0,0.054,0.12,0.051,0.053,0.056),
    oval(0,0.047,0.18,0.019,0.016,0.04),oval(0,0,-0.167,0.069,0.015,0.087)]);
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position',new THREE.Float32BufferAttribute([
    0,0,0.09, 0.18,0.035,0.08, 0.19,0,-0.1, 0,0,-0.1, 0.38,0.01,-0.085, 0.31,0,-0.13,
  ],3));
  wing.setIndex([0,1,2,0,2,3,1,4,2,2,4,5]);
  wing.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0x6a6158, side: THREE.DoubleSide });
  const meshes = [body,wing,wing].map((geometry) => {
    const mesh = new THREE.InstancedMesh(geometry,material,24);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  });
  const bird = new THREE.Object3D();
  const flap = new THREE.Matrix4();
  return { meshes, bird, put(i, angle) {
    bird.updateMatrix();
    meshes[0].setMatrixAt(i,bird.matrix);
    for (const side of [-1,1]) {
      flap.makeRotationZ(side*angle).scale(new THREE.Vector3(side,1,1)).premultiply(bird.matrix);
      meshes[side===1 ? 1 : 2].setMatrixAt(i,flap);
    }
  } };
}

export class Wildlife {
  constructor(scene,map,paths) {
    this.flock = flock(scene);
    this.pigeons = new Pigeons(scene,map);
    this.kitty = catModel();
    scene.add(this.kitty.cat);
    this.distance = Infinity;
    // İlk durakta hem dış kameradan hem de kabinden görülen iki sürü.
    this.sites = [paths.round.at(map.routes.round.stops[0].s-31)];
    for (const key of ['round','3round','1round','7round','10round','9round']) {
      for (const stop of map.routes[key]?.stops ?? []) {
        const at = paths[key].at(stop.s+32);
        if (!this.sites.some(p => Math.hypot(p.x-at.x,p.z-at.z)<55)) this.sites.push(at);
      }
    }
  }

  update(clock,dt,camera,runner,live,night) {
    this.pigeons.update(dt,runner,live);
    const { meshes,bird,put } = this.flock;
    let count = 0;
    this.distance = Infinity;
    if (!night) this.sites.forEach(({x,z,dx,dz},k) => {
      if (Math.hypot(x-camera.x,z-camera.z)>155) return;
      for (let j=0;j<5 && count<24;j++) {
        const seed = hash(k*17+j);
        const a = clock*0.49+(k === 0 ? Math.PI : k*2.7)-j*0.19;
        const along = 15*Math.sin(a)+seed*3;
        const across = (5+j*0.52)*Math.cos(a)+seed*2+(k === 1 ? 8 : 0);
        const y = 9+j*0.56+1.25*Math.sin(a*2+seed);
        bird.scale.setScalar(1.17+seed*0.28);
        bird.position.set(x+dx*along-dz*across,y,z+dz*along+dx*across);
        bird.rotation.set(-0.16*Math.cos(a*2+seed),Math.atan2(dx,dz)+Math.atan2((5+j*0.52)*Math.sin(a),15*Math.cos(a)),0.24,'YXZ');
        const glide = THREE.MathUtils.smoothstep(Math.sin(clock*1.9+seed*6),-0.7,0.1);
        put(count++,0.12+0.96*glide*Math.sin(clock*(31+seed*5)+j*2));
        this.distance = Math.min(this.distance,bird.position.distanceTo(camera));
      }
    });
    meshes.forEach(m => { m.count = count; m.instanceMatrix.needsUpdate = true; });
    const { cat,run } = this.kitty;
    this.meow = false;
    if (this.runner !== runner || runner.trip.motion.s < this.lastS - 10) {
      this.runner = runner;
      this.seen = new Set();
      cat.visible = false;
    }
    this.lastS = runner.trip.motion.s;
    if (!live) return;
    const { s,v } = runner.trip.motion;
    for (const stop of runner.route.stops) {
      if (stop.name !== 'Berliner Allee' || this.seen.has(stop) || v<0.5) continue;
      const crossing = (stop.a ?? stop.s-45)-12;
      const dist = crossing-s;
      if (dist<10 || dist>Math.max(19,v*3.1)) continue;
      this.seen.add(stop);
      this.at = runner.path.at(crossing);
      this.elapsed = 0;
      cat.visible = true;
    }
    if (!cat.visible) return;
    this.meow = this.elapsed < MEOW_AT && this.elapsed + dt >= MEOW_AT;
    this.elapsed += dt;
    const t = this.elapsed;
    const {x,z,dx,dz} = this.at;
    const offset = (t-CROSS_MID)*5.8;
    cat.position.set(x-dz*offset,0.025+0.045*Math.sin(t*22)**2,z+dx*offset);
    cat.rotation.y = Math.atan2(-dx,-dz);
    run(t);
    if (t>2*CROSS_MID) cat.visible = false;
  }
}
