// Oyunu Edge'de açar, belirli saniyeye ilerletir, ekran görüntüsü alır.
// node tools/shot.mjs <playwright-core yolu> <çıktı klasörü> '<json görevler>'
import { createRequire } from 'node:module';
const [, , pw, out, tasksJson] = process.argv;
const { chromium } = createRequire(import.meta.url)(pw);
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const task of JSON.parse(tasksJson)) {
  const page = await browser.newPage({ viewport: { width: task.w ?? 1280, height: task.h ?? 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 700)); });
  await page.goto(`${task.base ?? 'http://localhost:8140/play.html'}?test&lang=${task.lang ?? 'tr'}&${task.q}`);
  await page.waitForFunction(() => window.tram?.ready || document.body.dataset.mode === 'failed', null, { timeout: 45000 }).catch((e) => errors.push(e.message));
  const info = await page.evaluate(async (k) => {
    const g = window.tram; if (!g) return 'yok';
    if (k.seconds !== undefined) {
      await g.start(); g.actions.auto();
      for (let i = 0; i < k.seconds * 5; i++) { g.state.session.advance(0.2); }
      if (k.at) for (let i = 0; i < 4000 && g.state.session.player.trip.motion.s < k.at; i++) g.state.session.advance(0.2);
      if (k.stop !== undefined) for (let i = 0; i < 4000 && !g.state.session.player.trip.stops[k.stop].served; i++) g.state.session.advance(0.2);
      while (g.rig.mode !== (k.cam ?? 'cab')) g.rig.next();
      if (k.orbit) g.rig.orbit = { ...g.rig.orbit, ...k.orbit };
    }
    if (k.look) g.rig.look = k.look;
    // live: insanlar ve trafik gerçek zamanla ilerler
    for (let i = 0; i < (k.live ?? 0.2) * 30; i++) g.frame(1 / 30);
    const gl = g.renderer.getContext(); const px = new Uint8Array(4);
    const t0 = performance.now(); for (let i = 0; i < 30; i++) { g.frame(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    return { ms: Math.round((performance.now() - t0) / 30), mode: g.state.mode, s: g.state.session?.player.trip.motion, stops: g.state.session?.player.trip.stops.map((x) => x.served) };
  }, task).catch((e) => e.message);
  if (task.hide) await page.addStyleTag({ content: 'body > *:not(canvas) { visibility: hidden !important; }' });
  await page.screenshot({ path: `${out}/${task.name}.png` });
  console.log(task.name, JSON.stringify(info), [...new Set(errors)].slice(0, 4).join('\n'));
  await page.close();
}
await browser.close();
