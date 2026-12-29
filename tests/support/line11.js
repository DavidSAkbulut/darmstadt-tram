// Testlerde Linie 11 sayfasının modüllerini ve haritasını kullandırır (play-11.html'deki adres eşlemesinin aynısı).
// Önce bu dosya, sonra oyunun modülleri "await import" ile yüklenir.
import { registerHooks } from 'node:module';
import { REPLACED } from '../../tools/stamp11.mjs';

const ROOT = new URL('../../', import.meta.url).href;
const HOME = 'experimental/11/';
process.env.TRAM_MAP = `../../${HOME}map.json`;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('base/')) return { url: ROOT + specifier.slice(5), shortCircuit: true };
    const found = next(specifier, context);
    const own = found.url.startsWith(ROOT) && REPLACED[found.url.slice(ROOT.length)];
    return own ? { ...found, url: `${ROOT}${HOME}${own}` } : found;
  },
});
