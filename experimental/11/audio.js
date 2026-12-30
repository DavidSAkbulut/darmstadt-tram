// Linie 11'in anons kayıtları; öteki sesler normal oyununkilerdir
import * as base from 'base/js/audio.js';
import { asset } from '../../js/assets.js';

export * from 'base/js/audio.js';

const LINE = '11';
const HOME = 'experimental/11/voice';
const LAST = 'last_pfungstadt';
const WELCOME = Object.freeze({ 'Pfungstadt Bahnhof': 'welcome11_pfungstadt', Hauptbahnhof: 'welcome11_hauptbahnhof' });
const NEXT = Object.freeze({ 'Thüringer Straße': 'next_thueringer', 'Walther-Rathenau-Straße': 'next_walther', 'Eberstadt Bahnhof': 'next_eberstadt', 'Ostendstraße': 'next_ostend', 'Bahnübergang': 'next_bahnuebergang' });
export const VOICES = Object.freeze([...Object.values(WELCOME), ...Object.values(NEXT), LAST]);

export function welcome(terminal, line) {
  const said = base.welcome(terminal, line);
  return String(line) === LINE ? { ...said, clip: WELCOME[terminal] } : said;
}
export function nextStop(name, isLast) {
  const said = base.nextStop(name, isLast);
  if (isLast) return name === 'Pfungstadt Bahnhof' ? { ...said, clip: LAST } : said;
  return NEXT[name] ? { ...said, clip: NEXT[name] } : said;
}

export class Audio extends base.Audio {
  load() {
    super.load();
    this.fetchAll(VOICES.map((name) => [name, asset(`${HOME}/${name}.mp3`)]));
  }

  // Normal oyundaki gibi: inemeyen kayıt sonraki seferde yeniden denenir
  fetchAll(files) {
    files.filter(([name]) => !this.clips[name] && !this.pending[name]).forEach(([name, url]) => {
      this.pending[name] = this.fetchClip(name, url).catch((error) => console.warn('Ses kaydı yüklenemedi:', error)).finally(() => { delete this.pending[name]; });
    });
  }
}
