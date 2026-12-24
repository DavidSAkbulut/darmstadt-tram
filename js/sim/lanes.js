// Şeritlerin ortak yol parçaları: birleşen ya da üst üste giden şeritlerde araçlar tek sıra gibi davranır.
const STEP = 2;
const NEAR = 2.4; // bundan yakın iki şerit aynı yolu kullanır, metre
const CELL = 4;
const SAME_WAY = 0.6;
const LEVEL = 2; // metre; tünel ile üstündeki yol ayrı sayılır

const range = (n) => Array.from({ length: n }, (_, i) => i);

export function heightAt(lane, s) {
  if (!lane.y) return 0;
  const f = Math.max(0, Math.min(1, s / lane.path.length)) * (lane.y.length - 1);
  const i = Math.min(lane.y.length - 2, Math.floor(f));
  return lane.y[i] + (lane.y[i + 1] - lane.y[i]) * (f - i);
}

const samplesOf = (lane, li) => range(Math.floor(lane.path.length / STEP) + 1).map((i) => ({ li, s: i * STEP, y: heightAt(lane, i * STEP), ...lane.path.at(i * STEP) }));

function gridOf(samples) {
  const grid = new Map();
  samples.forEach((p) => {
    const key = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(p);
  });
  return grid;
}

// Bir noktaya yakın, aynı yöne giden öteki şeritler: Map(şerit -> en yakın örnek)
function neighbours(p, grid) {
  const found = new Map();
  const [cx, cz] = [Math.floor(p.x / CELL), Math.floor(p.z / CELL)];
  for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) for (const o of grid.get(`${cx + i},${cz + k}`) ?? []) {
    if (o.li <= p.li || Math.abs(o.y - p.y) > LEVEL || o.dx * p.dx + o.dz * p.dz < SAME_WAY) continue;
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    if (d < NEAR && d < (found.get(o.li)?.d ?? Infinity)) found.set(o.li, { d, s: o.s });
  }
  return found;
}

function linksOf(samples, grid) {
  const [open, done] = [new Map(), []];
  for (const p of samples) {
    const found = neighbours(p, grid);
    for (const [li, link] of open) if (!found.has(li)) { done.push(link); open.delete(li); }
    for (const [li, { s }] of found) open.set(li, { ...(open.get(li) ?? { li, from: p.s, otherFrom: s }), to: p.s, otherTo: s });
  }
  return [...done, ...open.values()];
}

// links: [{li, from, to, otherFrom, otherTo}] bu şerit ile öteki şeridin ortak parçası
export function linkLanes(lanes) {
  const samples = lanes.map(samplesOf);
  const grid = gridOf(samples.flat());
  // Her çift bir kez ölçülür, karşısına aynası yazılır; iki şerit sıra konusunda hep anlaşır
  const links = samples.map((list) => linksOf(list, grid));
  const mirrored = links.flatMap((list, li) => list.map((l) => ({ owner: l.li, li, from: l.otherFrom, to: l.otherTo, otherFrom: l.from, otherTo: l.to })));
  return lanes.map((lane, i) => ({ ...lane, links: [...links[i], ...mirrored.filter((l) => l.owner === i)] }));
}
