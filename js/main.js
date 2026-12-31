import * as THREE from 'three';
import { catCost } from './sim/cat.js';
import { HISTORIC_IDS, VEHICLES, VEHICLE_IDS } from './sim/vehicles.js';
import { loadTextures, World } from './world.js';
import { loadModels } from './world/models.js';
import { Session } from './session.js';
import { FreeRunner, Runner } from './runner.js';
import { DIRECTIONS, DRIVABLE, FREE, LINES, isTerminal, placeOf, routeKey, terminalOf } from './sim/lines.js';
import { CameraRig } from './cameras.js';
import { drawScreens } from './cab.js';
import { Post } from './post.js';
import { Audio, nextStop, welcome } from './audio.js';
import { Music } from './music.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { asset } from './assets.js';
import { language, setLanguage, t } from './i18n.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const pick = (key, list, fallback) => (list.includes(params.get(key)) ? params.get(key) : fallback);
const isPhone = matchMedia('(pointer: coarse)').matches;
const QUALITY = { high: { ratio: 1.5, mirror: true, post: true, shadow: true, reach: 170, trees: 42 }, medium: { ratio: 1.1, mirror: false, post: true, shadow: true, reach: 130, trees: 26 }, low: { ratio: 1, mirror: false, post: false, shadow: false, reach: 85, trees: 0 } };

// Sonderfahrt yalnız tarihi araçlarla, hatlar yalnız bugünkü araçlarla yapılır
const fleetOf = (line) => (line === FREE ? HISTORIC_IDS : VEHICLE_IDS);
const CHOICE = { [FREE]: 'W57', line: 'ST15' };
const usual = (line) => CHOICE[line] ?? CHOICE.line;
const firstLine = pick('l', DRIVABLE, HISTORIC_IDS.includes(params.get('v')) ? FREE : '2');
const options = {
  vehicle: pick('v', fleetOf(firstLine), usual(firstLine)), line: firstLine, direction: pick('d', DIRECTIONS, 'out'), time: pick('t', ['day', 'blue', 'night'], 'blue'),
  weather: pick('w', ['clear', 'fog', 'rain', 'snow'], 'rain'), quality: pick('q', Object.keys(QUALITY), isPhone ? 'low' : 'high'),
};
const state = { mode: 'loading', session: null, preview: null, clock: 0, slow: 0, previewToken: 0 };
let renderer; let world; let post; let rig; let input;
const audio = new Audio();
const music = new Music();
const SLIP_SQUEAL = 0.03; // kayan tekerlek dar viraj gibi öter
const WIPER_RANGE = 80; // metre
const BUSY_RANGE = Object.freeze([120, 330]); // Luisenplatz'a uzaklık, metre
const hud = new Hud();
const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 1700);

function setMode(mode) {
  state.mode = mode;
  document.body.dataset.mode = mode;
  if (input) { input.active = mode === 'drive' || mode === 'pause'; input.paused = mode === 'pause'; }
  if (mode === 'pause' || mode === 'menu') audio.rest();
  if (mode === 'menu') music.goTo('menu');
  if (mode === 'drive' && music.place !== 'drive') music.goTo('drive');
  showMusic();
  const focus = { menu: 'start', pause: 'btn-resume', result: 'btn-again' }[mode];
  if (focus) $(focus).focus({ preventScroll: true });
}

function showMusic() { document.querySelectorAll('[data-music]').forEach((b) => b.setAttribute('aria-pressed', String(music.isOn))); }

function resize() {
  const [w, h] = [innerWidth, innerHeight];
  const q = QUALITY[options.quality];
  const ratio = Math.min(devicePixelRatio, q.ratio);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(w, h);
  post.resize(w, h, ratio);
  world.mirror.resize(w * ratio, h * ratio);
}

function applyQuality() {
  const q = QUALITY[options.quality];
  world.useMirror = q.mirror;
  post.enabled = q.post;
  world.sky.sun.castShadow = q.shadow;
  world.people.reach = q.reach;
  world.props.trees.near = q.trees;
  resize();
}

function applyConditions() {
  const c = world.setConditions(options.time, options.weather);
  post.apply(world.time);
  state.preview?.view.setConditions(c);
  state.session?.setConditions(c);
}

