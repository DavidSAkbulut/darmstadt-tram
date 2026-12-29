import { WHOLE_ROUTES } from '../sim/lines.js';
import { Path } from '../sim/path.js';
import * as THREE from 'three';
import { FONT, textTexture } from './text.js';
import { Parts } from './parts.js';
import { roundShelter } from './luisenplatz.js';
import { flatShelter, stripes } from './quarter.js';
import { networkTexture } from './network.js';

const BASE = 0.25; // peron yüksekliği
const CHART = Object.freeze({ size: [0.414, 0.915], y: 0.4625, z: 0.072 }); // direğin altındaki ağ haritası, metre
const LABEL = Object.freeze({ size: [0.4, 0.15], y: 2.12, z: 0.08 }); // direkteki ad levhası, metre
const TINTS = [0x62b81e, 0x1b8fc4, 0xa8c81c]; // Hauptbahnhof'taki renkli cam kutular
const glass = (color, opacity) => new THREE.MeshStandardMaterial({ color, roughness: 0.06, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
const std = (color, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

// Küçük duraktaki afiş: gökyüzü önünde Ludwigsmonument
const posterTexture = () => textTexture(256, 384, (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#22406e'); sky.addColorStop(1, '#e9b36a');
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  c.fillStyle = '#7d3f33'; c.fillRect(118, 120, 20, 190); c.fillRect(108, 108, 40, 14); c.fillRect(94, 300, 68, 34);
  c.fillStyle = '#2d5a4a'; c.fillRect(122, 74, 12, 34); c.beginPath(); c.arc(128, 68, 7, 0, 7); c.fill();
  c.fillStyle = '#1b2338'; c.fillRect(0, 334, w, 50); c.fillStyle = '#fff'; c.font = `700 34px ${FONT}`; c.textAlign = 'center'; c.fillText('Darmstadt', w / 2, 370);
});

function materials() {
  // Buzlu camın arkasındaki ışık çerçeveye ve zemine doğru zayıflar.
  const diffuser = textTexture(256, 512, (ctx, w, h) => {
    const light = ctx.createLinearGradient(0, 0, 0, h);
    for (const [at, color] of [[0,'#939393'],[0.15,'#eeeeee'],[0.37,'#787878'],[0.49,'#dedede'],[0.88,'#999999'],[1,'#383838']]) {
      light.addColorStop(at, color);
    }
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      const shade = ctx.createLinearGradient(x, 0, x + 64, 0);
      shade.addColorStop(0,'#0006'); shade.addColorStop(0.5,'#fff1'); shade.addColorStop(1,'#0006');
      ctx.fillStyle = shade;
      ctx.fillRect(x, 0, 64, h);
    }
  });
  return {
    frame: std(0x3a4146, 0.4, 0.6), roof: std(0x4c5357, 0.5, 0.4), wood: std(0x7a5534, 0.7), pillar: std(0x101d3c, 0.4), clear: glass(0x9fb6bd, 0.22),
    navy: glass(0x1a2352, 0.75), blue: glass(0x1b5c9c, 0.72), green: glass(0x5a9a2c, 0.72), poster: new THREE.MeshStandardMaterial({ map: posterTexture(), roughness: 0.35 }),
    tints: TINTS.map((color) => new THREE.MeshStandardMaterial({ color, map: diffuser, emissiveMap: diffuser, roughness: 0.19 })),
    stone: std(0x77777a, 0.8), paper: std(0xc9c6ac, 0.6), screen: std(0x0b0d10, 0.2), lamp: std(0x46504f, 0.5, 0.4),
    warm: new THREE.MeshStandardMaterial({ color: 0xf4ead2, emissive: 0xffd9a0, emissiveIntensity: 0 }), post: std(0x8b9094, 0.4, 0.6),
    canvas: std(0xe8e8e4, 0.7), white: std(0xd8d8d4, 0.7), red: std(0x8c4a3e, 0.8), mesh: std(0x9aa0a3, 0.4, 0.7), steel: std(0x6d6a64, 0.45, 0.5),
    light: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfeaff, emissiveIntensity: 0 }),
  };
}

const [GLASS_LENGTH, SMALL_LENGTH, LIFT] = [8.84, 4.4, 0.05];
const GLASS = { glassFrame: 'frame', glassClear: 'clear', glassNavy: 'navy', glassBlue: 'blue', glassGreen: 'green', glassWood: 'wood' };
const SMALL = { smallFrame: 'frame', smallAccent: 'roof', smallClear: 'clear' };

