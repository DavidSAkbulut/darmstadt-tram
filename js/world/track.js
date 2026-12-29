import { WHOLE_ROUTES } from '../sim/lines.js';
import * as THREE from 'three';
import { Batch, Tiles, byTile, flatPolygon, ribbon, signedArea } from './geo.js';
import { decal, patchGround } from './ground.js';
import { buildStops, place } from './stops.js';
import { FONT, textTexture } from './text.js';

const WIRE_Y = 5.55;
const GAUGE = 1.0;
export const PLATFORM_Y = 0.25;

const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function rails(map) {
  const group = new THREE.Group();
  const [steel, groove, lip] = [new Tiles({}), new Tiles({}), new Tiles({})];
  for (const line of map.tracks.flatMap(byTile)) {
    if (line.length < 2) continue;
    for (const side of [-1, 1]) {
      ribbon(steel.at(...line[0]), line, side * (GAUGE / 2 + 0.03), 0.06, 0.012);
      ribbon(groove.at(...line[0]), line, side * (GAUGE / 2 - 0.025), 0.045, 0.01);
      // Oluklu rayın iç dudağı ve tekerleğin parlatmadığı dış kenar.
      ribbon(lip.at(...line[0]), line, side * (GAUGE / 2 - 0.058), 0.021, 0.011);
      ribbon(lip.at(...line[0]), line, side * (GAUGE / 2 + 0.07), 0.02, 0.009);
    }
  }
  const steelMeshes = steel.meshes(decal({ color: 0xa8adb2, roughness: 0.22, metalness: 0.95 }));
  group.add(...lip.meshes(decal({ color: 0x645146, roughness: 0.63, metalness: 0.52 })));
  steelMeshes.forEach((mesh) => { mesh.receiveShadow = true; });
  group.add(...steelMeshes, ...groove.meshes(decal({ color: 0x0b0b0c, roughness: 0.9 })));
  return group;
}

function platforms(map, textures, ground) {
  const top = new Batch({ uv: 2 });
  const red = new Batch({ uv: 2 }); // Willy-Brandt-Platz'daki kırmızı döşeme
  const [rx, rz, reach] = map.redPaving;
  const side = new Batch({ uv: 2 });
  for (const rings of map.platforms) {
    flatPolygon(Math.hypot(rings[0][0][0] - rx, rings[0][0][1] - rz) < reach ? red : top, rings, PLATFORM_Y, (x, z) => ({ uv: [x / 3, z / 3] }));
    for (const ring of rings) {
      const flip = (signedArea(ring) > 0) !== (ring !== rings[0]);
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        const [a, b] = flip ? [q, p] : [p, q];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        side.quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], PLATFORM_Y, b[1]], [a[0], PLATFORM_Y, a[1]]], [-(b[1] - a[1]) / l, 0, (b[0] - a[0]) / l], { uv: [[0, 0], [l, 0], [l, 1], [0, 1]] });
      });
    }
  }
  const group = new THREE.Group();
  const deck = new THREE.Mesh(top.build(), new THREE.MeshStandardMaterial({ map: textures.paving, normalMap: textures.paving_n, color: 0xcfcac0, roughness: 0.75 }));
  const paved = new THREE.Mesh(red.build(), new THREE.MeshStandardMaterial({ map: textures.paving, normalMap: textures.paving_n, color: 0xb4806f, roughness: 0.75 }));
  // Peron yansıma geçişinde de çizilir. Aynı hedefi okumasın.
  const uniforms = { ...ground, uRefl: { value: null }, uReflOn: { value: 0 } };
  for (const mesh of [deck, paved]) {
    mesh.receiveShadow = true;
    patchGround(mesh.material, uniforms, 'platform');
  }
  const concrete = std(0xaaa79f, 0.84, 0, { map: textures.asphalt, normalMap: textures.asphalt_n });
  concrete.normalScale.setScalar(0.35);
  concrete.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float joint = abs(fract(vMapUv.x/1.2+0.5)-0.5);
      float width = max(fwidth(vMapUv.x),0.002);
      float gap = (1.0-smoothstep(0.002,0.006+width,joint))*min(1.0,0.012/width);
      diffuseColor.rgb *= (0.54+0.72*smoothstep(0.0,0.88,vMapUv.y))*(1.0-0.64*gap);`);
  };
  const curb = new THREE.Mesh(side.build(), concrete);
  curb.receiveShadow = true;
  group.add(deck, paved, curb);
  return { group, deck };
}

// Şimdiye kadar eklenen hatların rayına yarım metreden yakın mı
function nearRails() {
  const key = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  const cells = new Set();
  return {
    has: ({ x, z }) => cells.has(key(x, z)),
    add(path) { for (let s = 0; s < path.length; s += 0.5) { const { x, z } = path.at(s); cells.add(key(x, z)); } },
  };
}

// Havai hat: direk, konsol ve temas teli
function catenary(map, paths) {
  const group = new THREE.Group();
  const wires = [];
  for (const line of map.tracks) for (let i = 0; i < line.length - 1; i++) wires.push(line[i][0], WIRE_Y, line[i][1], line[i + 1][0], WIRE_Y, line[i + 1][1]);
  const wired = nearRails();
  for (const path of WHOLE_ROUTES.map((k) => paths[k])) { // ortak rayın üstünde tek taşıyıcı tel vardır
    // Taşıyıcı tel iki direk arasında hafifçe sarkar.
    for (let s = 0; s < path.length - 4; s += 4) {
      const y = (d) => WIRE_Y + 0.45 + 0.55 * ((2 * ((d % 34) / 34) - 1) ** 2);
      const [a, b] = [path.at(s), path.at(s + 4)];
      if (wired.has(a) && wired.has(b)) continue;
      wires.push(a.x, y(s), a.z, b.x, y(s + 4 - 1e-6), b.z);
    }
    wired.add(path);
  }
  const poleGeo = new THREE.CylinderGeometry(0.075, 0.11, 7.2, 10).translate(0, 3.6, 0);
  const poles = new THREE.InstancedMesh(poleGeo, std(0x2f3b38, 0.55, 0.4), map.poles.length);
  const m = new THREE.Matrix4();
  map.poles.forEach(([x, z, tx, tz], i) => {
    poles.setMatrixAt(i, m.makeTranslation(x, 0, z));
    wires.push(x, 6.6, z, tx, 6.45, tz, x, 5.9, z, tx, WIRE_Y + 0.12, tz, tx, 6.45, tz, tx, WIRE_Y, tz);
  });
  poles.castShadow = true;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  group.add(poles, new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x15181c, transparent: true, opacity: 0.85 })));
  return group;
}

function speedBoard(limit, path, s) {
  const t = textTexture(128, 128, (c) => {
    c.fillStyle = '#111'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#f4d21f'; c.fillRect(7, 7, 114, 114);
    c.fillStyle = '#111'; c.font = `700 84px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(limit), 64, 70);
  });
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.22 }));
  plate.position.set(0, 2.5, 0.05);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.8, 6).translate(0, 1.4, 0), std(0x777c80, 0.5, 0.6));
  g.add(plate, post);
  return place(g, path, s, 1.95);
}