async function showPreview() {
  const token = ++state.previewToken;
  const runner = await (options.line === FREE ? FreeRunner.create(world, options.vehicle, 'dry') : Runner.create(world, options.vehicle, routeKey(options), 'dry'));
  if (token !== state.previewToken || state.session) { runner.dispose(); return; }
  state.preview?.dispose();
  runner.riders = 26; // menüdeki tramvay boş durmasın
  state.preview = runner;
  runner.view.carry(world.tramLights);
  applyConditions();
}

const isInside = () => Boolean(state.session) && (rig.mode === 'cab' || rig.mode === 'seat');

function onEvent(e) {
  const messages = {
    moving: () => hud.toast(t('moving'), 'warn'), offPlatform: () => hud.toast(t('offPlatform'), 'warn'), busy: () => hud.toast(t('busy'), 'warn'),
    arrived: () => hud.toast(t('arrived', { e: Math.abs(e.error).toFixed(1) }), 'good'), missed: () => { hud.toast(t('missed', { s: e.stop }), 'bad'); audio.alert(); },
    signal: () => { hud.toast(t('signal'), 'bad'); audio.alert(); }, harsh: () => hud.toast(t('harsh'), 'bad'), slip: () => hud.toast(t('slip'), 'warn'),
    crash: () => { hud.toast(t('crash'), 'bad'); audio.crash(e.speed); rig.jolt(e.speed); },
    catAhead: () => { hud.toast(t('catAhead'), 'warn'); audio.meow(isInside()); }, catSafe: () => hud.toast(t('catSafe'), 'good'),
    catScared: () => { hud.toast(t(options.line === FREE ? 'catScaredFree' : 'catScared', { n: catCost(1) }), 'bad'); audio.alert(); }, finished: finish,
  };
  messages[e.type]?.();
}

async function start() {
  if (state.mode !== 'menu') return;
  setMode('loading');
  const chosen = Object.freeze({ ...options });
  audio.start(chosen.vehicle);
  state.previewToken++;
  try {
    const session = await Session.create(world, chosen);
    state.preview?.dispose(); state.preview = null;
    state.session?.dispose();
    state.session = session;
  } catch (error) { fail(error); return; }
  applyConditions();
  state.session.onEvent(onEvent);
  $('btn-auto').setAttribute('aria-pressed', 'false');
  input.reset();
  state.announced = 0; state.wasWanted = true; state.hinted = false;
  rig.mode = 'cab'; rig.look = { yaw: 0, pitch: 0 }; rig.street = null; rig.heading = undefined;
  const isFree = chosen.line === FREE;
  hud.showTrip(state.session.player.trip, isFree);
  setMode('drive');
  if (state.session.player.surface !== 'dry') hud.toast(t('hintSlippery'), 'hint');
  hud.toast(t('hintStart'), 'hint');
  if (isFree) hud.toast(t('hintSwitch'), 'hint');
  else audio.announce(welcome(placeOf(terminalOf(routeKey(chosen), chosen.line)), chosen.line));
}

function finish() {
  hud.result(state.session.player.trip);
  $('btn-return').hidden = state.session.options.direction === 'round' || state.session.options.line === FREE;
  setMode('result');
  document.exitPointerLock?.();
}

function toMenu() {
  state.session?.dispose(); state.session = null;
  setMode('menu');
  showPreview().catch(fail);
}

function steer(side) { if (state.mode === 'drive') state.session.steer(side); }

const actions = {
  doors: () => { if (state.mode === 'drive') state.session.doors(); },
  bell: () => { if (state.mode === 'drive') audio.bell(); },
  camera: () => { if (state.mode === 'drive') rig.next(); },
  lights: () => { const v = state.session?.player.view; if (v) v.setHeadlights(!v.headOn); },
  wiper: () => { if (state.mode === 'drive') state.session.player.view.windscreen.toggle(); },
  auto: () => { if (state.mode !== 'drive') return; const s = state.session; s.auto = !s.auto; $('btn-auto').setAttribute('aria-pressed', String(s.auto)); if (!s.auto) input.reset(); },
  manual: () => { const s = state.session; if (s?.auto) { s.auto = false; $('btn-auto').setAttribute('aria-pressed', 'false'); } },
  pause: () => { if (state.mode === 'drive') setMode('pause'); else if (state.mode === 'pause') setMode('drive'); },
  music: () => { music.toggle(); showMusic(); },
  sound: () => { audio.setMuted(!audio.muted); music.setMuted(audio.muted); $('btn-sound').setAttribute('aria-pressed', String(!audio.muted)); },
  emergency: () => input.trip(),
  left: () => steer('left'),
  straight: () => steer('straight'),
  right: () => steer('right'),
};

