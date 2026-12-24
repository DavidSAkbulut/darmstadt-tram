// Yaya turu: gidiş ve dönüş yan yana iki çizgidir, uçlarda yarım daireyle dönülür.
const TURN = 0.45; // metre: dönüşün yarıçapı

export const strollLength = ([x0, z0, x1, z1]) => 2 * Math.hypot(x1 - x0, z1 - z0) + 2 * Math.PI * TURN;

// way: baştan beri yürünen yol. Yer ve gidilen yön (birim) döner.
export function strollAt(line, way) {
  const [x0, z0, x1, z1] = line;
  const l = Math.hypot(x1 - x0, z1 - z0);
  const [ux, uz] = [(x1 - x0) / l, (z1 - z0) / l];
  const arc = Math.PI * TURN;
  const half = l + arc;
  const d = way % (2 * half);
  const isBack = d >= half;
  const e = isBack ? d - half : d;
  const turn = Math.max(0, e - l) / TURN; // yarım dairede dönülen açı
  // Yerel eksen: a gidiş yönü, b sağı; dönüşte ikisi de ters çevrilir
  const [a, b] = [Math.min(e, l) + Math.sin(turn) * TURN, TURN * -Math.cos(turn)];
  const [s, ca, cb] = [isBack ? -1 : 1, Math.cos(turn), Math.sin(turn)];
  const along = isBack ? l - a : a;
  return { x: x0 + ux * along - uz * b * s, z: z0 + uz * along + ux * b * s, dx: (ux * ca - uz * cb) * s, dz: (uz * ca + ux * cb) * s };
}
