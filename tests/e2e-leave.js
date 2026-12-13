// 途中でやめてもよい：レッスン（穴うめ・試練）、抜き打ちテスト、最終試験を 途中でやめて 開き直すと、続きから
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
const set = (k, v) => fetch(API + '/set?k=' + encodeURIComponent(k) + '&v=' + encodeURIComponent(v));
const issues = []; const log = (...a) => console.log(...a);
const dump = async () => JSON.parse((await (await fetch(API + '/dump')).json())['進捗'][1][1]);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  const cnt = async () => (await p.textContent('.lhead .cnt')).trim();
  const openGo = async (sel) => { await p.goto(APP); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector(sel, { timeout: 15000 }); };
  // ① レッスン1の穴うめ：3問 正解してから 開き直す
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  let right = 0;
  for (let k = 0; k < 30 && right < 3; k++) {
    await p.waitForSelector('.choice:not([disabled])');
    const cs = await p.$$('.choice'); await cs[k % cs.length].click(); await p.waitForSelector('#nextBtn, #ok', { timeout: 8000 });
    if (await p.$('#nextBtn')) { right++; await p.click('#nextBtn'); } else { await p.waitForSelector('#ok:not([disabled])', { timeout: 8000 }); await p.click('#ok'); }
  }
  const before = await cnt(); await openGo('.choice'); const after = await cnt();
  log('穴うめ：やめる前', before, '→ 開き直したあと', after); if (before !== after || !after.startsWith('3 /')) issues.push('穴うめが続きからにならない');
  // ② 試練（ステップ4）：2問 答えてから 開き直す
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = 4; delete s.q1; localStorage.setItem('app-lesson-state', JSON.stringify(s)); });
  const answer = async (n) => { for (let k = 0; k < n; k++) { await p.waitForSelector('#ans:not([disabled])', { timeout: 15000 }); await p.click('#ans'); await p.waitForSelector('#nextBtn'); await p.click('#nextBtn'); } };
  await openGo('#ans'); await answer(2);
  await openGo('#ans'); const t = await cnt();
  log('試練：開き直したあと', t, '／下の吹き出し:', (await p.textContent('#res')).replace(/\s+/g, ' ').trim()); if (!t.startsWith('2 /')) issues.push('試練が続きからにならない');
  // ③ 抜き打ちテスト：たたかいを始めて 3問 答えてから 開き直す
  await set('抜き打ち・最終試験をいつでも受けられる（試作品用）', 'はい');
  await patch("p.lessons[1]={n:1,words:['create','base','repair'],review:[],done:true,doneDay:'2026-12-01',steps:{}}; p.gold.items={weaken:1,sword:1,wings:1};");
  const openPop = async () => { await p.goto(APP); await p.waitForSelector('#tryPop'); await p.click('#tryPop'); await p.waitForSelector('#fight', { timeout: 8000 }); };
  await openPop(); await p.check('[data-item="weaken"]'); await p.click('#fight'); await answer(3);
  await openPop();
  const notice = (await p.textContent('.boss-in')).replace(/\s+/g, ' ');
  log('抜き打ち：開き直した画面:', (notice.match(/前回の続き[^）]*）/) || notice.match(/前回の [^）]*）/) || ['（なし）'])[0], '／アイテムの選択:', (await p.$('.ipick')) ? 'あり（×）' : 'なし', '／ボタン:', (await p.textContent('#fight')).trim());
  await p.click('#fight'); await p.waitForSelector('.score');
  const marks = await p.$$eval('.score span', (s) => s.map((x) => x.className));
  log('抜き打ち：スコア欄', marks.slice(0, 5).join(' ')); if (!(marks.slice(0, 3).every((m) => m === 'x' || m === 'o') && marks[3] === 'now')) issues.push('抜き打ちが続きからにならない');
  let D = await dump();
  log('抜き打ち：撃退ライン', D.pop.pending.pass, '／弱体化の魔法ののこり', D.gold.items.weaken); if (D.gold.items.weaken !== 0) issues.push('アイテムが2回へった');
  await answer(marks.length - 3); await p.waitForSelector('.celebrate', { timeout: 10000 }); log('抜き打ち：最後まで答えて 結果画面: はい');
  // ④ 最終試験：2問 答えてから 開き直す → 不合格に数えない
  const openFinal = async () => { await p.goto(APP); await p.waitForSelector('#tryFinal'); await p.click('#tryFinal'); await p.waitForSelector('#fight', { timeout: 8000 }); };
  await openFinal(); await p.click('#fight'); await answer(2);
  await openFinal();
  log('最終試験：開き直した画面:', ((await p.textContent('.boss-in')).match(/前回の[^）]*）/) || ['（なし）'])[0]);
  D = await dump(); log('最終試験：不合格の回数', D.final.attempts.length); if (D.final.attempts.length) issues.push('最終試験の途中でやめたら不合格になった');
  await p.click('#fight'); await p.waitForSelector('.score');
  const fm = await p.$$eval('.score span', (s) => s.map((x) => x.className)); log('最終試験：スコア欄', fm.slice(0, 4).join(' ')); if (fm[2] !== 'now') issues.push('最終試験が続きからにならない');
  // ⑤ 画面を はなれても 不正解に しない
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.click('#ans'); await p.waitForSelector('#nextBtn'); const fb = await p.textContent('#res');
  log('画面をはなれたあとの答え:', fb.replace(/\s+/g, ' ').trim()); if (/はなれた/.test(fb)) issues.push('画面をはなれて不正解になった');
  { const R = ((await (await fetch('http://localhost:8791/dump')).json())['要確認'] || []).slice(1); // ふつうに使って「要確認」が出ないか（テストは速いので、かかった時間だけは除く）
    R.forEach((x) => log('要確認:', x[5], '｜', String(x[6]).replace(/\n/g, ' / ').slice(0, 140)));
    const bad = R.filter((x) => String(x[6]).split('\n').some((l) => !/秒で/.test(l))); if (bad.length) issues.push('ふつうに使って要確認が出た: ' + bad.map((x) => x[5]).join(',')); }
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
