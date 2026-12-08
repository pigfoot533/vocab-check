// 混んでいるとき（ロックを待ちきれない）：サーバーは code:'busy' を返し、アプリは自動でもう一度送ってログインできる
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
(async () => {
  const issues = [];
  const tok = await fetch(API + '/login?return=x', { redirect: 'manual' }).then((r) => decodeURIComponent(r.headers.get('location').split('#token=')[1]));
  await fetch(API + '/busy?n=1');
  const j = await (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token: tok, action: 'init' }) })).json();
  console.log('混んでいるときのサーバーの答え:', j.code, j.error); if (j.code !== 'busy') issues.push('busy にならない');
  const b = await chromium.launch(); const c = await b.newContext({ serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await fetch(API + '/busy?n=3'); const t0 = Date.now();
  await p.goto(APP); await p.click('#login');
  const ok = await p.waitForSelector('#go', { timeout: 40000 }).then(() => true).catch(() => false);
  console.log('3回 混んでいても ログインできた:', ok ? `はい（${((Date.now() - t0) / 1000).toFixed(1)}秒）` : 'いいえ'); if (!ok) issues.push('ログインできない: ' + (await p.textContent('body')).slice(0, 80));
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); console.log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
