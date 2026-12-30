// Sonderfahrt: sefer yolu, makastan makasa seçilen parçalardan (data/map.json, free) sürüldükçe uzar.
import { Path } from './path.js';
import { buildLimits } from './limits.js';
import { zonesFor } from './route.js';
import { buildSignals } from './signals.js';

export const START = Object.freeze({ edge: 0, stop: 0 }); // Hauptbahnhof, kalkış peronu
export const SIDES = Object.freeze(['left', 'straight', 'right']);
const AHEAD = 340; // metre; yol en az bu kadar ileriye kadar bellidir
const LOCKED = 3; // metre; makasa bundan yakınken yön değişmez
const PROBE = 45; // metre; yönler makastan bu kadar sonra karşılaştırılır
const REACH = 4; // yumuşatma penceresi, metre
const PASSES = 3;
const BEHIND = 90; // metre; ortak ray kesimleri geride yalnız bu kadar aranır
const BEFORE_STOP = 1.5; // durma yeri peronun sonundan bu kadar geridedir
const SAME = 3; // metre; bundan yakın iki durak ya da sinyal aynısıdır

// Ham çizgiyi 1 m arayla örnekler; önek değişmez, yalnız uca yakın noktalar oynar
function resample(raw) {
  const ruler = new Path(raw);
  return Array.from({ length: Math.floor(ruler.length) + 1 }, (_, i) => { const { x, z } = ruler.at(i); return [x, z]; });
}

function average(points) {
  return points.map((_, i) => {
    const r = Math.min(REACH, i, points.length - 1 - i);
    const near = points.slice(i - r, i + r + 1);
    return [0, 1].map((k) => near.reduce((sum, p) => sum + p[k], 0) / near.length);
  });
}

const smooth = (raw) => Array.from({ length: PASSES }).reduce(average, resample(raw));
const join = (net, list) => list.flatMap((e, i) => (i ? net[e].p.slice(1) : net[e].p));

// Bir parçadan sonra gidilebilecek yönler, soldan sağa: [{ edge, side }]
export function choicesAfter(net, edge) {
  const { next } = net[edge];
  if (next.length < 2) return next.map((e) => ({ edge: e, side: 'straight' }));
  const { x, z, dx, dz } = new Path(net[edge].p).at(new Path(net[edge].p).length - 1);
  const lateral = (e) => { const q = new Path(join(net, [e, net[e].next[0]])).at(PROBE); return (q.z - z) * dx - (q.x - x) * dz; };
  const sorted = next.map((e) => ({ edge: e, off: lateral(e) })).sort((a, b) => a.off - b.off);
  const main = sorted.reduce((best, o, i) => (Math.abs(o.off) < Math.abs(sorted[best].off) ? i : best), 0);
  return sorted.map(({ edge: e }, i) => ({ edge: e, side: SIDES[1 + Math.sign(i - main)] }));
}

const pick = (choices, side) => (choices.find((c) => c.side === side) ?? choices.find((c) => c.side === 'straight')).edge;

// Bir yön seçilince sırayla gelinecek duraklar
function leadsTo(net, edge) {
  const names = [];
  for (let e = edge, k = 0; k < 8; k++, e = pick(choicesAfter(net, e), 'straight')) names.push(...net[e].stops.map((x) => x.name));
  return names;
}

// Yönler, adları ayrılan ilk durakla anılır: Luisenplatz iki yönde de varsa sonraki durak yazılır
function nameSides(net, choices) {
  const ways = choices.map((c) => leadsTo(net, c.edge));
  const depth = ways[0].findIndex((_, k) => new Set(ways.map((w) => w[k])).size === ways.length);
  return choices.map((c, i) => ({ ...c, to: ways[i][Math.max(0, depth)] ?? '' }));
}

// Parça listesinden yol, duraklar, sinyaller ve hız sınırları
export function buildPlan(net, list, s = 0) {
  const path = Object.assign(new Path(smooth(join(net, list))), { start: Math.max(0, s - BEHIND) });
  const place = (r) => path.dist[Math.min(path.dist.length - 1, Math.max(0, Math.round(r)))];
  const parts = list.reduce((acc, e) => {
    const from = acc.at(-1)?.to ?? 0;
    return [...acc, { edge: e, from, to: from + new Path(net[e].p).length }];
  }, []);
  const stops = parts.flatMap(({ edge, from }) => net[edge].stops.map((x) => ({ ...x, a: place(from + x.a), b: place(from + x.b), s: place(from + (x.a + x.b) / 2) })));
  const crossings = parts.flatMap(({ edge, from }) => net[edge].x.map(([a, b]) => [place(from + a), place(from + b)]));
  return { list, path, stops, crossings, ends: parts.map((p) => place(p.to)), limits: buildLimits(path, zonesFor({ stops })) };
}

const isLongEnough = ({ path, stops }, s) => path.length - s > AHEAD && stops.filter((x) => x.b > s).length > 1;
function grow(net, list, s) {
  const plan = buildPlan(net, list, s);
  return isLongEnough(plan, s) ? plan : grow(net, [...list, pick(choicesAfter(net, list.at(-1)), 'straight')], s);
}

export const startPlan = (net) => grow(net, [START.edge], net[START.edge].stops[START.stop].b);

// Önümüzdeki makas: { index, distance, options: [{ side, edge, to }], side }; tek yönlü parçalar atlanır
export function switchAhead(net, plan, s) {
  const index = plan.list.findIndex((e, i) => net[e].next.length > 1 && plan.ends[i] > s + LOCKED && i < plan.list.length - 1);
  if (index < 0) return null;
  const options = nameSides(net, choicesAfter(net, plan.list[index]));
  return { index, distance: plan.ends[index] - s, options, side: options.find((o) => o.edge === plan.list[index + 1]).side };
}

// Önümüzdeki makası çevirir; yön yoksa ya da zaten seçiliyse plan aynı kalır
export function choose(net, plan, s, side) {
  const ahead = switchAhead(net, plan, s);
  const option = ahead?.options.find((o) => o.side === side);
  return !option || ahead.side === side ? plan : grow(net, [...plan.list.slice(0, ahead.index + 1), option.edge], s);
}

export const extend = (net, plan, s) => (isLongEnough(plan, s) ? plan : grow(net, plan.list, s));

const freshStop = (x, random) => ({
  name: x.name, target: x.b - BEFORE_STOP, gap: x.gap ?? 0, start: x.a, due: 0, served: false, missed: false, error: null, departed: null, arrived: null,
  waiting: Math.round(4 + random() * 10), leaving: 0, share: x.name === 'Hauptbahnhof' ? 1 : 0.2 + random() * 0.4,
});

// Seferi yeni plana geçirir: geçilen ve hâlâ önümüzde duran durak ve sinyaller olduğu gibi kalır
export function replan(trip, plan, random = Math.random) {
  const stops = plan.stops.map((x) => trip.stops.find((o) => Math.abs(o.target - x.b + BEFORE_STOP) < SAME) ?? freshStop(x, random));
  const first = trip.stops[0].target + 5;
  const signals = buildSignals(plan.crossings.filter(([a]) => a > first), stops.map((x) => x.target)).map((g) => { const old = trip.signals.find((o) => Math.abs(o.s - g.s) < SAME); return old ? { ...old, id: g.id } : g; });
  return { ...trip, stops, signals, limits: plan.limits };
}
