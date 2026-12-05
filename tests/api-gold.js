// ゴールド・ガチャ・アイテムを、サーバー（gas/Code.gs）に直接たずねて確かめる
const API = 'http://localhost:8791'; const issues = []; const ok = (c, m) => { if (!c) issues.push(m); };
(async () => {
  const r = await fetch(API + '/login?return=' + encodeURIComponent('https://pigfoot533.github.io/vocab-check/app/'), { redirect: 'manual' });
  const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  const patch = (js) => fetch(API + '/patch?js=' + encodeURIComponent(js));
  const coins = (j) => j.progress.gold.coins;
  let j = await call('init'); console.log('① 初ログイン：', JSON.stringify(j.loginBonus), '→', coins(j), 'G'); ok(coins(j) === 2, 'ログインボーナス');
  j = await call('init'); console.log('   同じ日にもう一度：', j.loginBonus, '→', coins(j), 'G'); ok(coins(j) === 2, '同じ日に2回もらえた');
  // 5日連続
  await patch("p.gold.lastLogin=new Date(Date.now()+9*3600e3-86400e3).toISOString().slice(0,10); p.gold.streak=4;");
  j = await call('init'); console.log('② 5日連続のログイン：', JSON.stringify(j.loginBonus), '→', coins(j), 'G'); ok(coins(j) === 2 + 2 + 5, '連続ボーナス');
  // レッスンをクリア
  await call('startLesson', { n: 1 }); j = await call('finishLesson', { n: 1, summary: {} }); console.log('③ レッスン1クリア：+', j.gold, '→', coins(j), 'G'); ok(j.gold === 10, 'クリアのゴールド');
  j = await call('finishLesson', { n: 1, summary: {} }); console.log('   同じレッスンをもう一度 finish：+', j.gold); ok(j.gold === 0, '2回目のクリアでもらえた');
  // もう一度取り組む（2ステップで+5、1日2回まで）
  const before = coins(j);
  j = await call('events', { events: [{ type: 'step', lesson: 1, step: 1, replay: 'A' }] }); ok(coins(j) === before, '1ステップでもらえた');
  j = await call('events', { events: [{ type: 'step', lesson: 1, step: 2, replay: 'A' }, { type: 'step', lesson: 1, step: 3, replay: 'A' }] }); console.log('④ もう一度（2ステップ）：', coins(j) - before, 'G'); ok(coins(j) - before === 5, 'もう一度のゴールド');
  j = await call('events', { events: [{ type: 'step', lesson: 1, step: 1, replay: 'B' }, { type: 'step', lesson: 1, step: 2, replay: 'B' }] });
  j = await call('events', { events: [{ type: 'step', lesson: 1, step: 1, replay: 'C' }, { type: 'step', lesson: 1, step: 2, replay: 'C' }] });
  console.log('   3回目のもう一度（1日2回まで）：合計', coins(j) - before, 'G'); ok(coins(j) - before === 10, '1日の上限');
  j = await call('events', { events: [{ type: 'step', lesson: 2, step: 1, replay: 'D' }, { type: 'step', lesson: 2, step: 2, replay: 'D' }] }); ok(coins(j) - before === 10, 'クリアしていないレッスンでもらえた');
  // ガチャ
  j = await call('gacha'); console.log('⑤ ゴールド不足のガチャ：', j.ok, j.error); ok(!j.ok, '足りないのに回せた');
  await patch('p.gold.coins=110*2000;');
  const cnt = { weaken: 0, sword: 0, wings: 0 };
  for (let i = 0; i < 2000; i++) { j = await call('gacha'); cnt[j.item]++; }
  console.log('   ガチャ2000回：弱体化', (cnt.weaken / 20).toFixed(1) + '%', '覇者の剣', (cnt.sword / 20).toFixed(1) + '%', '隼の翼', (cnt.wings / 20).toFixed(1) + '%', '／残り', coins(j), 'G');
  ok(Math.abs(cnt.weaken / 20 - 60) < 4 && Math.abs(cnt.sword / 20 - 30) < 4 && Math.abs(cnt.wings / 20 - 10) < 3, '確率がずれている'); ok(coins(j) === 0, 'ゴールドの減り方');
  // 抜き打ちテスト：アイテム
  await fetch(API + '/set?k=' + encodeURIComponent('抜き打ち・最終試験をいつでも受けられる（試作品用）') + '&v=' + encodeURIComponent('はい'));
  await patch('p.gold.items={weaken:1,sword:1,wings:1};');
  let q = (await call('popStart', { force: true })).quiz; console.log('⑥ 抜き打ち：問題数', q.words.length, '撃退ライン', q.pass);
  j = await call('popBegin', { id: q.id, items: { weaken: true, sword: true } }); console.log('   弱体化＋覇者の剣：撃退ライン', j.pass, '使った', JSON.stringify(j.items), '残り', JSON.stringify(j.progress.gold.items));
  ok(j.pass === q.pass - 2 && j.items.weaken && j.items.sword && j.progress.gold.items.weaken === 0, 'アイテムの効果');
  const res = q.words.map((w, k) => ({ word: w, ok: k < 5 }));
  j = await call('popSubmit', { id: q.id, results: res }); console.log('   5問正解 → ', j.right, '問分', j.pass ? '撃退！' : '不合格'); ok(j.right === 10 && j.pass, '覇者の剣');
  q = (await call('popStart', { force: true })).quiz;
  j = await call('popEscape', { id: q.id }); console.log('⑦ 隼の翼でにげる：', j.ok, '残り', JSON.stringify(j.progress.gold.items), '／待っている抜き打ち', j.progress.pop.pending); ok(j.ok && j.progress.gold.items.wings === 0 && !j.progress.pop.pending, 'にげる');
  q = (await call('popStart', { force: true })).quiz; j = await call('popEscape', { id: q.id }); console.log('   翼がないのに にげる：', j.ok, j.error); ok(!j.ok, '翼なしでにげられた');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
