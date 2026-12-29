// Sitedeki hat haritasını data/map.json'dan çizer ve index.html'e yazar: node tools/site_map.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';

const at = (path) => new URL(`../${path}`, import.meta.url);
const VIEW = Object.freeze({ left: -860, top: -560, width: 1960, height: 800 });
const SHARED = 14; // metre; bundan yakınsa iki hat aynı sokaktadır
const MIN_HOUSE = 150; // m²; küçük ekler haritada görünmez
const STOPS = Object.freeze([ // ad, güzergâh, yazının yeri (dx, dy, hiza), telefonda da görünür mü
  ['Hauptbahnhof', 'round', 32, 12, 'start', true], ['Berliner Allee', 'round', 0, 66, 'middle', false], ['Rhein-/Neckarstraße', 'round', 0, 66, 'middle', false],
  ['Luisenplatz', 'round', -4, 66, 'middle', true], ['Schloss', 'round', 30, 62, 'middle', true], ['Kongresszentrum', 'round', 40, -112, 'end', false], ['Schulstraße', '3round', -32, 12, 'end', false], ['Kirschenallee', '3round', 0, -36, 'middle', false],
  ['Kasinostraße', '3round', 0, -36, 'middle', false], ['Klinikum', '3round', 0, -36, 'middle', true], ['Willy-Brandt-Platz', '3round', 34, 12, 'start', false],
]);

// Eberstadt kolu yatık çizilir: solda şehir merkezi, sağda depo
const LONG = Object.freeze({ from: -900, scale: 0.218, middle: 300, height: 540, axis: 290, minHouse: 200, reach: 420 });
const MAIN = ['Lichtenbergschule', 'Schloss', 'Hauptbahnhof', 'Landskronstraße', 'Katharinenstraße', 'Frankenstein'];
// Yatık yazılan adlar: noktaya göre yer ve hizalama; ötekiler eğik yazılır
const LEVEL = Object.freeze({ Schloss: [-22, 9, 'end'], Luisenplatz: [-22, 9, 'end'], Hauptbahnhof: [24, 9, 'start'], 'Berliner Allee': [22, 26, 'start'], Kirche: [10, 46, 'start'], 'Rhein-/Neckarstraße': [16, -56, 'start'] });
const BELOW = ['Eschollbrücker Straße', 'Prinz-Emil-Garten', 'Bessunger Straße', 'Landskronstraße']; // üstlerinden Lichtenbergschule kolu geçer
// Griesheim kolu kuzey yukarıda çizilir. Adların yeri: noktaya göre kayma ve hizalama
const WEST = Object.freeze({ left: -6390, top: -300, scale: 0.334, height: 640, minHouse: 120, reach: 330 });
const WEST_NAMES = Object.freeze({ Hauptbahnhof: [-26, -14, 'end'], 'TZ Rhein Main': [-26, -14, 'end'], 'Maria-Goeppert-Straße': [60, 66, 'middle'], Waldfriedhof: [-6, -40, 'end'], 'Otto-Hesse-Straße': [10, 62, 'middle'], 'Flughafenstraße': [20, 64, 'start'], 'Sankt Stephan': [0, -34, 'middle'], 'Kantstraße': [0, 58, 'middle'], Wagenhalle: [0, 58, 'middle'],
  'Hans-Karl-Platz/Am Markt': [-110, -52, 'start'], 'Platz Bar-le-Duc': [-60, 64, 'start'] });
const FOREST = ['Maria-Goeppert-Straße', 'Waldfriedhof', 'Otto-Hesse-Straße'];
const WEST_MAIN = ['Hauptbahnhof', 'Flughafenstraße', 'Platz Bar-le-Duc'];
const point = ([x, z]) => [Math.round(x - VIEW.left), Math.round(z - VIEW.top)];
const isInside = ([x, y]) => x >= 0 && y >= 0 && x <= VIEW.width && y <= VIEW.height;
const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0)) / 2;

