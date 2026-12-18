// iPad（タッチ）で、押せないヒントのボタンを何度もタップしても、10秒たつまで ひらかない
const { chromium, devices } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const cfg = `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-14'};`;
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ ...devices['iPad (gen 7) landscape'], serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: cfg }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.tap('#login'); await p.waitForSelector('#go'); await p.tap('#go'); await p.waitForSelector('.sentence', { timeout: 15000 });
  const t0 = Date.now();
  for (let i = 0; i < 12; i++) { await p.tap('#hint', { force: true }).catch(() => {}); await p.tap('#hintBtn', { force: true }).catch(() => {}); await p.waitForTimeout(400); if (await p.$('#hint .ja')) break; }
  const opened = await p.$('#hint .ja'); const s = (Date.now() - t0) / 1000;
  log('タップし続けて', s.toFixed(1), '秒：', opened ? 'ひらいた' : 'ひらかない'); if (opened && s < 9.5) issues.push('10秒前にひらいた');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
