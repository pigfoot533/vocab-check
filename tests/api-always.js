// 「いつでも使える人」に「クラス-番号」を書いたとき、期間外でもログインできるか
const API = 'http://localhost:8791';
const set = (k, v) => fetch(API + '/set?k=' + encodeURIComponent(k) + '&v=' + encodeURIComponent(v));
const login = async () => { const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); return r.status === 302 ? '使える' : '使えない（' + (await r.text()).replace(/<[^>]+>/g, '') + '）'; };
(async () => {
  await set('使える期間', '2099-12-21〜2099-12-31');
  await set('いつでも使える人', 'a-5, a-7, b-6, c-10');
  const cases = [['a', '5', true], ['A組', '０５', true], ['b', '6', true], ['b', '7', false], ['c', '10', true], ['', '', false]];
  let bad = 0;
  for (const [c, n, want] of cases) {
    await fetch(API + '/classno?c=' + encodeURIComponent(c) + '&n=' + encodeURIComponent(n));
    const got = await login(); const ok = got === '使える'; if (ok !== want) bad++;
    console.log(ok === want ? '✓' : '✗', `名簿 クラス「${c}」番号「${n}」→ ${got}`);
  }
  console.log('ISSUES:', bad ? bad + '件' : 'なし');
})();
