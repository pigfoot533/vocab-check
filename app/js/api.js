// Google（GAS）とのやりとり
// ・通行証（ログインの証明）の保管
// ・学習の記録は「送る箱」に入れて、まとめて裏で送る（失敗したら、あとで送り直す）
const API = (() => {
  const CFG = window.APP_CONFIG || {};
  const TKEY = 'app-token', QKEY = 'app-queue';
  let token = null;
  try { token = localStorage.getItem(TKEY); } catch { /* なし */ }

  // ログイン画面から戻ってきたとき、アドレス欄の通行証を受け取って消す
  const m = location.hash.match(/token=([^&]+)/);
  if (m) {
    token = decodeURIComponent(m[1]);
    try { localStorage.setItem(TKEY, token); } catch { /* なし */ }
    history.replaceState(null, '', location.pathname + location.search);
  }

  function loggedIn() { return !!token; }
  function login() { location.href = CFG.GAS_LOGIN_URL + '?return=' + encodeURIComponent(location.origin + location.pathname); }
  function logout() { token = null; try { localStorage.removeItem(TKEY); } catch { /* なし */ } }

  async function call(action, data, { tries = 3 } = {}) {
    let lastErr;
    for (let i = 0; i < tries; i++) {
      try {
        const r = await fetch(CFG.GAS_API_URL, { method: 'POST', body: JSON.stringify({ token, action, data: data || null }) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        if (!j.ok && j.code === 'auth') { logout(); }
        if (!j.ok && j.code === 'busy' && i < tries + 2) { lastErr = new Error(j.error); tries = Math.max(tries, 6); await new Promise((res) => setTimeout(res, 1500 + Math.random() * 2500 * (i + 1))); continue; } // 混んでいる：少し待って自動でもう一度
        return j;
      } catch (e) {
        lastErr = e;
        await new Promise((res) => setTimeout(res, 800 * (i + 1)));
      }
    }
    throw new Error('通信できませんでした（' + (lastErr && lastErr.message) + '）。電波のよい場所で、もう一度ためしてください。');
  }

  // ---- 記録を送る箱 ----
  let queue = [];
  try { queue = JSON.parse(localStorage.getItem(QKEY) || '[]') || []; } catch { queue = []; }
  const saveQ = () => { try { localStorage.setItem(QKEY, JSON.stringify(queue)); } catch { /* なし */ } };
  // 端末ごとの印と、必ず増える時刻：返事が届かずに送り直したとき、サーバーが同じ記録を2回数えないため
  let dev = '';
  try { dev = localStorage.getItem('app-dev') || ''; if (!dev) { dev = Math.random().toString(36).slice(2, 10); localStorage.setItem('app-dev', dev); } } catch { dev = ''; }
  let lastAt = 0;
  try { lastAt = Number(localStorage.getItem('app-lastat')) || 0; } catch { lastAt = 0; }
  let course = null; // いまのコース（「両方」の生徒が切りかえたとき、前のコースの記録を混ぜないため）
  function setCourse(c) { course = c; }
  function record(ev) {
    ev.at = lastAt = Math.max(Date.now(), lastAt + 1); // 端末の時計が戻っても、前より小さくしない
    if (dev) ev.dev = dev;
    if (course !== null && ev.c === undefined) ev.c = course;
    queue.push(ev); saveQ();
    try { localStorage.setItem('app-lastat', String(lastAt)); } catch { /* なし */ }
  }
  let flushing = null;
  // 箱の記録を送る。送っている途中に呼ばれたら、それが終わってから「そのあとに増えた記録」も送る
  // （レッスン完了の前に await すれば、それまでの記録が全部とどいている。送れなかったときは あとで送り直す）
  function flush() {
    if (!queue.length || !token) return flushing || Promise.resolve();
    if (flushing) return flushing.then(() => flush());
    const batch = queue.slice(0, 200);
    let sent = false;
    flushing = call('events', { events: batch }, { tries: 2 }).then((j) => {
      if (j.ok) { queue = queue.slice(batch.length); saveQ(); sent = true; if (window.App) App.onProgress(j.progress); }
    }).catch(() => { /* あとで送り直す */ }).finally(() => { flushing = null; });
    return flushing.then(() => (sent && queue.length ? flush() : undefined));
  }
  setInterval(flush, 30000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  function pending() { return queue.length; }

  return { loggedIn, login, logout, call, record, flush, pending, setCourse };
})();
