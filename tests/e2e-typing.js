// ① 書きのテスト：時間いっぱい使っても答えられなかった（字を書いた）ときは、アプリの中のキーボードで打ちこんで答える
// ② 発音：3回 不合格なら 先に進める（ステップ2・ステップ3）
// ③ 「村へ」の確認に「最初からになります」が出ない
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const dialogs = []; p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  await p.clock.install();
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  // ③ 村へ
  await p.click('#back'); await p.waitForSelector('#go');
  log('③ 村へ の確認:', dialogs[0]); if (/最初から/.test(dialogs[0] || '')) issues.push('「最初からになります」が出る');
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('app-lesson-state')));
  const setStep = (n) => p.evaluate((n) => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = n; delete s.sub; localStorage.setItem('app-lesson-state', JSON.stringify(s)); }, n);
  const stubVoice = () => p.evaluate(() => { Voice.modelReady = async () => true; Voice.speak = async () => {}; Voice.listen = async () => ({ blob: new Blob([]) }); Voice.judge = async () => ({ pass: false, silent: false, decision: { reasons: [{ type: 'word' }] }, html: '（テスト）' }); });
  const open = async (sel) => { await p.goto(APP); await p.waitForSelector('#go'); await stubVoice(); await p.click('#go'); await p.waitForSelector(sel, { timeout: 15000 }); };
  // ② ステップ2：3回 不合格 → 次へ進むボタン
  await setStep(2); await open('#say');
  const sayN = async (sel, n) => { for (let k = 0; k < n; k++) { await p.waitForSelector(sel + ':not([disabled])'); await p.click(sel); await p.waitForFunction((s) => !document.querySelector(s).disabled, sel); } };
  await sayN('#say', 2); const two = !!(await p.$('#skipBtn')); await sayN('#say', 1); const three = !!(await p.$('#skipBtn'));
  log('② ステップ2：2回不合格でボタン', two, '／3回で', three); if (two || !three) issues.push('ステップ2で3回不合格でも進めない');
  const cnt0 = await p.textContent('.lhead .cnt'); await p.click('#skipBtn'); await p.waitForFunction((c) => document.querySelector('.lhead .cnt').textContent !== c, cnt0);
  log('   次の単語へ:', cnt0.trim(), '→', (await p.textContent('.lhead .cnt')).trim());
  // ステップ3：3回 聞き取れない → 書くほうへ
  await setStep(3); await open('#say2');
  await sayN('#say2', 2); const t2 = !!(await p.$('#sayOn')); await sayN('#say2', 1); const t3 = !!(await p.$('#sayOn'));
  await p.click('#sayOn'); const unlocked = !(await p.$('#writeStep.locked'));
  log('② ステップ3：2回でボタン', t2, '／3回で', t3, '／書けるようになった', unlocked); if (t2 || !t3 || !unlocked) issues.push('ステップ3で3回だめでも書けない');
  // ① 試練
  await setStep(4); await open('#ans');
  const draw = async () => { const r = await (await p.$$('#boxes canvas'))[1].boundingBox(); await p.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.3); await p.mouse.down(); await p.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.7, { steps: 4 }); await p.mouse.up(); };
  const word = async (i) => (await st()).test.list[i];
  const timeout = async (w) => { await p.clock.runFor((15 + 3 * w.length) * 1000 + 600); }; // 書く時間だけ進める（打ちこみの時間は別）
  const result = async () => { await p.waitForSelector('#nextBtn', { timeout: 8000 }); return (await p.textContent('#res')).replace(/\s+/g, ' ').trim(); };
  const next = async () => { await p.click('#nextBtn'); await p.waitForSelector('#ans:not([disabled])'); };
  // 1問目：書いて時間切れ → キーボードで正しく打つ
  let w = await word(0); await draw(); await timeout(w);
  const kb = !!(await p.$('.kbd')); log('① 1問目（書いて時間切れ）キーボード:', kb, '／最初の文字:', await p.textContent('#typed'));
  if (!kb) issues.push('書いて時間切れでもキーボードが出ない');
  for (const ch of w.slice(1).toLowerCase().split('').filter((x) => x >= 'a' && x <= 'z')) await p.click(`.key[data-c="${ch}"]`);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await p.click('#tok'); const r1 = await result(); log('   正しく打った:', w, '→', r1); if (!/正解！/.test(r1)) issues.push('打ちこんだ正しい答えが正解にならない');
  await next();
  // 2問目：何も書かずに時間切れ → キーボードは出ない
  await timeout(await word(1)); const kb2 = !!(await p.$('.kbd')); const r2 = await result(); log('① 2問目（書かずに時間切れ）キーボード:', kb2, '／', r2); if (kb2 || !/時間切れ/.test(r2)) issues.push('書かずに時間切れでキーボードが出た');
  await next();
  // 3問目：外付けキーボードで まちがえて Enter
  w = await word(2); await draw(); await timeout(w); await p.keyboard.type('zz'); await p.keyboard.press('Backspace'); await p.keyboard.press('Enter');
  const r3 = await result(); log('① 3問目（外付けキーボードで まちがい）:', r3); if (!/あなたの 答え：「.z」/.test(r3)) issues.push('外付けキーボードの打ちこみがおかしい');
  await next();
  // 4問目：打ちこみの時間も切れる
  await draw(); await timeout(await word(3)); const kb4 = !!(await p.$('.kbd')); await p.clock.runFor(80000); const r4 = await result(); log('① 4問目（打ちこみも時間切れ）キーボード', kb4, '／', r4); if (!kb4 || !/時間切れ/.test(r4)) issues.push('打ちこみの時間切れがおかしい');
  await p.screenshot({ path: '/tmp/claude-0/-home-user-vocab-check/7a72dc10-60f6-590c-abef-28ae0517aea9/scratchpad/typing-after.png' });
  // 記録
  await p.evaluate(() => API.flush()); await p.clock.runFor(3000); await new Promise((r) => setTimeout(r, 1500));
  const D = await (await fetch(API + '/dump')).json();
  const L = D['学習ログ'].filter((x) => x[3] === 'test');
  log('記録:', L.map((x) => x[5] + ':' + x[6]).join(' ／ '));
  if (!L.some((x) => /"typed":true/.test(x[6]) && /"correct":true/.test(x[6]))) issues.push('打ちこんだ答えの記録に typed がない');
  if ((D['要確認'] || []).slice(1).some((x) => /おかしな記録/.test(x[5]))) issues.push('おかしな記録が出た');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
