// Linie 11'in hız bölgeleri: Pfungstädter ve Eberstädter Straße'nin yanındaki kendi yatağında 60 km/h
import { zonesFor as base } from 'base/js/sim/route.js';

const OPEN = new Set(['Eberstadt Bahnhof', 'Ostendstraße', 'Bahnübergang']);

export function zonesFor(route) {
  const own = route.stops.flatMap((stop, i) => {
    const next = route.stops[i + 1];
    return next && OPEN.has(stop.name) && OPEN.has(next.name) ? [{ from: stop.s + 20, to: next.s - 20, limit: 60 }] : [];
  });
  return [...base(route), ...own];
}
