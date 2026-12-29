// tools/stamp11.mjs üretir; elle değiştirilmez.
import { asset as base } from 'base/js/assets.js';

const MAP = 'experimental/11/map.json?v=1c155450';
export const asset = (path) => (path === 'data/map.json' ? MAP : base(path));
