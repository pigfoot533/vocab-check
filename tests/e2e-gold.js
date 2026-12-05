// 画面：ゴールドの表示、ガチャ、抜き打ちテストでアイテムを選ぶ、クリアしたレッスンにもう一度
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html', OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('#go');
  await p.waitForFunction(() => /ログインボーナス/.test(document.body.innerText), null, { timeout: 4000 }).then(async () => console.log('トースト:', (await p.evaluate(() => [...document.body.querySelectorAll('div')].map((d) => d.textContent).find((t) => /^💰 ログインボーナス/.test(t)))))).catch(() => console.log('トーストなし'));
  console.log('HUDのゴールド:', (await p.textContent('.gold-pill')).trim());
  // レッスン1をクリアしたことにして、ゴールドとアイテムを持たせる
  await fetch(API + '/api'); await patch("p.lessons[1]={n:1,words:['create','base','repair'],review:[],done:true,doneDay:'2026-12-01',steps:{}}; p.gold.coins=300; p.gold.items={weaken:2,sword:1,wings:1};");
  await p.reload(); await p.waitForSelector('#toGacha'); await p.click('#toGacha'); await p.waitForSelector('#spin');
  await p.screenshot({ path: OUT + '/ガチャ_前.png' });
  await p.click('#spin'); await p.waitForSelector('.gotbox', { timeout: 8000 }); console.log('ガチャ:', (await p.textContent('.gotbox')).replace(/\s+/g, ' ').trim().slice(0, 40), '／', (await p.textContent('.coins')).trim());
  await p.screenshot({ path: OUT + '/ガチャ_結果.png' });
  // 抜き打ちテスト：アイテムを選ぶ画面
  await fetch(API + '/set?k=' + encodeURIComponent('抜き打ち・最終試験をいつでも受けられる（試作品用）') + '&v=' + encodeURIComponent('はい'));
  await p.click('#home'); await p.reload(); await p.waitForSelector('#tryPop'); await p.click('#tryPop'); await p.waitForSelector('#fight', { timeout: 8000 });
  console.log('アイテムの選択:', await p.$$eval('.ipick', (e) => e.map((x) => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 22)).join(' ／ ')), '／にげるボタン:', (await p.$('#escape')) ? 'あり' : 'なし');
  await p.screenshot({ path: OUT + '/抜き打ち_アイテム.png' });
  await p.check('[data-item="sword"]'); await p.click('#fight'); await p.waitForSelector('#ans', { timeout: 8000 });
  console.log('戦闘の下の吹き出し:', (await p.textContent('#res')).replace(/\s+/g, ' ').trim().slice(0, 50));
  // 村にもどって（途中でやめる）、マップから レッスン1に もう一度
  await fetch(API + '/set?k=' + encodeURIComponent('抜き打ち・最終試験をいつでも受けられる（試作品用）') + '&v=' + encodeURIComponent('いいえ'));
  await patch("p.pop.pending=null; p.pop.lastDay=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);");
  await p.goto(APP); await p.waitForSelector('#toMap'); await p.click('#toMap'); await p.waitForSelector('.mapsvg');
  await p.click('[data-lesson="1"]'); await p.waitForSelector('.lhead .ttl', { timeout: 8000 }); await p.waitForTimeout(500);
  console.log('もう一度のレッスンの見出し:', (await p.textContent('.lhead .ttl')).trim());
  await p.screenshot({ path: OUT + '/もう一度.png' });
  const dump = await (await fetch(API + '/dump')).json(); const P = JSON.parse(dump['進捗'][1][1]);
  console.log('もう一度で今日のレッスン数は増えない:', JSON.stringify(P.days));
  console.log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
