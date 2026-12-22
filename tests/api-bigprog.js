// 進捗(JSON) が1セル5万字をこえても、ログイン・記録・レッスンが続けられる（L列から右に分けて入れる）
const API = 'http://localhost:8791';
const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
const dump = async () => (await (await fetch(API + '/dump')).json())['進捗'];
(async () => {
  const issues = []; const log = (...a) => console.log(...a);
  await fetch(API + '/classno?c=2組&n=15');
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => { try { return await (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json(); } catch (e) { return { ok: false, error: String(e) }; } };
  await call('init');
  // 大きな記録：単語の成績 3000語分（約12万字）
  await patch(`for (var i = 0; i < 3000; i++) p.stats['word' + i] = { seen: 3, qWrong: 1, pronTries: 4, tRight: 2, tWrong: 1, hint: 1 }; p.gold.coins = 80;`);
  let d = await dump(); const len = d[1].slice(1).reduce((a, x) => a + (x ? String(x).length : 0), 0);
  log('① 大きくした記録：', len, '字／B列', String(d[1][1]).length, '字');
  let j = await call('init'); log('② ログイン：', j.ok, j.error || '', '／コイン', j.progress && j.progress.gold && j.progress.gold.coins);
  if (!j.ok) issues.push('大きな記録でログインできない');
  const c1 = j.progress && j.progress.gold.coins;
  j = await call('init'); log('③ もう一度ログイン：コイン', j.progress && j.progress.gold.coins, '／単語の成績', j.progress && Object.keys(j.progress.stats).length, '語');
  if (!j.ok || j.progress.gold.coins !== c1) issues.push('2回目のログインで記録が戻った');
  if (!j.ok || Object.keys(j.progress.stats).length < 3000) issues.push('分けた記録が読めない');
  const s = await call('startLesson', { n: 1 }); log('④ レッスン1：', s.ok, s.error || '');
  if (!s.ok) issues.push('レッスンを始められない');
  d = await dump(); log('⑤ 進捗の行：B列', String(d[1][1]).length, '字、L列〜', d[1].slice(11).filter(Boolean).map((x) => String(x).length).join('・'), '字／見出し', d[0][11]);
  if (!(String(d[1][1]).length <= 45000)) issues.push('B列が大きすぎる');
  // 小さくなったら、続きの列は空にする
  await patch(`p.stats = {};`); await call('init'); d = await dump();
  log('⑥ 小さく戻す：L列〜', d[1].slice(11).filter(Boolean).length, '個');
  if (d[1].slice(11).filter(Boolean).length) issues.push('続きの列に古い記録が残る');
  j = await call('init'); if (!j.ok) issues.push('小さく戻したあとにログインできない');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
