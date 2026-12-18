// ステップ1のヒント：どんな進み方をしても、問題が出てから10秒たつまでヒントは押せない
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const cfg = `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-14'};`;
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: cfg }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  // 問題が画面に出た時刻と、ヒントのボタンが押せるようになった時刻を、ページの中で記録する
  await p.addInitScript(() => {
    window.__h = []; let cur = null;
    new MutationObserver(() => {
      const s = document.querySelector('.sentence'), hb = document.getElementById('hintBtn');
      if (s && s !== cur) { cur = s; window.__h.push({ at: Date.now(), en: null, txt: s.textContent.slice(0, 30) }); }
      const last = window.__h[window.__h.length - 1];
      if (last && hb && !hb.disabled && last.en == null && s === cur && !document.querySelector('#hint .ja')) last.en = Date.now() - last.at;
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  await p.dblclick('#go'); // 2回押し
  await p.waitForSelector('.sentence', { timeout: 15000 });
  const answer = async (wait) => { await p.waitForTimeout(wait); await p.click('.choice >> nth=0'); await p.waitForSelector('#nextBtn, #ok:not([disabled])', { timeout: 8000 }); await p.click('#nextBtn, #ok'); await p.waitForTimeout(200); };
  await answer(3000); await answer(6000);
  // ①をひらいてから答える
  await p.waitForSelector('#hintBtn:not([disabled])', { timeout: 15000 }); await p.click('#hintBtn'); await answer(2000);
  // 村へ戻って、もう一度入る
  await p.waitForTimeout(4000); await p.click('text=村へ'); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('.sentence');
  await p.waitForTimeout(12000);
  const h = await p.evaluate(() => window.__h);
  h.forEach((x, i) => { log(`問題${i + 1}`, x.txt, '→ 押せるまで', x.en == null ? '（まだ）' : (x.en / 1000).toFixed(1) + '秒'); if (x.en != null && x.en < 9500) issues.push(`問題${i + 1}で ${(x.en / 1000).toFixed(1)}秒`); });
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
