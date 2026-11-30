// 生徒ごとの発展コース（例：発展2・100語）：表示は「発展コース」、レッスン数は語数に合わせて減る
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const A = JSON.parse(fs.readFileSync(path.join(__dirname, 'words-course-100.json'))); const issues = [];
(async () => {
  await fetch(API + '/course?v=' + encodeURIComponent('発展2'));
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  const badge = (await p.textContent('.hud .course')).trim(); console.log('表示:', badge, '／タブ:', await p.title()); if (badge !== '⭐ 発展コース') issues.push('表示が発展コースでない');
  await p.click('#toMap'); await p.waitForSelector('.mapsvg'); const n = await p.$$eval('.mapsvg [data-lesson]', (e) => e.length); console.log('マップのレッスン数:', n); if (n !== 10) issues.push('レッスン数が10でない');
  await p.click('#toVillage'); await p.click('#go'); await p.waitForSelector('.sentence');
  const P = JSON.parse((await (await fetch(API + '/dump')).json())['進捗'][1][1]);
  console.log('レッスン1:', P.lessons[1].words.length, '語（最初の語', P.lessons[1].words[0], '）'); if (P.lessons[1].words.length !== 10 || P.lessons[1].words[0] !== A[0].word) issues.push('レッスン1がおかしい');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); console.log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
