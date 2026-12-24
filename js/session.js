import { buildLimits, nextLimit } from './sim/limits.js';
import { zonesFor } from './sim/route.js';
import { buildTrip, stepTrip, toggleDoors } from './sim/trip.js';
import { autopilot } from './sim/autopilot.js';
import { claimedPoints } from './sim/traffic.js';
import { nextSignal } from './sim/signals.js';
import { VEHICLES, VEHICLE_IDS } from './sim/vehicles.js';
import { loadTram, TramView } from './tram.js';
import { buildTripSigns } from './world/track.js';

const STEP = 1 / 60;
export const terminal = (direction) => (direction === 'back' ? 'Hauptbahnhof' : 'Schloss');

// Tabela, uç duraktan ayrılınca karşı yönü gösterir.
export function signOf(trip, direction) {
  const left = trip.stops.slice(1, trip.next).findLast((x) => x.name === 'Schloss' || x.name === 'Hauptbahnhof');
  if (!left) return terminal(direction);
  return left.name === 'Schloss' ? 'Hauptbahnhof' : 'Schloss';
}

// Hattaki bir tramvay: kurallar (trip) + görüntü (view)
export class Runner {
  static async create(world, id, direction, surface) {
    const view = new TramView(await loadTram(id), id, world.textures, terminal(direction));
    return new Runner(world, id, direction, surface, view);
  }

  constructor(world, id, direction, surface, view) {
    Object.assign(this, { world, id, direction, surface, view });
    this.path = world.paths[direction];
    this.route = world.map.routes[direction];
    this.limits = buildLimits(this.path, zonesFor(this.route));
    world.scene.add(view.group);
    this.reset();
  }

  reset() {
    this.trip = buildTrip({ route: this.route, vehicle: VEHICLES[this.id], limits: this.limits, surface: this.surface });
    this.pose();
  }

  step(controls) { this.trip = stepTrip(this.trip, controls, this.path, STEP); return this.trip.events; }
  toggleDoors() { this.trip = toggleDoors(this.trip); return this.trip.events; }

  pose() {
    this.view.pose(this.path, this.trip.motion.s);
    this.view.setDoors(this.trip.doors);
  }

  // Kavşakları kapatan noktalar
  claimed() { return this.view.group.visible ? claimedPoints(this.path, this.trip) : []; }

  dispose() { this.view.dispose(); }
}

export class Session {
  static async create(world, options) {
    const surface = world.weather.snow > 0 ? 'snow' : world.weather.rain > 0 ? 'rain' : 'dry';
    const other = options.direction === 'back' ? 'out' : 'back';
    const pool = VEHICLE_IDS.filter((v) => v !== options.vehicle);
    const [player, oncoming] = await Promise.all([
      Runner.create(world, options.vehicle, options.direction, surface),
      Runner.create(world, pool[Math.floor(Math.random() * pool.length)], other, surface),
    ]);
    return new Session(world, options, player, oncoming);
  }

  constructor(world, options, player, oncoming) {
    Object.assign(this, { world, options, player, oncoming });
    this.controls = { lever: -0.4, emergency: false };
    this.auto = false;
    this.sign = terminal(options.direction);
    this.accumulator = 0;
    this.signs = buildTripSigns(player.trip, player.path);
    world.scene.add(this.signs.group);
    this.listeners = [];
    if (player.trip.stops.length) this.player.trip = toggleDoors(this.player.trip);
  }

  onEvent(listener) { this.listeners = [...this.listeners, listener]; }
  emit(events) { events.forEach((e) => this.listeners.forEach((f) => f(e))); }

  doors() {
    this.emit(this.player.toggleDoors());
    this.player.trip = { ...this.player.trip, events: [] };
  }

