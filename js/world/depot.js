import * as THREE from 'three';
import { loadTram } from '../tram.js';
import { Batch, flatPolygon, signedArea } from './geo.js';
import { std } from './masonry.js';
import { Parts } from './parts.js';
import { textTexture } from './text.js';

// Betriebshof Frankenstein: alçak beyaz salon, üstte pencere şeridi, düz gri mavi çatı. Salon bakım istasyonudur; tramvay etrafından dolaşır.
const [ROOF, FASCIA] = [6.4, 0.55]; // metre
const GATE = { width: 3.5, height: 4.7 };
const WINDOWS = { sill: 3.9, head: 5.5 };
const SHOWN = 620; // metre; depodan daha uzaktayken park eden tramvaylar çizilmez
const PARKED = ['ST13', 'ST12', 'ST14'];
const LONG = 'ST15'; // açıktaki uzun yerlerde ve salonun bu sıralarında durur
const LONG_BAYS = [3, 7];
const UP = new THREE.Vector3(0, 1, 0);
const HIDDEN = /^(cab_|screen|lever|glass$)/;

// Duvarın 6 m'lik yüzü: beyaz sıva, üstte bölmeli pencere şeridi
function wallTexture() {
  const [w, h] = [384, 410]; const y = (m) => h - (m / ROOF) * h;
  const t = textTexture(w, h, (c) => {
    c.fillStyle = '#d9dad5'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#b9bbb6'; c.fillRect(0, y(0.7), w, h - y(0.7));
    c.fillStyle = '#3c4a52'; c.fillRect(0, y(WINDOWS.head), w, y(WINDOWS.sill) - y(WINDOWS.head));
    c.fillStyle = '#eceded';
    for (let k = 0; k <= 5; k++) c.fillRect((k * w) / 5 - 4, y(WINDOWS.head), 8, y(WINDOWS.sill) - y(WINDOWS.head));
    c.fillStyle = 'rgba(60,60,55,.16)'; for (let k = 0; k < 40; k++) c.fillRect((k * 97) % w, y(WINDOWS.sill) + 4, 2 + (k % 3), 20 + ((k * 31) % 90));
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Duvar kenarını kapı boşluklarıyla böler: [başlangıç, bitiş, alt kot]
function pieces(length, openings) {
  const cuts = openings.map((s) => [Math.max(0, s - GATE.width / 2), Math.min(length, s + GATE.width / 2)]).sort((a, b) => a[0] - b[0]);
  const solid = [...cuts, [length, length]].reduce(({ list, at }, [a, b]) => ({ list: a - at > 0.05 ? [...list, [at, a, 0]] : list, at: Math.max(at, b) }), { list: [], at: 0 }).list;
  return [...solid, ...cuts.map(([a, b]) => [a, b, GATE.height])];
}

function hall({ ring, gates }) {
  const [wall, top, floor] = [new Batch({ uv: 2 }), new Batch({}), new Batch({})];
  const isTurned = signedArea(ring) > 0;
  const trim = new Parts();
  const [blue, dark] = [std(0x5f7482, 0.7), std(0x2b3238, 0.6)];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const [a, b] = isTurned ? [q, p] : [p, q];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 0.05) return;
    const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const along = ([x, z]) => (x - a[0]) * ux + (z - a[1]) * uz;
    const openings = gates.filter(([x, z]) => Math.abs((x - a[0]) * uz - (z - a[1]) * ux) < 0.4 && along([x, z]) >= -0.1 && along([x, z]) <= length + 0.1).map(along);
    const at = (s) => [a[0] + ux * s, a[1] + uz * s];
    pieces(length, openings).forEach(([from, to, base]) => {
      const [m, n] = [at(from), at(to)];
      wall.quad([[m[0], base, m[1]], [n[0], base, n[1]], [n[0], ROOF, n[1]], [m[0], ROOF, m[1]]], [-uz, 0, ux], { uv: [[from / 6, base / ROOF], [to / 6, base / ROOF], [to / 6, 1], [from / 6, 1]] });
    });
    const [mx, mz] = at(length / 2);
    trim.at(mx, 0, mz, -uz, ux).box(blue, length + 0.2, FASCIA, 0.22, 0, ROOF + FASCIA / 2 - 0.1, 0);
    openings.forEach((s) => {
      const [x, z] = at(s);
      trim.at(x, 0, z, -uz, ux);
      [-1, 1].forEach((k) => trim.box(dark, 0.16, GATE.height, 0.3, (k * GATE.width) / 2, GATE.height / 2, 0));
      trim.box(dark, GATE.width + 0.3, 0.5, 0.42, 0, GATE.height + 0.2, 0); // sarılı kepenk
    });
  });
  flatPolygon(top, [ring], ROOF);
  flatPolygon(floor, [ring], 0.004);
  return { wall, top, floor, trim };
}