const ASPECTS = ['F0', 'F1'].map((k) => textTexture(96, 96, (c) => {
  c.fillStyle = '#050506'; c.fillRect(0, 0, 96, 96); c.fillStyle = '#fff';
  if (k === 'F0') c.fillRect(10, 40, 76, 16); else c.fillRect(40, 10, 16, 76);
}));

function signalPost(path, s) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.24), std(0x101113, 0.5));
  box.position.y = 2.55;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8).translate(0, 1.3, 0), std(0x595e61, 0.5, 0.6));
  const lamps = ASPECTS.map((t, i) => {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), new THREE.MeshBasicMaterial({ map: t, toneMapped: true }));
    lamp.position.set(0, 2.78 - i * 0.44, 0.125);
    g.add(lamp);
    return lamp;
  });
  g.add(box, post);
  place(g, path, s, 2.15);
  return { group: g, set: (aspect) => { lamps[0].material.color.setScalar(aspect === 'F0' ? 3.2 : 0.05); lamps[1].material.color.setScalar(aspect === 'F1' ? 3.2 : 0.05); } };
}

export function buildTrack(map, textures, paths, models, ground) {
  const group = new THREE.Group();
  const deck = platforms(map, textures, ground);
  group.add(rails(map), deck.group, catenary(map, paths));
  const stops = buildStops(map, paths, models);
  group.add(stops.group);
  return { group, deck: deck.deck, setLamps: stops.setLamps };
}

// Sefere özel işaretler: seçilen yönün hız levhaları ve sinyalleri
export function buildTripSigns(trip, path) {
  const group = new THREE.Group();
  trip.limits.forEach((g, i) => { if (i > 0 && g.from > trip.motion.s) group.add(speedBoard(g.limit, path, g.from)); });
  const posts = trip.signals.map((g) => signalPost(path, g.s));
  posts.forEach((p) => { p.set('F0'); group.add(p.group); });
  let shown = trip.signals.map(() => 'F0');
  return {
    group,
    update(signals) {
      signals.forEach((g, i) => { if (g.aspect !== shown[i]) posts[i].set(g.aspect); });
      shown = signals.map((g) => g.aspect);
    },
    dispose() { group.traverse((o) => { o.geometry?.dispose(); if (o.material?.map && !ASPECTS.includes(o.material.map)) o.material.map.dispose(); o.material?.dispose(); }); group.removeFromParent(); },
  };
}
