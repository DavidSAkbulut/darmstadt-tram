// Tarayıcı eski dosyayı yeni sayfayla karıştırmasın diye her dosyanın adresine içeriğinin özetini ekler.
// Yayından önce: node tools/stamp.mjs   Yalnız denetim: node tools/stamp.mjs --check
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const at = (path) => new URL(`../${path}`, import.meta.url);
const TEXT = new Set(['.js', '.css', '.json']);
const LISTED = 'js/assets.js';

const filesIn = (folder, type) => readdirSync(at(folder), { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && type.includes(extname(f.name)))
  .map((f) => `${f.parentPath.replaceAll('\\', '/').split(fileURLToPath(at('')).replaceAll('\\', '/'))[1]}/${f.name}`.replaceAll('//', '/')).sort();
const digest = (content) => createHash('sha256').update(content).digest('hex').slice(0, 8);
const content = (path) => (TEXT.has(extname(path)) ? readFileSync(at(path), 'utf8').replaceAll('\r', '') : readFileSync(at(path)));

function assetList() {
  const paths = [...filesIn('data', ['.json']), ...filesIn('models', ['.glb', '.json']), ...filesIn('textures', ['.webp']), ...filesIn('sounds', ['.mp3'])];
  const rows = paths.map((p) => `  '${p}': '${digest(content(p))}',`).join('\n');
  return `// tools/stamp.mjs üretir; elle değiştirilmez.\nconst VERSIONS = Object.freeze({\n${rows}\n});\n\nexport const asset = (path) => (VERSIONS[path] ? \`\${path}?v=\${VERSIONS[path]}\` : path);\n`;
}

const stampLinks = (page, version) => page.replace(/(href|src)="((?:js|site)\/[\w/]+\.(?:js|css)|play\.css)(?:\?v=\w+)?"/g, (_, name, path) => `${name}="${path}?v=${version(path)}"`);

function stampImports(page, modules, version, fixed) {
  const imports = { ...fixed, ...Object.fromEntries(modules.map((m) => [`./${m}`, `./${m}?v=${version(m)}`])) };
  return page.replace(/<script type="importmap">.*?<\/script>/s, () => `<script type="importmap">${JSON.stringify({ imports })}</script>`);
}

export function build() {
  const list = assetList();
  const version = (path) => digest(path === LISTED ? list : content(path));
  const three = { three: './vendor/three/three.module.js', 'three/addons/': './vendor/three/addons/' };
  const modules = [...new Set([...filesIn('js', ['.js']), LISTED])].sort();
  const read = (path) => readFileSync(at(path), 'utf8');
  return {
    [LISTED]: list,
    'play.html': stampLinks(stampImports(read('play.html'), modules, version, three), version),
    'index.html': stampLinks(stampImports(read('index.html'), ['site/text.js', 'site/winter.js'], version, {}), version),
  };
}

export const isCurrent = (path, text) => { try { return readFileSync(at(path), 'utf8').replaceAll('\r', '') === text.replaceAll('\r', ''); } catch { return false; } };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stale = Object.entries(build()).filter(([path, text]) => !isCurrent(path, text));
  if (process.argv.includes('--check')) { if (stale.length) { process.stderr.write(`Eski sürüm: ${stale.map(([p]) => p).join(', ')}\n`); process.exitCode = 1; } } else stale.forEach(([path, text]) => writeFileSync(at(path), text));
}
