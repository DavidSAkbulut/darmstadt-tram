// Hız sınırları: Rheinstraße raylarında OSM 60 km/h verir; virajlar yarıçaptan hesaplanır,
// Luisenplatz yaya alanı sınırı (25) oyun varsayımıdır.
const STEPS = [15, 20, 25, 30, 40, 50, 60];
const LATERAL = 0.75; // m/s², ayakta yolcu için rahat yanal ivme
const SAMPLE = 5;

const quantize = (kmh) => STEPS.reduce((best, v) => (v <= kmh + 1 ? v : best), STEPS[0]);

export function buildLimits(path, zones, base = 50) {
  const count = Math.floor(path.length / SAMPLE) + 1;
  const raw = Array.from({ length: count }, (_, i) => {
    const s = i * SAMPLE;
    const k = Math.abs(path.curvature(s, 8));
    const curve = k > 1e-4 ? Math.sqrt(LATERAL / k) * 3.6 : 999;
    const zone = zones.filter((z) => s >= z.from && s <= z.to).reduce((m, z) => Math.min(m, z.limit), 60);
    const inZone = zones.some((z) => s >= z.from && s <= z.to);
    return quantize(Math.min(curve, inZone ? zone : base));
  });
  const segments = raw.reduce((acc, limit, i) => {
    const last = acc[acc.length - 1];
    if (last && last.limit === limit) return [...acc.slice(0, -1), { ...last, to: (i + 1) * SAMPLE }];
    return [...acc, { from: i * SAMPLE, to: (i + 1) * SAMPLE, limit }];
  }, []);
  return mergeShort(segments, 70);
}

// Kısa hız artışlarını siler: daha hızlı kısa aralık, komşularının yükseğine (o da yoksa düşüğüne) iner.
// Yavaş aralıklar olduğu gibi kalır, sonuç hiçbir yerde asıl sınırdan yüksek olmaz.
function mergeShort(segments, minLength) {
  let segs = segments;
  for (;;) {
    const lower = (n) => [segs[n - 1], segs[n + 1]].filter((o) => o && o.limit < segs[n].limit);
    const i = segs.findIndex((g, n) => g.to - g.from < minLength && lower(n).length > 0);
    if (i < 0) return segs;
    const limit = Math.max(...lower(i).map((o) => o.limit));
    segs = joinEqual(segs.map((g, n) => (n === i ? { ...g, limit } : g)));
  }
}

const joinEqual = (segs) => segs.reduce((acc, g) => {
  const last = acc[acc.length - 1];
  return last && last.limit === g.limit ? [...acc.slice(0, -1), { ...last, to: g.to }] : [...acc, g];
}, []);

// Sınır, aracın arkası bölgeden çıkana kadar geçerlidir.
export function limitFor(segments, front, length) {
  return segments.filter((g) => g.to > front - length && g.from <= front)
    .reduce((m, g) => Math.min(m, g.limit), 70);
}

export const nextLimit = (segments, front, current) => segments.find((g) => g.from > front && g.limit !== current) ?? null;
