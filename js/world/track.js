import * as THREE from 'three';
import { Batch, flatPolygon, ribbon, signedArea } from './geo.js';
import { decal } from './ground.js';

const WIRE_Y = 5.55;
const GAUGE = 1.0;
export const PLATFORM_Y = 0.25;

const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function rails(map) {
  const group = new THREE.Group();
  const steel = new Batch({});
  const groove = new Batch({});
  for (const line of map.tracks) {
    if (line.length < 2) continue;
    for (const side of [-1, 1]) {
      ribbon(steel, line, side * (GAUGE / 2 + 0.03), 0.06, 0.012);
      ribbon(groove, line, side * (GAUGE / 2 - 0.025), 0.045, 0.01);
    }
  }
  const heavy = new Batch({});
  map.rails.forEach((line) => [-0.75, 0.75].forEach((o) => ribbon(heavy, line, o, 0.08, 0.06)));
  const steelMesh = new THREE.Mesh(steel.build(), decal({ color: 0xa8adb2, roughness: 0.22, metalness: 0.95 }));
  steelMesh.receiveShadow = true;
  group.add(steelMesh, new THREE.Mesh(groove.build(), decal({ color: 0x0b0b0c, roughness: 0.9 })), new THREE.Mesh(heavy.build(), decal({ color: 0x77706a, roughness: 0.45, metalness: 0.8 })));
  return group;
}

function platforms(map, textures) {
  const top = new Batch({ uv: 2 });
  const side = new Batch({ uv: 2 });
  for (const rings of map.platforms) {
    flatPolygon(top, rings, PLATFORM_Y, (x, z) => ({ uv: [x / 3, z / 3] }));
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
  deck.receiveShadow = true;
  group.add(deck, new THREE.Mesh(side.build(), std(0xa9a69f, 0.8)));
  return { group, deck };
}

// Havai hat: direk, konsol ve temas teli
function catenary(map, paths) {
  const group = new THREE.Group();
  const wires = [];
  for (const line of map.tracks) for (let i = 0; i < line.length - 1; i++) wires.push(line[i][0], WIRE_Y, line[i][1], line[i + 1][0], WIRE_Y, line[i + 1][1]);
  for (const path of [paths.round]) {
    // Taşıyıcı tel iki direk arasında hafifçe sarkar.
    for (let s = 0; s < path.length - 4; s += 4) {
      const y = (d) => WIRE_Y + 0.45 + 0.55 * ((2 * ((d % 34) / 34) - 1) ** 2);
      const [a, b] = [path.at(s), path.at(s + 4)];
      wires.push(a.x, y(s), a.z, b.x, y(s + 4 - 1e-6), b.z);
    }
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

export function textTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export const FONT = 'Bahnschrift, "DIN Alternate", "Barlow", "Arial Narrow", sans-serif';

const beside = (path, s, off, y = 0) => {
  const p = path.at(s);
  return { position: new THREE.Vector3(p.x - p.dz * off, y, p.z + p.dx * off), yaw: Math.atan2(-p.dx, -p.dz) };
};
export const place = (object, path, s, off, y = 0) => {
  const at = beside(path, s, off, y);
  object.position.copy(at.position);
  object.rotation.y = at.yaw;
  return object;
};

function stopFurniture(stop, path) {
  const g = new THREE.Group();
  const board = textTexture(1024, 160, (c, w, h) => {
    c.fillStyle = '#12233f'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f2b21b'; c.fillRect(0, h - 14, w, 14);
    c.fillStyle = '#fff'; c.font = `600 96px ${FONT}`; c.textBaseline = 'middle'; c.fillText(stop.name, 40, h / 2 - 4, w - 80);
  });
  const hSign = textTexture(128, 128, (c) => {
    c.fillStyle = '#f7c915'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.lineWidth = 9; c.strokeStyle = '#0a7a3c'; c.beginPath(); c.arc(64, 64, 55, 0, 7); c.stroke();
    c.fillStyle = '#0a7a3c'; c.font = `700 88px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 64, 68);
  });
  const [glass, frame] = [new THREE.MeshStandardMaterial({ color: 0x9fb6bd, roughness: 0.05, transparent: true, opacity: 0.28 }), std(0x30363a, 0.4, 0.6)];
  const box = (w, h, d, x, y, z, material) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); mesh.castShadow = material !== glass; g.add(mesh); return mesh; };
  // yerel eksen: x = raydan uzaklık, z = geriye
  box(1.6, 0.09, 7, 0.1, 2.6, 0, frame);
  for (const z of [-3.3, 0, 3.3]) box(0.07, 2.6, 0.07, 0.75, 1.3, z, frame);
  box(0.03, 2, 6.6, 0.78, 1.3, 0, glass);
  box(0.42, 0.06, 4.6, 0.45, 0.48, 0, std(0x7a5534, 0.7));
  const light = box(0.12, 0.04, 6, 0.1, 2.53, 0, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfeaff, emissiveIntensity: 0 }));
  const name = (x, turn) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.62), new THREE.MeshStandardMaterial({ map: board, emissiveMap: board, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.6 })); p.position.set(x, 2.24, 0); p.rotation.y = turn; g.add(p); return p; };
  const boards = [name(-0.72, -Math.PI / 2), name(0.86, Math.PI / 2)];
  const middle = (stop.a + stop.b) / 2;
  place(g, path, middle, 3.7, PLATFORM_Y);
  const pole = new THREE.Group();
  pole.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3, 8).translate(0, 1.5, 0), frame));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 28), new THREE.MeshStandardMaterial({ map: hSign, side: THREE.DoubleSide, emissiveMap: hSign, emissive: 0xffffff, emissiveIntensity: 0.3 }));
  disc.position.y = 3.34; disc.rotation.y = 0;
  pole.add(disc);
  place(pole, path, stop.b - 1.5, 2.35, PLATFORM_Y);
  return { objects: [g, pole], lights: [light, ...boards, disc] };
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

export function buildTrack(map, textures, paths) {
  const group = new THREE.Group();
  const deck = platforms(map, textures);
  group.add(rails(map), deck.group, catenary(map, paths));
  const glow = [];
  for (const stop of map.routes.round.stops) {
    if (stop.a === undefined) continue;
    const f = stopFurniture(stop, paths.round);
    f.objects.forEach((o) => group.add(o));
    glow.push(...f.lights);
  }
  return {
    group,
    deck: deck.deck,
    setLamps(level) { glow.forEach((m) => { m.material.emissiveIntensity = (m.material.emissiveMap ? 0.12 + level * 0.75 : level * 5); }); },
  };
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
