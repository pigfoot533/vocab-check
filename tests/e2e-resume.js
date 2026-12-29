// ステップ3のあと時間をあけると ステップ1からになる件
// A：抜き打ちの補習（修行の書）が、やりかけのレッスンの続き（端末の記録）を上書きしていた
// B：端末の記録が消えても、サーバーの「終えたステップ」から続ける
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const issues = []; const log = (...a) => console.log(...a);
const patch = async (js) => (await fetch(API + '/patch?js=' + encodeURIComponent(js))).text();
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  await p.evaluate(() => API.flush());
  const nowGem = () => p.$eval('.gem.now', (e) => e.textContent.trim()).catch(() => '（なし）');
  // ステップ3まで終えた（端末にも サーバーにも）
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = 4; delete s.q1; localStorage.setItem('app-lesson-state', JSON.stringify(s)); });
  const t = Date.now();
  await patch(`p.lessons[1].steps={1:${t},2:${t},3:${t}};var w=p.lessons[1].words.slice(0,3);p.pop=p.pop||{history:[],lastDay:'',pending:null,remedial:null,round:0};p.pop.remedial={words:w,round:1,createdAt:${t}};`);
  // A：つぎの日、抜き打ちの補習が待っている → 修行の書を はじめる
  await p.goto(APP); await p.waitForSelector('#toPop'); await p.click('#toPop');
  await p.waitForSelector('#rem', { timeout: 15000 }); await p.click('#rem'); await p.waitForSelector('.choice', { timeout: 15000 });
  const kept = await p.evaluate(() => localStorage.getItem('app-lesson-state'));
  log('A：修行の書を はじめたあとの レッスンの続き:', kept);
  // 補習を終えたことにして、レッスンを開く
  await patch('p.pop.remedial=null;');
  await p.goto(APP); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('.gem.now', { timeout: 15000 });
  const a = await nowGem(); log('A：補習のあと レッスンを開いた →', a);
  if (!/^4/.test(a.replace(/^\D+/, ''))) issues.push('A：補習のあと ステップ4から にならない');
  // B：端末の記録が消えた
  await p.evaluate(() => localStorage.removeItem('app-lesson-state'));
  await p.goto(APP); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('.gem.now', { timeout: 15000 });
  const bb = await nowGem(); log('B：端末の記録が消えて レッスンを開いた →', bb);
  if (!/^4/.test(bb.replace(/^\D+/, ''))) issues.push('B：端末の記録がないと ステップ4から にならない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
