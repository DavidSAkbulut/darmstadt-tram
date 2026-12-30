import * as THREE from 'three';
import { Path } from './sim/path.js';
import { clearOf } from './world/clear.js';
import { WHOLE_ROUTES } from './sim/lines.js';
import { buildGround, GroundMirror, groundUniforms } from './world/ground.js';
import { buildCity } from './world/city.js';
import { buildTrack } from './world/track.js';
import { buildProps } from './world/props.js';
import { People } from './world/people.js';
import { CatView } from './world/cat.js';
import { Wildlife } from './world/wildlife.js';
import { Traffic } from './world/traffic.js';
import { TramLights } from './world/tramlights.js';
import { asset } from './assets.js';
import { buildLandmarks } from './world/landmarks.js';
import { buildTunnel } from './world/tunnel.js';
import { buildBarriers } from './world/barriers.js';
import { buildChurch } from './world/church.js';
import { buildDepot } from './world/depot.js';
import { buildKatharinen } from './world/katharinen.js';
import { buildPines } from './world/pines.js';
import { Forest } from './world/forest.js';
import { buildGraves } from './world/graves.js';
import { buildModau } from './world/modau.js';
import { buildStations } from './world/stations.js';
import { buildShrubs } from './world/shrubs.js';
import { buildGrades } from './world/grades.js';
import { buildRailway } from './world/railway.js';
import { buildVillage } from './world/village.js';
import { buildWagenhalle } from './world/wagenhalle.js';
import { buildWreck } from './world/wreck.js';
import { Atmosphere } from './world/sky.js';
import { Precipitation } from './world/weather.js';

const TEXTURES = { asphalt: true, asphalt_n: false, paving: true, paving_n: false, cobble: true, cobble_n: false, grass: true, grime: false, puddle: false };

export async function loadTextures(renderer) {
  const loader = new THREE.TextureLoader();
  const entries = await Promise.all(Object.entries(TEXTURES).map(async ([name, isColor]) => {
    const t = await loader.loadAsync(asset(`textures/${name}.webp`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return [name, t];
  }));
  return Object.fromEntries(entries);
}

export class World {
  constructor(map, textures, models, renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.tramLights = new TramLights(this.scene);
    this.map = map;
    this.textures = textures;
    this.paths = Object.fromEntries(Object.entries(map.routes).map(([k, r]) => [k, new Path(r.pts)]));
    this.centre = this.paths.round.at(map.routes.round.stops.find((x) => x.name === 'Luisenplatz').s);
    this.ground = groundUniforms(textures);
    this.groundGroup = buildGround(map, textures, this.ground);
    this.city = buildCity(map, textures);
    this.landmarks = buildLandmarks(map);
    this.track = buildTrack(map, textures, this.paths, models, this.ground);
    const isClear = clearOf(WHOLE_ROUTES.map((k) => this.paths[k]), 2.6);
    this.depot = buildDepot(map);
    this.props = buildProps(map, isClear, models);
    this.modau = buildModau(map.modau, this.props.snow);
    this.south = [this.depot, this.modau, buildKatharinen(map, this.paths), buildChurch(map.church), buildStations(map.stations), buildVillage(map.buildings),
      buildGrades(map.grades, textures, this.props.snow), buildWagenhalle(map.wagenhalle)]; // iki koldaki özel yapılar
    if (map.railway) this.south.push(buildRailway(map.railway, textures, this.props.snow));
    this.forest = new Forest(map.forest, map.hill, this.props.snow);
    this.traffic = new Traffic(map, 0.42, models);
    this.people = new People(map, this.paths, models);
    this.wildlife = new Wildlife(this.scene, map, this.paths);
    this.cat = new CatView(this.scene, models.cat.scene);
    this.scene.add(this.groundGroup, this.forest.group, this.city.group, this.landmarks.group, buildTunnel(map.tunnel, textures), this.track.group, ...this.south.map((x) => x.group), buildBarriers(map.barriers), buildPines(map.pines), buildShrubs(map.shrubs, this.props.snow), buildGraves(map.graves), this.props.group, this.traffic.group, this.people.group, buildWreck(models, this.paths.round));
    this.sky = new Atmosphere(this.scene, renderer);
    this.drops = new Precipitation(this.scene);
    this.mirror = new GroundMirror(this.ground);
    this.useMirror = true;
  }

  setConditions(timeId, weatherId) {
    const { time, weather } = this.sky.apply(timeId, weatherId);
    this.time = time;
    this.night = timeId === 'night';
    this.weather = weather;
    Object.assign(this.ground.uWet, { value: weather.wet });
    this.ground.uRain.value = weather.rain;
    this.ground.uSnow.value = weather.snow;
    this.city.uniforms.uLit.value = time.windows;
    this.city.uniforms.uWet.value = weather.wet;
    this.city.uniforms.uSnow.value = weather.snow;
    this.props.snow.value = weather.snow;
    this.props.lamps.setLevel(time.lamps, this.scene.fog.density);
    this.landmarks.setConditions(time.windows, weather.snow);
    this.track.setLamps(time.lamps);
    this.south.forEach((x) => x.setLamps(time.lamps));
    this.traffic.setLamps(time.lamps);
    this.people.setLamps(time.lamps);
    this.drops.apply(weather, this.scene.fog.color);
    return { lamps: time.lamps, weather, fog: this.scene.fog.color, fogDensity: this.scene.fog.density, bloom: time };
  }

  update(clock, dt, { focus, camera, trams, runners, isLive }) {
    this.ground.uTime.value = clock;
    this.sky.follow(focus, camera.position);
    this.props.lamps.update(focus);
    this.depot.update(focus);
    this.modau.update(clock);
    this.drops.update(clock, camera.position);
    const hits = this.traffic.update(dt, trams, camera.position, isLive ? runners.map((r) => r.body()) : []);
    this.people.update(dt, camera, runners);
    this.wildlife.update(clock, dt, camera.position, runners[0], isLive, this.night);
    this.cat.update(clock, dt, runners[0]);
    this.props.trees.update(camera.position);
    this.forest.update(camera.position);
    return hits;
  }

  reflect(camera, hidden) {
    const on = this.useMirror && this.weather.wet > 0;
    this.ground.uReflOn.value = on ? 1 : 0;
    if (on) this.mirror.render(this.renderer, this.scene, camera, [this.groundGroup, this.drops.rain, this.drops.snow, ...this.props.lamps.overlays.slice(0, 2), ...hidden]);
  }
}
