// 「進捗」シートに、名簿のクラス・番号・名前が出る
const API = 'http://localhost:8791';
(async () => {
  const issues = [];
  const tok = await fetch(API + '/login?return=x', { redirect: 'manual' }).then((r) => decodeURIComponent(r.headers.get('location').split('#token=')[1]));
  await fetch(API + '/classno?c=2年B組&n=7');
  await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token: tok, action: 'init' }) });
  let d = await (await fetch(API + '/dump')).json(); const head = d['進捗'][0], row = d['進捗'][1];
  console.log('見出し:', head.filter((x, i) => i !== 1).join(' | '));
  console.log('生徒の行:', row.filter((x, i) => i !== 1 && i !== 2).join(' | '));
  if (head[8] !== '名前' || row[8] !== '笹川' || row[6] !== '2年B組' || Number(row[7]) !== 7) issues.push('名前・クラス・番号が出ない');
  // すでにある行に、まとめて入れる（fillProgressNames）
  d['進捗'][1][8] = ''; await fetch(API + '/classno?c=3年A組&n=12'); await fetch(API + '/run?fn=fillProgressNames');
  d = await (await fetch(API + '/dump')).json(); console.log('fillProgressNames のあと:', d['進捗'][1].slice(6).join(' | '));
  if (d['進捗'][1][6] !== '3年A組' || d['進捗'][1][8] !== '笹川') issues.push('fillProgressNames が入れない');
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
