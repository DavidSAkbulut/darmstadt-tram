// Linie 11 yolundaki üç benzin istasyonu: Reuterallee (mavi), Walther-Rathenau-Straße (sarı) ve Pfungstadt garının yanı (sarı).
// Biçimleri haritadan ve sokak görüntüsünden, ad ve marka yoktur.
import * as THREE from 'three';
import { canopy, glow, island, materials, shop } from '../../js/world/fuel.js';
import { outward } from '../../js/world/masonry.js';
import { Parts } from '../../js/world/parts.js';

const YELLOW = Object.freeze({ fascia: '#f2b90f', stripe: '#d9361f', ink: '#1d1d1b', board: '#1d1d1b', pump: '#f2b90f', shop: '#d9361f', white: 0xeceae4, title: ['Tankstelle', 'Shop · Autowäsche'] });
const BLUE = Object.freeze({ fascia: '#2468b4', stripe: '#8cc4ec', ink: '#ffffff', board: '#1b57a0', pump: '#2468b4', shop: '#2468b4', white: 0xe9ecee, title: ['Tankstelle', 'Shop · Service'] });
// roof: saçak, walls: market, street: caddeye bakan yön, pumps: pompa adaları, prices: fiyat direği
export const STATIONS = Object.freeze([
  {
    theme: BLUE, street: [-0.86, -0.51], prices: [-33.3, 5585], pumps: [[-31.2, 5594.8], [-26, 5597.8]],
    roof: [[-20.7, 5595.7], [-32.3, 5589.1], [-36.8, 5596.6], [-25.4, 5603.5]],
    walls: [[-8.3, 5576.8], [-19, 5577.5], [-17.9, 5596], [-16, 5595.9], [-15.4, 5606.7], [-6.5, 5606.2]],
  },
  {
    theme: YELLOW, street: [-0.99, 0.13], prices: [-455.5, 6171.5], pumps: [[-457.2, 6145], [-455.8, 6156]],
    roof: [[-453.4, 6134.7], [-459.1, 6139.3], [-463.3, 6142.6], [-461.1, 6160.4], [-456.5, 6162.4], [-449.4, 6165.5]],
    walls: [[-444.7, 6133.9], [-443.3, 6145.4], [-441.9, 6156.6], [-440.9, 6164.3], [-449.4, 6165.5], [-453.4, 6134.7]],
  },
  {
    theme: YELLOW, street: [-0.399, -0.917], prices: [-2364.2, 7318.6], pumps: [[-2354.2, 7317.3], [-2350.9, 7324.8]],
    roof: [[-2343.3, 7324.8], [-2355.7, 7330.2], [-2361.7, 7316.4], [-2349.3, 7311]],
    walls: [[-2343.3, 7324.8], [-2341.1, 7323.8], [-2336.5, 7334.3], [-2353.7, 7341.9], [-2354.7, 7339.8], [-2359, 7341.7], [-2362.7, 7333.3], [-2355.7, 7330.2]],
  },
]);

const priceFace = (turn) => new THREE.PlaneGeometry(1.8, 4.5).translate(0, 2.8, 0.2).rotateY(turn);

function station({ theme, roof, walls, street, pumps, prices }) {
  const [parts, m] = [new Parts(), materials(theme)];
  canopy(parts, m, outward(roof));
  pumps.forEach(([x, z]) => { parts.at(x, 0, z, ...street); island(parts, m); });
  shop(parts, m, outward(walls), street);
  parts.at(prices[0], 0, prices[1], -street[1], street[0]).box(m.blue, 1.9, 5.2, 0.36, 0, 2.6, 0);
  for (const turn of [0, Math.PI]) parts.add(m.price, priceFace(turn));
  return { group: parts.build(), m };
}

export function buildTankstelle() {
  const [group, all] = [new THREE.Group(), STATIONS.map(station)];
  all.forEach((x) => group.add(x.group));
  return { group, setLamps(level) { all.forEach((x) => glow(x.m, level)); } };
}
