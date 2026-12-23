// ステップ1のモンスター：レッスンごとにちがうモンスター。6レッスン目はボス（王冠・名前が金色）
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html', OUT = process.env.SHOT_DIR || path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const cfg = `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-14'};`;
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
(async () => {
  const issues = [];
  const b = await chromium.launch();
  for (const vp of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }]) {
    const c = await b.newContext({ viewport: vp, serviceWorkers: 'block' });
    await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: cfg }));
    const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(APP); if (await p.$('#login')) await p.click('#login');
    for (const n of [1, 6]) {
      if (n === 6) { await patch(`for (var k = 1; k <= 5; k++) p.lessons[k] = { n: k, words: (p.lessons[1] && p.lessons[1].words) || [], review: [], done: true, doneDay: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), doneAt: Date.now(), startedDay: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), steps: {} }; delete p.lessons[6]; p.days = {};`); await p.evaluate(() => localStorage.removeItem('app-lesson-state')); await p.goto(APP); }
      await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('#enemy svg', { timeout: 15000 }).catch(async (e) => { await p.screenshot({ path: path.join(OUT, 'mon-fail.png') }); console.log(await p.textContent('main')); throw e; });
      const nm = (await p.textContent('#enemy .nm')).trim(), boss = !!(await p.$('#enemy svg.boss')), fb = (await p.textContent('#fb')).trim();
      const box = await p.$eval('#enemy', (e) => { const r = e.getBoundingClientRect(), a = e.closest('.arena').getBoundingClientRect(); return { top: Math.round(r.top - a.top), bottom: Math.round(r.bottom - a.bottom) }; });
      console.log(`${vp.width}x${vp.height} レッスン${n}：${nm}／ボス ${boss}／${fb}／arena内 top ${box.top}`);
      if (n === 1 && (nm !== 'グリーンスライム' || boss)) issues.push('レッスン1のモンスターがおかしい');
      if (n === 6 && (!/キングスライム/.test(nm) || !boss || !/ボス/.test(fb))) issues.push('レッスン6がボスでない');
      await p.screenshot({ path: path.join(OUT, `mon-${vp.width}-${n}.png`) });
      if (n === 6) { await p.click('.choice'); await p.waitForTimeout(600); }
      await p.click('#back').catch(() => {});
    }
    if (errs.length) issues.push(errs.join(' | '));
    await c.close();
    await fetch(API + '/patch?js=' + encodeURIComponent('p.lessons = {}; p.days = {};'));
  }
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); await b.close();
})();
