// ステップ4（試練）で不合格 → 再試練の待ち時間（5分）中に アプリを閉じて開き直しても、レッスンがクリアにならないか
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const issues = []; const log = (...a) => console.log(...a);
const dump = async () => JSON.parse((await (await fetch(API + '/dump')).json())['進捗'][1][1]);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('app-lesson-state')));
  const lessonDone = async () => { const D = await dump(); return !!(D.lessons[1] && D.lessons[1].done); };
  const openGo = async () => { await p.goto(APP); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('#ans, #rt, .celebrate, .choice', { timeout: 15000 }); };
  const screen = async () => (await p.$('#rt')) ? '再試練の待ち画面' : (await p.$('.celebrate')) ? 'クリア画面' : (await p.$('#ans')) ? '試練の問題' : '?';
  // ステップ4へ
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = 4; delete s.q1; localStorage.setItem('app-lesson-state', JSON.stringify(s)); });
  await openGo();
  // 何も書かずに全部答える → 不合格
  for (let k = 0; k < 40 && !(await p.$('#rt')); k++) {
    await p.waitForSelector('#ans:not([disabled]), #rt', { timeout: 15000 }); if (await p.$('#rt')) break;
    await p.click('#ans'); await p.waitForSelector('#nextBtn, #rt', { timeout: 8000 }); if (await p.$('#nextBtn')) await p.click('#nextBtn');
  }
  await p.waitForSelector('#rt', { timeout: 10000 });
  { const t = await p.$eval('main', (x) => x.innerText); log('待ち画面の文：', t.match(/まちがえた[^\n]*|再試練の 合格[^\n]*/g)); if (!/再試練の 合格は 全問 正解/.test(t) || /合格は 7割以上/.test(t)) issues.push('待ち画面の文がわかりにくい'); await p.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/wait.png' : '/dev/null' }).catch(() => {}); }
  let s = await st(); log('不合格のあと：', await screen(), '／round', s.test.round, '／step', s.step, '／完了', await lessonDone());
  // ① 待ち時間中に閉じて開き直す（3回）
  for (let i = 0; i < 3; i++) { await openGo(); s = await st(); log('開き直し', i + 1, '：', await screen(), '／step', s.step, '／完了', await lessonDone()); if (await screen() !== '再試練の待ち画面' || await lessonDone()) issues.push('待ち時間中の開き直しでおかしい'); }
  // ② 「村へ」で戻ってから開き直す
  await p.click('#back'); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('#ans, #rt, .celebrate, .choice', { timeout: 15000 });
  log('村へ→もう一度：', await screen(), '／完了', await lessonDone()); if (await screen() !== '再試練の待ち画面' || await lessonDone()) issues.push('村へ戻って開き直すとおかしい');
  // ③ 閉じている間に5分たった
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.test.unlockAt = Date.now() - 1000; localStorage.setItem('app-lesson-state', JSON.stringify(s)); });
  await openGo(); const rtOn = await p.$eval('#rt', (x) => !x.disabled);
  log('5分たって開き直し：', await screen(), '／ボタン押せる', rtOn, '／完了', await lessonDone()); if (await lessonDone() || !rtOn) issues.push('5分後の開き直しでおかしい');
  // ④ 再試練を始めて 1問答えて閉じる → 開き直す
  await p.click('#rt'); await p.waitForSelector('#ans:not([disabled])'); await p.click('#ans'); await p.waitForSelector('#nextBtn');
  { const t = await p.$eval('main', (x) => x.innerText); log('再試練の文：', t.match(/再試練（[^\n]*|再試練の 合格[^\n]*/g)); if (/7割以上じゃ/.test(t) || !/全問 正解/.test(t)) issues.push('再試練の文が7割のまま'); await p.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/retest.png' : '/dev/null' }).catch(() => {}); }
  await openGo(); log('再試練の途中で開き直し：', await screen(), '／完了', await lessonDone()); if (await lessonDone() || await screen() === 'クリア画面') issues.push('再試練の途中の開き直しでクリアになった');
  // ⑤ 端末の記録（localStorage）が消えた場合
  await p.evaluate(() => localStorage.removeItem('app-lesson-state'));
  await openGo(); log('端末の記録が消えて開き直し：', await screen(), (await p.$('.choice')) ? '（ステップ1から）' : '', '／完了', await lessonDone()); if (await lessonDone()) issues.push('記録が消えてクリアになった');
  const D = await dump(); log('サーバーの記録：レッスン1 done =', !!D.lessons[1].done, '／完了レッスン数', Object.values(D.lessons).filter((x) => x.done).length);
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
