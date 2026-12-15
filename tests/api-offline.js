// 完了扱い：アプリが使えない生徒のレッスンを、先生が「完了扱い」シートから完了にする
const API = 'http://localhost:8791';
const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
(async () => {
  const issues = [];
  await fetch(API + '/classno?c=2組&n=15');
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  const j = await call('init'); const before = j.progress.gold.coins;
  // 先生：クラスと番号で、レッスン1〜7を完了扱い。ないレッスンと、メールで書いたまちがいの行も
  const res = await ev(`(function(){ const sh=makeOfflineSheet(); sh.appendRow(['', '２組', '１５', '1〜7', 'ロイロで提出']); sh.appendRow(['nobody@example.com','','', '1-3', '']); sh.appendRow(['', '9組', '99', '1', '']);
    const n=applyOfflineDone(); return { n: n, f: sh.d.slice(1).map(function(x){ return x[5]; }) }; })()`);
  console.log('反映:', res.n, '人'); res.f.forEach((x) => console.log('  ', x));
  if (!/^○完了 7レッスン（新しく 7）/.test(res.f[0])) issues.push('クラス・番号の行が反映されない');
  if (!/^×/.test(res.f[1]) || !/^×/.test(res.f[2])) issues.push('名簿にない生徒がエラーにならない');
  // 生徒：アプリを開くと、7レッスン終わっていて、レッスン8から始められる。今日の上限には数えない
  const k = await call('init');
  const done = Object.keys(k.progress.lessons).filter((n) => k.progress.lessons[n].done).length;
  console.log('アプリの完了レッスン:', done, '／今日始めた数:', k.progress.todayCount, '／ゴールド:', before, '→', k.progress.gold.coins);
  if (done !== 7) issues.push('アプリで7レッスン完了になっていない');
  if (k.progress.todayCount !== 0) issues.push('今日の上限に数えられた');
  if (!(k.progress.lessons[1].words.length >= 20)) issues.push('レッスン1の単語が入っていない');
  const s8 = await call('startLesson', { n: 8 });
  if (!s8.ok && s8.code !== 'pop') issues.push('レッスン8を始められない：' + s8.error);
  console.log('レッスン8:', s8.ok ? '始められた' : s8.code === 'pop' ? '抜き打ちテストが先（ふつうの動き）' : s8.error);
  // もう一度実行しても、同じレッスンを2回数えない。先の範囲を足すと注意が出る
  const again = await ev(`(function(){ const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('完了扱い'); sh.d[1][3]='1-7, 10'; applyOfflineDone(); return sh.d[1][5]; })()`);
  console.log('2回目:', again);
  if (!/新しく 1）/.test(again) || !/注意：レッスン[89]/.test(again)) issues.push('2回目の結果がおかしい');
  const y = await ev(`(function(){ const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('要確認'); return sh ? sh.d.length - 1 : 0; })()`);
  if (y) issues.push('完了扱いで「要確認」が出た');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
