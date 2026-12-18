// 発音判定のメモリ不足（no available backend found. ERR: [wasm] RangeError: Out of memory）
// ① 判定のワーカーを作り直して、もう1回ためす ② それでもだめなら、わかりやすい案内 ③ 生徒は すぐ先に進める（ステップ2・3）
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const issues = []; const log = (...a) => console.log(...a);
const OOM = 'no available backend found. ERR: [wasm] RangeError: Out of memory';
const fake = (ok) => `self.onmessage = (e) => { const { id, type } = e.data; if (type === 'cached') return self.postMessage({ id, result: true }); ${ok ? "if (!self.used) { self.used = 1; return self.postMessage({ id, result: { silent: true } }); } " : ""}self.postMessage({ id, error: ${JSON.stringify(OOM)} }); };`;
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  let made = 0, okFrom = 2;
  await c.route('**/js/pron-worker.js', (r) => { made++; r.fulfill({ contentType: 'text/javascript', headers: { 'Cache-Control': 'no-store' }, body: fake(made >= okFrom) }); });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  const W = { phon: { phones: ['AA'] } };
  // ① 1つめのワーカーはメモリ不足、2つめで判定できる（2つめは1回だけ判定して、そのあとはメモリ不足）
  const r1 = await p.evaluate((W) => PronJudge.judge(new Float32Array(16000), W).then((x) => 'ok:' + JSON.stringify(x), (e) => 'err:' + e.message), W);
  log('① 1回めメモリ不足 → 作り直し:', r1, '／ワーカー', made); if (!/^ok:/.test(r1) || made !== 2) issues.push('作り直してためさない');
  // ② ずっとメモリ不足
  okFrom = 99;
  const r2 = await p.evaluate((W) => PronJudge.judge(new Float32Array(16000), W).then((x) => 'ok', (e) => JSON.stringify({ m: e.message, raw: e.raw, j: e.judgeError })), W);
  log('② ずっとメモリ不足:', r2); if (!/メモリ/.test(r2) || !/"j":true/.test(r2)) issues.push('わかりやすい案内にならない');
  // ③ 画面：判定のエラー（judgeError）なら、すぐ「次へ進む」
  const setStep = (n) => p.evaluate((n) => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = n; delete s.sub; localStorage.setItem('app-lesson-state', JSON.stringify(s)); }, n);
  const stub = (kind) => p.evaluate((kind) => { Voice.modelReady = async () => true; Voice.speak = async () => {}; Voice.listen = async () => ({ blob: new Blob([]) });
    Voice.judge = async () => { const e = new Error(kind === 'oom' ? '発音の判定の 準備が できませんでした（iPad の メモリが 足りないようです）。' : 'なにかの エラー'); if (kind === 'oom') { e.judgeError = true; e.raw = 'Out of memory'; } throw e; }; }, kind);
  const open = async (sel, kind) => { await p.goto(APP); await p.waitForSelector('#go'); await stub(kind); await p.click('#go'); await p.waitForSelector(sel, { timeout: 15000 }); };
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  const press = async (sel) => { await p.waitForSelector(sel + ':not([disabled])'); await p.click(sel); await p.waitForFunction((s) => !document.querySelector(s).disabled, sel); };
  await setStep(2); await open('#say', 'oom'); await press('#say');
  const s2 = !!(await p.$('#skipBtn')), m2 = (await p.textContent('#msg')).trim(); log('③ ステップ2（メモリ不足1回）次へ進む:', s2, '／', m2.slice(0, 40)); if (!s2) issues.push('ステップ2でメモリ不足なのに進めない');
  await setStep(2); await open('#say', 'other'); await press('#say'); await press('#say'); const e2 = !!(await p.$('#skipBtn')); await press('#say'); const e3 = !!(await p.$('#skipBtn'));
  log('   ステップ2（ほかのエラー）2回:', e2, '／3回:', e3); if (e2 || !e3) issues.push('ステップ2のエラーが数えられない');
  await setStep(3); await open('#say2', 'oom'); await press('#say2'); const s3 = !!(await p.$('#sayOn')); log('③ ステップ3（メモリ不足1回）書くほうへ:', s3); if (!s3) issues.push('ステップ3でメモリ不足なのに進めない');
  await p.click('#sayOn'); if (await p.$('#writeStep.locked')) issues.push('ステップ3で書けるようにならない');
  await p.evaluate(() => API.flush()); await new Promise((r) => setTimeout(r, 1500));
  const logs = await (await fetch(API + '/dump')).json().catch(() => null);
  const rows = JSON.stringify(logs || '').match(/判定エラー/g) || []; log('学習ログの「判定エラー」:', rows.length); if (rows.length < 3) issues.push('判定エラーが記録されない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