function distance([x, y], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

function simplify(line, tolerance = 1.2) {
  if (line.length < 3) return line;
  const gaps = line.map((p) => distance(p, line[0], line.at(-1)));
  const far = gaps.indexOf(Math.max(...gaps));
  if (gaps[far] <= tolerance) return [line[0], line.at(-1)];
  return [...simplify(line.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(line.slice(far), tolerance)];
}

const draw = (line) => `M${line.map((p) => point(p).join(' ')).join('L')}`;

function sharedParts(line, other) {
  const near = line.map((p) => other.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < SHARED));
  const starts = near.flatMap((is, i) => (is && !near[i - 1] ? [i] : []));
  return starts.map((from) => { const end = near.indexOf(false, from); return line.slice(from, end < 0 ? undefined : end); }).filter((part) => part.length > 15);
}

function build(map) {
  const [two, three] = [map.routes.round, { pts: within(map.routes['3round'].pts) }];
  const houses = map.buildings.map((b) => b.r[0]).filter((ring) => area(ring) > MIN_HOUSE && ring.every((p) => isInside(point(p)))).map((ring) => `${draw(simplify([...ring, ring[0]]).slice(0, -1))}z`).join('');
  const both = sharedParts(three.pts, two.pts).map((part) => draw(simplify(part))).join('');
  const marks = STOPS.map(([name, key, dx, dy, anchor, isMain]) => {
    const route = map.routes[key];
    const stop = route.stops.find((s) => s.name === name);
    if (!stop) throw new Error(`Durak yok: ${name}`);
    const [x, y] = point(spotOf(route, stop.s));
    return `<circle class="stop" cx="${x}" cy="${y}" r="13"/><text${isMain ? '' : ' class="minor"'} x="${x + dx}" y="${y + dy}" text-anchor="${anchor}">${name}</text>`;
  }).join('');
  return `<svg class="map" viewBox="0 0 ${VIEW.width} ${VIEW.height}" role="img" aria-labelledby="map-title"><title id="map-title">Linie 2, Linie 3</title>`
    + `<path class="houses" d="${houses}"/><path class="line line-3" d="${draw(simplify(three.pts))}"/><path class="line line-3 is-shared" d="${both}"/><path class="line" d="${draw(simplify(two.pts))}"/>${marks}</svg>`;
}

// Durağın güzergâhtaki yeri; seyrek örneklenmiş hatta da doğrudur
const spotOf = (route, s) => { const { x, z } = new Path(route.pts).at(s); return [x, z]; };
// Şehir haritasının kenarında kesilen hat
const within = (line) => line.slice(0, line.findIndex((p, i) => i > 0 && !isInside(point(p))));

const turned = ([x, z]) => [Math.round((z - LONG.from) * LONG.scale * 10) / 10, Math.round((LONG.axis - (x - LONG.middle) * LONG.scale) * 10) / 10];
const path = (line) => `M${line.map((p) => turned(p).join(' ')).join('L')}`;

function buildLong(map) {
  const { '1out': one, '7out': seven } = map.routes;
  const near = [...one.pts, ...seven.pts].filter((_, i) => i % 20 === 0);
  const houses = map.buildings.map((b) => b.r[0]).filter((ring) => ring[0][1] > LONG.from && area(ring) > LONG.minHouse && near.some((p) => Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]) < LONG.reach))
    .map((ring) => `${path(simplify([...ring, ring[0]], 4).slice(0, -1))}z`).join('');
  const north = seven.stops.slice(0, seven.stops.findIndex((s) => s.name === 'Rhein-/Neckarstraße')).map((s) => ({ ...s, route: seven }));
  const south = one.stops.slice(one.stops.findLastIndex((s) => s.name === 'Rhein-/Neckarstraße'));
  const list = [...one.stops.slice(0, 2).map((s) => ({ ...s, route: one })), ...north, ...south.map((s) => ({ ...s, route: one }))]
    .filter((s, i, all) => all.findIndex((o) => o.name === s.name) === i);
  const marks = list.map(({ name, s, route }) => {
    const [x, y] = turned(spotOf(route, s));
    const [dx, dy, anchor] = LEVEL[name] ?? [];
    const tilt = BELOW.includes(name) ? `transform="translate(${x + 2} ${y + 40}) rotate(38)"` : `transform="translate(${x + 6} ${y - 20}) rotate(-38)"`;
    const spot = anchor ? `x="${x + dx}" y="${y + dy}" text-anchor="${anchor}"` : tilt;
    return `<circle class="stop" cx="${x}" cy="${y}" r="9"/><text${MAIN.includes(name) ? '' : ' class="minor"'} ${spot}>${name}</text>`;
  }).join('');
  return `<svg class="map map-long" viewBox="0 0 1960 ${LONG.height}" role="img" aria-labelledby="long-title"><title id="long-title">Linie 1, Linie 7: ${list.map((s) => s.name).join(', ')}</title>`
    + `<path class="houses" d="${houses}"/><path class="line line-7" d="${path(simplify(seven.pts, 3))}"/><path class="line line-1" d="${path(simplify(one.pts, 3))}"/>${marks}</svg>`;
}

