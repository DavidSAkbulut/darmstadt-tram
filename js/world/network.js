import { FONT, textTexture } from './text.js';

// Duraktaki ağ haritası: bütün hatların kendi çizimimiz olan şeması. Ölçüler kanvas noktasıdır.
const SIZE = [664, 1468];
const [STROKE, CORNER] = [7, 16];
const [PAPER, BLUE, INK] = ['#e6e9ec', '#3175a0', '#1e283a'];
// Hat: renk, iki uç, çizgi. Yan yana giden hatlar 8 nokta arayla durur.
const LINES = [
  { n: 1, color: '#f77893', ends: 'Eberstadt – Maulbeerallee', path: [[238, 1190], [238, 516], [140, 516], [140, 416], [310, 416], [310, 268]] },
  { n: 2, color: '#00ab4f', ends: 'Hauptbahnhof – TU-Lichtwiese', path: [[148, 462], [148, 508], [440, 508], [440, 592], [520, 672], [618, 672]] },
  { n: 3, color: '#ffbe3c', ends: 'Hauptbahnhof – Lichtenbergschule', path: [[148, 462], [148, 424], [310, 424], [310, 524], [424, 524], [424, 790]] },
  { n: 4, color: '#1e78c2', ends: 'Griesheim – Kranichstein', path: [[44, 492], [334, 492], [334, 356], [430, 356], [520, 266], [520, 212]] },
  { n: 5, color: '#3ab5e6', ends: 'Böllenfalltor – Kranichstein', path: [[548, 780], [548, 677.4], [456, 585.4], [456, 492], [342, 492], [342, 364], [433.3, 364], [528, 269.3], [528, 212]] },
  { n: 6, color: '#fe782b', ends: 'Arheilgen – Alsbach', path: [[326, 190], [326, 484], [262, 484], [262, 1231.3], [199.7, 1293.6]] },
  { n: 7, color: '#fb3199', ends: 'Eberstadt – Lichtenbergschule', path: [[246, 1190], [246, 516], [432, 516], [432, 790]] },
  { n: 8, color: '#f5381f', ends: 'Arheilgen – Alsbach', path: [[318, 190], [318, 476], [254, 476], [254, 1228], [194, 1288]] },
  { n: 9, color: '#7ac64d', ends: 'Griesheim – Böllenfalltor', path: [[44, 500], [448, 500], [448, 588.7], [540, 680.7], [540, 780]] },
  { n: 10, color: '#872996', ends: 'Griesheim – Hauptbahnhof', path: [[44, 508], [132, 508], [132, 462]] },
];
const SOUTH = ['Eschollbrücker Straße', 'Prinz-Emil-Garten', 'Bessunger Straße', 'Landskronstraße', 'Lincoln-Siedlung', 'Marienhöhe', 'Friedrich-Ebert-Straße', 'Carl-Ulrich-Straße', 'Von-Ketteler-Straße', 'Katharinenstraße', 'Wartehalle', 'Modaubrücke', 'Kirche', 'Friedhof', 'Frankenstein'];
const [SOUTH_FROM, SOUTH_STEP] = [574, 44];
const EXPRESS = new Set(['Bessunger Straße', 'Landskronstraße', 'Wartehalle', 'Modaubrücke', 'Kirche', 'Friedhof', 'Frankenstein']); // Linie 6 yalnız bunlarda durur
// Durak: ad, kutunun ortası ve yarı ölçüsü, yazının yeri ve hizası
const STOPS = [
  ['Arheilgen', 322, 190, 10, 6, 342, 190, 'left'], ['Maulbeerallee', 318, 268, 14, 6, 298, 268, 'right'], ['Nordbahnhof', 318, 316, 14, 6, 298, 316, 'right'],
  ['Kranichstein', 524, 212, 10, 6, 524, 188, 'center'], ['Willy-Brandt-Platz', 325, 420, 24, 12, 358, 420, 'left'], ['Klinikum', 262, 420, 6, 10, 262, 396, 'center'],
  ['Haupt-\nbahnhof', 140, 462, 18, 11, 114, 454, 'right'], ['Rhein-/\nNeckarstraße', 250, 504, 19, 24, 228, 453, 'center'], ['Griesheim', 44, 500, 6, 14, 16, 532, 'left'], ['Luisenplatz', 326, 504, 26, 26, 326, 548, 'center'],
  ['Schloss', 400, 508, 7, 24, 400, 468, 'left'], ['TU-\nLichtwiese', 618, 672, 6, 6, 652, 640, 'right'], ['Böllenfalltor', 544, 780, 10, 6, 652, 806, 'right'],
  ['Lichtenbergschule', 428, 790, 10, 6, 408, 816, 'center'], ['Alsbach', 197, 1291, 10, 7, 197, 1318, 'center'],
  ...SOUTH.map((name, i) => { const y = SOUTH_FROM + i * SOUTH_STEP; const isWide = EXPRESS.has(name); return [name, isWide ? 250 : 246, y, isWide ? 18 : 14, 6, 224, y, 'right']; }),
];
const BOLD = new Set(['Arheilgen', 'Kranichstein', 'Willy-Brandt-Platz', 'Haupt-\nbahnhof', 'Griesheim', 'Luisenplatz', 'Schloss', 'Böllenfalltor', 'Lichtenbergschule', 'Alsbach', 'Frankenstein', 'TU-\nLichtwiese']);
const [LEGEND_X, LEGEND_Y, LEGEND_STEP] = [300, 890, 46];

