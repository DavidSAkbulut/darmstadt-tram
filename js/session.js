import { buildLimits, nextLimit } from './sim/limits.js';
import { zonesFor } from './sim/route.js';
import { buildTrip, stepTrip, strikeTrip, toggleDoors } from './sim/trip.js';
import { autopilot } from './sim/autopilot.js';
import { claimedPoints } from './sim/traffic.js';
import { bodyPoints, isNoseToNose, roomAhead, roomFor } from './sim/ahead.js';
import { collideTrams } from './sim/collision.js';
import { massOf } from './sim/physics.js';
import { nextSignal } from './sim/signals.js';
import { VEHICLES, VEHICLE_IDS } from './sim/vehicles.js';
import { loadTram, TramView } from './tram.js';
import { buildTripSigns } from './world/track.js';

const STEP = 1 / 60;
const CONTACT = 0.1; // metre
const SHOW_TRAM = 150; // metre; öndeki tramvay bundan yakınsa gösterilir
const MOVING = 0.05; // m/s
const NEAR = 6; // metre; çarpma bundan yakında denenir
const HELD = 14; // metre; bu kadar yakınında durulan tramvay bekletir
const LOCKED = 15; // saniye; burun buruna kalan karşı tramvay bundan sonra hattın ucuna alınır
const SCHLOSS = 4; // tam turda durağın sırası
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

  reset(from = 0) {
    this.trip = buildTrip({ route: this.route, vehicle: VEHICLES[this.id], limits: this.limits, surface: this.surface, from });
    this.pose();
  }

  // Tam turun sonundaki peron başındakiyle aynıdır: biten sefer aynı yerde, kapılar açıkken yenisine bağlanır.
  loop() {
    this.reset();
    this.trip = { ...toggleDoors(this.trip), doors: 1, events: [] };
  }

  step(controls) { this.trip = stepTrip(this.trip, controls, this.path, STEP); return this.trip.events; }
  toggleDoors() { this.trip = toggleDoors(this.trip); return this.trip.events; }

  pose() {
    this.view.pose(this.path, this.trip.motion.s);
    this.view.setDoors(this.trip.doors);
  }

  // Kavşakları kapatan noktalar
  claimed() { return claimedPoints(this.path, this.trip); }
  body() { return { points: bodyPoints(this.path, this.trip), v: this.trip.motion.v, mass: massOf(this.trip) }; }

  dispose() { this.view.dispose(); }
}

export class Session {
  static async create(world, options) {
    const surface = world.weather.snow > 0 ? 'snow' : world.weather.rain > 0 ? 'rain' : 'dry';
    const pool = VEHICLE_IDS.filter((v) => v !== options.vehicle);
    const [player, oncoming] = await Promise.all([
      Runner.create(world, options.vehicle, options.direction, surface),
      Runner.create(world, pool[Math.floor(Math.random() * pool.length)], 'round', surface),
    ]);
    return new Session(world, options, player, oncoming);
  }

  constructor(world, options, player, oncoming) {
    Object.assign(this, { world, options, player, oncoming });
    this.controls = { lever: -0.4, emergency: false };
    this.auto = false;
    // Karşı tramvay hatta sürekli tur atar, oyuncunun başlamadığı uçtan yola çıkar.
    const from = options.direction === 'back' ? 0 : SCHLOSS;
    oncoming.reset(from);
    this.otherSign = null;
    this.locked = 0;
    this.look();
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
    this.look();
    if (this.auto && !this.player.trip.over) {
      const pilot = autopilot(this.player.trip, this.room);
      if (pilot.toggle) this.doors();
      this.controls = { lever: pilot.lever, emergency: false };
    }
    this.emit(this.player.step({ ...this.controls, isHeld: this.tramRoom < HELD && this.player.trip.motion.v < 0.5 }));
    const o = this.oncoming;
    const pilot = autopilot(o.trip, this.otherRoom);
    if (pilot.toggle) o.toggleDoors();
    o.step(pilot);
    if (o.trip.over) o.loop();
    if (this.room < NEAR || this.otherRoom < NEAR) { this.collide(this.player, o); this.collide(o, this.player); }
    this.unlock();
    const otherSign = signOf(o.trip, o.trip.stops[0].name === 'Schloss' ? 'back' : 'out');
    if (otherSign !== this.otherSign) { this.otherSign = otherSign; o.view.setDestination(otherSign); }
    const sign = signOf(this.player.trip, this.options.direction);
    if (sign !== this.sign) { this.sign = sign; this.player.view.setDestination(sign); }
  }

