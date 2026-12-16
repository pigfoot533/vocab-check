// 記録を送っている途中に増えた記録（試練の最後の答え・ステップ4の記録）が、レッスン完了より前に届くか
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const log = (...a) => console.log(...a); const issues = [];
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  // 通信を遅くする（混んでいるとき・電波が弱いとき）
  await c.route('**/api', async (r) => { await new Promise((res) => setTimeout(res, 1500)); r.continue(); });
  const left = await p.evaluate(async () => {
    API.record({ type: 'time', sec: 1 }); API.flush();          // 試練の採点で送り始める
    API.record({ type: 'time', sec: 1 }); API.flush();          // ステップ4の記録（送っている途中に増える）
    await API.flush();                                           // レッスン完了の前に送り切る
    return API.pending();
  });
  log('レッスン完了の前に送り切れなかった記録:', left, '件'); if (left) issues.push('送っている途中に増えた記録が、完了より前に届かない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); await b.close();
})();
