// 書きのテスト：ハイフンのある単語（AI-equipped）は、ハイフンのマスが きざんである。書く練習のマスにもハイフンが出る
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); await p.clock.install(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await fetch(API + '/course?v=' + encodeURIComponent('アドバンスド'));
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('app-lesson-state')); s.step = 4; s.test = { round: 1, list: ['AI-equipped', 'so-called'] }; localStorage.setItem('app-lesson-state', JSON.stringify(s)); });
  await p.goto(APP); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('#ans');
  await p.waitForTimeout(300);
  const cells = await p.$$eval('.hw-cell', (x) => x.map((e) => (e.classList.contains('fixed') ? 'F' : '_')).join(''));
  log('マス（F＝きざんである）:', cells); if (!cells.startsWith('F_F')) issues.push('テストでハイフンのマスが きざまれていない');
  const note = (await p.$('text=記号（ハイフンなど）は きざんである')) ? 'あり' : 'なし'; log('説明:', note); if (note !== 'あり') issues.push('説明が出ない');
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  // 書く練習と同じマス（ハイフンを fixed にしたもの）にハイフンが描かれているか：マスの真ん中に黒っぽい点があるか
  const drawn = await p.evaluate(() => { const cv = document.querySelectorAll('.hw-cell canvas')[2]; const g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] < 120) n++; return n; });
  log('ハイフンのマスの描かれた点:', drawn); if (drawn < 10) issues.push('ハイフンが描かれていない');
  // 打ちこみ：⇧（大文字）・ハイフンのキーがある。AI-equipped を大文字・ハイフンつきで打って正解
  const r = await (await p.$$('#boxes canvas'))[3].boundingBox(); await p.mouse.move(r.x + 10, r.y + 10); await p.mouse.down(); await p.mouse.move(r.x + 30, r.y + 40, { steps: 3 }); await p.mouse.up();
  await p.clock.runFor((15 + 3 * 'AI-equipped'.length) * 1000 + 600); await p.waitForSelector('.kbd');
  const keys = await p.$$eval('.kbd .key', (x) => x.map((b) => b.dataset.c));
  log('キー:', keys.filter((k) => !/^[a-z]$/.test(k)).join(' ')); if (!keys.includes('SHIFT') || !keys.includes('-')) issues.push('⇧ かハイフンのキーがない');
  await p.click('.key[data-c="SHIFT"]'); const up = await p.textContent('.key[data-c="i"]'); await p.click('.key[data-c="i"]'); await p.click('.key[data-c="SHIFT"]');
  await p.click('.key[data-c="-"]'); for (const ch of 'equipped') await p.click(`.key[data-c="${ch}"]`);
  const typed = (await p.textContent('#typed')).trim(); log('⇧のときのキー:', up, '／打ったもの:', typed); if (typed !== 'AI-equipped') issues.push('大文字・ハイフンが打てない');
  if (process.env.SHOT2) await p.screenshot({ path: process.env.SHOT2 });
  await p.click('#tok'); await p.waitForSelector('#nextBtn'); const res = (await p.textContent('#res')).replace(/\s+/g, ' '); log('答え:', res.slice(0, 60)); if (!/正解！/.test(res)) issues.push('打った AI-equipped が正解にならない');
  // 2問目（so-called）：外付けキーボードで ハイフンなしでも正解
  await p.click('#nextBtn'); await p.waitForSelector('#ans:not([disabled])');
  const r2 = await (await p.$$('#boxes canvas'))[3].boundingBox(); await p.mouse.move(r2.x + 10, r2.y + 10); await p.mouse.down(); await p.mouse.move(r2.x + 30, r2.y + 40, { steps: 3 }); await p.mouse.up();
  await p.clock.runFor((15 + 3 * 'so-called'.length) * 1000 + 600); await p.waitForSelector('.kbd');
  await p.keyboard.type('Ocalled'); const t2 = (await p.textContent('#typed')).trim(); await p.keyboard.press('Enter'); await p.waitForSelector('#nextBtn');
  const res2 = (await p.textContent('#res')).replace(/\s+/g, ' '); log('外付けで', t2, '→', res2.slice(0, 40)); if (!/正解！/.test(res2)) issues.push('ハイフンなし・大文字まじりで正解にならない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
