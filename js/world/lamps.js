import * as THREE from 'three';

const LIFT = 0.008; // metre; lamba gövdenin bu kadar önünde durur
const [COLS, ROWS] = [10, 5];
const STEEP = 0.14; // komşu iki nokta arasında bundan büyük sıçrama gövdenin kenarıdır, metre

const corner = (position, i) => [position.getX(i), position.getY(i), position.getZ(i)];

function trianglesOf(geometry, [x0, x1, y0, y1], sign) {
  const { position } = geometry.attributes;
  const at = geometry.index ? (i) => geometry.index.getX(i) : (i) => i;
  const count = geometry.index?.count ?? position.count;
  const found = [];
  for (let i = 0; i < count; i += 3) {
    const t = [0, 1, 2].map((k) => corner(position, at(i + k)));
    const [xs, ys] = [t.map((p) => p[0]), t.map((p) => p[1])];
    if (Math.max(...xs) < x0 || Math.min(...xs) > x1 || Math.max(...ys) < y0 || Math.min(...ys) > y1 || t.every((p) => p[2] * sign <= 0)) continue;
    found.push(t);
  }
  return found;
}

// Gövdenin bir noktadaki en dış yüzü
function surfaceAt(x, y, triangles, sign) {
  let best = -Infinity;
  for (const [a, b, c] of triangles) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area;
    const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
    if (u < 0 || v < 0 || u + v > 1) continue;
    best = Math.max(best, sign * (a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])));
  }
  return best;
}

// Lamba camı gövdenin eğimini izler; gövdenin dışına taşan kısmı kesilir.
export function lampPatches(geometries, [x, y, z], width, height) {
  const sign = Math.sign(z);
  const vertices = [];
  for (const side of [-1, 1]) {
    const [x0, y0] = [side * x - width / 2, y - height / 2];
    const triangles = geometries.flatMap((g) => trianglesOf(g, [x0, x0 + width, y0, y0 + height], sign));
    const grid = Array.from({ length: ROWS + 1 }, (_, r) => Array.from({ length: COLS + 1 }, (__, c) => {
      const [px, py] = [x0 + (c * width) / COLS, y0 + (r * height) / ROWS];
      return [px, py, surfaceAt(px, py, triangles, sign)];
    }));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const quad = [grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]];
      const depths = quad.map((p) => p[2]);
      if (Math.min(...depths) === -Infinity || Math.max(...depths) - Math.min(...depths) > STEEP) continue;
      const order = sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      order.forEach((k) => vertices.push(quad[k][0], quad[k][1], sign * (quad[k][2] + LIFT)));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}
