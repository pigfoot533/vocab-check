// ステップ1の4択：単語シートP列「選択肢に出さない単語」の単語は、ほかの選択肢に出さない。
// まちがえたとき「えらんだ ことばも 正しいと思う」で先生に知らせ（「選択肢の報告」シート）、その単語の問題では もう出さない
const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  const words = JSON.parse((await (await fetch(API + '/dump')).json())['進捗'][1][1]).lessons[1].words;
  const banned = words.slice(0, 10);
  // P列：すべての単語に、banned を「選択肢に出さない単語」として書く
  await ev(`(function(){ var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('単語'); for (var i = 1; i < sh.d.length; i++) { while (sh.d[i].length < 15) sh.d[i].push(''); sh.d[i][15] = ${JSON.stringify(banned.join(', '))}; } delete WORDS_CACHE['']; return 1; })()`);
  await p.goto(APP); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('.choice');
  let seen = 0, bad = [];
  for (let k = 0; k < 40; k++) {
    await p.waitForSelector('.choice:not([disabled])');
    const ans = await p.evaluate(() => { const s = document.querySelector('.sentence').textContent; return s; });
    const cs = await p.$$eval('.choice', (x) => x.map((e) => e.dataset.c));
    const right = await p.evaluate(() => [...document.querySelectorAll('.choice')].map((e) => e.dataset.c));
    // 正解でない選択肢に banned が入っていないか（正解は何でもよい）
    const q = await p.evaluate(() => JSON.parse(localStorage.getItem('app-lesson-state')));
    seen++;
    // どれが正解か：押してみる（1つ目）
    await p.click('.choice');
    await p.waitForSelector('.choice.right');
    const rightW = await p.$eval('.choice.right', (e) => e.dataset.c);
    cs.filter((w) => w !== rightW && banned.includes(w)).forEach((w) => bad.push(rightW + '→' + w));
    if (await p.$('#ambig') && seen < 6) { await p.waitForSelector('#ok:not([disabled])', { timeout: 6000 }); await p.click('#ok'); continue; }
    if (await p.$('#ambig')) {
      // まちがえた：知らせる
      const picked = await p.$eval('.choice.wrong', (e) => e.dataset.c);
      await p.click('#ambig'); const t = await p.textContent('#ambig');
      log('まちがえた：正解', rightW, '／選んだ', picked, '→', t.trim());
      if (!/知らせた/.test(t)) issues.push('知らせたことが表示されない');
      const wrongPicked = { right: rightW, picked };
      await p.waitForSelector('#ok:not([disabled])', { timeout: 6000 }); await p.click('#ok');
      // 同じ単語がまた出るまで進めて、picked が出ないか
      for (let j = 0; j < 40; j++) {
        await p.waitForSelector('.choice:not([disabled])');
        const cs2 = await p.$$eval('.choice', (x) => x.map((e) => e.dataset.c));
        if (cs2.includes(wrongPicked.right)) {
          // この問題の正解が right か確かめるため、right を押す
          await p.click(`.choice[data-c="${wrongPicked.right}"]`); const isRight = await p.$(`.choice.right[data-c="${wrongPicked.right}"]`) && !(await p.$('.choice.wrong'));
          if (isRight) { log('  同じ単語の問題がもう一度：選択肢', cs2.join(', ')); if (cs2.includes(wrongPicked.picked)) issues.push('知らせた選択肢がまた出た'); wrongPicked.done = true; }
          if (await p.$('#nextBtn')) await p.click('#nextBtn'); else { await p.waitForSelector('#ok:not([disabled])', { timeout: 6000 }); await p.click('#ok'); }
          if (wrongPicked.done) break; continue;
        }
        await p.click('.choice'); await p.waitForSelector('.choice.right');
        if (await p.$('#nextBtn')) await p.click('#nextBtn'); else { await p.waitForSelector('#ok:not([disabled])', { timeout: 6000 }); await p.click('#ok'); }
      }
      if (!wrongPicked.done) issues.push('同じ単語の問題がもう一度出なかった（確かめられない）');
      break;
    }
    await p.click('#nextBtn');
  }
  log('確かめた問題：', seen, '問');
  log('P列で止めた単語が選択肢に出た：', bad.length ? bad.join(' ') : 'なし'); if (bad.length) issues.push('P列の単語が選択肢に出た');
  await p.evaluate(() => API.flush()); await p.waitForTimeout(500);
  const D = await (await fetch(API + '/dump')).json(); const rep = (D['選択肢の報告'] || []);
  log('「選択肢の報告」シート：', rep.length - 1, '行', rep[1] ? rep[1].slice(1, 10).join(' | ') : '');
  if (rep.length < 2) issues.push('報告がシートに書かれない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
