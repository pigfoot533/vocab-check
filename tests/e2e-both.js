// 「両方」の生徒：村の画面の「深淵の世界へ」「元の世界へ」で、標準と発展を切りかえて、それぞれ続きから進める
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const W = JSON.parse(fs.readFileSync(path.join(__dirname, 'words-752.json'))), A = JSON.parse(fs.readFileSync(path.join(__dirname, 'words-course-sample.json')));
const issues = []; const ok = (c, m) => { if (!c) issues.push(m); }; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  const dump = async () => (await fetch(API + '/dump')).json();
  const prog = async () => JSON.parse((await dump())['進捗'][1][1]);
  const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
  await fetch(API + '/classno?c=2組&n=15');
  // ① 標準でレッスン1・2を終えたことにして、レッスン3を始める（穴うめを2問）
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  log('名簿が空欄：切りかえボタン', (await p.$('#toWorld')) ? 'あり（×）' : 'なし'); ok(!(await p.$('#toWorld')), '空欄の生徒に切りかえボタンが出た');
  await patch(`[1,2].forEach(function(n){ p.lessons[n]={n:n,words:['a'],review:[],done:true,doneDay:'2026-12-15',steps:{}}; }); p.gold={coins:50,items:{weaken:0,sword:0,wings:0},lastLogin:'',streak:0,log:[]};`);
  await fetch(API + '/course?v=' + encodeURIComponent('両方'));
  await p.goto(APP); await p.waitForSelector('#toWorld');
  let btn = (await p.textContent('#toWorld')).trim(); log('「両方」：ボタン', btn, '／', (await p.textContent('.worldsw')).replace(/\s+/g, ' ').trim()); ok(/深淵の世界へ/.test(btn), 'ノーマルのボタンが「深淵の世界へ」でない');
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  const lesson3 = await p.evaluate(() => JSON.parse(localStorage.getItem('app-lesson-state')));
  await p.click('#back'); await p.waitForSelector('#toWorld');
  // ② 深淵の世界へ
  await p.click('#toWorld'); await p.waitForSelector('#go'); await p.waitForFunction(() => document.body.classList.contains('another'));
  btn = (await p.textContent('#toWorld')).trim();
  let P = await prog();
  log('深淵：ボタン', btn, '／見た目 Another', await p.evaluate(() => document.body.classList.contains('another')), '／コース', P.course, '／しまった標準のレッスン', Object.keys(P.other.data.lessons).join(','), '／ゴールド', P.gold.coins);
  ok(/元の世界へ/.test(btn), '発展のボタンが「元の世界へ」でない'); ok(P.course === '発展' && Object.keys(P.lessons).length === 0, '発展がレッスン1からでない'); ok(P.gold.coins >= 50, 'ゴールドが引きつがれない');
  log('   村の表示:', (await p.textContent('.worldsw')).replace(/\s+/g, ' ').trim(), '／', (await p.textContent('#go')).trim());
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  P = await prog(); log('深淵：レッスン1の最初の語', P.lessons[1].words[0], '（発展の1語目', A[0].word + '）／今日始めた数', P.days[Object.keys(P.days)[0]]);
  ok(P.lessons[1].words[0] === A[0].word, '発展の単語でない');
  // 穴うめを1問 答えてから 戻る（この記録は発展に入る）
  await p.waitForSelector('.choice:not([disabled])'); await (await p.$$('.choice'))[0].click(); await p.waitForSelector('#nextBtn, #ok', { timeout: 8000 });
  await p.goto(APP); await p.waitForSelector('#toWorld');
  // ③ 元の世界へ → レッスン3の続き
  await p.click('#toWorld'); await p.waitForFunction(() => !document.body.classList.contains('another')); await p.waitForSelector('#go');
  P = await prog();
  log('元の世界：コース', P.course || '標準', '／レッスン', Object.keys(P.lessons).join(','), '／ボタン', (await p.textContent('#go')).trim(), '／しまった発展', Object.keys(P.other.data.lessons).join(','));
  ok(P.course === '' && P.lessons[3] && P.lessons[1].done, '標準の記録に戻らない'); ok(/つづきから/.test(await p.textContent('#go')), '標準のレッスン3が続きからにならない');
  await p.click('#go'); await p.waitForSelector('.choice', { timeout: 15000 });
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('app-lesson-state')));
  log('   レッスン3の端末の記録：n', st.n, '／step', st.step, '／c', JSON.stringify(st.c)); ok(st.n === 3 && st.c === '', '端末のレッスンの記録が混ざった');
  // ④ 1日の上限は2つのコースの合計
  P = await prog(); log('今日始めたレッスン（合計）:', JSON.stringify(P.days)); ok(Object.values(P.days).reduce((a, x) => a + x, 0) === 2, '1日の上限が合計で数えられていない');
  // ⑤ 進捗シート・クラス順
  const D = await dump(); const row = D['進捗'][1];
  log('進捗シート：完了', row[3], '／コース', row[5], '／ほかのコース', row[9], '／見出し', D['進捗'][0].slice(5, 10).join(','));
  ok(row[5] === '標準（両方）' && /^発展：0レッスン完了/.test(row[9]), '進捗シートの表示がおかしい');
  // ⑥ 要確認が出ない（切りかえの前後の記録が混ざらない）
  const sus = (D['要確認'] || []).slice(1); sus.forEach((x) => log('要確認:', x[5], x[6])); ok(!sus.length, '要確認が出た');
  // ⑦ 名簿を「発展」だけに戻すと、しまってあった発展の記録に戻る
  await fetch(API + '/course?v=' + encodeURIComponent('発展'));
  await p.goto(APP); await p.waitForSelector('#go');
  P = await prog(); log('名簿を「発展」に：コース', P.course, '／レッスン', Object.keys(P.lessons).join(','), '／ボタン', (await p.$('#toWorld')) ? 'あり（×）' : 'なし');
  ok(P.course === '発展' && P.lessons[1] && !(await p.$('#toWorld')), '名簿を発展に戻したとき、発展の記録に戻らない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