  // Tramvay geri gidemez: burun buruna çarpışanlardan karşıdaki, oyuncuya uzak uçtan yeniden başlar.
  unlock() {
    const [a, b] = [this.player.trip.motion, this.oncoming.trip.motion];
    this.locked = isNoseToNose(this.tramRoom, this.otherRoom) && this.player.trip.doors === 0 && a.v < MOVING && b.v < MOVING ? this.locked + STEP : 0;
    if (this.locked < LOCKED) return;
    this.locked = 0;
    const me = this.player.path.at(a.s);
    const far = (k) => { const p = this.oncoming.path.at(this.oncoming.route.stops[k].s); return Math.hypot(p.x - me.x, p.z - me.z); };
    this.oncoming.reset(far(0) > far(SCHLOSS) ? 0 : SCHLOSS);
  }

  // Önündeki boş yer: öteki tramvay ve raydaki kazalı araçlar. Karşı tramvay kesişen rayda oyuncuya yol verir.
  look() {
    const wrecks = this.world.traffic.wrecks;
    const clear = (me) => (wrecks.length ? roomAhead(me.path, me.trip.motion.s, wrecks) : Infinity);
    this.tramRoom = roomFor(this.player, this.oncoming, false);
    this.room = Math.min(this.tramRoom, clear(this.player));
    this.otherRoom = Math.min(roomFor(this.oncoming, this.player, true), clear(this.oncoming));
  }

  // Burnu ötekinin gövdesine değen tramvay çarpar
  collide(me, other) {
    const { s, v } = me.trip.motion;
    const points = bodyPoints(other.path, other.trip);
    const gap = roomAhead(me.path, s, points);
    if (gap > CONTACT || v < MOVING) return; // duran burun çarpmaz
    const nose = me.path.at(s);
    const hit = points.reduce((a, p) => (Math.hypot(p.x - nose.x, p.z - nose.z) < Math.hypot(a.x - nose.x, a.z - nose.z) ? p : a));
    const after = collideTrams({ v, mass: massOf(me.trip) }, { v: other.trip.motion.v, mass: massOf(other.trip) }, nose.dx * hit.dx + nose.dz * hit.dz);
    if (after.closing <= 0) return;
    this.strike(me, after.a, after.closing, true);
    this.strike(other, after.b, after.closing, false);
  }

  strike(runner, v, closing, isFault) {
    const struck = strikeTrip({ ...runner.trip, events: [] }, v, closing, isFault);
    if (runner === this.player) this.emit(struck.events);
    runner.trip = { ...struck, events: [] };
  }

  // Arabalara çarpma: dünya adımının bulduğu vuruşlar
  strikeAll(hits) {
    hits.forEach(({ tram, slow, closing, isFault }) => {
      const runner = [this.player, this.oncoming][tram];
      this.strike(runner, Math.max(0, runner.trip.motion.v - slow), closing, isFault);
    });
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
      tram: this.tramRoom < SHOW_TRAM ? { distance: this.tramRoom, isClose: v > 1 && this.tramRoom < (v * v) / 1.6 + 12 } : null,
      progress: trip.stops.map((x) => ({ name: x.name, at: (x.target - trip.stops[0].target) / (trip.stops.at(-1).target - trip.stops[0].target), served: x.served, missed: x.missed })),
      at: Math.max(0, Math.min(1, (s - trip.stops[0].target) / (trip.stops.at(-1).target - trip.stops[0].target))),
      curvature: path.curvature(s - 8), effort: trip.motion.effort, v, isSlipping: trip.motion.isSlipping, wiper: this.player.view.windscreen.isOn,
    };
  }

  setConditions(c) { [this.player, this.oncoming].forEach((r) => r.view.setConditions(c)); }
  dispose() { this.player.dispose(); this.oncoming.dispose(); this.signs.dispose(); this.listeners = []; }
}