function route(c, { color, path }) {
  c.strokeStyle = color; c.beginPath(); c.moveTo(...path[0]);
  for (let i = 1; i < path.length - 1; i++) c.arcTo(...path[i], ...path[i + 1], CORNER);
  c.lineTo(...path.at(-1)); c.stroke();
}

function stop(c, [name, x, y, w, h, tx, ty, align]) {
  c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 2.5;
  c.beginPath(); c.roundRect(x - w, y - h, w * 2, h * 2, Math.min(w, h, 8)); c.fill(); c.stroke();
  c.font = `${BOLD.has(name) ? 700 : 500} ${BOLD.has(name) ? 23 : 21}px ${FONT}`; c.textAlign = align;
  c.lineWidth = 5; c.strokeStyle = PAPER; c.fillStyle = INK;
  const rows = name.split('\n');
  rows.forEach((row, i) => { const at = ty + (i - (rows.length - 1) / 2) * 24; c.strokeText(row, tx, at); c.fillText(row, tx, at); });
}

function legend(c, { n, color, ends }, i) {
  const y = LEGEND_Y + i * LEGEND_STEP;
  c.fillStyle = color; c.beginPath(); c.roundRect(LEGEND_X, y - 17, 42, 34, 7); c.fill();
  c.textAlign = 'center'; c.font = `700 26px ${FONT}`; c.fillStyle = n === 10 ? '#fff' : '#10151f'; c.fillText(String(n), LEGEND_X + 21, y + 1);
  c.textAlign = 'left'; c.font = `500 21px ${FONT}`; c.fillStyle = INK; c.fillText(ends, LEGEND_X + 54, y, SIZE[0] - LEGEND_X - 70);
}

export const networkTexture = () => textTexture(...SIZE, (c, w, h) => {
  c.fillStyle = PAPER; c.fillRect(0, 0, w, h); c.textBaseline = 'middle';
  c.fillStyle = BLUE; c.fillRect(0, 0, w, 140); c.fillStyle = '#fff'; c.textAlign = 'left';
  c.font = `700 62px ${FONT}`; c.fillText('Liniennetz', 34, 56); c.font = `500 31px ${FONT}`; c.fillText('Straßenbahn Darmstadt', 36, 108);
  c.lineWidth = STROKE; c.lineCap = 'butt';
  LINES.forEach((line) => route(c, line));
  STOPS.forEach((s) => stop(c, s));
  LINES.forEach((line, i) => legend(c, line, i));
  c.fillStyle = INK; c.fillRect(0, h - 90, w, 90); c.fillStyle = '#fff'; c.font = `700 40px ${FONT}`; c.textAlign = 'left'; c.fillText('Darmstadt', 34, h - 44);
});
