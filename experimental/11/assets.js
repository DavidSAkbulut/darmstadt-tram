// tools/stamp11.mjs üretir; elle değiştirilmez.
import { asset as base } from 'base/js/assets.js';

const MAP = 'experimental/11/map.json?v=1d8b8b38';
const VOICES = Object.freeze({
  'experimental/11/voice/last_pfungstadt.mp3': 'c4ba8a9f',
  'experimental/11/voice/next_bahnuebergang.mp3': '1c0f0152',
  'experimental/11/voice/next_eberstadt.mp3': 'd6ae8cf3',
  'experimental/11/voice/next_ostend.mp3': '2e950de1',
  'experimental/11/voice/next_thueringer.mp3': 'a56661af',
  'experimental/11/voice/next_walther.mp3': '916d3f8e',
  'experimental/11/voice/welcome11_hauptbahnhof.mp3': '74df5589',
  'experimental/11/voice/welcome11_pfungstadt.mp3': '576f632e',
});
export const asset = (path) => {
  if (path === 'data/map.json') return MAP;
  return VOICES[path] ? `${path}?v=${VOICES[path]}` : base(path);
};