// Şehir durağı: cam gövde, renkli çatı camları, bank; önü raya açıktır. Dar yerde küçük durak durur.
function shelter(parts, m, models, [x, z, nx, nz, length]) {
  const isSmall = length < 6;
  const [pieces, size] = isSmall ? [SMALL, SMALL_LENGTH] : [GLASS, GLASS_LENGTH];
  const count = Math.max(1, Math.floor((length + 1.5) / size));
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) / 2) * size;
    parts.at(x + nz * off, BASE - LIFT, z - nx * off, nx, nz);
    Object.entries(pieces).forEach(([name, material]) => parts.add(m[material], models.street.meshes[name].geometry.clone()));
    if (isSmall) parts.box(m.poster, 0.13, 1.72, 1.18, -2.06, 1.32, 0.04); // yandaki ışıklı pano
    parts.box(m.light, size * 0.8, 0.03, 0.09, 0, isSmall ? 2.42 : 2.72, 0);
  }
}

// Hauptbahnhof meydanı: raya dik duran ışıklı cam duvar, içinden geçen kalın gri saçak, blok bank, ilan panosu
function glassBox(parts, m, [x, z, nx, nz, length, width], index) {
  const [w, roofY] = [Math.min(width, 4), 3.25];
  const tint = m.tints[index % m.tints.length];
  const at = -length / 2 + 1.5;
  parts.at(x, 0.04, z, nx, nz);
  parts.box(tint, 0.62, 4.7, w - 0.5, at, 2.4, 0);
  parts.box(m.stone, 0.72, 0.18, w - 0.4, at, 0.09, 0);
  for (const y of [0.2, 1.48, 2.88, 3.64]) parts.box(m.frame, 0.67, 0.04, w - 0.45, at, y, 0);
  for (const s of [-1, 1]) parts.box(m.frame, 0.7, 4.8, 0.05, at, 2.4, s * (w / 2 - 0.24));
  for (const k of [-0.25, 0, 0.25]) for (const s of [-1, 1]) parts.box(m.frame, 0.012, 4.7, 0.02, at + s * 0.315, 2.4, k * w);
  parts.box(m.frame, 0.7, 0.06, w - 0.45, at, 4.78, 0);
  parts.box(m.roof, length, 0.72, 0.08, 0, roofY, w / 2 + 0.1).box(m.roof, length, 0.72, 0.08, 0, roofY, -w / 2 - 0.1);
  for (const s of [-1, 1]) parts.box(m.roof, 0.08, 0.72, w + 0.28, (s * length) / 2, roofY, 0);
  parts.box(m.roof, length, 0.08, w + 0.2, 0, roofY + 0.2, 0).box(m.frame, length - 0.1, 0.04, w + 0.1, 0, roofY - 0.28, 0);
  for (const s of [-1, 1]) parts.box(m.light, length - 1, 0.03, 0.12, 0.3, roofY - 0.31, s * (w / 2 - 0.35));
  parts.box(m.stone, 2.6, 0.46, 0.85, length * 0.18, 0.23, -w / 2 + 0.55).box(m.wood, 2.5, 0.05, 0.75, length * 0.18, 0.48, -w / 2 + 0.55);
  parts.box(m.clear, 0.03, 2.1, w * 0.6, length / 2 - 0.5, 1.45, -0.3).box(m.frame, 1.3, 0.95, 0.07, length * 0.18, 1.75, -w / 2 + 0.05).box(m.paper, 1.18, 0.83, 0.08, length * 0.18, 1.75, -w / 2 + 0.05);
  parts.box(m.frame, 0.06, 2.0, 0.95, at + 0.33, 1.05, w * 0.12).box(m.screen, 0.07, 0.3, 0.85, at + 0.34, 2.35, w * 0.12);
}

// Meydandaki çift kollu fenerler
function lanterns(parts, m, map) {
  const boxes = map.shelters.filter((s) => s[6] === 1);
  boxes.forEach(([x, z, nx, nz, length]) => {
    parts.at(x, 0, z, nx, nz);
    const at = length / 2 + 2.5;
    parts.tube(m.lamp, 0.13, 1.2, at, 0, -0.6).tube(m.lamp, 0.075, 6.6, at, 1.2, -0.6);
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([[0, 7], [0.5, 7.75], [1.05, 7.6], [1.15, 7.05]].map(([a, y]) => new THREE.Vector3(at + a * s, y, -0.6)));
      parts.add(m.lamp, new THREE.TubeGeometry(curve, 12, 0.035, 6)).add(m.lamp, new THREE.CylinderGeometry(0.07, 0.27, 0.34, 14).translate(at + 1.15 * s, 6.9, -0.6)).add(m.warm, new THREE.SphereGeometry(0.17, 12, 8).translate(at + 1.15 * s, 6.72, -0.6));
    }
  });
}

// Haritadaki açık çatılar: ince plaka, kenarda dikmeler
function openRoof(parts, m, [ring, height]) {
  parts.frame.identity();
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  parts.add(m.roof, new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, height - 0.16, 0));
  let last = null;
  ring.forEach(([x, z]) => { if (last && Math.hypot(x - last[0], z - last[1]) < 3.5) return; last = [x, z]; parts.tube(m.post, 0.07, height - 0.1, x, 0, z); });
}

const SAME = 14; // metre; perona bu kadar yakın peron aynıdır

