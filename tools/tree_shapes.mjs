// Ağaç biçimlerini EZ-Tree (Dan Greenheck, MIT) ile üretir: ağa kapalı bir tarayıcı sayfasında çalışır.
// node tools/tree_shapes.mjs <playwright yolu> <çıktı klasörü> <ez-tree paketi> <three klasörü> "$(cat tools/tree_kinds.json)"  → ez.json
import { createRequire } from 'node:module'; import { readFileSync, writeFileSync } from 'node:fs';
const [, , pw, out, ez, vendor, list] = process.argv;
const { chromium } = createRequire(import.meta.url)(pw);
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 800 } });
p.on('pageerror', (e) => console.log('HATA', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('E', m.text()));
await p.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.protocol === 'data:' || u.protocol === 'blob:') return r.continue(); if (u.host !== 'ez.test') return r.abort();
  if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><script type="importmap">{"imports":{"three":"/v/three.module.js"}}</script>' });
  const f = u.pathname.startsWith('/v/') ? vendor + u.pathname.slice(2) : ez + u.pathname; return r.fulfill({ contentType: 'text/javascript', body: readFileSync(f) }); });
await p.goto('http://ez.test/');
const data = await p.evaluate(async (list) => {
  const THREE = await import('three'); const { Tree } = await import('/build/ez-tree.es.js');
  const res = [];
  for (const [i, o] of list.entries()) {
    const t = new Tree(); t.loadPreset(o.preset); 
    const set = (a, b) => Object.entries(b).forEach(([k, v]) => (v && typeof v === 'object' ? set(a[k], v) : (a[k] = v))); set(t.options, o.set ?? {}); t.generate();
    const get = (m) => { const g = m.geometry; return { p: [...g.attributes.position.array], n: [...g.attributes.normal.array], uv: [...g.attributes.uv.array], i: [...g.index.array] }; };
    const [branches, leaves] = [t.branchesMesh, t.leavesMesh]; const box = new THREE.Box3().setFromObject(t); const h = box.max.y;
    res.push({ name: o.name, h, w: box.max.x - box.min.x, d: box.max.z - box.min.z, tris: [branches.geometry.index.count / 3, leaves.geometry.index.count / 3], options: JSON.parse(JSON.stringify(t.options)), branches: get(branches), leaves: get(leaves) });

  }
  return res;
}, JSON.parse(list));
data.forEach((d) => console.log(d.name, 'boy', d.h.toFixed(1), 'en', d.w.toFixed(1), d.d.toFixed(1), 'üçgen', d.tris));
writeFileSync(`${out}/ez.json`, JSON.stringify(data)); await b.close();
