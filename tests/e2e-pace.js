// 村の「このペースなら ◯月◯日にクリア」：実際のペース（終えたレッスン数 ÷ 始めてからの日数）で見積もる
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const API = 'http://localhost:8791', APP = 'http://localhost:8792/app/index.html', OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
const cfg = `window.APP_CONFIG={GAS_LOGIN_URL:'${API}/login',GAS_API_URL:'${API}/api',DEADLINE:'2027-01-14'};`;
const DAY = 86400000;
const iso = (t) => new Date(t + 9 * 3600000).toISOString().slice(0, 10);
const ja = (t) => { const [, m, d] = iso(t).split('-').map(Number); return `${m}月${d}日`; };
(async () => {
  const issues = [];
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await c.route('**/app/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: cfg }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(APP); await p.click('#login'); await p.waitForSelector('.doom');
  const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
  const today = await ev('today_()'), t0 = new Date(today + 'T00:00:00+09:00').getTime();
  const total = await ev('lessonCount_(config_())'), limit = await ev('config_().dailyLimit');
  console.log('今日:', today, '／レッスン数:', total, '／1日の上限:', limit);
  // done：終えた数、startedAgo：1つめを始めたのが何日前か、todayN：今日始めた数
  const set = async (done, startedAgo, todayN = 0) => {
    const L = []; for (let n = 1; n <= done; n++) { const ago = Math.max(0, startedAgo - Math.floor((n - 1) * startedAgo / Math.max(1, done))); const day = n > done - todayN ? today : iso(t0 - ago * DAY); L.push(`p.lessons[${n}]={n:${n},words:['x'],review:[],done:true,startedDay:'${day}',doneDay:'${day}',steps:{}};`); }
    await patch(`p.lessons={};p.days={'${today}':${todayN}};p.pop={history:[],lastDay:'${today}',pending:null,remedial:null,round:0};` + L.join(''));
    await p.goto(APP); await p.waitForSelector('.doom'); return (await p.textContent('.doom')).replace(/\s+/g, ' ').trim();
  };
  const cases = [
    { name: 'まだ0', done: 0, ago: 0, todayN: 0, want: () => `1日 1レッスンなら ${ja(t0 + (total - 1) * DAY)}` },
    { name: '10日で10（今日はまだ）', done: 10, ago: 9, todayN: 0, want: () => `このペースなら ${ja(t0 + (Math.ceil((total - 10) / 1) - 1) * DAY)}` },
    { name: '5日で10（今日1つ）', done: 10, ago: 4, todayN: 1, want: () => `このペースなら ${ja(t0 + Math.ceil((total - 10) / 2) * DAY)}` },
    { name: '10日で3（おそい）', done: 3, ago: 9, todayN: 0, want: () => '締切に 間に合わない' },
  ];
  for (const k of cases) {
    const txt = await set(k.done, k.ago, k.todayN); console.log(`${k.name}: ${txt}`);
    if (!txt.includes(k.want())) issues.push(`${k.name}：「${k.want()}」が出ない`);
    if (k.name === '10日で3（おそい）') await p.screenshot({ path: OUT + '/ペース_おそい.png' });
  }
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); console.log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
