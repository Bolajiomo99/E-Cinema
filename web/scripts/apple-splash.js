// Makes the iPhone/iPad launch screens in public/splash and lib/apple-splash.ts.
// Run from web/: node scripts/apple-splash.js $PWD (needs Playwright installed).
const { chromium } = require('playwright');
const fs = require('fs');
const root = process.argv[2];
const phones = [[320,568,2],[375,667,2],[414,736,3],[375,812,3],[414,896,2],[414,896,3],[390,844,3],[428,926,3],[393,852,3],[430,932,3],[402,874,3],[440,956,3],[420,912,3]];
const pads = [[768,1024,2],[744,1133,2],[810,1080,2],[820,1180,2],[834,1112,2],[834,1194,2],[834,1210,2],[1024,1366,2],[1032,1376,2]];
const font = fs.readFileSync(root + '/public/fonts/bebas-neue-latin.woff2').toString('base64');
const html = `<html><head><style>@font-face{font-family:B;src:url(data:font/woff2;base64,${font})}html,body{margin:0;height:100%;background:#0a0a0c}body{display:grid;place-items:center}
.w{font:400 min(18vw,96px) B;color:#e3182d;letter-spacing:.02em;border-bottom:.08em solid #e3182d;border-radius:0 0 50% 50%/0 0 .16em .16em;line-height:1.05}</style></head><body><div class="w">E-CINEMA</div></body></html>`;
(async () => {
  const b = await chromium.launch(); const out = [];
  const list = [...phones.map(x=>[...x,'portrait']), ...pads.map(x=>[...x,'portrait']), ...pads.map(([w,h,d])=>[w,h,d,'landscape'])];
  for (const [w,h,d,o] of list) {
    const vw = o==='portrait'?w:h, vh = o==='portrait'?h:w;
    const p = await b.newPage({ viewport:{width:vw,height:vh}, deviceScaleFactor:d });
    await p.setContent(html); await p.evaluate(()=>document.fonts.ready);
    const name = `splash-${vw*d}x${vh*d}.png`;
    await p.screenshot({ path: `${root}/public/splash/${name}` }); await p.close();
    out.push({ url: `/splash/${name}`, media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: ${o})` });
  }
  await b.close();
  fs.writeFileSync(root + '/lib/apple-splash.ts', `// iPhone and iPad launch screens shown while E-Cinema opens from the home screen (made by scripts/apple-splash.js).\nexport const appleSplash = ${JSON.stringify(out, null, 2)};\n`);
})();
