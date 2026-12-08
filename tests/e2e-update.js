// ログインできないとき・新しい版：手引きのスライド、ログイン画面のボタン、新しい版の知らせ、設定の「最新の版にする」
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html', OUT = path.join(__dirname, 'shots');
const SWP = path.join(__dirname, '../app/sw.js'), SW = fs.readFileSync(SWP, 'utf8');
const setVer = (v) => fs.writeFileSync(SWP, SW.replace(/app-shell-v\d+/, 'app-shell-' + v)); // 新しい版を出す（終わったら元にもどす）
process.on('exit', () => fs.writeFileSync(SWP, SW));
(async () => {
  const issues = [];
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 } });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(APP); await p.waitForSelector('#help');
  console.log('ログイン画面のボタン:', (await p.$$eval('.login-wrap button', (bs) => bs.map((x) => x.textContent.trim().slice(0, 14)))).join(' ／ '));
  await p.click('#help'); await p.waitForSelector('.g-cap h3');
  console.log('🆘を押すと:', await p.textContent('.g-cap h3'), '／', await p.textContent('#gNum'));
  console.log('  ', (await p.$$eval('.g-cap li', (l) => l.map((x) => x.textContent))).join(' ｜ '));
  await p.click('#gPlay'); await p.waitForTimeout(4000); await p.screenshot({ path: OUT + '/手引き_ログイン.png' });
  await p.click('#gNext'); await p.waitForTimeout(4000); console.log('次のスライド:', await p.textContent('.g-cap h3')); await p.screenshot({ path: OUT + '/手引き_アップデート.png' });
  if (!/アップデート/.test(await p.textContent('.g-cap h3'))) issues.push('アップデートのスライドがない');
  await p.click('#gClose');
  // ログインして、サービスワーカーが動くまで待つ
  await p.click('#login'); await p.waitForSelector('#go'); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
  await p.goto(APP); await p.waitForSelector('#go');
  await p.click('#gear'); await p.waitForSelector('#ver'); await p.waitForFunction(() => document.querySelector('#ver').textContent !== '…');
  console.log('設定：いまの版', await p.textContent('#ver'));
  // 新しい版を出す → 開いている画面に「新しい版が とどいた」
  setVer('test2'); await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  const got = await p.waitForSelector('.newver', { timeout: 30000 }).then(() => true).catch(() => false);
  console.log('新しい版の知らせ:', got ? (await p.textContent('.newver')).trim() : '出ない'); if (!got) issues.push('新しい版の知らせが出ない');
  if (got) { await p.screenshot({ path: OUT + '/新しい版.png' }); await p.click('#nvGo'); await p.waitForSelector('#go'); }
  await p.click('#gear'); await p.waitForFunction(() => document.querySelector('#ver') && document.querySelector('#ver').textContent !== '…');
  console.log('ひらき直したあとの版:', await p.textContent('#ver')); if ((await p.textContent('#ver')) !== 'test2') issues.push('版が新しくならない');
  // 「最新の版にする」
  setVer('test3'); await p.click('#upd'); await p.waitForSelector('#go', { timeout: 60000 });
  await p.click('#gear'); await p.waitForFunction(() => document.querySelector('#ver') && document.querySelector('#ver').textContent !== '…');
  console.log('「最新の版にする」のあと:', await p.textContent('#ver')); if ((await p.textContent('#ver')) !== 'test3') issues.push('最新の版にするで新しくならない');
  await p.screenshot({ path: OUT + '/設定_版.png' });
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); console.log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
