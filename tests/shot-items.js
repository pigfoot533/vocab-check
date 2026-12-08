const { chromium } = require('playwright');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html';
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-13'};` }));
  const p = await c.newPage(); await p.goto(APP); await p.click('#login'); await p.waitForSelector('#toGacha');
  await patch("p.lessons[1]={n:1,words:['create','base','repair'],review:[],done:true,doneDay:'2026-12-01',steps:{}}; p.gold.items={weaken:1,sword:1,wings:0};");
  await fetch(API + '/set?k=' + encodeURIComponent('抜き打ち・最終試験をいつでも受けられる（試作品用）') + '&v=' + encodeURIComponent('はい'));
  await p.reload(); await p.waitForSelector('#toGacha'); await p.click('#toGacha'); await p.waitForSelector('.itemrow');
  console.log('ガチャ画面:', (await p.$eval('.itemrow', (x) => x.innerText)).replace(/\s+/g, ' '));
  await p.click('#home'); await p.waitForSelector('#tryPop'); await p.click('#tryPop'); await p.waitForSelector('.ipick');
  console.log('アイテムの選択:', (await p.$eval('.ipick', (x) => x.innerText)).replace(/\s+/g, ' '));
  const g = await p.evaluate(() => Guide._slides(JSON.parse(localStorage.getItem('app-config') || '{}'))[6].lines[1]); console.log('手引き:', g.replace(/<[^>]+>/g, ''));
  await b.close();
})();
