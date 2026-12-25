// Güzergâha özel hız bölgeleri.
// Heidelberger Landstraße boyunca hat kendi yatağındadır; OSM orada 60 km/h verir
const OPEN = new Set(['Landskronstraße', 'Lincoln-Siedlung', 'Marienhöhe', 'Friedrich-Ebert-Straße', 'Carl-Ulrich-Straße', 'Von-Ketteler-Straße', 'Katharinenstraße']);

export function zonesFor(route) {
  const avenue = new Set(['Berliner Allee', 'Rhein-/Neckarstraße']);
  const centre = new Set(['Luisenplatz', 'Schloss']);
  const isOpen = (name) => OPEN.has(name);
  return route.stops.flatMap((stop, i) => {
    const next = route.stops[i + 1];
    const isAvenue = next && avenue.has(stop.name) && avenue.has(next.name);
    return [
      ...(isAvenue ? [{ from: stop.s + 20, to: next.s - 20, limit: 60 }] : []),
      ...(next && isOpen(stop.name) && isOpen(next.name) ? [{ from: stop.s + 20, to: next.s - 20, limit: 60 }] : []),
      ...(centre.has(stop.name) ? [{ from: stop.s - 130, to: stop.s + 130, limit: 25 }] : []),
      // Schloss çevresindeki dönüş halkası (oyun varsayımı)
      ...(next && stop.name === 'Luisenplatz' && next.name === 'Schloss' ? [{ from: stop.s + 130, to: next.s - 130, limit: 30 }] : []),
    ];
  });
}
