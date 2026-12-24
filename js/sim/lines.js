// Hatlar: numara, iki uç ve oyuncunun sürebildiği seferler. Sefer anahtarı haritadaki güzergâhın adıdır: "out", "3back", "9".
export const LINES = Object.freeze({
  1: { ends: ['Eberstadt', 'Hauptbahnhof'] },
  2: { ends: ['Hauptbahnhof', 'Schloss'] },
  3: { ends: ['Hauptbahnhof', 'Schloss'] },
  9: { ends: ['Griesheim', 'Schloss'] },
});
export const DRIVABLE = Object.freeze(['2', '3']);
export const DIRECTIONS = Object.freeze(['out', 'back', 'round']);
export const WHOLE_ROUTES = Object.freeze(['round', '3round', '1', '9']); // öteki güzergâhlar bunların parçasıdır
const THROUGH = Object.freeze(['1', '9']); // haritanın kenarından girip çıkan hatlar

export const routeKey = ({ line, direction }) => (line === '2' ? direction : `${line}${direction}`);
export const isThrough = (key) => THROUGH.includes(key);
export const terminalOf = (key, line) => LINES[line].ends[key.endsWith('back') ? 0 : 1];

// Tabela, uç duraktan ayrılınca öteki ucu gösterir.
export function signOf(trip, key, line) {
  const { ends } = LINES[line];
  const left = trip.stops.slice(1, trip.next).findLast((x) => ends.includes(x.name));
  return left ? ends[1 - ends.indexOf(left.name)] : terminalOf(key, line);
}

const ENTRY = 4; // metre; tramvay haritanın kenarında bütünüyle görünür başlar
const BEYOND = 60;

// Kenardan giren hattın seferi: ilk ve son durak haritanın dışındadır, tramvay oralarda durmaz.
export function throughRoute(route, length, vehicleLength) {
  const edge = (b) => ({ name: '', s: b, b });
  return { ...route, stops: [edge(vehicleLength + ENTRY), ...route.stops, edge(length + BEYOND)] };
}
export function enter(trip) {
  const stops = trip.stops.map((x, i) => (i === 0 ? { ...x, served: true, error: 0, waiting: 0 } : x));
  return { ...trip, stops, next: 1, passengers: 34, motion: { ...trip.motion, v: 9 } };
}
