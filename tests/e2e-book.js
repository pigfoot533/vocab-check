// 取り戻した単語：終わったレッスンの単語・意味・例文・全訳の一覧（レッスンが終わるごとに増える）
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html', OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
const W = JSON.parse(fs.readFileSync(path.join(__dirname, 'words-752.json')));
(async () => {
  const issues = [];
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#toBook');
  await p.click('#toBook'); await p.waitForSelector('.wbook'); console.log('まだ何もないとき:', (await p.textContent('.wbook')).trim().slice(0, 30));
  const w1 = W.slice(0, 24).map((w) => w.word), w2 = W.slice(24, 48).map((w) => w.word);
  await patch(`p.lessons[1]={n:1,words:${JSON.stringify(w1)},review:[],done:true,doneDay:'2026-12-21',steps:{}}; p.lessons[2]={n:2,words:${JSON.stringify(w2)},review:[],done:true,doneDay:'2026-12-22',steps:{}}; p.lessons[3]={n:3,words:['x'],review:[],done:false,steps:{}};`);
  await p.goto(APP); await p.waitForSelector('#toBook'); await p.click('#toBook'); await p.waitForSelector('.wb-l');
  const ls = await p.$$eval('.wb-l', (d) => d.map((x) => x.querySelector('summary').textContent.trim() + (x.open ? '（ひらいている）' : '')));
  console.log('レッスン:', ls.join(' ／ '), '／合計:', await p.textContent('.lhead .cnt'));
  if (ls.length !== 2) issues.push('終わったレッスンだけが出ていない');
  const first = await p.$eval('.wb-l[open] .wb-w', (x) => x.innerText.replace(/\n+/g, ' | '));
  console.log('1語目:', first.slice(0, 160));
  if (/（　　）/.test(await p.textContent('.wbook'))) issues.push('穴あきの和訳が出ている');
  await p.screenshot({ path: OUT + '/取り戻した単語.png' });
  await p.fill('#wbq', W[3].word); console.log('さがす「' + W[3].word + '」:', await p.textContent('#wbn'));
  await p.fill('#wbq', W[30].meaning.split(/[、，,]/)[0]); console.log('さがす（意味）「' + W[30].meaning.split(/[、，,]/)[0] + '」:', await p.textContent('#wbn'));
  await p.fill('#wbq', '');
  await c.close(); const c2 = await b.newContext({ ...devicesIPad(), serviceWorkers: 'block' });
  await c2.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const q = await c2.newPage(); q.on('pageerror', (e) => errs.push(e.message)); await q.goto(APP); await q.click('#login'); await q.waitForSelector('#toBook');
  await q.screenshot({ path: OUT + '/村_縦.png' }); await q.click('#toBook'); await q.waitForSelector('.wb-l'); await q.screenshot({ path: OUT + '/取り戻した単語_縦.png' });
  const ov = await q.evaluate(() => document.documentElement.scrollWidth > innerWidth); if (ov) issues.push('縦画面で横にはみ出す');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); console.log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
function devicesIPad() { return require('playwright').devices['iPad (gen 7)']; }
