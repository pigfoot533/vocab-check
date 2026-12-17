// 書きのテスト：似た意味で同じ最初の文字の別解がある単語（method → mode など）は、2文字目も きざんである
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.clock.install();
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = 4; s.test = { round: 1, list: ['method', 'create'] }; localStorage.setItem('app-lesson-state', JSON.stringify(s)); });
  await p.goto(APP); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('#ans');
  await p.waitForTimeout(300);
  const fixed = async () => p.$$eval('.hw-cell.fixed', (x) => x.length);
  const f1 = await fixed(), note = (await p.$('text=2文字目も きざんである')) ? 'あり' : 'なし';
  log('method：きざんである文字', f1, '／説明', note); if (f1 !== 2 || note !== 'あり') issues.push('method で2文字目が出ない');
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  // 書いて時間切れ → 打ちこみ（2文字目まで入っている）
  const r = await (await p.$$('#boxes canvas'))[2].boundingBox(); await p.mouse.move(r.x + 10, r.y + 10); await p.mouse.down(); await p.mouse.move(r.x + 30, r.y + 40, { steps: 3 }); await p.mouse.up();
  await p.clock.runFor((15 + 3 * 6) * 1000 + 600);
  const typed = (await p.textContent('#typed')).trim(); log('打ちこみの最初:', typed); if (typed !== 'me') issues.push('打ちこみに2文字目が入っていない');
  await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace');
  log('⌫を2回:', (await p.textContent('#typed')).trim()); if ((await p.textContent('#typed')).trim() !== 'me') issues.push('2文字目が消せてしまう');
  await p.keyboard.type('thod'); await p.keyboard.press('Enter'); await p.waitForSelector('#nextBtn');
  const res = (await p.textContent('#res')).replace(/\s+/g, ' '); log('答え:', res); if (!/正解！/.test(res)) issues.push('method が正解にならない');
  await p.click('#nextBtn'); await p.waitForSelector('#ans:not([disabled])');
  const f2 = await fixed(); log('create：きざんである文字', f2); if (f2 !== 1) issues.push('create で2文字目が出た');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
