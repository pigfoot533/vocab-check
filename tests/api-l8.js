// O列（レッスン）：番号を書いた単語は、そのレッスンに足される。ほかのレッスンの分け方・レッスン数は変わらない
const API = 'http://localhost:8791'; const fs = require('fs'); const path = require('path');
const ALL = JSON.parse(fs.readFileSync(path.join(__dirname, 'words-advanced-l8.json')));
const plain = ALL.filter((w) => !w.lesson).map((w) => w.word), pin = ALL.filter((w) => w.lesson === 8).map((w) => w.word);
const slice = (n, total = 30) => { const base = Math.floor(plain.length / total), extra = plain.length % total; const st = (k) => (k - 1) * base + Math.max(0, k - 1 - (total - extra)); return plain.slice(st(n), st(n + 1)); };
(async () => {
  const issues = [];
  await fetch(API + '/course?v=' + encodeURIComponent('アドバンスド'));
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  const j = await call('init'); console.log('レッスン数:', j.config.lessonCount, '／単語:', j.words.length);
  if (j.config.lessonCount !== 30) issues.push('レッスン数が30でない');
  const got = {};
  for (const n of [7, 8, 9]) {
    const done = []; for (let k = 1; k < n; k++) done.push(`p.lessons[${k}]=Object.assign(p.lessons[${k}]||{n:${k},words:[],review:[],steps:{}},{done:true,doneDay:'2026-12-16'});`);
    await fetch(API + '/patch?js=' + encodeURIComponent(done.join('') + 'p.days={};p.pop={history:[],lastDay:"' + j.today + '",pending:null,remedial:null,round:0};'));
    const s = await call('startLesson', { n }); if (!s.ok) { issues.push(`レッスン${n}を始められない：${s.error}`); continue; }
    got[n] = s.lesson.words;
    const want = slice(n).concat(n === 8 ? pin : []);
    console.log(`レッスン${n}: ${got[n].length}語（もとの分 ${slice(n).length}語${n === 8 ? ' ＋ 追加 ' + pin.length + '語' : ''}）`, n === 8 ? '… ' + got[n].slice(-4).join(', ') : '');
    if (JSON.stringify(got[n]) !== JSON.stringify(want)) issues.push(`レッスン${n}の単語がちがう`);
  }
  const w = j.words.find((x) => x.word === 'private property'); console.log('例:', w.ex.map((e) => `${e.en}［${e.blank}］${e.ja} → ${e.full}`).join(' ／ '));
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