// Salonun içi: bakım çukurları, merdivenli iş iskeleleri, dolaplar ve tavan lambaları
function workshop(bays) {
  const parts = new Parts();
  const [pit, yellow, grey, red] = [std(0x15181a, 0.9), std(0xd9a514, 0.6), std(0x7d858a, 0.5, 0.3), std(0xa3322a, 0.6)];
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf2f6ff, emissiveIntensity: 1 });
  bays.forEach(([x, z, dx, dz], i) => {
    parts.at(x, 0, z, dx, dz);
    parts.box(pit, 0.86, 0.01, 30, 0, 0.008, 0);
    [-0.52, 0.52].forEach((o) => parts.box(yellow, 0.08, 0.012, 30, o, 0.01, 0));
    [-18, -6, 6, 18].forEach((o) => parts.box(lamp, 0.16, 0.06, 7, 1.9, ROOF - 0.55, o));
    if (i % 2) return;
    parts.box(grey, 0.75, 0.06, 9, 1.95, 2.9, -20).box(yellow, 0.04, 0.05, 9, 2.3, 3.9, -20);
    [-24, -20, -16].forEach((o) => parts.tube(grey, 0.04, 3.9, 2.3, 0, o, 6));
    parts.box(i % 4 ? red : grey, 0.7, 1.1, 1.4, 1.95, 0.55, 24);
  });
  return { parts, lamp };
}

// Çatıdaki ışıklıklar ve doğudaki açık renk ek çatı (uydu görüntüsünden)
function roofLights(parts, bays) {
  const [pale, glass] = [std(0xc9cbc4, 0.8), std(0x90a4ab, 0.25)];
  const [east] = [...bays].sort((a, b) => b[0] - a[0]);
  parts.at(east[0], 0, east[1], east[2], east[3]).box(pale, 6.4, 0.12, 54, 0, ROOF + 0.08, 0);
  [-20, -7, 7, 20].forEach((o) => parts.box(glass, 1.5, 0.35, 2.4, 0.6, ROOF + 0.3, o));
}

// Bir tramvayın bütün parçaları malzemesine göre tek ağda; aynı türden hepsi birlikte çizilir
async function fleet(id, spots, group) {
  const { scene, layout } = await loadTram(id);
  scene.updateMatrixWorld(true);
  const parts = new Parts();
  scene.traverse((o) => {
    if (!o.isMesh || HIDDEN.test(o.material.name) || HIDDEN.test(o.name)) return;
    const module = layout.modules.findIndex((_, i) => { for (let p = o; p; p = p.parent) if (p.name === `mod${i}`) return true; return false; });
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    Object.keys(g.attributes).filter((k) => !['position', 'normal', 'uv'].includes(k)).forEach((k) => g.deleteAttribute(k));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(g.attributes.position.count * 2, 2));
    g.translate(0, 0, module < 0 ? 0 : (layout.modules[module].front + layout.modules[module].rear) / 2);
    parts.add(o.material, g);
  });
  const length = layout.modules.at(-1).rear;
  const { m, q, p, one } = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1) };
  parts.build().children.forEach(({ geometry, material }) => {
    const plain = new THREE.MeshStandardMaterial({ color: material.color, roughness: material.roughness, side: THREE.DoubleSide, transparent: /^glass/.test(material.name), opacity: /^glass/.test(material.name) ? 0.7 : 1 });
    const mesh = new THREE.InstancedMesh(geometry, plain, spots.length);
    spots.forEach(([x, z, dx, dz], i) => mesh.setMatrixAt(i, m.compose(p.set(x + (dx * length) / 2, 0, z + (dz * length) / 2), q.setFromAxisAngle(UP, Math.atan2(-dx, -dz)), one)));
    mesh.castShadow = !plain.transparent; mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
}

export function buildDepot(map) {
  const group = new THREE.Group();
  const { bays, parked, long } = map.depot;
  const { wall, top, floor, trim } = hall(map.depot);
  const skin = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.85, side: THREE.DoubleSide });
  const { parts, lamp } = workshop(bays);
  roofLights(trim, bays);
  const roof = new THREE.Mesh(top.build(), new THREE.MeshStandardMaterial({ color: 0x566a78, roughness: 0.85, side: THREE.DoubleSide }));
  const walls = new THREE.Mesh(wall.build(), skin);
  const ground = new THREE.Mesh(floor.build(), std(0x8d8f8c, 0.55));
  [roof, walls].forEach((m) => { m.castShadow = true; m.receiveShadow = true; });
  ground.receiveShadow = true;
  group.add(roof, walls, ground, trim.build(), parts.build());
  // Park eden tramvaylar depoya ilk yaklaşıldığında yüklenir
  const trams = new THREE.Group();
  group.add(trams);
  const [x, z] = bays[0];
  const spots = [...bays.filter((_, i) => !LONG_BAYS.includes(i)), ...parked];
  const wide = [...LONG_BAYS.map((i) => bays[i]), ...long];
  let isAsked = false;
  const load = () => Promise.all(PARKED.map((id, k) => fleet(id, spots.filter((_, i) => i % PARKED.length === k), trams)).concat(fleet(LONG, wide, trams)))
    .catch((error) => console.warn('Depodaki tramvaylar yüklenemedi', error));
  return {
    group,
    setLamps(level) { lamp.emissiveIntensity = 0.7 + level * 2.2; },
    update(focus) {
      const isNear = Math.hypot(focus.x - x, focus.z - z) < SHOWN;
      trams.visible = isNear;
      if (isNear && !isAsked) { isAsked = true; load(); }
    },
  };
}