// Durak direğinin beyaz alanındaki ad levhası
const nameTexture = (name, lines) => textTexture(512, 192, (c, w, h) => {
  c.fillStyle = '#e8e8e8'; c.fillRect(0, 0, w, h); c.textBaseline = 'middle';
  c.fillStyle = '#1e283a'; c.font = `700 70px ${FONT}`; c.fillText(name, 14, 58, w - 28);
  c.font = `700 54px ${FONT}`; c.textAlign = 'center';
  const step = Math.min(84, (w - 18) / lines.length); // merkezde sekiz hat yan yana sığar
  lines.forEach((n, i) => { c.fillStyle = '#e8a412'; c.fillRect(14 + i * step, 112, step - 10, 62); c.fillStyle = '#1e283a'; c.fillText(String(n), 9 + (i + 0.5) * step, 145, step - 14); });
  const left = w - 34 - lines.length * step;
  if (left > 120) { c.textAlign = 'left'; c.font = `500 34px ${FONT}`; c.fillText('Straßenbahn', 22 + lines.length * step, 145, left); }
});

const lit = (map, side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.4, side });

// İki yüzlü direk; ad levhası ve ağ haritası iki yüzde de okunur
function stele(stop, path, models, face, chart, glow) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(models.stop.meshes.stele.geometry, face);
  body.castShadow = true;
  g.add(body);
  const label = lit(nameTexture(stop.name, stop.lines));
  for (const turn of [0, Math.PI]) for (const [{ size, y, z }, material] of [[LABEL, label], [CHART, chart]]) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(...size).translate(0, y, z), material);
    plate.rotation.y = turn;
    g.add(plate);
  }
  glow.push(label);
  return place(g, path, stop.b - 6.5, 3.35, BASE);
}

function flag(stop, path, models, face) {
  const mesh = new THREE.Mesh(models.stop.meshes.flag.geometry, face);
  mesh.castShadow = true;
  return place(mesh, path, stop.b - 1.5, 2.35, BASE);
}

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

// Aynı perona gelen hatlar tek durakta toplanır; tur, kalkış peronunda bittiği için o da bir kez kurulur.
function platformsOf(map, paths) {
  const lone = map.free.flatMap((e) => { const path = new Path(e.p); return e.stops.map((x) => ({ ...x, path, at: path.at((x.a + x.b) / 2) })); }); // yalnız Sonderfahrt'ın durduğu peronlar
  const all = WHOLE_ROUTES.flatMap((key) => map.routes[key].stops.filter((s) => s.a !== undefined).map((s) => ({ ...s, path: paths[key], line: map.routes[key].line, at: paths[key].at((s.a + s.b) / 2) })));
  return [...all, ...lone].reduce((list, s) => {
    const k = list.findIndex((o) => o.name === s.name && Math.hypot(o.at.x - s.at.x, o.at.z - s.at.z) < SAME && o.at.dx * s.at.dx + o.at.dz * s.at.dz > 0);
    if (k < 0) return [...list, { ...s, lines: s.line ? [s.line] : [] }];
    return list.map((o, i) => (i === k ? { ...o, lines: [...new Set([...o.lines, ...(s.line ? [s.line] : [])])].sort((a, b) => a - b) } : o));
  }, []);
}

export function buildStops(map, paths, models) {
  const group = new THREE.Group();
  const [parts, m, glow] = [new Parts(), materials(), []];
  let boxes = 0;
  map.shelters.filter((s) => s[6] !== 4).forEach((s) => (s[6] === 1 ? glassBox(parts, m, s, boxes++) : s[6] === 2 ? flatShelter(parts, m, s) : s[6] === 3 ? roundShelter(parts, m, s) : shelter(parts, m, models, s)));
  map.roofs.forEach((r) => openRoof(parts, m, r));
  lanterns(parts, m, map);
  m.tints.forEach((t) => t.emissive.copy(t.color));
  const face = lit(models.stop.maps.stop, THREE.DoubleSide);
  const chart = lit(networkTexture());
  glow.push(face, chart);
  platformsOf(map, paths).forEach((stop) => {
    const { path } = stop;
    if (stop.name === 'Rhein-/Neckarstraße') stripes(parts, m, path, stop, BASE);
    const middle = (stop.a + stop.b) / 2;
    const { position: p } = beside(path, middle, 3.4);
    const hasShelter = [...map.shelters.map(([x, z]) => [x, z]), ...map.roofs.map(([ring]) => ring[0])].some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 26);
    const at = path.at(middle);
    if (!hasShelter) shelter(parts, m, models, [p.x, p.z, at.dz, -at.dx, 7, 1.8]);
    group.add(stele(stop, path, models, face, chart, glow), flag(stop, path, models, face));
  });
  group.add(parts.build());
  return { group, setLamps(level) { glow.forEach((f) => { f.emissiveIntensity = 0.12 + level * 0.75; }); m.light.emissiveIntensity = level * 5; m.warm.emissiveIntensity = level * 4; m.tints.forEach((t) => { t.emissiveIntensity = 0.18 + level * 0.75; }); } };
}