  advance(dt) {
    this.accumulator = Math.min(this.accumulator + dt, 0.25);
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      this.tick();
    }
    this.player.pose();
    this.oncoming.pose();
    this.view(this.player);
    this.view(this.oncoming);
    this.signs.update(this.player.trip.signals);
  }

  view(runner) {
    const lever = runner === this.player ? this.controls.lever : 0;
    runner.view.setLever(lever);
    runner.view.setBraking(runner.trip.motion.effort < -0.15 || runner.trip.motion.v < 0.05);
  }

  tick() {
    if (this.auto && !this.player.trip.over) {
      const pilot = autopilot(this.player.trip);
      if (pilot.toggle) this.doors();
      this.controls = { lever: pilot.lever, emergency: false };
    }
    this.emit(this.player.step(this.controls));
    const o = this.oncoming;
    const pilot = autopilot(o.trip);
    if (pilot.toggle) o.toggleDoors();
    o.step(pilot);
    if (o.trip.over) this.recycle(o);
    const sign = signOf(this.player.trip, this.options.direction);
    if (sign !== this.sign) { this.sign = sign; this.player.view.setDestination(sign); }
  }

  // Seferini bitiren karşı tramvay, oyuncu uzaktayken kaldırılır ve başa alınır; oyuncunun yolunu kapatmaz.
  recycle(runner) {
    const a = this.player.path.at(this.player.trip.motion.s);
    const away = (s) => { const b = runner.path.at(s); return Math.hypot(a.x - b.x, a.z - b.z); };
    // Dönüş halkasına yaklaşan oyuncunun önüne araç konmaz.
    const isNearLoop = this.options.direction !== 'out' && this.player.trip.next >= this.player.trip.stops.length - 3;
    if (runner.view.group.visible && away(runner.trip.motion.s) > 200) runner.view.group.visible = false;
    const isPastTurn = this.options.direction === 'round' && this.player.trip.next >= 3;
    if (!runner.view.group.visible && !isPastTurn && !isNearLoop && away(runner.route.stops[0].s) > 330) { runner.reset(); runner.view.group.visible = true; }
  }

  status() {
    const { trip, path } = this.player;
    const { s, v } = trip.motion;
    const stop = trip.stops[trip.next];
    const ahead = stop?.served && trip.next < trip.stops.length - 1 && !trip.doorsWanted && trip.doors === 0 ? trip.stops[trip.next + 1] : stop;
    const limit = trip.limit ?? trip.limits[0].limit;
    const change = nextLimit(trip.limits, s, limit);
    const end = trip.stops.at(-1).target;
    const found = nextSignal(trip.signals, s);
    const signal = found && found.s < end ? found : null;
    return {
      kmh: v * 3.6, limit, lever: this.controls.lever, emergency: this.controls.emergency, doorsOpen: trip.doors > 0 || trip.doorsWanted, doorsWanted: trip.doorsWanted,
      braking: trip.motion.effort < -0.1, headlights: this.player.view.headOn, next: ahead.name, nextIndex: trip.stops.indexOf(ahead), distance: ahead.target - s, due: ahead.due,
      delta: trip.time + Math.max(0, ahead.target - s) / 8 - ahead.due, passengers: trip.passengers, waiting: stop.served ? stop.waiting + stop.leaving : 0,
      change: change && change.from < end && change.from - s < 220 ? { limit: change.limit, distance: change.from - s } : null,
      signal: signal && signal.s - s < 190 ? { aspect: signal.aspect, distance: signal.s - s } : null,
      progress: trip.stops.map((x) => ({ name: x.name, at: (x.target - trip.stops[0].target) / (trip.stops.at(-1).target - trip.stops[0].target), served: x.served, missed: x.missed })),
      at: Math.max(0, Math.min(1, (s - trip.stops[0].target) / (trip.stops.at(-1).target - trip.stops[0].target))),
      curvature: path.curvature(s - 8), effort: trip.motion.effort, v, isSlipping: trip.motion.isSlipping, wiper: this.player.view.windscreen.isOn,
    };
  }

  setConditions(c) { [this.player, this.oncoming].forEach((r) => r.view.setConditions(c)); }
  dispose() { this.player.dispose(); this.oncoming.dispose(); this.signs.dispose(); this.listeners = []; }
}

