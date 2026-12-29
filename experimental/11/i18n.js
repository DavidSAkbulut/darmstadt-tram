// Linie 11 sayfasının ek yazıları
import * as base from 'base/js/i18n.js';

export * from 'base/js/i18n.js';

const TEXT = Object.freeze({
  de: { about11: 'Hauptbahnhof – Pfungstadt. Erfundene Versuchsstrecke: ab Katharinenstraße nach Westen, unter Bahn und A 5 hindurch bis zur Wendeschleife am Busbahnhof.', normalMenu: 'Zum normalen Menü' },
  en: { about11: 'Hauptbahnhof – Pfungstadt. A fictional trial line: west from Katharinenstraße, under the railway and the A 5, to the turning loop at the bus station.', normalMenu: 'Go to the normal menu' },
  tr: { about11: 'Hauptbahnhof – Pfungstadt. Kurgusal deneme hattı: Katharinenstraße’den batıya, demiryolunun ve A 5’in altından geçip otobüs garındaki halkada döner.', normalMenu: 'Normal menüye git' },
});
const own = (key) => TEXT[base.language()][key];

export const t = (key, vars) => own(key) ?? base.t(key, vars);
export function setLanguage(next, root = document) {
  base.setLanguage(next, root);
  root.querySelectorAll('[data-t]').forEach((el) => { const text = own(el.dataset.t); if (text) el.textContent = text; });
}
