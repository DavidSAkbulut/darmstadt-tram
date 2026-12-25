// Hatlar: numara, iki uç ve oyuncunun sürebildiği seferler. Sefer anahtarı haritadaki güzergâhın adıdır: "out", "3back", "9".
export const LINES = Object.freeze({
  1: { ends: ['Hauptbahnhof', 'Frankenstein'] },
  2: { ends: ['Hauptbahnhof', 'Schloss'] },
  3: { ends: ['Hauptbahnhof', 'Schloss'] },
  7: { ends: ['Schloss', 'Frankenstein'] },
  8: { ends: ['Alsbach', 'Arheilgen'] },
  9: { ends: ['Griesheim', 'Schloss'] },
});
export const FREE = 'free'; // Sonderfahrt: hat ve yön yok, makaslarda sürücü seçer
export const DRIVABLE = Object.freeze(['1', '2', '3', '7', FREE]);
export const DIRECTIONS = Object.freeze(['out', 'back', 'round']);
export const WHOLE_ROUTES = Object.freeze(['round', '3lap', '3round', '1round', '7round', '8', '8back', '9']); // öteki güzergâhlar bunların parçasıdır
const THROUGH = Object.freeze(['8', '8back', '9']); // haritanın kenarından girip çıkan hatlar

export const routeKey = ({ line, direction }) => (line === '2' ? direction : `${line}${direction}`);
// Aynı hattın öteki tramvayı kapalı turda döner
export const lapKey = (line) => ({ 2: 'round', 3: '3lap' }[line] ?? `${line}round`);
export const isThrough = (key) => THROUGH.includes(key);
// Tabelada ve anonsta uçtaki durağın yerine semtin adı okunur
export const placeOf = (name) => (name === 'Frankenstein' ? 'Eberstadt' : name);
export const isTerminal = (name) => name === 'Hauptbahnhof' || name === 'Frankenstein'; // yolcusuz dönüş halkası olan uçlar
// Seferin öteki ucundaki durağın sırası: oradan kalkılır
export const farStop = ({ line, stops }) => stops.findLastIndex((x) => x.name === LINES[line].ends[1]);
export const terminalOf = (key, line) => LINES[line].ends[key.endsWith('back') ? 0 : 1];

const LOOK = 5; // metre; halka girişi bu adımla aranır
const APART = 10; // metre; gidiş ve dönüş rayı bundan uzaklaşınca halka başlar

// from noktasından geriye giderek halkanın girişini bulur: orada gidiş ve dönüş rayı yeniden yan yanadır.
function loopEntry(path, from, others) {
  let isInside = false;
  for (let s = from; s > 0; s -= LOOK) {
    const p = path.at(s);
    const isBeside = others.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < APART);
    if (isInside && isBeside) return s;
    isInside ||= !isBeside;
  }
  return Infinity; // halka yok, tabela değişmez
}

// Tur atan hattın dönüş halkalarının girişleri: önce uçtaki, sonra baştaki. Tek yönlü seferde halka yoktur.
export function turnsOf(path, { line, stops }) {
  const end = stops.findLast((x) => x.name === LINES[line].ends[1])?.s; // varış ve kalkış peronu ayrıysa kalkış
  if (end === undefined || stops.at(-1).s <= end || stops[0].s >= end) return [];
  const points = Array.from({ length: Math.floor(path.length / LOOK) }, (_, i) => ({ s: i * LOOK, ...path.at(i * LOOK) }));
  const [out, back] = [points.filter((p) => p.s < end), points.filter((p) => p.s >= end)];
  const comesHome = stops.at(-1).name === LINES[line].ends[0]; // Linie 9 haritadan çıkar, baştaki halkaya girmez
  return [loopEntry(path, end, back), ...(comesHome ? [loopEntry(path, path.length, out)] : [])];
}

// Tabela, dönüş halkasının girişinde öteki ucu göstermeye başlar.
export function signOf(s, turns, key, line) {
  const passed = turns.filter((t) => s >= t).length;
  return passed % 2 ? LINES[line].ends[0] : terminalOf(key, line);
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
