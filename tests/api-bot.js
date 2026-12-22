// 自動で進めた疑い：ふつうに取り組んだレッスンは知らせない。道具で進めた形・速さのレッスンは完了のときに知らせる。学習ログ全体からも探せる
const API = 'http://localhost:8791';
const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
const alerts = () => ev(`(function(){ const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('要確認'); return { rows: sh ? sh.d.length - 1 : 0, mails: MAILS.length, last: sh && sh.d.length > 1 ? String(sh.d[sh.d.length-1][5]) + '｜' + String(sh.d[sh.d.length-1][6]) : '' }; })()`);
(async () => {
  const issues = []; const log = (...a) => console.log(...a);
  await fetch(API + '/classno?c=2組&n=15');
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  await call('init');
  const dev = 'testdev1'; let at = Date.now() - 5 * 3600000;
  const send = (evs) => call('events', { events: evs.map((e) => { at += e.gap || 1; delete e.gap; return Object.assign(e, { dev, at }); }) });
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a));
  const lessonEvents = (n, words, bot) => [].concat(
    words.map((w) => ({ type: 'quiz', lesson: n, word: w, correct: true, hint: 0, ms: bot ? 5000 + rnd(-3, 4) : rnd(1500, 9000), try: 1, gap: 6000 })),
    bot ? words.slice(0, 6).map((w) => ({ type: 'quiz', lesson: n, word: w, correct: true, hint: 0, ms: 181, try: 2, gap: 200 })) : [],
    [{ type: 'step', lesson: n, step: 1 }],
    bot ? [{ type: 'pronTry', lesson: n, word: words[0], detail: { why: 'R→L', rate: 0.67, heard: words[0], codes: '' }, gap: 3000 }]
      : [{ type: 'pronTry', lesson: n, word: words[0], detail: { why: 'R→L', rate: 0.67, heard: 'M EY JH ER', codes: 'RL' }, gap: 3000 },
        { type: 'pronTry', lesson: n, word: words[1], detail: { why: 'silent', heard: '', codes: '' }, gap: 3000 }],
    words.map((w) => ({ type: 'pron', lesson: n, word: w, tries: 1, pass: true, gap: bot ? 300 : rnd(4000, 12000) })), [{ type: 'step', lesson: n, step: 2 }],
    words.map((w) => ({ type: 'write', lesson: n, word: w, rep: 1, pronOk: true, letterOk: null, gap: bot ? 500 : rnd(15000, 40000) })), [{ type: 'step', lesson: n, step: 3 }],
    words.map((w) => ({ type: 'test', lesson: n, word: w, correct: true, round: 1, gap: bot ? 400 : rnd(5000, 15000) })), [{ type: 'step', lesson: n, step: 4 }]);
  // ① ふつうに取り組んだレッスン1
  const s1 = await call('startLesson', { n: 1 }); const w1 = s1.lesson.words;
  await patch('p.lessons[1].startedAt -= 3600000');
  await send(lessonEvents(1, w1, false));
  await call('finishLesson', { n: 1, summary: { test: w1.length + '/' + w1.length, rounds: 1 } });
  let a = await alerts(); log('① ふつう：要確認', a.rows, '行／メール', a.mails, '通', a.last);
  if (a.rows) issues.push('ふつうのレッスンを知らせた');
  const P = JSON.parse((await (await fetch(API + '/dump')).json())['進捗'][1][1]);
  if (P.lessons[1].bot) issues.push('完了したのに数えた記録が残っている');
  // ② 道具で進めたレッスン2
  const w2 = w1.map((w) => w + 'x');
  await patch(`p.lessons[2]={n:2,words:${JSON.stringify(w2)},review:[],startedAt:Date.now()-3600000,startedDay:'2026-12-16',done:false,steps:{},watch:1}`);
  await send(lessonEvents(2, w2, true));
  await call('finishLesson', { n: 2, summary: { test: '23/23', rounds: 1 } });
  a = await alerts(); log('② 道具：要確認', a.rows, '行／メール', a.mails, '通\n ', a.last.replace(/\n/g, '\n  '));
  if (a.rows !== 1 || a.mails !== 1) issues.push('道具のレッスンを知らせない');
  ['自動で進めた疑い', '作られない形', '0.25秒', 'ちょうど', '刻印', '詠唱', '試練'].forEach((k) => { if (!a.last.includes(k)) issues.push('理由に「' + k + '」がない'); });
  // ③ 学習ログ全体から探す
  const n = await ev('scanBotLog()');
  const sh = await ev(`SpreadsheetApp.getActiveSpreadsheet().getSheetByName('自動の疑い').d.map(function(r){return r.join(' | ')})`);
  log('③ さがす：', n, '件\n  ' + sh.join('\n  ').replace(/\n(?! )/g, ' / '));
  if (n !== 1 || !/\| 2 \|/.test(sh[3] || '')) issues.push('学習ログから レッスン2だけを見つけられない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
