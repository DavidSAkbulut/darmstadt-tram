import { buildLimits, nextLimit } from './sim/limits.js';
import { zonesFor } from './sim/route.js';
import { buildTrip, stepTrip, strikeTrip, toggleDoors } from './sim/trip.js';
import { autopilot } from './sim/autopilot.js';
import { claimedPoints } from './sim/traffic.js';
import { bodyPoints, roomAhead } from './sim/ahead.js';
import { areLocked, isFree, roomOf, sectionsOf } from './sim/fleet.js';
import { enter, isThrough, routeKey, signOf, terminalOf, throughRoute } from './sim/lines.js';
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
const STUCK = Object.freeze({ hidden: 150, seen: 300, range: 220 }); // saniye ve metre; bu kadar bekleyen tramvay hattın ucuna alınır, göz önündeyse daha geç
const LOOK_EVERY = 6; // öteki tramvaylar bu kadar adımda bir çevresine bakar
const AWAY = [25, 50]; // saniye; haritadan çıkan tramvay bundan sonra geri gelir
const SEEN = 480; // metre; daha uzaktaki tramvay çizilmez
const BELOW = -600; // metre; çizilmeyen tramvayın yeri. Gizlenirse ışık sayısı değişir ve bütün gölgelendiriciler yeniden derlenir.
const CLEAR = 90; // metre; hatta giren tramvayın önünde kazalı araç olmamalı

// Hattaki bir tramvay: kurallar (trip) + görüntü (view)
export class Runner {
  static async create(world, id, key, surface) {
    const { line } = world.map.routes[key];
    const view = new TramView(await loadTram(id), id, world.textures, { line, name: terminalOf(key, line) });
    return new Runner(world, id, key, surface, view);
  }

  constructor(world, id, key, surface, view) {
    Object.assign(this, { world, id, key, surface, view, away: 0, locked: 0, stuck: 0, room: Infinity });
    this.path = world.paths[key];
    this.isThrough = isThrough(key);
    const route = world.map.routes[key];
    this.route = this.isThrough ? throughRoute(route, this.path.length, VEHICLES[id].length) : route;
    this.limits = buildLimits(this.path, zonesFor(this.route));
    this.sign = terminalOf(key, route.line);
    world.scene.add(view.group);
    this.reset();
  }

  reset(from = 0) {
    const trip = buildTrip({ route: this.route, vehicle: VEHICLES[this.id], limits: this.limits, surface: this.surface, from });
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

  step(controls) { this.trip = stepTrip(this.trip, controls, this.path, STEP); return this.trip.events; }
  toggleDoors() { this.trip = toggleDoors(this.trip); return this.trip.events; }

  pose() {
    this.view.pose(this.path, this.trip.motion.s);
    this.view.setDoors(this.trip.doors);
  }

  showSign() {
    const { line } = this.route;
    const sign = signOf(this.trip, this.key, line);
    if (sign === this.sign) return;
    this.sign = sign;
    this.view.setDestination({ line, name: sign });
  }

  // Kavşakları kapatan noktalar
  claimed() { return claimedPoints(this.path, this.trip); }
  body() { return { points: bodyPoints(this.path, this.trip), v: this.trip.motion.v, mass: massOf(this.trip) }; }

  dispose() { this.view.dispose(); }
}

// Oyuncunun hattında tur atan bir tramvay, haritanın kenarından gelen Linie 1 ve Linie 9
const othersOf = (line) => [routeKey({ line, direction: 'round' }), '1', '9'];

export class Session {
  static async create(world, options) {
    const surface = world.weather.snow > 0 ? 'snow' : world.weather.rain > 0 ? 'rain' : 'dry';
    const pool = VEHICLE_IDS.filter((v) => v !== options.vehicle);
    const first = Math.floor(Math.random() * pool.length);
    const [own, ...rest] = await Promise.allSettled([
      Runner.create(world, options.vehicle, routeKey(options), surface),
      ...othersOf(options.line).map((key, i) => Runner.create(world, pool[(first + i) % pool.length], key, surface)),
    ]);
    // Öteki tramvaylardan biri yüklenemezse sefer onsuz yapılır.
    const others = rest.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (own.status === 'rejected') { others.forEach((r) => r.dispose()); throw own.reason; }
    return new Session(world, options, own.value, others);
  }

  constructor(world, options, player, others) {
    Object.assign(this, { world, options, player, others, tramRoom: Infinity });
    this.controls = { lever: -0.4, emergency: false };
    this.auto = false;
    this.count = 0;
    const all = [player, ...others];
    all.forEach((a) => all.forEach((b) => { if (a !== b) sectionsOf(a, b); })); // sefer sırasında takılmasın diye önceden
    others.forEach((r) => { r.view.cabLight.visible = false; }); // kabin ışığı yalnız oyuncunun kabininde görülür
    this.deploy();
    this.look();
    this.accumulator = 0;
    this.signs = buildTripSigns(player.trip, player.path);
    world.scene.add(this.signs.group);
    this.listeners = [];
    if (player.trip.stops.length) this.player.trip = toggleDoors(this.player.trip);
  }

