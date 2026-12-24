// Hat ekseni: noktalar üzerinde metre cinsinden konum sorgusu. x = doğu, z = güney.
export class Path {
  constructor(points) {
    if (!Array.isArray(points) || points.length < 2) throw new Error('Path en az iki nokta ister');
    this.points = points;
    this.dist = points.reduce((acc, p, i) => {
      acc.push(i === 0 ? 0 : acc[i - 1] + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]));
      return acc;
    }, []);
    this.length = this.dist[this.dist.length - 1];
  }

  indexAt(s) {
    let lo = 0;
    let hi = this.dist.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.dist[mid] <= s) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  // Uçların dışında doğrusal devam eder.
  at(s) {
    const i = this.indexAt(s);
    const [a, b] = [this.points[i], this.points[i + 1]];
    const len = this.dist[i + 1] - this.dist[i] || 1;
    const t = (s - this.dist[i]) / len;
    const dx = (b[0] - a[0]) / len;
    const dz = (b[1] - a[1]) / len;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx, dz };
  }

  // İşaretli eğrilik (1/m), artı = sağa.
  curvature(s, span = 6) {
    const a = this.at(Math.max(0, s - span));
    const b = this.at(Math.min(this.length, s + span));
    const cross = a.dx * b.dz - a.dz * b.dx;
    const dot = a.dx * b.dx + a.dz * b.dz;
    return Math.atan2(cross, dot) / (2 * span);
  }
}
