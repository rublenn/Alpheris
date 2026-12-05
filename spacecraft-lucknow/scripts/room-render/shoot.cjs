/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const angles = process.argv.slice(3).map(Number); const out = process.argv[2];
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 860 } });
  p.on('console', m => console.log('console:', m.text())); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8765/scene.html'); await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
  for (const a of angles) {
    const t = Date.now();
    const url = await p.evaluate((a) => window.renderAt(a), a);
    fs.writeFileSync(`${out}/frame_${String(a + 100).padStart(3, '0')}.png`, Buffer.from(url.split(',')[1], 'base64'));
    console.log('angle', a, (Date.now() - t) + 'ms');
  }
  await b.close();
})();
