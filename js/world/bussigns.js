import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FONT, textTexture } from './text.js';

// Otobüslerin hattı ve hedefi: iki normal, bir körüklü, sonra ilk normal otobüsün gövdesiyle giden Betty. Yerler gövde parçasının ortasına göre metre: [x, y, z, genişlik, yükseklik]
const BODIES = Object.freeze([
  { line: 'D', end: 'Akbulut', front: [0, 2.68, -6.03, 2.1, 0.44], side: [1.285, 2.68, -3, 1.3, 0.28], rear: [0.35, 2.68, 6.15, 1.15, 0.27] },
  { line: 'S', end: 'Akbulut', front: [0, 2.66, -4.98, 2.1, 0.42], side: [1.275, 2.64, -1.6, 1.13, 0.27], rear: [0, 2.6, 5.12, 1.17, 0.29] },
  { line: 'A', end: 'DavidSAkbulut', front: [0, 2.54, -4.83, 2, 0.4], side: [1.285, 2.6, -2.3, 1.24, 0.26], rear: [0, 2.59, 4.15, 1.24, 0.29] },
]);
export const BETTY = BODIES.length;
const SIGNS = Object.freeze([...BODIES, { ...BODIES[0], line: 'B', end: 'Betty', short: 'Betty' }]);
const TURN = Object.freeze({ front: Math.PI, side: Math.PI / 2, rear: 0 });
const LED = '#ffa62b';
const SHORT = 'DSA'; // arka tabelada hedefin kısası
const ROW = 136; // dokuda bir tabelanın boyu, piksel; üstte ön ve yan, altta arka

function draw(c, w, h, { line, end }, top) {
  c.setTransform(1, 0, 0, 1, 0, top);
  c.fillStyle = '#060606'; c.fillRect(0, 0, w, h);
  c.fillStyle = LED; c.textBaseline = 'middle';
  c.font = `700 ${h * 1.12}px ${FONT}`; c.textAlign = 'center'; c.fillText(line, h * 0.62, h * 0.56);
  c.font = `600 ${h * 0.74}px ${FONT}`; c.fillText(end, (w + h * 1.25) / 2, h * 0.55, w - h * 1.6);
}

function board([x, y, z, width, height], side) {
  const plane = new THREE.PlaneGeometry(width, height).rotateY(TURN[side]).translate(x, y, z);
  const { uv } = plane.attributes;
  const low = side === 'rear' ? 0 : 0.5;
  plane.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: uv.count }, (_, i) => [uv.getX(i), low + uv.getY(i) / 2]).flat(), 2));
  return plane;
}

// Otobüs modelinin istenen yüzlerdeki tabelaları: { geometry, material }
export function busSign(model, sides = Object.keys(TURN)) {
  const sign = SIGNS[model];
  const map = textTexture(640, ROW * 2, (c, w) => { draw(c, w, ROW, sign, 0); draw(c, w, ROW, { ...sign, end: sign.short ?? SHORT }, ROW); });
  return {
    geometry: mergeGeometries(sides.map((side) => board(sign[side], side))),
    material: new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 0.4 }),
  };
}
