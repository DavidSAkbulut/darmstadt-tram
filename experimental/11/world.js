// Dünyaya yalnız Linie 11 haritasında olan yapıları ekler
import { World as Base } from 'base/js/world.js';
import { buildParkedBus } from './parkedbus.js';
import { buildRailBridge } from './railbridge.js';

export { loadTextures } from 'base/js/world.js';

export class World extends Base {
  constructor(map, textures, models, renderer) {
    super(map, textures, models, renderer);
    this.scene.add(buildRailBridge(map.grades), buildParkedBus(models));
  }
}