function drive(dt) {
  const { session } = state;
  const controls = input.update(dt);
  if (!session.auto) session.controls = controls;
  session.advance(dt);
  const s = session.status();
  const { trip } = session.player;
  hud.update(s);
  state.screenClock = (state.screenClock ?? 0) + dt;
  if (rig.mode === 'cab' && state.screenClock > 0.09) { state.screenClock = 0; drawScreens(session.player.view.screens, s, VEHICLES[session.options.vehicle].dash); }
  if (s.doorsWanted !== state.wasWanted) { audio.doors(s.doorsWanted); state.wasWanted = s.doorsWanted; }
  const isClose = Boolean(s.tram?.isClose);
  if (isClose && !state.isClose && !session.auto) { hud.toast(t('tramAhead'), 'warn'); audio.alert(); }
  state.isClose = isClose;
  if (!s.doorsOpen && !state.hinted) { state.hinted = true; hud.toast(t('hintClosed'), 'hint'); }
  // Durak anonsu: kalkıştan sonra ve yaklaşırken bir kez
  const target = trip.stops[trip.next];
  if (trip.next > state.announced && target && !target.served && trip.motion.v > 3) {
    state.announced = trip.next;
    // Hauptbahnhof'tan sonra yolcusuz dönüş halkası gelir; anons yerine sürücüye ipucu verilir.
    if (session.options.line !== FREE && isTerminal(target.name) && trip.stops[trip.next - 1].name === target.name) hud.toast(t('loop'), 'hint');
    else audio.announce(nextStop(target.name, session.options.line !== FREE && (isTerminal(target.name) || trip.next === trip.stops.length - 1)));
  }
  audio.update({ v: s.v, effort: s.effort, curvature: s.isSlipping ? Math.max(SLIP_SQUEAL, Math.abs(s.curvature)) : s.curvature, rain: world.weather.rain, active: true, inside: rig.mode === 'cab' || rig.mode === 'seat', ...surroundings(session) });
}

// Şehir merkezine yakınlık (0..1) ve karşı tramvaya uzaklık
function surroundings({ player, running }) {
  const here = player.path.at(player.trip.motion.s);
  const distance = (p) => Math.hypot(p.x - here.x, p.z - here.z);
  const [near, far] = BUSY_RANGE;
  const centre = distance(world.centre);
  const other = Math.min(...running.slice(1).map((r) => (r.trip.motion.v > 2 ? distance(r.path.at(r.trip.motion.s)) : Infinity)));
  const { trip } = player;
  const stop = trip.stops[trip.next];
  const toStop = stop && !stop.served && stop.target > trip.motion.s ? stop.target - trip.motion.s : Infinity;
  return { busy: Math.max(0, Math.min(1, (far - centre) / (far - near))), oncoming: other, toStop };
}

// Uzaktaki tramvayın sileceği yeniden çizilmez
const isNear = ({ view }) => view.isSeen && view.modules[0].node.position.distanceToSquared(camera.position) < WIPER_RANGE ** 2;

function watchSpeed(dt) {
  if (state.mode !== 'drive' || document.hidden) return;
  state.slow = dt > 1 / 26 ? state.slow + dt : Math.max(0, state.slow - dt * 2);
  if (state.slow < 5 || options.quality === 'low' || params.has('q')) return;
  state.slow = 0;
  options.quality = options.quality === 'high' ? 'medium' : 'low';
  document.querySelector(`input[name="quality"][value="${options.quality}"]`).checked = true;
  applyQuality();
  hud.toast(t('lowered'));
}

