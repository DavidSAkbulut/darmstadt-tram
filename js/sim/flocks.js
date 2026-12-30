// Güvercinlerin yeri: Luisenplatz'da hep, öteki duraklarda arada bir
const HOME = 'Luisenplatz';
const CHANCE = 0.12; // öteki durakların bu kadarında sürü vardır
// Üstünde sürü uçan duraklar; ilki Luisenplatz
export const FLYING = Object.freeze([HOME, 'Orangerie', 'Waldfriedhof', 'Frankenstein']);

// Bir sefer boyunca durağın kararı değişmez: [ad → sürü var mı]
export function flockPlan(random = Math.random) {
  const known = new Map([[HOME, true]]);
  return (name) => {
    if (!known.has(name)) known.set(name, random() < CHANCE);
    return known.get(name);
  };
}
