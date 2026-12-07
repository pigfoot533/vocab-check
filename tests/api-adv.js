// アドバンスド（816語）：30レッスン・1レッスン27〜28語、穴うめの例文と和訳
const API = 'http://localhost:8791';
(async () => {
  await fetch(API + '/course?v=' + encodeURIComponent('アドバンスド'));
  const r = await fetch(API + '/login?return=x', { redirect: 'manual' }); const token = decodeURIComponent(r.headers.get('location').split('#token=')[1]);
  const call = async (action, data = {}) => (await fetch(API + '/api', { method: 'POST', body: JSON.stringify({ token, action, data }) })).json();
  const j = await call('init'); console.log('コース:', j.course, '／単語数:', j.words.length, '／レッスン数:', j.progress.lessonCount, '／最初の語:', j.words[0].word);
  const s = await call('startLesson', { n: 1 }); console.log('レッスン1:', s.lesson.words.length, '語', s.lesson.words.slice(0, 5).join(', '), '…');
  const w = j.words.find((x) => x.word === 'withdraw'); console.log('例:', w.ex.map((e) => `${e.en}［${e.blank}］${e.ja}`).join(' ／ '));
})();
