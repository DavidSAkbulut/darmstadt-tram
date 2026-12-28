// Güzergâha özel hız bölgeleri.
// Heidelberger Landstraße boyunca hat kendi yatağındadır; OSM orada 60 km/h verir
const OPEN = new Set(['Landskronstraße', 'Lincoln-Siedlung', 'Marienhöhe', 'Friedrich-Ebert-Straße', 'Carl-Ulrich-Straße', 'Von-Ketteler-Straße', 'Katharinenstraße']);

// Griesheim kolunda hat baştan sona kendi yatağındadır (oyun varsayımı)
const WEST = new Set(['TZ Rhein Main', 'Maria-Goeppert-Straße', 'Waldfriedhof', 'Otto-Hesse-Straße', 'Flughafenstraße', 'Sankt Stephan', 'Kantstraße']);

// Bessungen'in dar sokakları ve tek ray kesimi; OSM orada 30 km/h verir
const NARROW = new Set(['Goethestraße', 'Freiberger Platz', 'Orangerie']);

export function zonesFor(route) {
  const avenue = new Set(['Berliner Allee', 'Rhein-/Neckarstraße']);
  const centre = new Set(['Luisenplatz', 'Schloss']);
  return route.stops.flatMap((stop, i) => {
    const next = route.stops[i + 1];
    const isAvenue = next && avenue.has(stop.name) && avenue.has(next.name);
    return [
      ...(isAvenue ? [{ from: stop.s + 20, to: next.s - 20, limit: 60 }] : []),
      ...(next && [OPEN, WEST].some((line) => line.has(stop.name) && line.has(next.name)) ? [{ from: stop.s + 20, to: next.s - 20, limit: 60 }] : []),
      ...(next && NARROW.has(stop.name) && NARROW.has(next.name) ? [{ from: stop.s + 20, to: next.s - 20, limit: 30 }] : []),
      ...(centre.has(stop.name) ? [{ from: stop.s - 130, to: stop.s + 130, limit: 25 }] : []),
      // Schloss çevresindeki dönüş halkası (oyun varsayımı)
      ...(next && stop.name === 'Luisenplatz' && next.name === 'Kongresszentrum' ? [{ from: stop.s + 130, to: next.s - 130, limit: 30 }] : []),
    ];
  });
}