const placed = ([x, z]) => [Math.round((x - WEST.left) * WEST.scale * 10) / 10, Math.round((z - WEST.top) * WEST.scale * 10) / 10];
const trace = (line) => `M${line.map((p) => placed(p).join(' ')).join('L')}`;

function buildWest(map) {
  const { '9round': nine, '10round': ten } = map.routes;
  const near = ten.pts.filter((_, i) => i % 20 === 0);
  const houses = map.buildings.map((b) => b.r[0]).filter((ring) => ring[0][0] < VIEW.left + 260 && area(ring) > WEST.minHouse && near.some((p) => Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]) < WEST.reach))
    .map((ring) => `${trace(simplify([...ring, ring[0]], 2).slice(0, -1))}z`).join('');
  const once = (stops) => stops.filter((s, i, all) => all.findIndex((o) => o.name === s.name) === i);
  const forest = once(nine.stops).filter(({ name }) => FOREST.includes(name)).map((s) => ({ ...s, route: nine })); // burada yalnız Linie 9 durur
  const [first, second, ...rest] = once(ten.stops).map((s) => ({ ...s, route: ten }));
  const list = [first, second, ...forest, ...rest];
  const far = nine.pts.filter(([x]) => x < ten.pts[0][0] + 160);
  const marks = list.map(({ name, s, route }) => {
    const [x, y] = placed(spotOf(route, s));
    const [dx, dy, anchor] = WEST_NAMES[name];
    return `<circle class="stop" cx="${x}" cy="${y}" r="10"/><text${WEST_MAIN.includes(name) ? '' : ' class="minor"'} x="${x + dx}" y="${y + dy}" text-anchor="${anchor}">${name.split('/Am')[0]}</text>`;
  }).join('');
  return `<svg class="map map-west" viewBox="0 0 1960 ${WEST.height}" role="img" aria-labelledby="west-title"><title id="west-title">Linie 9, Linie 10: ${list.map((s) => s.name).join(', ')}</title>`
    + `<path class="houses" d="${houses}"/><path class="line line-9" d="${trace(simplify(far, 2))}"/><path class="line line-10" d="${trace(simplify(ten.pts, 2))}"/>${marks}</svg>`;
}

const page = readFileSync(at('index.html'), 'utf8');
const map = JSON.parse(readFileSync(at('data/map.json'), 'utf8'));
const drawn = [[/<svg class="map"[\s\S]*?<\/svg>/, build], [/<svg class="map map-long"[\s\S]*?<\/svg>/, buildLong], [/<svg class="map map-west"[\s\S]*?<\/svg>/, buildWest]].reduce((text, [old, make]) => {
  if (!old.test(text)) throw new Error('index.html içinde harita bulunamadı');
  return text.replace(old, () => make(map));
}, page);
writeFileSync(at('index.html'), drawn);
