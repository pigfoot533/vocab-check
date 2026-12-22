// 想定外の動きの見張り：画面を通さずに API を直接たたいたときに「要確認」シートとメールで先生に知らせる
const API = 'http://localhost:8791';
const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
(async () => {
  const issues = [];
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  const rows = async () => ((await (await fetch(API + '/dump')).json())['要確認'] || []).slice(1);
  const j = await call('init');
  // ⓪ ふつうに1レッスン（アプリと同じ記録を送る）→ 時間以外は「要確認」にならない
  const s1 = await call('startLesson', { n: 1 }); if (!s1.ok) issues.push('レッスン1を始められない');
  const W1 = s1.lesson.words.concat(s1.lesson.review || []), E = [], t = Date.now();
  W1.forEach((w) => { E.push({ type: 'quiz', lesson: 1, word: w, correct: false }, { type: 'quiz', lesson: 1, word: w, correct: true }); }); E.push({ type: 'step', lesson: 1, step: 1 });
  W1.forEach((w) => E.push({ type: 'pron', lesson: 1, word: w, tries: 1, pass: true })); E.push({ type: 'step', lesson: 1, step: 2 });
  W1.forEach((w) => E.push({ type: 'write', lesson: 1, word: w, rep: 1, pronOk: true }, { type: 'write', lesson: 1, word: w, rep: 2, pronOk: true })); E.push({ type: 'step', lesson: 1, step: 3 });
  W1.forEach((w) => E.push({ type: 'test', lesson: 1, word: w, correct: true, round: 1 })); E.push({ type: 'step', lesson: 1, step: 4 }, { type: 'time', lesson: 1, sec: 600 });
  for (let i = 0; i < E.length; i += 200) await call('events', { events: E.slice(i, i + 200).map((e, k) => Object.assign(e, { at: t + (i + k) * 20000 })) });
  await call('finishLesson', { n: 1, summary: { test: '25/25' } });
  { const R = await rows(); const bad = R.filter((x) => String(x[6]).split('\n').some((l) => !/秒で/.test(l))); console.log('ふつうのレッスン1 →', R.length ? R.map((x) => x[6]).join(' / ') : '要確認なし');
    if (bad.length) issues.push('ふつうのレッスンで要確認が出た'); }
  await ev(`(function(){ const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('要確認'); if (sh) sh.d.length=1; MAILS.length=0; CacheService.getScriptCache().remove('alert:teacher@example.com:レッスン1の完了'); return 1; })()`);
  // ① レッスンを始めて、すぐに「終わった」と送る
  const s = await call('startLesson', { n: 2 }); if (!s.ok) issues.push('レッスン2を始められない：' + s.error);
  const f = await call('finishLesson', { n: 2, summary: { test: '25/25' } });
  console.log('すぐ完了 →', f.ok ? '完了扱い（記録は残す）' : f.error);
  // ② 先のレッスンを始めようとする・ないレッスン・アプリにない操作・本番にないスキップ
  await call('startLesson', { n: 6 }); await call('startLesson', { n: 999 }); await call('giveMeGold', {});
  await call('events', { events: [{ type: 'skip', lesson: 3, step: 'all', at: Date.now() }, { type: 'hack', at: Date.now() }] });
  await call('startLesson', { n: 3 }); await call('finishLesson', { n: 3, summary: { skipped: true } });
  // ③ 抜き打ちテスト：出題していない単語・同じ単語を何度も「正解」と送る
  await ev(`(function(){ const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('進捗'); const p=JSON.parse(sh.d[1][1]); p.pop={history:[],lastDay:'',pending:null,remedial:null,round:0}; sh.d[1][1]=JSON.stringify(p); return 1; })()`);
  await ev(`(function(){ const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('進捗'); const p=JSON.parse(sh.d[1][1]); popCreate_(p,'x',false); sh.d[1][1]=JSON.stringify(p); return 1; })()`);
  const st = await call('popStart', {}); const quiz = st.quiz; console.log('抜き打ち:', quiz ? quiz.words.length + '問' : st.error);
  if (quiz) {
    await call('popBegin', { id: quiz.id, items: { sword: true } }); // 持っていない覇者の剣
    const fake = Array.from({ length: 15 }, () => ({ word: quiz.words[0], ok: true })).concat([{ word: 'notaword', ok: true }]);
    const res = await call('popSubmit', { id: quiz.id, results: fake });
    console.log('ずるの結果 →', `${res.right}/${res.n}問 正解`, res.pass ? '合格' : '不合格');
    if (res.pass || res.right > 1) issues.push('ずるの結果が数えられた');
  }
  const R = await rows(); console.log('要確認シート:', R.length, '行'); R.forEach((x) => console.log('  -', x[5], '｜', String(x[6]).replace(/\n/g, ' / ').slice(0, 110)));
  const kinds = R.map((x) => x[5]).join(',');
  ['レッスン2の完了', 'レッスンの飛ばし', 'ないレッスン', '不明な操作', 'おかしな記録', 'レッスンのスキップ', '持っていないアイテム', '抜き打ちテストの結果'].forEach((k) => { if (!kinds.includes(k)) issues.push('「' + k + '」が書かれていない'); });
  const mails = await ev('MAILS.map(m=>m.to+" | "+m.subject)'); console.log('メール:', mails.length, '通'); mails.slice(0, 3).forEach((m) => console.log('  ✉', m));
  if (!mails.length) issues.push('メールが送られていない');
  const n1 = mails.length; await call('giveMeGold', {}); if ((await ev('MAILS.length')) !== n1) issues.push('同じ種類のメールが続けて送られた');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