  // Aynı hattın tramvayı oyuncunun başlamadığı uçtan yola çıkar.
  deploy() {
    const same = this.others.find((r) => !r.isThrough);
    same?.reset(this.options.direction === 'back' ? 0 : same.route.stops.findIndex((x) => x.name === 'Schloss'));
    this.others.filter((r) => r.isThrough).forEach((r, i) => r.leave(2 + i * 9));
  }

  get running() { return [this.player, ...this.others.filter((r) => r.away <= 0)]; }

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
    const here = this.player.path.at(this.player.trip.motion.s);
    [this.player, ...this.others].forEach((r) => {
      const p = r.path.at(r.trip.motion.s);
      const isSeen = r === this.player || (r.away <= 0 && Math.hypot(p.x - here.x, p.z - here.z) < SEEN);
      r.view.isSeen = isSeen;
      r.view.group.position.y = isSeen ? 0 : BELOW;
      if (isSeen) { r.pose(); this.view(r); }
    });
    this.signs.update(this.player.trip.signals);
  }

  view(runner) {
    const lever = runner === this.player ? this.controls.lever : 0;
    runner.view.setLever(lever);
    runner.view.setBraking(runner.trip.motion.effort < -0.15 || runner.trip.motion.v < 0.05);
  }

  tick() {
    this.count++;
    this.look();
    if (this.auto && !this.player.trip.over) {
      const pilot = autopilot(this.player.trip, this.player.room);
      if (pilot.toggle) this.doors();
      this.controls = { lever: pilot.lever, emergency: false };
    }
    this.emit(this.player.step({ ...this.controls, isHeld: this.tramRoom < HELD && this.player.trip.motion.v < 0.5 }));
    this.others.forEach((r) => this.run(r));
    const { running } = this;
    running.filter((r) => r.room < NEAR).forEach((me) => running.forEach((other) => { if (other !== me) this.collide(me, other); }));
    this.player.showSign();
  }

  // Bilgisayarın sürdüğü tramvay
  run(r) {
    if (r.away > 0) { this.comeBack(r); return; }
    const pilot = autopilot(r.trip, r.room);
    if (pilot.toggle) r.toggleDoors();
    r.step(pilot);
    if (r.trip.over) { if (r.isThrough) r.leave(AWAY[0] + Math.random() * (AWAY[1] - AWAY[0])); else r.loop(); }
    this.unlock(r);
    r.showSign();
  }

  comeBack(r) {
    const away = r.away - STEP;
    r.away = away > 0 ? away : this.canPlace(r, this.running) ? 0 : 1;
  }

  canPlace(r, others) { return isFree(r, others) && roomAhead(r.path, r.trip.motion.s, this.world.traffic.wrecks) > CLEAR; }

  // Tramvay geri gidemez: burun buruna kalan ya da uzun süre yolu açılmayan tramvay, oyuncuya uzak uçtan yeniden başlar.
  unlock(r) {
    const { trip } = this.player;
    const isStill = r.trip.motion.v < MOVING && r.trip.doors === 0;
    r.stuck = isStill && r.room < HELD ? r.stuck + STEP : 0;
    r.locked = isStill && trip.motion.v < MOVING && trip.doors === 0 && areLocked(this.player, r) ? r.locked + STEP : 0;
    const me = this.player.path.at(trip.motion.s);
    const at = r.path.at(r.trip.motion.s);
    const patience = Math.hypot(at.x - me.x, at.z - me.z) < STUCK.range ? STUCK.seen : STUCK.hidden;
    if (r.locked < LOCKED && r.stuck < patience) return;
    if (r.isThrough) { r.leave(AWAY[0]); return; }
    const far = (k) => { const p = r.path.at(r.route.stops[k].s); return Math.hypot(p.x - me.x, p.z - me.z); };
    const ends = [0, r.route.stops.findIndex((x) => x.name === 'Schloss')].sort((a, b) => far(b) - far(a));
    const others = this.running.filter((o) => o !== r);
    if (!ends.some((k) => { r.reset(k); return this.canPlace(r, others); })) r.away = 1;
  }

  // Önündeki boş yer: öteki tramvaylar, tek ray kesimleri ve raydaki kazalı araçlar. Bilgisayarın tramvayları oyuncuya yol verir.
  look() {
    const { running } = this;
    const { wrecks } = this.world.traffic;
    const clear = (me) => (wrecks.length ? roomAhead(me.path, me.trip.motion.s, wrecks) : Infinity);
    this.tramRoom = roomOf(this.player, running);
    this.player.room = Math.min(this.tramRoom, clear(this.player));
    running.forEach((r, i) => { if (i > 0 && (this.count + i) % LOOK_EVERY === 0) r.room = Math.min(roomOf(r, running), clear(r)); });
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
      const runner = this.running[tram];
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
      line: this.options.line, kmh: v * 3.6, limit, lever: this.controls.lever, emergency: this.controls.emergency, doorsOpen: trip.doors > 0 || trip.doorsWanted, doorsWanted: trip.doorsWanted,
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

  setConditions(c) { [this.player, ...this.others].forEach((r) => r.view.setConditions(c)); }
  dispose() { [this.player, ...this.others].forEach((r) => r.dispose()); this.signs.dispose(); this.listeners = []; }
}

