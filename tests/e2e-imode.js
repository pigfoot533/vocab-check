// 試練（書きのテスト）：手書き／タイピングを選べる。選んだほうを次の問題でも使う。途中で手書きに戻せる。ステップ3（刻印）には切りかえがない
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html', OUT = process.env.SHOT_DIR || path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  const setStep = (n) => p.evaluate((n) => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = n; delete s.sub; delete s.test; localStorage.setItem('app-lesson-state', JSON.stringify(s)); }, n);
  const stubVoice = () => p.evaluate(() => { Voice.modelReady = async () => true; Voice.speak = async () => {}; Voice.wordInfo = async () => ({}); });
  const open = async (sel) => { await p.goto(APP); await p.waitForSelector('#go'); await stubVoice(); await p.click('#go'); await p.waitForSelector(sel, { timeout: 15000 }); };
  const vis = (sel) => p.$eval(sel, (e) => !!(e.offsetWidth || e.offsetHeight)).catch(() => false);
  const curWord = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); return s.test.list[(s.test.res || []).length]; });
  // ステップ3：切りかえなし
  await setStep(3); await open('#say2');
  log('ステップ3：切りかえ', !!(await p.$('#imode'))); if (await p.$('#imode')) issues.push('ステップ3に切りかえがある');
  // ステップ4：はじめは手書き
  await setStep(4); await open('#imode');
  log('① はじめ：手書きのマス', await vis('#boxes'), '／キーボード', !!(await p.$('.kbd')), '／押されているのは', await p.textContent('#imode .on'));
  if (!(await vis('#boxes')) || (await p.$('.kbd'))) issues.push('はじめが手書きでない');
  // タイピングを選ぶ → 正しく打つ
  await p.click('#imode [data-m=type]'); await p.waitForSelector('.kbd');
  const w1 = await curWord(); const sec1 = Number(await p.textContent('#tsec'));
  log('② タイピングを選ぶ：マス', await vis('#boxes'), '／キーボード', !!(await p.$('.kbd')), '／のこり', sec1, '秒／', (await p.textContent('.pickq')).trim());
  if (await vis('#boxes')) issues.push('タイピングでもマスが出る'); if (/時間切れ/.test(await p.textContent('.pickq'))) issues.push('選んだのに時間切れの文');
  if (!(sec1 <= 10 + 2 * w1.length)) issues.push('タイピングの時間が長すぎる');
  for (const ch of w1.slice(1)) await p.click(`.kbd .key[data-c="${ch === ' ' ? ' ' : ch.toLowerCase()}"]`);
  await p.click('#tok'); await p.waitForSelector('#nextBtn');
  const r1 = (await p.textContent('#res')).trim(); log('   答え：', w1, '→', r1.slice(0, 30)); if (!/正解！/.test(r1)) issues.push('打ちこんだ正しい答えが正解にならない');
  // 次の問題もタイピングのまま
  await p.click('#nextBtn'); await p.waitForSelector('#imode');
  log('③ 次の問題：キーボード', !!(await p.$('.kbd')), '／押されているのは', await p.textContent('#imode .on'));
  if (!(await p.$('.kbd'))) issues.push('次の問題でタイピングが続かない');
  await p.screenshot({ path: path.join(OUT, 'imode-type.png') });
  // 途中で手書きに戻す
  await p.waitForTimeout(1200); const t = Number(await p.textContent('#tsec'));
  await p.click('#imode [data-m=hw]'); await p.waitForTimeout(300);
  const sec = await p.textContent('#sec');
  log('④ 手書きに戻す：マス', await vis('#boxes'), '／キーボード', !!(await p.$('.kbd')), '／', sec, '（タイピングの のこり', t, '秒）');
  if (!(await vis('#boxes')) || (await p.$('.kbd'))) issues.push('手書きに戻らない');
  if (Number(sec.replace(/\D/g, '')) > t) issues.push('切りかえで時間がふえた');
  await p.screenshot({ path: path.join(OUT, 'imode-hw.png') });
  // 開き直しても手書きのまま（最後に選んだほう）
  await p.reload(); await p.waitForSelector('#go'); await stubVoice(); await p.click('#go'); await p.waitForSelector('#imode');
  log('⑤ 開き直し：押されているのは', await p.textContent('#imode .on')); if (!/手書き/.test(await p.textContent('#imode .on'))) issues.push('選んだほうを おぼえていない');
  const rec = await (await fetch(API + '/dump')).json();
  const row = (rec['学習ログ'] || []).find((r) => r[3] === 'test' && r[5] === w1); log('記録：', row && row[6]);
  if (!row || !/"typed":true/.test(row[6])) issues.push('タイピングの記録に typed がない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
