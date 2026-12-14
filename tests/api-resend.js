// 送り直された記録を2回数えない（返事が届かず、アプリが同じ記録をもう一度送ったとき）
const API = 'http://localhost:8791';
(async () => {
  const issues = [];
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  const logN = async () => ((await (await fetch(API + '/dump')).json())['学習ログ'] || []).length;
  await call('init');
  const s = await call('startLesson', { n: 1 }); const w = s.lesson.words[0], t = Date.now();
  const E = [{ type: 'quiz', lesson: 1, word: w, correct: true, at: t, dev: 'ipadA' }, { type: 'quiz', lesson: 1, word: w, correct: false, at: t + 1, dev: 'ipadA' }];
  const n0 = await logN();
  const a = await call('events', { events: E });
  const b = await call('events', { events: E }); // 同じ記録をもう一度
  const n1 = await logN();
  const seen = b.progress.stats[w].seen;
  console.log('学習ログの増え方:', n1 - n0, '／ 見た回数:', seen);
  if (n1 - n0 !== 2) issues.push('送り直しで学習ログが増えた');
  if (seen !== 2) issues.push('送り直しで回数が増えた');
  // 別の端末からの記録・新しい記録は数える
  const c = await call('events', { events: [{ type: 'quiz', lesson: 1, word: w, correct: true, at: t, dev: 'ipadB' }, { type: 'quiz', lesson: 1, word: w, correct: true, at: t + 5, dev: 'ipadA' }] });
  console.log('別の端末＋新しい記録のあと 見た回数:', c.progress.stats[w].seen);
  if (c.progress.stats[w].seen !== 4) issues.push('新しい記録が数えられていない');
  // 印のない記録（古い版のアプリ）はこれまでどおり数える
  const d = await call('events', { events: [{ type: 'quiz', lesson: 1, word: w, correct: true }] });
  if (d.progress.stats[w].seen !== 5) issues.push('印のない記録が数えられていない');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
