// Rayların üstüne eşya konmasın diye: nokta, hatların hepsinden yeterince uzakta mı
const SPACING = 2; // metre; rayın örneklenme aralığı

export function clearOf(paths, gap) {
  const cell = (v) => Math.floor(v / gap);
  const points = paths.flatMap((path) => Array.from({ length: Math.floor(path.length / SPACING) }, (_, i) => path.at(i * SPACING)));
  const cells = Map.groupBy(points, (p) => `${cell(p.x)},${cell(p.z)}`);
  const around = (x, z) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => cells.get(`${cell(x) + i},${cell(z) + j}`) ?? []));
  return (x, z) => around(x, z).every((p) => Math.hypot(p.x - x, p.z - z) > gap);
}
