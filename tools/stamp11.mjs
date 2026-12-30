// Deneysel Linie 11 sayfasını normal sayfadan üretir: node tools/stamp11.mjs   Yalnız denetim: --check
// Normal sayfa Linie 11'in hiçbir dosyasını yüklemez; burada bazı modüllerin yerine experimental/11'dekiler geçer.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build as buildNormal, isCurrent } from './stamp.mjs';

const HOME = 'experimental/11';
const at = (path) => new URL(`../${path}`, import.meta.url);
const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8);
const read = (path) => readFileSync(at(path), 'utf8').replaceAll('\r', '');
// Yerine geçilen modül → Linie 11'deki dosyası; asıl modül "base/…" adıyla yüklenir
export const REPLACED = Object.freeze({ 'js/sim/lines.js': 'lines.js', 'js/sim/route.js': 'route.js', 'js/i18n.js': 'i18n.js', 'js/world/network.js': 'network.js', 'js/world/katharinen.js': 'katharinen.js', 'js/world.js': 'world.js', 'js/assets.js': 'assets.js', 'js/audio.js': 'audio.js' });
const EXTRA = ['railbridge.js', 'parkedbus.js', 'pfungstadt.js', 'tankstelle.js', 'grossmarkt.js', 'unterfuehrung.js', 'footprints.js'];

const fileDigest = (path) => createHash('sha256').update(readFileSync(at(path))).digest('hex').slice(0, 8);
const voices = () => readdirSync(at(`${HOME}/voice`)).sort().map((f) => `  '${HOME}/voice/${f}': '${fileDigest(`${HOME}/voice/${f}`)}',\n`).join('');

const assetModule = () => `// tools/stamp11.mjs üretir; elle değiştirilmez.
import { asset as base } from 'base/js/assets.js';

const MAP = '${HOME}/map.json?v=${digest(read(`${HOME}/map.json`))}';
const VOICES = Object.freeze({
${voices()}});
export const asset = (path) => {
  if (path === 'data/map.json') return MAP;
  return VOICES[path] ? \`\${path}?v=\${VOICES[path]}\` : base(path);
};
`;

function swap(text, from, to) {
  if (!text.includes(from)) throw new Error(`play.html içinde bulunamadı: ${from}`);
  return text.replace(from, () => to);
}

function mapImports(page, version) {
  return page.replace(/<script type="importmap">(.*?)<\/script>/s, (_, json) => {
    const { imports } = JSON.parse(json);
    const own = (file) => `./${HOME}/${file}?v=${version(file)}`;
    const swapped = Object.entries(REPLACED).flatMap(([path, file]) => [[`base/${path}`, imports[`./${path}`]], [`./${path}`, own(file)]]);
    const extra = EXTRA.map((file) => [`./${HOME}/${file}`, own(file)]);
    return `<script type="importmap">${JSON.stringify({ imports: { ...imports, ...Object.fromEntries([...swapped, ...extra]) } })}</script>`;
  });
}

export function build() {
  const assets = assetModule();
  const version = (file) => digest(file === 'assets.js' ? assets : read(`${HOME}/${file}`));
  const normal = buildNormal()['play.html'].replaceAll('\r', '');
  const named = swap(normal, '<b id="menu-line">2</b> <span id="menu-route">Hauptbahnhof – Schloss</span>', '<b id="menu-line">11</b> <span id="menu-route">Hauptbahnhof – Pfungstadt Bahnhof</span>');
  const described = swap(named, 'vom Hauptbahnhof zum Schloss, direkt im Browser.', 'auf der erfundenen Linie 11 nach Pfungstadt, direkt im Browser.');
  const linked = swap(described, 'data-t="loading">Stadt wird geladen</p>', 'data-t="loading">Stadt wird geladen</p><a id="normal-menu" href="play.html" data-t="normalMenu">Zum normalen Menü</a>');
  const styled = swap(linked, '</head>', '<style>#normal-menu { display: none; color: inherit; } [data-mode=failed] #normal-menu { display: inline; }</style>\n</head>');
  return { [`${HOME}/assets.js`]: assets, 'play-11.html': mapImports(styled, version) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stale = Object.entries(build()).filter(([path, text]) => !isCurrent(path, text));
  if (process.argv.includes('--check')) { if (stale.length) { process.stderr.write(`Eski sürüm: ${stale.map(([p]) => p).join(', ')}\n`); process.exitCode = 1; } } else stale.forEach(([path, text]) => writeFileSync(at(path), text));
}
