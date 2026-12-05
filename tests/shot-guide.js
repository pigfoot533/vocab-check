// 勇者の手引き：ログイン画面のボタン、スライド（縦・横）
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html', OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [nm, vp] of [['横', { width: 1180, height: 820 }], ['縦', { width: 820, height: 1180 }]]) {
    const c = await b.newContext({ viewport: vp, serviceWorkers: 'block' });
    await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
    const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(APP); await p.waitForSelector('#guide'); await p.evaluate(() => document.fonts.ready);
    if (nm === '横') await p.screenshot({ path: `${OUT}/ログイン_手引きボタン.png` });
    await p.click('#guide'); await p.waitForSelector('.g-cap h3');
    const titles = [];
    for (let i = 0; i < 10; i++) {
      await p.waitForTimeout(i === 0 ? 1800 : 1700); titles.push((await p.textContent('.g-cap h3')).trim());
      if ([0, 2, 6].includes(i)) await p.screenshot({ path: `${OUT}/手引き_${i + 1}_${nm}.png` });
      if (i < 9) await p.click('#gNext');
    }
    if (nm === '横') console.log('スライド:', titles.join(' ／ '));
    if (nm === '横') { await p.click('#gClose'); console.log('閉じたあと:', (await p.$('.guide')) ? '残っている（×）' : '閉じた'); }
  }
  console.log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
