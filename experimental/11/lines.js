// Deneysel Linie 11: hat tablosuna yalnız play-11.html sayfasında eklenir. Numara ve güzergâh kurgudur.
import * as base from 'base/js/sim/lines.js';

export * from 'base/js/sim/lines.js';

const LINE = '11';
const ENDS = Object.freeze(['Hauptbahnhof', 'Pfungstadt Bahnhof']);
const SIGN = 'Pfungstadt'; // tramvayın hedef tabelasında "Bahnhof" yazmaz
const ROUND = `${LINE}round`;
export const LINES = Object.freeze({ ...base.LINES, [LINE]: { ends: ENDS } });
export const DRIVABLE = Object.freeze([LINE, base.FREE]); // öteki hatlar normal sayfada sürülür
export const WHOLE_ROUTES = Object.freeze([...base.WHOLE_ROUTES, ROUND]);

const isEleven = (line) => String(line) === LINE;
// Linie 1 de Hauptbahnhof'tan kalkıp uçta halkadan döner; onun kuralları Linie 11'e uyar.
const asLineOne = (route) => ({ ...route, line: 1, stops: route.stops.map((x) => (x.name === ENDS[1] ? { ...x, name: base.LINES[1].ends[1] } : x)) });

export const isTerminal = (name) => name === ENDS[1] || base.isTerminal(name);
export const terminalOf = (key, line) => (isEleven(line) ? ENDS[key.endsWith('back') ? 0 : 1] : base.terminalOf(key, line));
export const botKeys = (line) => (isEleven(line) ? [ROUND, ...base.botKeys('1')] : [...base.botKeys(line), ROUND]);
export const farStop = (route) => base.farStop(isEleven(route.line) ? asLineOne(route) : route);
export const turnsOf = (path, route) => base.turnsOf(path, isEleven(route.line) ? asLineOne(route) : route);
export function firstStop(key, route, { line, direction }) {
  if (key === ROUND) return direction === 'back' ? 0 : farStop(route);
  return base.firstStop(key, route, { line, direction });
}
export function signOf(s, turns, key, line) {
  if (!isEleven(line)) return base.signOf(s, turns, key, line);
  const end = turns.filter((t) => s >= t).length % 2 ? ENDS[0] : terminalOf(key, line);
  return end === ENDS[1] ? SIGN : end;
}
