import * as THREE from 'three';
import { signedArea } from './geo.js';
import { textTexture } from './text.js';

// İki uç yapının ortak duvar, taş ve çatı parçaları
export const std = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

// Cephe dokusu ve yalnız camların geceleri ışıdığı ikinci doku. draw(c, pane) camları pane ile çizer.
export function facade(width, height, draw, repeat = false) {
  const panes = [];
  const map = textTexture(width, height, (c) => draw(c, (x, y, w, h) => { c.fillStyle = '#232c33'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(150,175,190,.22)'; c.fillRect(x, y, w, h * 0.45); panes.push([x, y, w, h]); }));
  const glow = textTexture(width, height, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, width, height); panes.forEach(([x, y, w, h], i) => { c.fillStyle = i % 5 === 3 ? '#1a130a' : '#ffc98a'; c.fillRect(x, y, w, h); }); });
  if (repeat) [map, glow].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
  return std(0xffffff, 0.85, { map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0 });
}

export const speckle = (c, w, h, n, alpha) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? `rgba(40,34,24,${alpha})` : `rgba(255,246,225,${alpha})`; c.fillRect((i * 97.3) % w, (i * 61.7) % h, 6 + (i % 5) * 7, 3 + (i % 3) * 4); } };
export const stones = (c, w, h, course) => { c.strokeStyle = 'rgba(60,50,34,.28)'; c.lineWidth = 1.5; for (let y = 0, k = 0; y < h; y += course, k++) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); for (let x = (k % 2) * course; x < w; x += course * 2.1) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + course); c.stroke(); } } };

// Dört köşesi içeri çekilen çatı katmanı (mansart)
export function hipLayer(w0, d0, y0, w1, d1, y1) {
  const at = (w, d, y) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => new THREE.Vector3(x / 2, y, z / 2));
  const [a, b] = [at(w0, d0, y0), at(w1, d1, y1)];
  const p = a.flatMap((v, i) => { const j = (i + 1) % 4; return [v, b[i], a[j], a[j], b[i], b[j]]; });
  const g = new THREE.BufferGeometry().setFromPoints(p);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap((v) => [v.x, v.y]), 2));
  g.computeVertexNormals();
  return g;
}

export const wall = (w, h, u, v) => { const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v); return g; };

// Halkanın köşelerini içeri kaydırır; nokta sayısı değişmez
export function inset(ring, d) {
  const n = ring.length; const sign = signedArea(ring) > 0 ? 1 : -1;
  const normal = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(-(q[1] - p[1]) / l) * sign, ((q[0] - p[0]) / l) * sign]; };
  return ring.map((p, i) => {
    const [a, b] = [normal(ring[(i + n - 1) % n], p), normal(p, ring[(i + 1) % n])];
    const k = Math.min(2, 1 / Math.max(0.35, (1 + a[0] * b[0] + a[1] * b[1]) / 2)) * d * 0.5;
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
}

// Halkadan plaka, dışa bakan kenarlar ve yönü düzeltilmiş halka
export const flat = (ring, depth) => new THREE.ExtrudeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))), { depth, bevelEnabled: false }).rotateX(-Math.PI / 2);
export const edges = (ring) => ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, l, nx: (q[1] - p[1]) / l, nz: -(q[0] - p[0]) / l }; });
export const outward = (ring) => (signedArea(ring) > 0 ? ring : [...ring].reverse());