function frame(dt) {
  state.clock += dt;
  music.update(dt, audio.isTalking);
  const runner = state.session?.player ?? state.preview;
  if (!runner) return;
  if (state.mode === 'drive') { drive(dt); watchSpeed(dt); } else audio.update({ v: 0, effort: 0, curvature: 0, rain: 0, active: false });
  const inCab = Boolean(state.session) && rig.mode === 'cab';
  if (state.session) { rig.update(runner, dt); rig.tremble(dt); } else rig.menu(runner, dt);
  runner.view.setCabView(inCab);
  const running = state.session ? state.session.running : [runner];
  if (state.mode !== 'pause') running.forEach((r) => r.view.windscreen.update(dt, r === runner || isNear(r)));
  camera.updateMatrixWorld();
  const { trip, path } = runner;
  const c = path.at(trip.motion.s - 8);
  const trams = state.session ? running.map((r) => r.claim()) : [];
  const hits = world.update(state.clock, state.mode === 'pause' ? 0 : dt, { focus: c, camera, trams, runners: running, isLive: state.mode === 'drive' });
  const inside = isInside();
  audio.birds(state.mode === 'drive' ? world.wildlife.distance : Infinity, inside, world.weather.rain);
  const { takeoff } = world.wildlife.pigeons;
  if (takeoff) audio.wings(takeoff, inside);
  if (state.mode === 'drive') state.session.strikeAll(hits);
  world.reflect(camera, inCab ? runner.view.frontMeshes : []);
  post.render(state.clock);
}

// Hat değişince araç listesi de değişir; önceki seçim o hat için hatırlanır
function fitVehicle() {
  const fleet = fleetOf(options.line);
  document.querySelectorAll('input[name="vehicle"]').forEach((x) => { x.closest('label').hidden = !fleet.includes(x.value); });
  $('directions').hidden = options.line === FREE;
  $('branch').hidden = options.line !== FREE;
  if (fleet.includes(options.vehicle)) return;
  options.vehicle = state.chosen?.[options.line === FREE ? FREE : 'line'] ?? usual(options.line);
  document.querySelector(`input[name="vehicle"][value="${options.vehicle}"]`).checked = true;
}

function remember() { state.chosen = { ...state.chosen, [options.line === FREE ? FREE : 'line']: options.vehicle }; }

function bindMenu() {
  const groups = { vehicle: [...VEHICLE_IDS, ...HISTORIC_IDS], direction: DIRECTIONS, time: ['day', 'blue', 'night'], weather: ['clear', 'fog', 'rain', 'snow'], quality: Object.keys(QUALITY) };
  for (const [name, values] of Object.entries(groups)) {
    values.forEach((v) => {
      const radio = document.querySelector(`input[name="${name}"][value="${v}"]`);
      radio.checked = options[name] === v;
      radio.addEventListener('change', () => {
        if (name === 'line') remember();
        options[name] = v;
        if (name === 'line') fitVehicle();
        if (name === 'quality') applyQuality();
        else if (['vehicle', 'line', 'direction'].includes(name)) { showPreview().catch(fail); describe(); } else applyConditions();
      });
    });
  }
  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lang === language()));
    b.addEventListener('click', () => { setLanguage(b.dataset.lang); document.querySelectorAll('[data-lang]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); describe(); });
  });
  // Hat seçimi açılır menü. İki sayfada da tam liste gösterilir; '11' deneysel sayfanın kapısıdır,
  // normal sayfada sürülemeyen bir hat seçilince sayfa betiği doğru sayfaya yönlendirir.
  const lineMenu = $('line');
  const lineValues = ['1', '2', '3', '6', '7', '8', '9', '10', '11', FREE];
  lineMenu.replaceChildren(...lineValues.map((v) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = v === FREE ? 'Sonderfahrt' : `Linie ${v}`;
    return o;
  }));
  lineMenu.value = lineValues.includes(options.line) ? options.line : '2';
  lineMenu.addEventListener('change', () => {
    const v = lineMenu.value;
    // '11' ve bu haritada güzergâhı olmayan hatlarda sayfa betiği yönlendirir; önizleme açma
    if (v !== FREE && !world.map.routes[routeKey({ line: v, direction: options.direction })]) return;
    remember();
    options.line = v;
    fitVehicle();
    showPreview().catch(fail);
    describe();
  });
  fitVehicle();
  document.querySelectorAll('#switch button').forEach((b) => b.addEventListener('click', () => { steer(b.dataset.side); b.blur(); }));
  $('start').addEventListener('click', start);
  $('btn-resume').addEventListener('click', actions.pause);
  $('btn-again').addEventListener('click', () => { setMode('menu'); start(); });
  $('btn-return').addEventListener('click', () => {
    options.direction = options.direction === 'out' ? 'back' : 'out';
    document.querySelector(`input[name="direction"][value="${options.direction}"]`).checked = true;
    setMode('menu'); start();
  });
  document.querySelectorAll('[data-music]').forEach((b) => b.addEventListener('click', (e) => { actions.music(); e.currentTarget.blur(); }));
  document.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', toMenu));
  for (const name of ['doors', 'bell', 'camera', 'lights', 'wiper', 'auto', 'pause', 'sound', 'emergency']) $(`btn-${name}`).addEventListener('click', (e) => { actions[name](); e.currentTarget.blur(); });
}

