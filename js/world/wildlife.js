import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLYING } from '../sim/flocks.js';
import { hash } from './geo.js';
import { Pigeons } from './pigeons.js';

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
    this.distance = Infinity;
    // Uçan sürüler: her yerin ilk bulunduğu turdaki durağın az ilerisi
    this.sites = FLYING.flatMap((name) => {
      const key = ['round','3round','1round','9round'].find(k => map.routes[k]?.stops.some(x => x.name===name));
      return key ? [paths[key].at(map.routes[key].stops.find(x => x.name===name).s+32)] : [];
    });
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
        const a = clock*0.49+k*2.7-j*0.19;
        const along = 15*Math.sin(a)+seed*3;
        const across = (5+j*0.52)*Math.cos(a)+seed*2;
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
  }
}
