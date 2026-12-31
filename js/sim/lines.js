// Hatlar: numara, iki uç ve oyuncunun sürebildiği seferler. Sefer anahtarı haritadaki güzergâhın adıdır: "out", "3back", "4".
export const LINES = Object.freeze({
  1: { ends: ['Hauptbahnhof', 'Frankenstein'] },
  2: { ends: ['Hauptbahnhof', 'Schloss'] },
  3: { ends: ['Hauptbahnhof', 'Lichtenbergschule'] },
  4: { ends: ['Kranichstein', 'Platz Bar-le-Duc'] },
  5: { ends: ['Kranichstein', 'Böllenfalltor'] },
  6: { ends: ['Frankenstein', 'Dreieichweg'] },
  7: { ends: ['Lichtenbergschule', 'Frankenstein'] },
  8: { ends: ['Frankenstein', 'Dreieichweg'] },
  9: { ends: ['Schloss', 'Platz Bar-le-Duc'] },
  10: { ends: ['Hauptbahnhof', 'Platz Bar-le-Duc'] },
});
export const FREE = 'free'; // Sonderfahrt: hat ve yön yok, makaslarda sürücü seçer
export const DRIVABLE = Object.freeze(['1', '2', '3', '6', '7', '8', '9', '10', FREE]);
export const DIRECTIONS = Object.freeze(['out', 'back', 'round']);
const THROUGH = Object.freeze(['4', '5', '5back']); // haritanın kenarından girip çıkan hatlar
export const WHOLE_ROUTES = Object.freeze(['round', '3lap', '3round', '1round', '6round', '7round', '8round', '9round', '10round', ...THROUGH]); // öteki güzergâhlar bunların parçasıdır

export const routeKey = ({ line, direction }) => (line === '2' ? direction : `${line}${direction}`);
// Aynı hattın öteki tramvayı kapalı turda döner
export const lapKey = (line) => ({ 2: 'round', 3: '3lap' }[line] ?? `${line}round`);
export const isThrough = (key) => THROUGH.includes(key);
// Haritadan çıkan tramvay ters yönün seferiyle geri gelir; Linie 4 haritanın içinde döndüğü için hep aynı seferi yapar
export const returnKey = (key) => { const other = key.endsWith('back') ? key.slice(0, -4) : `${key}back`; return isThrough(other) ? other : key; };
// Bilgisayarın tramvayları: her hattan bir tane. Oyuncunun hattındaki başta gelir.
export const botKeys = (line) => { const own = line === FREE ? '3' : line; return [own, ...Object.keys(LINES).filter((n) => n !== own)].map((n) => (isThrough(n) ? n : lapKey(n))); };
// Tabelada ve anonsta uçtaki durağın yerine semtin adı okunur
const PLACES = Object.freeze({ Frankenstein: 'Eberstadt', 'Platz Bar-le-Duc': 'Griesheim', Dreieichweg: 'Arheilgen' });
export const placeOf = (name) => PLACES[name] ?? name;
export const isTerminal = (name) => ['Hauptbahnhof', 'Frankenstein', 'Lichtenbergschule', 'Platz Bar-le-Duc', 'Dreieichweg'].includes(name); // yolcusuz dönüş halkası olan uçlar
// Seferin öteki ucundaki durağın sırası: oradan kalkılır
export const farStop = ({ line, stops }) => stops.findLastIndex((x) => x.name === LINES[line].ends[1]);
export const terminalOf = (key, line) => LINES[line].ends[key.endsWith('back') ? 0 : 1];

// Oyuncunun hattında olmayan turların başladığı yer, durak sayısının oranı: şehre ve uçlara dağılırlar
const START_AT = Object.freeze({ round: 0.3, '1round': 0.75, '3lap': 0.55, '6round': 0.4, '7round': 0.3, '8round': 0.5, '9round': 0.45, '10round': 0.6 });
export const ENTRY_GAP = 9; // saniye; kenardan giren tramvaylar bu aralıkla yola çıkar
// Tur atan botun ilk durağı: oyuncunun hattındaki, oyuncunun başlamadığı uçtan kalkar
export function firstStop(key, route, { line, direction }) {
  if (line !== FREE && key === lapKey(line)) return direction === 'back' ? 0 : farStop(route);
  // Griesheim'dan dönüşte 2'yi Berliner Allee'den başlat; Luisenplatz'da 5 ile aynı anda makasa girmesin.
  if (line === '9' && direction === 'back' && key === 'round') return 1;
  return Math.floor(route.stops.length * START_AT[key]);
}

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
  return from; // halka bulunamazsa tabela durakta değişir
}

// Tur atan hattın dönüş halkalarının girişleri: önce uçtaki, sonra baştaki. Tek yönlü seferde halka yoktur.
export function turnsOf(path, { line, stops }) {
  const end = stops.findLast((x) => x.name === LINES[line].ends[1])?.s; // varış ve kalkış peronu ayrıysa kalkış
  if (end === undefined || stops.at(-1).s <= end || stops[0].s >= end) return [];
  const points = Array.from({ length: Math.floor(path.length / LOOK) }, (_, i) => ({ s: i * LOOK, ...path.at(i * LOOK) }));
  const [out, back] = [points.filter((p) => p.s < end), points.filter((p) => p.s >= end)];
  const comesHome = stops.at(-1).name === LINES[line].ends[0]; // Linie 4 haritadan çıkar, baştaki halkaya girmez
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
