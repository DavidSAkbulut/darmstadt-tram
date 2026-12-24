// Sitedeki hat haritasını data/map.json'dan çizer ve index.html'e yazar: node tools/site_map.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const at = (path) => new URL(`../${path}`, import.meta.url);
const VIEW = Object.freeze({ left: -860, top: -560, width: 1960, height: 800 });
const SHARED = 14; // metre; bundan yakınsa iki hat aynı sokaktadır
const MIN_HOUSE = 150; // m²; küçük ekler haritada görünmez
const STOPS = Object.freeze([ // ad, güzergâh, yazının yeri (dx, dy, hiza), telefonda da görünür mü
  ['Hauptbahnhof', 'round', 32, 12, 'start', true], ['Berliner Allee', 'round', 0, 66, 'middle', false], ['Rhein-/Neckarstraße', 'round', 0, 66, 'middle', false],
  ['Luisenplatz', 'round', -4, 66, 'middle', true], ['Schloss', 'round', 100, 72, 'middle', true], ['Kirschenallee', '3round', 0, -36, 'middle', false],
  ['Kasinostraße', '3round', 0, -36, 'middle', false], ['Klinikum', '3round', 0, -36, 'middle', true], ['Willy-Brandt-Platz', '3round', 34, 12, 'start', false],
]);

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
  return starts.map((from) => { const end = near.indexOf(false, from); return line.slice(from, end < 0 ? undefined : end); }).filter((part) => part.length > 30);
}

function build(map) {
  const [two, three] = [map.routes.round, map.routes['3round']];
  const houses = map.buildings.map((b) => b.r[0]).filter((ring) => area(ring) > MIN_HOUSE && ring.every((p) => isInside(point(p)))).map((ring) => `${draw(simplify([...ring, ring[0]]).slice(0, -1))}z`).join('');
  const both = sharedParts(three.pts, two.pts).map((part) => draw(simplify(part))).join('');
  const marks = STOPS.map(([name, key, dx, dy, anchor, isMain]) => {
    const route = map.routes[key];
    const stop = route.stops.find((s) => s.name === name);
    if (!stop) throw new Error(`Durak yok: ${name}`);
    const [x, y] = point(route.pts[Math.min(route.pts.length - 1, Math.round(stop.s))]);
    return `<circle class="stop" cx="${x}" cy="${y}" r="13"/><text${isMain ? '' : ' class="minor"'} x="${x + dx}" y="${y + dy}" text-anchor="${anchor}">${name}</text>`;
  }).join('');
  return `<svg class="map" viewBox="0 0 ${VIEW.width} ${VIEW.height}" role="img" aria-labelledby="map-title"><title id="map-title">Linie 2, Linie 3</title>`
    + `<path class="houses" d="${houses}"/><path class="line line-3" d="${draw(simplify(three.pts))}"/><path class="line line-3 is-shared" d="${both}"/><path class="line" d="${draw(simplify(two.pts))}"/>${marks}</svg>`;
}

const page = readFileSync(at('index.html'), 'utf8');
const old = /<svg class="map"[\s\S]*?<\/svg>/;
if (!old.test(page)) throw new Error('index.html içinde harita bulunamadı');
const svg = build(JSON.parse(readFileSync(at('data/map.json'), 'utf8')));
writeFileSync(at('index.html'), page.replace(old, () => svg));
