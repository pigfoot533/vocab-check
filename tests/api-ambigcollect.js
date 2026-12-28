// 貼りかえ前に届いた「ambig」（学習ログだけにある）を「選択肢の報告」シートに集める。2回押しても同じ報告は入れない
const API = 'http://localhost:8791';
const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
(async () => {
  const issues = [];
  await fetch(API + '/classno?c=2組&n=15');
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  await call('init'); await call('startLesson', { n: 1 });
  // 古いサーバーで届いた形（学習ログにだけある）
  await ev(`logRows_('teacher@example.com', [{ type: 'ambig', lesson: 1, word: 'husband', at: Date.now(), detail: { picked: 'occupation', en: 'Her husband is a doctor.', choices: 'husband,occupation,base,mark' } }]); 1`);
  // 新しいサーバーで届いた形
  await call('events', { events: [{ type: 'ambig', lesson: 1, word: 'create', dev: 'd1', at: Date.now(), detail: { picked: 'attack', en: "Let's create a new game together.", choices: 'attack,depend,create,beat' } }] });
  const n1 = await ev('collectAmbigReports()'), n2 = await ev('collectAmbigReports()');
  const rows = await ev(`SpreadsheetApp.getActiveSpreadsheet().getSheetByName('選択肢の報告').d.map(function(r){ return r.slice(1).join(' | '); })`);
  console.log('1回目', n1, '件／2回目', n2, '件\n ' + rows.join('\n '));
  if (n1 !== 1 || n2 !== 0 || rows.length !== 3) issues.push('集め方がおかしい');
  if (!rows.some((x) => /husband \| occupation/.test(x))) issues.push('古い報告が入らない');
  const odd = await ev(`(function(){ var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('要確認'); return s ? s.d.length - 1 : 0; })()`);
  if (odd) issues.push('ambig で要確認が出た');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