function describe() {
  const v = VEHICLES[options.vehicle];
  const isFree = options.line === FREE;
  $('menu-line').textContent = isFree ? 'S' : options.line;
  $('menu-route').textContent = isFree ? t('freeRoute') : LINES[options.line].ends.map(placeOf).join(' – ');
  if (!isFree) {
    const [from, to] = LINES[options.line].ends.map((x) => placeOf(x).replace('Hauptbahnhof', 'Hbf'));
    $('way-out').textContent = `${from} → ${to}`; $('way-back').textContent = `${to} → ${from}`;
  }
  $('line-about').textContent = t(isFree ? 'aboutFree' : `about${options.line}`);
  const facts = [[t('built'), String(v.year)], [t('length'), `${v.length.toLocaleString(language(), { maximumFractionDigits: 1 })} m`], [t('places'), String(v.seats + v.standing)], [t('weight'), `${v.massT.toLocaleString(language())} t`]];
  $('facts').replaceChildren(...facts.map(([k, x]) => { const d = document.createElement('div'); const dt = document.createElement('dt'); const dd = document.createElement('dd'); dt.textContent = k; dd.textContent = x; d.append(dt, dd); return d; }));
  $('maker').textContent = `${v.maker}, ${t(options.vehicle === 'ST12' || v.isHistoric ? 'highFloor' : 'lowFloor')}`;
}

function fail(error) {
  console.error(error);
  $('loading-text').textContent = t('failed');
  setMode('failed');
}

async function boot() {
  setLanguage(language());
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const [map, textures, models] = await Promise.all([
    fetch(asset('data/map.json')).then((r) => { if (!r.ok) throw new Error(`map.json: ${r.status}`); return r.json(); }),
    loadTextures(renderer),
    loadModels(renderer),
  ]);
  // Önceki haritada 9 yalnızca geçiş hattıydı. Yeni harita yüklenene dek eski güzergâhı kullan.
  if (map.routes['9'] && !map.routes['9round']) {
    map.routes['9round'] = map.routes['9'];
    if (options.line === '9') options.line = '2';
  }
  world = new World(map, textures, models, renderer);
  post = new Post(renderer, world.scene, camera);
  rig = new CameraRig(camera, $('view'));
  input = new Input($('lever'), actions);
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (params.has('test')) return;
    audio.setHidden(document.hidden); music.setHidden(document.hidden);
    if (document.hidden && state.mode === 'drive') actions.pause();
  });
  applyQuality();
  bindMenu();
  describe();
  await showPreview();
  if (!params.has('test')) music.attach();
  setMode('menu');
  const timer = new THREE.Timer();
  timer.connect(document);
  if (!params.has('test')) renderer.setAnimationLoop(() => { timer.update(); frame(Math.min(Math.max(timer.getDelta(), 0), 0.1)); });
  // Test kancası: ?test ile kareler dışarıdan ilerletilir.
  window.tram = { state, options, actions, rig, world, renderer, frame, start, camera, ready: true };
}

boot().catch(fail);
