import { buildLimits } from './sim/limits.js';
import { zonesFor } from './sim/route.js';
import { buildTrip, stepTrip, toggleDoors } from './sim/trip.js';
import { claimOf } from './sim/yielding.js';
import { bodyPoints } from './sim/ahead.js';
import { choose, extend, replan, startPlan, switchAhead } from './sim/free.js';
import { FREE, enter, isThrough, placeOf, returnKey, signOf, terminalOf, throughRoute, turnsOf } from './sim/lines.js';
import { massOf } from './sim/physics.js';
import { VEHICLES } from './sim/vehicles.js';
import { loadTram, TramView } from './tram.js';

export const STEP = 1 / 60;

// Hattaki bir tramvay: kurallar (trip) + görüntü (view)
export class Runner {
  static async create(world, id, key, surface) {
    const { line } = world.map.routes[key];
    const view = new TramView(await loadTram(id), id, world.textures, { line, name: placeOf(terminalOf(key, line)) });
    return new Runner(world, id, key, surface, view);
  }

  constructor(world, id, key, surface, view) {
    Object.assign(this, { world, id, key, surface, view, away: 0, locked: 0, stuck: 0, room: Infinity });
    this.isThrough = isThrough(key) || (key === '9round' && world.map.routes[key] === world.map.routes['9']);
    this.lay();
    world.scene.add(view.group);
    this.reset();
  }

  // Yolu, duraklarıyla ve hız sınırlarıyla kurar
  lay() {
    const route = this.world.map.routes[this.key];
    this.path = this.world.paths[this.key];
    this.route = this.isThrough ? throughRoute(route, this.path.length, VEHICLES[this.id].length) : route;
    this.limits = buildLimits(this.path, zonesFor(this.route));
    this.sign = terminalOf(this.key, route.line);
    this.turns = turnsOf(this.path, route);
  }

  reset(from = 0) {
    const trip = buildTrip({ route: this.route, vehicle: VEHICLES[this.id], limits: this.limits, surface: this.surface, from, isFree: this.key === FREE });
    this.trip = this.isThrough ? enter(trip) : trip;
    this.stuck = 0;
    this.locked = 0;
    this.pose();
  }

  // Tam turun sonundaki peron başındakiyle aynıdır: biten sefer aynı yerde, kapılar açıkken yenisine bağlanır.
  loop() {
    this.reset();
    this.trip = { ...toggleDoors(this.trip), doors: 1, events: [] };
  }

  // Haritanın dışına çıkar, bir süre sonra kenardan yeniden girer
  leave(seconds) { this.reset(); this.away = seconds; }

  // Haritadan çıkan tramvay, gittiği uçtan ters yönde geri gelir
  turnBack(seconds) {
    this.key = returnKey(this.key);
    this.lay();
    this.view.setDestination({ line: this.route.line, name: placeOf(this.sign) });
    this.leave(seconds);
  }

  step(controls) { this.trip = stepTrip(this.trip, controls, this.path, STEP); return this.trip.events; }
  toggleDoors() { this.trip = toggleDoors(this.trip); return this.trip.events; }

  pose() {
    this.view.pose(this.path, this.trip.motion.s);
    this.view.setDoors(this.trip.doors);
  }

  showSign() {
    const { line } = this.route;
    const sign = signOf(this.trip.motion.s, this.turns, this.key, line);
    if (sign === this.sign) return;
    this.sign = sign;
    this.view.setDestination({ line, name: placeOf(sign) });
  }

  // Kavşakları kapatan noktalar
  claim() { return claimOf(this.path, this.trip); }
  body() { return { points: bodyPoints(this.path, this.trip), v: this.trip.motion.v, mass: massOf(this.trip) }; }

  dispose() { this.view.dispose(); }
}

const SIGN = Object.freeze({ line: '', name: 'Sonderwagen' });

// Oyuncunun Sonderfahrt tramvayı: yolunu makaslarda sürücü seçer
export class FreeRunner extends Runner {
  static async create(world, id, surface) {
    return new FreeRunner(world, id, FREE, surface, new TramView(await loadTram(id), id, world.textures, SIGN));
  }

  lay() { this.adopt(startPlan(this.world.map.free)); }

  adopt(plan) {
    const { path, limits, stops, crossings } = plan;
    Object.assign(this, { plan, path, limits, route: { line: FREE, stops, crossings } });
  }

  get s() { return this.trip.motion.s; }
  get switch() { return switchAhead(this.world.map.free, this.plan, this.s); }

  // Yol değiştiyse seferi de yeni yola geçirir
  change(plan) {
    if (plan === this.plan) return false;
    this.adopt(plan);
    this.trip = replan(this.trip, plan);
    return true;
  }

  follow() { return this.change(extend(this.world.map.free, this.plan, this.s)); }
  steer(side) { return this.change(choose(this.world.map.free, this.plan, this.s, side)); }
  showSign() {} // tabelada hep "Sonderwagen" yazar
}
