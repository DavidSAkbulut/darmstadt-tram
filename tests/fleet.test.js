import test from 'node:test';
import assert from 'node:assert/strict';
import { opposing } from '../js/sim/blocks.js';
import { roomOf } from '../js/sim/fleet.js';
import { FREE, LINES, botKeys, farStop, returnKey, routeKey, signOf, terminalOf, turnsOf } from '../js/sim/lines.js';
import { drive, map, paths, runner } from './support/fleet.js';

test('Karşılıklı tek ray kesimleri iki hatta da aynı yeri gösterir', () => {
  assert.equal(opposing(paths.round, paths['8round']).length, 0);
  const found = opposing(paths.round, paths['3round']);
  assert.ok(found.length >= 2, JSON.stringify(found));
  for (const { a, b } of found) {
    const [p, q] = [paths.round.at((a[0] + a[1]) / 2), paths['3round'].at((b[0] + b[1]) / 2)];
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 60, JSON.stringify({ a, b }));
  }
});

test('Tabela hattın iki ucu arasında değişir', () => {
  for (const [key, line] of [['8round', 8], ['6round', 6]]) {
    const route = map.routes[key];
    const turns = turnsOf(paths[key], route);
    assert.equal(turns.length, 2, key);
    assert.equal(terminalOf(key.replace('round', 'out'), line), 'Dreieichweg', key);
    assert.equal(terminalOf(key.replace('round', 'back'), line), 'Frankenstein', key);
    const [far] = route.stops.filter((x) => x.name === 'Dreieichweg').map((x) => x.s);
    const sign = (s) => signOf(s, turns, key, line);
    assert.equal(sign(1000), 'Dreieichweg', key); // gidişte uzak uç yazar
    assert.equal(sign(far), 'Frankenstein', key); // uzak uçta dönüş başlar
    assert.equal(sign(paths[key].length - 1), 'Dreieichweg', key); // depo halkasından sonra yeniden gidiş
    assert.equal(route.stops[farStop(route)].s, far, key); // uzak durak Dreieichweg
  }
  for (const [key, home] of [['1round', 'Hauptbahnhof'], ['7round', 'Lichtenbergschule']]) {
    const route = map.routes[key];
    const turns = turnsOf(paths[key], route);
    const [arrive, leave] = route.stops.filter((x) => x.name === 'Frankenstein').map((x) => x.s);
    assert.equal(turns.length, 2, key);
    assert.ok(turns[0] > arrive - 60 && turns[0] < leave, `${key}: tabela depo halkasında değişir ${turns[0]} ${arrive} ${leave}`);
    const sign = (s) => signOf(s, turns, key, route.line);
    assert.equal(sign(1000), 'Frankenstein');
    assert.equal(sign(leave), home);
    assert.equal(sign(route.stops.findLast((x) => x.name === 'Eschollbrücker Straße').s), home);
    assert.equal(sign(paths[key].length - 1), 'Frankenstein');
    assert.equal(route.stops[farStop(route)].s, leave);
  }
  for (const key of ['3lap', '3round']) {
    const { stops } = map.routes[key];
    const turns = turnsOf(paths[key], map.routes[key]);
    const [arrive, leave] = stops.filter((x) => x.name === 'Lichtenbergschule').map((x) => x.s);
    assert.equal(turns.length, 2, key);
    assert.ok(turns[0] > arrive - 160 && turns[0] < leave, `${key}: ${turns[0]} ${arrive} ${leave}`);
    const sign = (name, isBack) => signOf((isBack ? stops.findLast((x) => x.name === name) : stops.find((x) => x.name === name)).s, turns, key, 3);
    for (const name of ['Hauptbahnhof', 'Luisenplatz', 'Schloss', 'Orangerie', 'Ludwigshöhstraße']) assert.equal(sign(name, false), 'Lichtenbergschule', `${key} ${name}`);
    for (const name of ['Lichtenbergschule', 'Ludwigshöhstraße', 'Orangerie', 'Schloss', 'Luisenplatz', 'Kirschenallee']) assert.equal(sign(name, true), 'Hauptbahnhof', `${key} dönüş ${name}`);
  }
  for (const key of ['round']) {
    const route = map.routes[key];
    const turns = turnsOf(paths[key], route);
    const stop = (name) => route.stops.filter((x) => x.name === name).map((x) => x.s);
    const [schloss] = stop('Schloss');
    const [arrive, leave] = stop('Luisenplatz');
    assert.equal(turns.length, 2, key);
    assert.ok(turns[0] > arrive && turns[0] < schloss, `${key}: Schloss halkası Luisenplatz ile Schloss arasında başlar`);
    assert.ok(turns[1] > stop('Kirschenallee').concat(stop('Berliner Allee')).at(-1), `${key}: Hauptbahnhof halkası son ara duraktan sonra başlar`);
    const sign = (s) => signOf(s, turns, key, route.line);
    assert.equal(sign(stop('Hauptbahnhof')[0]), 'Schloss');
    assert.equal(sign(arrive), 'Schloss');
    assert.equal(sign(schloss), 'Hauptbahnhof');
    assert.equal(sign(leave), 'Hauptbahnhof');
    assert.equal(sign(paths[key].length - 1), 'Schloss');
  }
  const four = turnsOf(paths['4'], map.routes['4']);
  assert.equal(four.length, 1);
  assert.equal(signOf(1000, four, '4', 4), 'Platz Bar-le-Duc');
  assert.equal(signOf(paths['4'].length - 100, four, '4', 4), 'Kranichstein');
  const { stops: forest } = map.routes['9round'];
  const nine = turnsOf(paths['9round'], map.routes['9round']);
  assert.equal(nine.length, 2);
  assert.equal(signOf(forest[1].s, nine, '9round', 9), 'Platz Bar-le-Duc');
  assert.equal(signOf(forest.findLast((x) => x.name === 'Waldfriedhof').s, nine, '9round', 9), 'Schloss');
  const { stops: west } = map.routes['10round'];
  const ten = turnsOf(paths['10round'], map.routes['10round']);
  assert.equal(ten.length, 2);
  assert.equal(signOf(west[1].s, ten, '10round', 10), 'Platz Bar-le-Duc');
  assert.equal(signOf(west.findLast((x) => x.name === 'Platz Bar-le-Duc').s, ten, '10round', 10), 'Hauptbahnhof');
  assert.equal(signOf(west.at(-1).s, ten, '10round', 10), 'Platz Bar-le-Duc');
  assert.deepEqual(turnsOf(paths.out, map.routes.out), []);
  assert.equal(terminalOf(routeKey({ line: '3', direction: 'back' }), 3), 'Hauptbahnhof');
});

