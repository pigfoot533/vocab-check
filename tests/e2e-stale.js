// 前の画面の「続き」が、あとから勝手にステップや単語を飛ばさないか（72082 のレッスン2で 刻印が まるごと飛んだ件）
// A：最後の単語で「聞いて唱える」→ すぐ「次へ進む」。お手本のあと、消えた画面に書こうとして出たエラー（Safari ではエラー文に「マイク」が入る）で
//    「マイクをオンに」の画面になり、「もう一度ためす」で ステップ2の終わりが もう一度 数えられて、刻印が飛んでいた
// B：途中の単語で 判定中に「次へ進む」→ 前の単語の判定の続きが、次の単語の画面に「次へ進む」ボタンを出していた
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const issues = []; const log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  const n = await p.evaluate(() => JSON.parse(localStorage.getItem('app-lesson-state')).n);
  const setState = (step, sub) => p.evaluate(([step, sub]) => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = step; s.sub = sub; localStorage.setItem('app-lesson-state', JSON.stringify(s)); }, [step, sub]);
  const stub = () => p.evaluate(() => {
    window.T = { speakMs: 0, listenErr: null, judgeMs: 0 };
    Voice.modelReady = async () => true; Voice.wordInfo = async () => null;
    Voice.speak = () => new Promise((r) => setTimeout(r, T.speakMs));
    Voice.listen = async () => { if (T.listenErr) throw new Error(T.listenErr); return { blob: new Blob([]) }; };
    Voice.judge = () => new Promise((r) => setTimeout(() => r({ pass: false, html: '<p>x</p>', decision: { reasons: ['WORD'] }, assessment: { findings: [] } }), T.judgeMs));
  });
  const open = async () => { await p.goto(APP); await p.waitForSelector('#go'); await stub(); await p.click('#go'); await p.waitForSelector('#say', { timeout: 15000 }); };
  const press = async (sel) => { await p.waitForSelector(sel + ':not([disabled])'); await p.click(sel); await p.waitForFunction((s) => { const e = document.querySelector(s); return e && !e.disabled; }, sel); };
  // A：最後の単語
  await p.evaluate(() => API.flush());
  await setState(2, 0); await open();
  const words = Number((await p.textContent('.cnt')).split('/')[1]);
  await setState(2, words - 1); await open();
  for (let k = 0; k < 3; k++) await press('#say');
  if (!(await p.$('#skipBtn'))) issues.push('A：3回で次へ進むが出ない');
  await p.evaluate(() => { T.speakMs = 700; T.listenErr = "null is not an object (evaluating '$('#msg').innerHTML = '…マイクを 準備中…（まだ 言わないで）'')"; });
  await p.click('#say'); await sleep(100); await p.click('#skipBtn');
  await sleep(1500);
  const againA = !!(await p.$('#again')), nxA = await p.$('#nx') ? (await p.textContent('.step-clear h1, .step-clear p')) : null;
  const breakTxt = await p.evaluate(() => (document.querySelector('.step-clear') || {}).innerText || '');
  log('A：最後の単語で 判定中に 次へ → 「マイクをオンに」画面:', againA, '／いまの画面:', breakTxt.replace(/\s+/g, ' ').slice(0, 60));
  if (againA) { await p.click('#again'); await sleep(500); }
  if (!/詠唱/.test(breakTxt) || againA) issues.push('A：ステップ2の終わりのあと、別の画面に変わった');
  if (await p.$('#nx')) await p.click('#nx');
  await sleep(800);
  const onWrite = !!(await p.$('#say2'));
  log('   つぎの ステップへ → 刻印（書く練習）の画面:', onWrite); if (!onWrite) issues.push('A：刻印が飛ばされた');
  await p.evaluate(() => API.flush()); await sleep(1200);
  const dump = await (await fetch(API + '/dump')).json();
  const steps = JSON.stringify(dump).match(/\{\\?"step\\?":3[^}]*\}/g) || [];
  log('   学習ログの「step 3」:', steps.length); if (steps.length) issues.push('A：刻印を終えた記録が うそで残った');
  // B：途中の単語
  await setState(2, 0); await open();
  for (let k = 0; k < 3; k++) await press('#say');
  await p.evaluate(() => { T.judgeMs = 700; T.listenErr = null; });
  await p.click('#say'); await sleep(100); await p.click('#skipBtn');
  await sleep(1500);
  const cnt = (await p.textContent('.cnt')).trim(), skipB = !!(await p.$('#skipBtn'));
  log('B：途中の単語で 判定中に 次へ → いま', cnt, '／まだ1回も言っていないのに「次へ進む」:', skipB); if (skipB) issues.push('B：前の単語の続きが、次の単語を飛ばせるようにした');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
