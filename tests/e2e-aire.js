// 設定：発音判定のAIを もう一度 ダウンロードする（保存したAIを消して、ダウンロードの画面を出す）
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const URL = 'https://huggingface.co/ron-jo/hubert-base-phoneme-en-onnx/resolve/main/hubert_phoneme_int8.onnx';
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const dialogs = []; p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  // AIが保存ずみの状態にする（中身はダミー）
  await p.evaluate(async (u) => { const cc = await caches.open('tango-note-model-hubert-v1'); await cc.put(u, new Response(new Uint8Array(10))); }, URL);
  await p.click('#gear'); await p.waitForSelector('#aiRe');
  log('設定：', (await p.textContent('#aiPrep')).replace(/\s+/g, ' ').slice(0, 80));
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await p.click('#aiRe'); await p.waitForSelector('#dl', { timeout: 10000 });
  const left = await p.evaluate(async (u) => { const o = []; for (const k of await caches.keys()) if (k.startsWith('tango-note-model-') && await (await caches.open(k)).match(u)) o.push(k); return o; }, URL);
  log('確認:', dialogs[0]); log('消したあとのAIの保存:', left.length ? left.join(',') : 'なし', '／ダウンロードの画面:', !!(await p.$('#dl')));
  if (left.length) issues.push('AIが消えていない'); if (!dialogs.length) issues.push('確認が出ない');
  const ready = await p.evaluate(() => Voice.modelReady()); log('modelReady:', ready); if (ready) issues.push('まだ保存ずみ扱い');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
