// Dünyaya yalnız Linie 11 haritasında olan yapıları ekler
import { World as Base } from 'base/js/world.js';
import { withoutPlants } from './footprints.js';
import { buildGrossmarkt } from './grossmarkt.js';
import { buildParkedBus } from './parkedbus.js';
import { buildPfungstadt } from './pfungstadt.js';
import { buildRailBridge } from './railbridge.js';
import { buildTankstelle } from './tankstelle.js';
import { buildUnterfuehrung } from './unterfuehrung.js';

export { loadTextures } from 'base/js/world.js';

export class World extends Base {
  constructor(whole, textures, models, renderer) {
    const map = withoutPlants(whole);
    super(map, textures, models, renderer);
    const own = [buildPfungstadt(map), buildTankstelle(), buildGrossmarkt(), buildUnterfuehrung(map.grades)];
    this.south = [...this.south, ...own]; // akşam lambaları öteki yapılarla birlikte yanar
    this.scene.add(buildRailBridge(map.grades), buildParkedBus(models), ...own.map((x) => x.group));
  }
}
