// Bütün hatların ağ haritasını oyunun güzergâhlarından çizer ve index.html'e yazar: node tools/net_map.mjs
// Linie 11 kurgudur; yalnız burada resim olarak durur, oyunun dosyaları bu sayfadan yüklenmez.
import { readFileSync, writeFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const VIEW = Object.freeze({ width: 1960, height: 1650 });
// Merkez büyük, dış kollar kısa çizilir: [oyundaki metre, haritadaki yer]
const ACROSS = Object.freeze([[-6400, 40], [-3800, 545], [-900, 790], [1300, 1690]]);
const DOWN = Object.freeze([[-620, 90], [250, 500], [2450, 860], [7500, 1610]]);
const GAP = 10; // yan yana giden iki hattın arası
const SMOOTH = 14; // metre; bundan küçük kıvrımlar ağ haritasında görünmez
// slot: demetteki yer; turn: güzergâh ters yönde çizilir ki yan yana giden hatlar birbirini kesmesin
const LINES = Object.freeze([
  { n: 10, key: '10out', slot: 1, turn: true, ends: 'Hauptbahnhof – Griesheim' },
  { n: 9, key: '9out', slot: 0, turn: true, ends: 'Schloss – Griesheim' },
  { n: 3, key: '3out', slot: 2, ends: 'Hauptbahnhof – Lichtenbergschule' },
  { n: 7, key: '7out', slot: -1, ends: 'Lichtenbergschule – Eberstadt' },
  { n: 11, key: '11out', slot: 1, ends: 'Hauptbahnhof – Pfungstadt' },
  { n: 1, key: '1out', slot: 0, ends: 'Hauptbahnhof – Eberstadt' },
  { n: 2, key: 'out', slot: -1, ends: 'Hauptbahnhof – Schloss' },
]);
const ORDER = [1, 2, 3, 7, 9, 10, 11];
const MAIN = ['Hauptbahnhof', 'Schloss', 'Lichtenbergschule', 'Platz Bar-le-Duc', 'Katharinenstraße', 'Frankenstein', 'Pfungstadt Bahnhof'];
// Adın yeri: noktaya göre kayma, hizalama ve eğim; yazılmayanlar noktanın sağındadır
const LEFT = [-32, 10, 'end'];
const TILT = [4, -26, 'start', -50];
const DROP = [-2, 44, 'start', 50];
const group = (names, spot) => Object.fromEntries(names.map((name) => [name, spot]));
const NAMES = Object.freeze({
  ...group(['Platz Bar-le-Duc', 'Hans-Karl-Platz/Am Markt', 'Wagenhalle', 'Kantstraße', 'Sankt Stephan', 'Flughafenstraße'], TILT),
  ...group(['Otto-Hesse-Straße', 'Waldfriedhof', 'Maria-Goeppert-Straße', 'TZ Rhein Main'], DROP),
  ...group(['Eschollbrücker Straße', 'Prinz-Emil-Garten', 'Bessunger Straße', 'Landskronstraße', 'Hauptbahnhof', 'Pfungstadt Bahnhof'], LEFT),
  ...group(['Kirschenallee', 'Kasinostraße', 'Klinikum'], TILT),
  'Berliner Allee': [0, 62, 'middle'], 'Rhein-/Neckarstraße': [-60, -50, 'middle'], 'Thüringer Straße': [-8, -26, 'end'], 'Walther-Rathenau-Straße': [-22, -14, 'end'], 'Eberstadt Bahnhof': [-32, 2, 'end'], Luisenplatz: [0, 66, 'middle'],
});
const LEGEND = Object.freeze({ x: 40, y: 730, step: 86 });

function along(marks, v) {
  const i = Math.max(1, marks.findIndex(([from], k) => k > 0 && v <= from));
  const [[a, p], [b, q]] = [marks[i - 1], marks[i]];
  return p + ((v - a) / (b - a)) * (q - p);
}
const point = ([x, z]) => [along(ACROSS, x), along(DOWN, z)];
const round = (v) => Math.round(v * 10) / 10;
const draw = (line) => `M${line.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}`;

function distance([x, y], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

function simplify(line, tolerance) {
  if (line.length < 3) return line;
  const gaps = line.map((p) => distance(p, line[0], line.at(-1)));
  const far = gaps.indexOf(Math.max(...gaps));
  if (gaps[far] <= tolerance) return [line[0], line.at(-1)];
  return [...simplify(line.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(line.slice(far), tolerance)];
}

const normal = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; };

// Çizgiyi yana kaydırır; köşede iki kenarın ortak dikmesi kullanılır.
function shifted(line, off) {
  return line.map((p, i) => {
    const before = normal(line[Math.max(0, i - 1)], line[Math.max(1, i)]);
    const after = normal(line[Math.min(i, line.length - 2)], line[Math.min(i + 1, line.length - 1)]);
    const [x, y] = [before[0] + after[0], before[1] + after[1]];
    const k = off * Math.min(1.6, 2 / (x * x + y * y || 1));
    return [p[0] + x * k, p[1] + y * k];
  });
}

function nearest(line, spot) {
  return line.slice(1).map((b, i) => {
    const a = line[i];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const k = Math.max(0, Math.min(1, ((spot[0] - a[0]) * dx + (spot[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return [a[0] + k * dx, a[1] + k * dy];
  }).reduce((best, p) => (Math.hypot(p[0] - spot[0], p[1] - spot[1]) < Math.hypot(best[0] - spot[0], best[1] - spot[1]) ? p : best));
}

function layout(line, maps) {
  const route = (line.n === 11 ? maps.fiction : maps.real).routes[line.key];
  const track = new Path(route.pts);
  const end = route.stops.find((stop) => stop.name === route.stops.at(-1).name).s; // son duraktan sonraki dönüş halkası çizilmez
  const pts = Array.from({ length: Math.floor((end - route.stops[0].s) / 8) + 1 }, (_, i) => { const p = track.at(route.stops[0].s + i * 8); return [p.x, p.z]; });
  const smooth = simplify(pts, SMOOTH).map(point);
  const drawn = shifted(smooth, line.slot * GAP * (line.turn ? -1 : 1));
  const stops = route.stops.filter((s, i, all) => all.findIndex((o) => o.name === s.name) === i).map(({ name, s }) => { const p = track.at(s); return { name, spot: nearest(drawn, point([p.x, p.z])) }; });
  return { ...line, drawn, stops };
}

// Aynı adlı durak bütün hatların üstünden geçen tek bir çubuktur.
function stations(lines) {
  const names = [...new Set(lines.flatMap((l) => l.stops.map((s) => s.name)))];
  return names.map((name) => {
    const spots = lines.flatMap((l) => l.stops.filter((s) => s.name === name).map((s) => s.spot));
    const pairs = spots.flatMap((a) => spots.map((b) => ({ a, b, d: Math.hypot(a[0] - b[0], a[1] - b[1]) })));
    const { a, b } = pairs.reduce((best, p) => (p.d > best.d ? p : best));
    return { name, a, b, middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
  });
}

function label({ name, middle: [x, y] }) {
  const [dx, dy, anchor, tilt] = NAMES[name] ?? [28, 10, 'start'];
  const spot = tilt ? `transform="translate(${round(x + dx)} ${round(y + dy)}) rotate(${tilt})"` : `x="${round(x + dx)}" y="${round(y + dy)}"`;
  return `<text${MAIN.includes(name) ? '' : ' class="minor"'} ${spot} text-anchor="${anchor}">${name.split('/Am')[0]}</text>`;
}

const badge = ({ n, ends }, i) => {
  const y = LEGEND.y + i * LEGEND.step;
  return `<g class="key"><rect class="badge badge-${n}" x="${LEGEND.x}" y="${y}" width="92" height="66" rx="12"/><text class="number" x="${LEGEND.x + 46}" y="${y + 47}" text-anchor="middle">${n}</text>`
    + `<text x="${LEGEND.x + 116}" y="${y + 46}">${ends}</text>${n === 11 ? `<text class="note" x="${LEGEND.x + 116}" y="${y + 100}" data-i="netFiction">erfunden, noch in Erprobung</text>` : ''}</g>`;
};

function build(maps) {
  const lines = LINES.map((line) => layout(line, maps));
  const stops = stations(lines);
  const bars = (kind) => `<path class="${kind}" d="${stops.map(({ a, b }) => draw([a, [b[0] + 0.1, b[1]]])).join('')}"/>`;
  return `<svg class="map map-net" viewBox="0 0 ${VIEW.width} ${VIEW.height}" role="img" aria-labelledby="net-title"><title id="net-title">${ORDER.map((n) => `Linie ${n}: ${LINES.find((l) => l.n === n).ends}`).join('; ')}</title>`
    + lines.map((l) => `<path class="line line-${l.n}" d="${draw(l.drawn)}"/>`).join('') + bars('bar-out') + bars('bar-in') + stops.map(label).join('')
    + ORDER.map((n, i) => badge(LINES.find((l) => l.n === n), i)).join('') + '</svg>';
}

const page = readFileSync(at('index.html'), 'utf8');
const old = /<svg class="map map-net"[\s\S]*?<\/svg>/;
if (!old.test(page)) throw new Error('index.html içinde ağ haritasının yeri yok');
writeFileSync(at('index.html'), page.replace(old, () => build({ real: read('data/map.json'), fiction: read('experimental/11/map.json') })));
