// 手書きの調整：その場で書いた字を、その端末の手本として覚える。学習ログ（hwSample）にも送る
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html', OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
// くせのある e（横棒がほとんどなく、c や o に近い形）
// くせのある a（右の縦線がなく、o に見える形）
const ODD_E = [[0.62, 0.4], [0.5, 0.36], [0.38, 0.4], [0.32, 0.5], [0.34, 0.6], [0.45, 0.64], [0.58, 0.6], [0.64, 0.5], [0.63, 0.42], [0.6, 0.38]];
const cfg = `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};`;
(async () => {
  const issues = [];
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: cfg }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#toSet');
  await p.click('#toSet'); await p.waitForSelector('#hwtune'); await p.click('#hwtune'); await p.waitForSelector('.hw-cell canvas');
  await p.click('[data-ch="a"]'); await p.waitForSelector('.hwt-b.on[data-ch="a"]');
  const draw = async (k, pts) => {
    const r = await (await p.$$('.hw-cell canvas'))[k].boundingBox();
    await p.mouse.move(r.x + pts[0][0] * r.width, r.y + pts[0][1] * r.height); await p.mouse.down();
    for (const q of pts.slice(1)) await p.mouse.move(r.x + q[0] * r.width, r.y + q[1] * r.height, { steps: 3 });
    await p.mouse.up();
  };
  const reads = () => p.$$eval('.hwt-r', (x) => x.map((e) => e.textContent.trim()).join(' / '));
  for (let k = 0; k < 3; k++) await draw(k, ODD_E);
  console.log('覚える前:', await reads());
  await p.screenshot({ path: OUT + '/手書きの調整_前.png' });
  await p.click('#learn'); console.log('メッセージ:', (await p.textContent('#msg')).trim());
  console.log('ボタン:', await p.$eval('.hwt-b.on', (x) => x.textContent));
  for (let k = 0; k < 3; k++) await draw(k, ODD_E.map(([x, y]) => [x + 0.02 * k, y + 0.01]));
  const after = await reads();
  const plainO = await p.evaluate(() => { const o = HW._REAL.o[1]; return HW.recognize(o)[0].ch; }); console.log('ふつうの o は:', plainO); if (plainO !== 'o') issues.push('ふつうの o まで a になった'); console.log('覚えた後:', after);
  if (!/✅.*✅.*✅/.test(after)) issues.push('覚えた後も a と読まれない');
  await p.screenshot({ path: OUT + '/手書きの調整_後.png' });
  await p.waitForTimeout(2000);
  const log = (await (await fetch(API + '/dump')).json())['学習ログ'] || [];
  const hs = log.filter((r) => r[3] === 'hwSample'); console.log('学習ログ hwSample:', hs.length, '行', hs[0] ? String(hs[0][6]).slice(0, 80) : '');
  if (hs.length !== 3) issues.push('hwSample が3行送られていない');
  await p.click('[data-ch="c"]'); await p.waitForSelector('.hwt-b.on[data-ch="c"]');
  await p.click('[data-ch="a"]'); await p.waitForSelector('#forgetCh'); await p.click('#forgetCh'); console.log('消した後:', await p.textContent('#count'));
  if (await p.evaluate(() => HW.personalOf('a')) !== 0) issues.push('a の手本が消えない');
  await c.close(); const c2 = await b.newContext({ ...require('playwright').devices['iPad (gen 7)'], serviceWorkers: 'block' });
  await c2.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: cfg }));
  const q = await c2.newPage(); q.on('pageerror', (e) => errs.push(e.message)); await q.goto(APP); await q.click('#login'); await q.waitForSelector('#toSet');
  await q.click('#toSet'); await q.waitForSelector('#hwtune'); await q.screenshot({ path: OUT + '/設定_縦.png' });
  await q.click('#hwtune'); await q.waitForSelector('.hw-cell canvas'); await q.screenshot({ path: OUT + '/手書きの調整_縦.png' });
  if (await q.evaluate(() => document.documentElement.scrollWidth > innerWidth)) issues.push('縦画面で横にはみ出す');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); console.log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
