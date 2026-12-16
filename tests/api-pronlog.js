// 発音ログ：特定の単語の発音判定の記録を「発音ログ」シートに集める
const API = 'http://localhost:8791';
const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
(async () => {
  const issues = []; const log = (...a) => console.log(...a);
  await fetch(API + '/classno?c=2組&n=15');
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  await call('init'); const s = await call('startLesson', { n: 1 }); const w = s.lesson.words[0], w2 = s.lesson.words[1];
  let at = Date.now();
  const E = (e) => Object.assign(e, { dev: 'd1', at: ++at, lesson: 1 });
  await call('events', { events: [
    E({ type: 'pronTry', word: w, detail: { why: 'word', heard: 'D IH Z', rate: 0.5, cons: 0.25, sec: 1.4, score: 60, codes: 'WORD', soft: '' } }),
    E({ type: 'pronTry', word: w, detail: { why: 'R→L', heard: 'L IH', rate: 0.8, cons: 0.6, sec: 1.1, score: 70, codes: 'PAIR', soft: 'V→B' } }),
    E({ type: 'pron', word: w, tries: 4, pass: true }),
    E({ type: 'pronTry', word: w, detail: { why: 'silent', heard: '', sec: 0.3, step: 'write' } }),
    E({ type: 'pronTry', word: w2, detail: { why: 'word', heard: 'AH' } }),
    E({ type: 'pron', word: w2, tries: 6, skipped: true }),
  ] });
  const res = await ev(`(function(){ const sh=makePronLogSheet(); sh.getRange(1,2).setValue(' ${w.toUpperCase()} '); const n=showPronLog(); return { n:n, sum: sh.d[1][0], head: sh.d[3], rows: sh.d.slice(4,4+n) }; })()`);
  log('単語:', w, '→', res.n, '行'); log(res.sum); res.rows.forEach((x) => log('  ', [x[1], x[2], x[5], x[6], x[7], x[8], x[9], x[10], x[11], x[12], x[16]].join(' | ')));
  if (res.n !== 4) issues.push('行の数がちがう');
  if (!/1人／合格 1人（平均 4回/.test(res.sum) || !/不合格の判定 3回/.test(res.sum)) issues.push('まとめがちがう');
  if (res.rows.some((x) => x[17] !== w)) issues.push('ほかの単語が入った');
  if (!res.rows.some((x) => x[6] === '3 書く練習')) issues.push('書く練習の声出しが入らない');
  // 2語・クラスで絞る、ちがうクラスなら0行
  const r2 = await ev(`(function(){ const sh=makePronLogSheet(); sh.getRange(1,2).setValue('${w}, ${w2}'); sh.getRange(1,4).setValue('２組'); const n=showPronLog(); const s1=sh.d[1][0]; sh.getRange(1,4).setValue('3組'); const m=showPronLog(); return { n:n, m:m, s1:s1, s2: sh.d[1][0], left: sh.d.slice(4).filter(function(r){return r.some(String);}).length }; })()`);
  log('2語・2組:', r2.n, '行｜', r2.s1); log('3組:', r2.m, '行｜', r2.s2, '／前の行の残り', r2.left);
  if (r2.n !== 6 || !/合格せずスキップ 0人/.test(r2.s1)) issues.push('2語の集計がちがう');
  if (r2.m !== 0 || r2.left !== 0) issues.push('クラスで絞れない／前の結果が残る');
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
