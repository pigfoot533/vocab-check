// レッスン完了の見張り：記録が完了より あとに届いても、正しく取り組んでいればメールを送らない。30分たっても届かなければ知らせる
const API = 'http://localhost:8791';
const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
const dumpP = async () => JSON.parse((await (await fetch(API + '/dump')).json())['進捗'][1][1]);
const alerts = () => ev(`(function(){ const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('要確認'); return { rows: sh ? sh.d.length - 1 : 0, mails: MAILS.length, last: sh && sh.d.length > 1 ? String(sh.d[sh.d.length-1][6]) : '' }; })()`);
(async () => {
  const issues = []; const log = (...a) => console.log(...a);
  await fetch(API + '/classno?c=2組&n=15');
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  await call('init');
  let at = Date.now(); const dev = 'testdev1';
  const send = (evs) => call('events', { events: evs.map((e) => Object.assign(e, { dev, at: (at += 30000) })) });
  const steps123 = (n, words) => [].concat(
    words.map((w) => ({ type: 'quiz', lesson: n, word: w, correct: true })), [{ type: 'step', lesson: n, step: 1 }],
    words.map((w) => ({ type: 'pron', lesson: n, word: w, tries: 1 })), [{ type: 'step', lesson: n, step: 2 }],
    words.map((w) => ({ type: 'write', lesson: n, word: w, letterOk: true })), [{ type: 'step', lesson: n, step: 3 }]);
  const step4 = (n, words) => words.map((w) => ({ type: 'test', lesson: n, word: w, correct: true, round: 1 })).concat([{ type: 'step', lesson: n, step: 4 }]);
  // ① レッスン1：試練の記録とステップ4の記録が、完了より あとに届く（通信の順番の行きちがい）
  const s1 = await call('startLesson', { n: 1 }); const w1 = s1.lesson.words;
  await patch('p.lessons[1].startedAt -= 3600000');
  await send(steps123(1, w1));
  await call('finishLesson', { n: 1, summary: { test: '25/25', rounds: 1 } });
  let a = await alerts(), P = await dumpP();
  log('① 完了した直後：要確認', a.rows, '行／メール', a.mails, '通／確かめ直し待ち', !!P.lessons[1].recheck);
  if (a.rows || a.mails) issues.push('完了の直後に知らせた'); if (!P.lessons[1].recheck) issues.push('確かめ直し待ちにならない');
  await send(step4(1, w1));
  a = await alerts(); P = await dumpP();
  log('  あとから記録が届いた：要確認', a.rows, '行／メール', a.mails, '通／確かめ直し待ち', !!P.lessons[1].recheck);
  if (a.rows || a.mails || P.lessons[1].recheck) issues.push('記録が届いたのに知らせた／待ちのまま');
  // 30分たっても何もない
  await patch('p.lessons[1].recheck = 0'); await call('init'); a = await alerts(); if (a.rows) issues.push('確かめ済みのレッスンを知らせた');
  // ② レッスン2：試練の記録が届かないまま30分たつ → 知らせる
  await patch(`p.lessons[2]={n:2,words:${JSON.stringify(w1.map((w) => w))}.slice(0,0).concat(['create','base','repair','focus','labor']),review:[],startedAt:Date.now()-3600000,startedDay:'2026-12-16',done:false,steps:{},watch:1}`);
  const w2 = ['create', 'base', 'repair', 'focus', 'labor'];
  await send(steps123(2, w2));
  await call('finishLesson', { n: 2, summary: { test: '5/5', rounds: 1 } });
  a = await alerts(); log('② 完了した直後：要確認', a.rows, '行／メール', a.mails, '通'); if (a.rows) issues.push('②完了の直後に知らせた');
  await call('init'); a = await alerts(); log('  10分以内にアプリを開いた：要確認', a.rows, '行'); if (a.rows) issues.push('②30分たつ前に知らせた');
  await patch('p.lessons[2].recheck = Date.now() - 31 * 60000'); await call('init');
  a = await alerts(); P = await dumpP();
  log('  30分たった：要確認', a.rows, '行／メール', a.mails, '通｜', a.last.replace(/\n/g, ' / '));
  if (a.rows !== 1 || a.mails !== 1 || !/試練/.test(a.last) || !/30分/.test(a.last)) issues.push('30分たっても知らせない');
  if (P.lessons[2].recheck) issues.push('知らせたあとも待ちのまま');
  // ③ 速すぎる完了は、これまでどおり すぐ知らせる
  await patch(`p.lessons[3]={n:3,words:['create','base','repair'],review:[],startedAt:Date.now(),startedDay:'2026-12-16',done:false,steps:{},watch:1}`);
  await call('finishLesson', { n: 3, summary: {} });
  a = await alerts(); log('③ 0秒で完了：要確認', a.rows, '行｜', a.last.split('\n')[0]); if (a.rows !== 2 || !/秒で完了/.test(a.last)) issues.push('速すぎる完了をすぐ知らせない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