test('Her hattan bir bot tramvay vardır; oyuncunun hattındaki başta gelir', () => {
  for (const line of ['1', '2', '3', '6', '7', '8', '9', '10', FREE]) {
    const keys = botKeys(line);
    assert.deepEqual(keys.map((k) => map.routes[k].line).sort((a, b) => a - b), Object.keys(LINES).map(Number));
    if (line !== FREE) assert.equal(String(map.routes[keys[0]].line), line);
  }
  assert.equal(returnKey('5'), '5back');
  assert.equal(returnKey('5back'), '5');
  assert.equal(returnKey('4'), '4');
  assert.equal(returnKey('9round'), '9round');
  assert.equal(returnKey('10round'), '10round');
  assert.equal(returnKey('3lap'), '3lap');
});

test('Haritadan çıkan hatların iki yönü de aynı raylardan geçer ve durakları sırayladır', () => {
  for (const [key, { stops }] of Object.entries(map.routes)) {
    stops.forEach((x, i) => { assert.ok(x.b > x.a, `${key} ${x.name}: peron yok`); assert.ok(!i || x.s > stops[i - 1].s); });
  }
});

test('Kesime girmiş tramvay, başında bekleyene yol vermeden çıkar', () => {
  const at = (key, vehicle, s, v) => { const r = runner(key, vehicle, 0, 'rain'); const next = r.trip.stops.findIndex((x) => x.target > s); return { ...r, trip: { ...r.trip, next, doors: 0, doorsWanted: false, motion: { ...r.trip.motion, s, v } } }; };
  let list = [at('3out', 'ST15', 1952, 8), at('round', 'ST12', 2586, 8)];
  let still = 0;
  for (let i = 0; i < 1200; i++) { list = list.map((r) => drive(r, roomOf(r, list))); still = Math.max(still, ...list.map((r) => r.still)); }
  assert.ok(still < 90, `${still}`); // durakta bekleyeni saymaz, kilitlenme sayar
  assert.ok(list[0].trip.motion.s > 2126 && list[1].trip.motion.s > 2698, JSON.stringify(list.map((r) => r.trip.motion.s)));
});
