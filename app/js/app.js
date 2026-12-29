// 英単語アプリ「単語の冒険」（試作品）：画面とレッスンの流れ
// 見た目：ことばの王国を救う、ファンタジーRPG風（本番デザイン）
const App = (() => {
  const CFG = window.APP_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => U.esc(s);
  const main = () => $('#main');
  const S = { email: '', words: {}, list: [], progress: null, config: null, today: '' };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // 地方（6レッスンごと）。モンスターはレッスンごと（monsters.js）
  const REGIONS = [
    { name: 'はじまりの村', ic: '🏘️', color: '#6cc45a', dark: '#2f6b18' },
    { name: '迷いの森', ic: '🌲', color: '#3e9a6a', dark: '#1d4d33' },
    { name: '灼熱の砂漠', ic: '🏜️', color: '#d9a441', dark: '#8a5a12' },
    { name: '氷の山脈', ic: '🏔️', color: '#8fd3f4', dark: '#2f6d8f' },
    { name: '天空の塔', ic: '🌩️', color: '#b58cff', dark: '#4b2a8a' },
  ];
  const region = (n) => REGIONS[Math.max(0, Math.min(REGIONS.length - 1, Math.floor((n - 1) / 6)))];
  // ガチャのアイテム（サーバーの ITEMS と同じ名前）
  const ITEMS = {
    weaken: { ic: '🔮', name: '弱体化の魔法', rare: 'R', rate: 60, desc: '抜き打ちテストの 撃退ラインが 2問 下がる（{POP}）。1回 使うと なくなる。' },
    sword: { ic: '🗡️', name: '覇者の剣', rare: 'SR', rate: 30, desc: '抜き打ちテストで 与える ダメージが 2倍（1問 正解が 2問分）。1回 使うと なくなる。' },
    wings: { ic: '🪶', name: '隼の翼', rare: 'SSR', rate: 10, desc: '抜き打ちテストから 1回だけ にげられる（たたかいを 始める前）。1回 使うと なくなる。' },
  };
  const gold = () => (S.progress && S.progress.gold) || { coins: 0, items: {}, cost: 110 };
  const STEP_NAMES = [['📜', '呪文の書'], ['🎙️', '詠唱'], ['✍️', '刻印'], ['⚔️', '試練']];
  const CHEER = {
    right: ['会心の いちげき！', 'ことばの 力が きいた！', 'みごとな 一撃！', 'その調子じゃ！'],
    wrong: ['おしい！ でも ここで覚えれば 大丈夫！', '間違えた ことばほど、強くなれる！'],
    stepDone: ['ステップ クリア！', 'みごとじゃ！', 'あと少しじゃ！'],
  };

  // ---------- 背景 ----------
  function setScene(name) {
    document.body.dataset.scene = name;
    let st = $('#stars');
    if (!st) {
      st = document.createElement('div'); st.id = 'stars'; st.className = 'stars';
      let s = 7; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
      for (let i = 0; i < 110; i++) { const d = document.createElement('i'); const z = 1 + r() * 2.2; d.style.cssText = `left:${r() * 100}%;top:${r() * 75}%;width:${z}px;height:${z}px;opacity:${0.4 + r() * 0.6}`; st.appendChild(d); }
      document.body.prepend(st);
    }
    st.style.display = name === 'night' ? '' : 'none';
    document.querySelectorAll('.moon, .castle-land, .rays').forEach((e) => e.remove());
    window.scrollTo(0, 0);
  }

  // 似た意味の単語の表（dict/confusable.json。tools/make-confusable.py で作る）
  //  x：4択で いっしょに出さない単語、two：同じ最初の文字で書ける別解（書きのテストで2文字目も見せる）
  let CONF = {};
  fetch('dict/confusable.json').then((r) => (r.ok ? r.json() : {})).then((j) => { CONF = j || {}; }).catch(() => {});
  // 選択肢に出さない単語：似た意味の表 ＋ 単語シートのP列（先生が書く）＋ この画面で生徒が「正しいと思う」と知らせた単語
  const AMBIG = {};
  const confusable = (w) => new Set(((CONF[w] && CONF[w].x) || []).concat((CONF[w] && CONF[w].two) || [], (S.words && S.words[w] && S.words[w].avoid) || [], AMBIG[w] || []));
  // 書きのテストで最初に見せる文字（別解があるときは2文字）
  const givenOf = (w) => (CONF[w] && CONF[w].two && w.length > 2 && /[a-z]/i.test(w[1]) ? w.slice(0, 2) : w[0]);

  // ---------- 起動 ----------
  async function start() {
    setupUpdates();
    if (!API.loggedIn()) return showLogin();
    showLoading('冒険の記録を 読みこんでいます…');
    try {
      const j = await API.call('init');
      if (!j.ok) { if (j.code === 'closed') return showClosed(j.error); if (!API.loggedIn()) return showLogin(j.error); return showError(j.error); }
      S.email = j.email; S.name = j.name || j.email.split('@')[0]; S.course = j.course || '';
      S.courses = j.courses || [S.course]; S.other = j.other || null; API.setCourse(S.courses.length > 1 ? S.course : null);
      try { if (S.course) localStorage.setItem('app-course', S.course); else localStorage.removeItem('app-course'); } catch { /* なし */ }
      applyTheme(); S.today = j.today; S.config = j.config; S.progress = j.progress;
      applyAppName(j.config.appName, j.config.subtitle);
      try { localStorage.setItem('app-config', JSON.stringify(j.config)); } catch { /* なし */ }
      Voice.configure(j.config);
      S.list = j.words; S.words = {}; j.words.forEach((w) => { S.words[w.word] = w; });
      S.notices = j.notices || [];
      API.flush();
      showHome();
      const lb = j.loginBonus;
      if (lb && lb.gold) setTimeout(() => U.toast(`💰 ログインボーナス +${lb.gold}G（${lb.streak}日連続${lb.streakBonus ? `・連続ボーナス +${lb.streakBonus}G` : ''}）`), 400);
    } catch (e) { showError(e.message); }
  }
  function onProgress(p) { if (p) S.progress = p; }
  // ---------- 新しい版（アップデート） ----------
  // ひらいたとき・アプリにもどったとき（30分ごと）に新しい版をさがす。届いたら「ひらき直す」ボタンを出す（途中のレッスンは続きからできる）
  let swSetup = false, lastCheck = 0;
  function setupUpdates() {
    if (swSetup || !('serviceWorker' in navigator)) return; swSetup = true;
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) newVersionBanner(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - lastCheck < 30 * 60000) return; lastCheck = Date.now();
      navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
    });
  }
  function newVersionBanner() {
    if (document.querySelector('.newver')) return;
    const d = document.createElement('div'); d.className = 'newver';
    d.innerHTML = '<span>✨ 新しい版が とどいた！</span><button class="gbtn small-g" id="nvGo">ひらき直す</button>';
    document.body.appendChild(d);
    d.querySelector('#nvGo').onclick = () => location.reload();
  }
  async function appVersion() { try { const k = (await caches.keys()).find((x) => x.startsWith('app-shell-')); return k ? k.replace('app-shell-', '') : '—'; } catch { return '—'; } }
  // 「最新の版にする」：新しい版をさがして、受け取りおわったら ひらき直す
  async function forceUpdate() {
    showLoading('新しい版を さがしています…（Wi-Fi で 1分ほど）');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        const w = reg.installing || reg.waiting;
        if (w) await new Promise((res) => { const t = setTimeout(res, 90000); const ck = () => { if (w.state === 'activated' || w.state === 'redundant') { clearTimeout(t); res(); } }; w.addEventListener('statechange', ck); ck(); });
      }
    } catch { /* さがせなくても ひらき直す */ }
    location.reload();
  }
  // アプリの名前（「設定」シートで変えられる。ログイン前にも出せるよう、端末にも覚えておく）
  // 発展コース（Another）：コースのある生徒は、ログイン画面もホームも「Another」の見た目にする
  // ログイン前は、この端末で前にログインしたときのコース、または URL の「?another」で判断する
  try { if (/[?&]another\b/.test(location.search)) localStorage.setItem('app-course', localStorage.getItem('app-course') || 'another'); } catch { /* なし */ }
  function isAnother() { try { return !!localStorage.getItem('app-course'); } catch { return false; } }
  function applyTheme() { document.body.classList.toggle('another', isAnother()); document.title = appName(); }
  function baseName() { try { return localStorage.getItem('app-name') || '単語の冒険'; } catch { return '単語の冒険'; } }
  function appName() { return baseName() + (isAnother() ? ' Another' : ''); }
  function appSub() {
    if (isAnother()) return '〜 封印されし 禁断のことばを 解き放て 〜';
    try { return localStorage.getItem('app-sub') || '〜 忘却の魔王から ことばの王国を救え 〜'; } catch { return ''; }
  }
  const leaveOk = () => lastConfig().leaveOk !== false; // 途中でやめてもよい（設定シート）
  const awayNote = () => (leaveOk() ? '途中で やめても、次は 続きから できるぞ。' : 'テスト中に 画面を はなれると 不正解に なるぞ。');
  function lastConfig() { if (S.config) return S.config; try { return JSON.parse(localStorage.getItem('app-config') || '{}') || {}; } catch { return {}; } }
  function applyAppName(name, sub) {
    try { if (name) localStorage.setItem('app-name', name); if (sub != null) localStorage.setItem('app-sub', sub); } catch { /* なし */ }
    document.title = appName();
  }
  applyTheme();

  // ---------- 共通の画面 ----------
  function showLoading(msg) { setScene('night'); main().innerHTML = `<div class="loading"><div class="spinner"></div>${esc(msg)}</div>`; }
  function showError(msg) {
    setScene('night');
    main().innerHTML = `<div class="loading"><div class="parch" style="max-width:560px;margin:0 auto;font-family:var(--body)"><p style="font-size:44px;margin:0">😢</p><p>${esc(msg)}</p>
      <button class="gbtn" id="retry">もう一度ためす</button>
      <p><button class="btn" id="help">🆘 ログインできないとき</button>${API.loggedIn() ? ' <button class="btn" id="relog">ログインし直す</button>' : ''}</p></div></div>`;
    $('#retry').onclick = start;
    $('#help').onclick = () => Guide.open(lastConfig(), 'login');
    const rl = $('#relog'); if (rl) rl.onclick = () => { API.logout(); showLogin(); };
  }
  function owl(text, who = isAnother() ? '影のフクロウ' : 'フクロウ先生') {
    return `<div class="rpg owl"><span class="who">${esc(who)}</span><span class="face">🦉</span>${text}<span class="tri">▼</span></div>`;
  }

  // ---------- ログイン ----------
  function showLogin(msg) {
    setScene('night');
    document.body.insertAdjacentHTML('beforeend', `<div class="moon"></div>
      <svg class="castle-land" viewBox="0 0 820 300" preserveAspectRatio="xMidYMax slice">
        <path d="M0 170 L120 110 L230 160 L340 90 L470 150 L600 100 L720 145 L820 115 L820 300 L0 300Z" fill="#1a1550"/>
        <g fill="#0c0a2c"><rect x="320" y="140" width="180" height="160"/><rect x="300" y="100" width="44" height="200"/><rect x="476" y="100" width="44" height="200"/>
        <rect x="385" y="60" width="50" height="240"/><polygon points="300,100 322,58 344,100"/><polygon points="476,100 498,58 520,100"/><polygon points="385,60 410,4 435,60"/>
        <rect x="316" y="124" width="9" height="14" fill="#ffd56b"/><rect x="494" y="124" width="9" height="14" fill="#ffd56b"/><rect x="404" y="92" width="11" height="18" fill="#ffd56b"/></g>
        <path d="M0 240 Q200 210 410 232 T820 218 L820 300 L0 300Z" fill="#070618"/></svg>`);
    main().innerHTML = `<div class="login-wrap">
      <div class="crest">${isAnother() ? '🩸' : '📖'}</div>
      <div class="title">${esc(baseName())}${isAnother() ? '<span class="another-tag">Another</span>' : ''}</div>
      <div class="subtitle">${esc(appSub())}</div>
      <div class="rpg">${isAnother()
        ? '<span class="who">影のフクロウ</span>……よくぞ 来た、選ばれし者よ。<br>この先に 待つのは、王国の 奥深くに 封印された 禁断の ことば。<br>覚悟が あるなら、名を 名乗るがよい。'
        : '<span class="who">フクロウ先生</span>ようこそ、見習い冒険者よ。<br>うばわれた ことばを 取りもどし、王国を 救うのじゃ。<br>まずは 学校のアカウントで 名を名乗るがよい。'}<span class="tri">▼</span></div>
      ${msg ? `<p class="notice">${esc(msg)}</p>` : ''}
      <button class="gbtn" id="login">⚔️ 冒険をはじめる<small>（学校のGoogleアカウントでログイン）</small></button>
      <button class="btn guide-btn" id="guide">📜 勇者の手引き<small>（このアプリの 使いかた・ガチャの ひみつ）</small></button>
      <button class="btn guide-btn" id="help">🆘 ログインできないとき</button>
      <div class="foot">冬休みクエスト ｜ 締切：${esc(fmtJa(CFG.DEADLINE || '2027-01-14'))}</div>
    </div>`;
    $('#login').onclick = API.login;
    $('#guide').onclick = () => Guide.open(lastConfig());
    $('#help').onclick = () => Guide.open(lastConfig(), 'login');
  }
  function fmtJa(iso) { const [, m, d] = iso.split('-').map(Number); return `${m}月${d}日`; }

  // ---------- 記録から計算する数字 ----------
  function fmtDay(d) { return new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10); }
  function streak() {
    const days = Object.keys((S.progress && S.progress.days) || {});
    if (!days.length) return 0;
    const set = new Set(days);
    let d = new Date(S.today + 'T00:00:00+09:00'), n = 0;
    if (!set.has(fmtDay(d))) d = new Date(d.getTime() - 86400000);
    while (set.has(fmtDay(d))) { n++; d = new Date(d.getTime() - 86400000); }
    return n;
  }
  function lessonStatus(n) {
    const L = S.progress.lessons[n];
    if (L && L.done) return 'done';
    for (let i = 1; i < n; i++) { const P = S.progress.lessons[i]; if (!P || !P.done) return 'locked'; }
    return L ? 'doing' : 'next';
  }
  function learnedWords() {
    const set = new Set();
    Object.values(S.progress.lessons).forEach((L) => { if (L.done) L.words.concat(L.review || []).forEach((w) => set.add(w)); });
    return set.size;
  }
  function testRate() {
    let r = 0, w = 0;
    Object.values(S.progress.stats || {}).forEach((s) => { r += s.tRight || 0; w += s.tWrong || 0; });
    return r + w ? Math.round(r / (r + w) * 100) : null;
  }
  function summary() {
    const P = S.progress, total = P.lessonCount;
    const done = Object.keys(P.lessons).filter((k) => P.lessons[k].done).length;
    let cur = 0; for (let n = 1; n <= total; n++) { const s = lessonStatus(n); if (s === 'next' || s === 'doing') { cur = n; break; } }
    const left = total - done;
    const deadline = new Date((CFG.DEADLINE || '2027-01-14') + 'T23:59:59+09:00');
    const daysLeft = Math.max(0, Math.ceil((deadline - new Date(S.today + 'T00:00:00+09:00')) / 86400000));
    const needPerDay = daysLeft ? left / daysLeft : left;
    const todayLeft = Math.max(0, P.dailyLimit - P.todayCount);
    const curStatus = cur ? lessonStatus(cur) : null;
    const canStart = !!cur && (curStatus === 'doing' || todayLeft > 0);
    // このペースで進んだときに終わる日：これまでの実際のペース（終えたレッスン数 ÷ 始めた日から今日までの日数）で計算する
    // （前は「毎日 上限いっぱい進めた場合」で計算していたため、ほとんど進めていなくても すぐ終わる日が出ていた）
    const DAY = 86400000, t0 = new Date(S.today + 'T00:00:00+09:00').getTime();
    const firstDay = Object.values(P.lessons).map((L) => L.startedDay).filter(Boolean).sort()[0];
    const activeDays = firstDay ? Math.max(1, Math.round((t0 - new Date(firstDay + 'T00:00:00+09:00').getTime()) / DAY) + 1) : 0;
    const known = done > 0 && activeDays > 0;
    const pace = known ? Math.min(P.dailyLimit, done / activeDays) : 1; // まだ1つも終えていないときは「1日1レッスン」で見積もる
    // 今日まだ進めていなければ、今日も1日に数える
    const finishDays = left ? Math.max(0, Math.ceil(left / pace) - (P.todayCount === 0 ? 1 : 0)) : 0;
    const finishAt = t0 + finishDays * DAY;
    const finishDate = fmtJa(fmtDay(new Date(finishAt))); // 日本時間で計算
    const impossible = needPerDay > P.dailyLimit; // 毎日 上限まで進めても 間に合わない
    const late = !impossible && left > 0 && finishAt > deadline.getTime(); // いまのペースだと 間に合わない
    return { P, total, done, cur, left, daysLeft, needPerDay, todayLeft, curStatus, canStart, finishDate, paceKnown: known, impossible, late, behind: impossible || late };
  }

  // ---------- 村（メニュー） ----------
  function showHome() {
    stopAll(); setScene('village');
    const m = summary(), P = m.P;
    const name = S.name;
    // 本日のクエスト：今日始めたレッスン ＋ 今日あとできるレッスン（1日の上限まで）
    const todays = Object.values(P.lessons).filter((L) => L.startedDay === S.today).map((L) => L.n).sort((a, b) => a - b);
    const slots = [];
    todays.forEach((n) => slots.push({ n, st: P.lessons[n].done ? 'done' : 'now' }));
    let nx = m.cur && !todays.includes(m.cur) ? m.cur : (todays.length ? Math.max(...todays) + 1 : m.cur);
    while (slots.length < P.dailyLimit && nx && nx <= m.total) { slots.push({ n: nx, st: slots.some((s) => s.st === 'now') || m.todayLeft <= 0 ? 'lock' : 'now' }); nx++; }
    const first = slots.length ? slots[0].n : 0, lastN = slots.length ? slots[slots.length - 1].n : 0;
    const allDoneToday = slots.length && slots.every((s) => s.st === 'done');
    const reg = m.cur ? region(m.cur) : REGIONS[REGIONS.length - 1];
    let talk;
    if (!m.cur) talk = 'ホッホー、すべての レッスンを 攻略したな！ 最終試験に そなえて 復習じゃ。';
    else if (m.curStatus === 'doing') talk = `レッスン${m.cur}の つづきが 待っておるぞ。途中から 再開できるのじゃ。`;
    else if (!m.canStart) talk = '今日の クエストは 達成じゃ！ よく休んで、明日 また会おう。';
    else if (m.done === 0) talk = 'まずは レッスン1から 冒険を はじめるのじゃ。読んで・言って・書いて、ことばを 取りもどせ！';
    else {
      const lastDone = Object.values(P.lessons).filter((L) => L.done).sort((a, b) => b.n - a.n)[0];
      talk = lastDone && lastDone.summary && lastDone.summary.test ? `前回の 書きの試練は ${esc(lastDone.summary.test)} じゃったな。今日も その調子じゃ！` : '今日も 一歩ずつ 進むのじゃ！';
    }
    if (m.impossible && m.cur) talk = `このままでは 締切に 間に合わんぞ！ 今日から 毎日 ${P.dailyLimit}つ 進めるのじゃ。`;
    else if (m.late && m.cur) talk = `いまの ペースだと 締切に 間に合わんぞ！ 1日 ${Math.ceil(m.needPerDay)}レッスンずつ 進めるのじゃ。`;
    const pop = P.pop || {}, F = P.final || {};
    const popWaiting = !!(pop.pending || pop.remedial);
    if (popWaiting) talk = pop.remedial ? '修行の書が 待っておるぞ。修行を 終えて、ドラゴンを 撃退するのじゃ！' : 'ドラゴンが 村の外で 待ちかまえておる！ 撃退するまで 先へは 進めんぞ。';
    if (F.passed) talk = 'きみは 王国を 救った 英雄じゃ！ 2周目で さらに 力を みがくのも よいぞ。';
    const tryAny = S.config && S.config.tryAnytime;
    const qsHtml = slots.map((s) => `<div class="qs ${s.st}"><span class="ic">${s.st === 'done' ? '✅' : s.st === 'now' ? '⚔️' : '🔒'}</span>レッスン${s.n}<br><small>${s.st === 'done' ? 'クリア！' : s.st === 'now' ? (lessonStatus(s.n) === 'doing' ? 'つづきから' : 'これから') : ''}</small></div>`).join('');
    main().innerHTML = `
      <div class="hud">
        <div class="avatar">🧝</div>
        <div class="who2"><div class="name">冒険者 ${esc(name)}${S.course ? ' <span class="course">⭐ 発展コース</span>' : ''}</div><div class="sub2">${esc(reg.ic + ' ' + reg.name)}を 冒険中</div>
          ${S.courses && S.courses.length > 1 ? `<div class="worldsw"><button class="btn small worldbtn" id="toWorld">${S.course ? '🌅 元の世界へ' : '🌑 深淵の世界へ'}</button>${S.other ? `<span class="small">${S.course ? '元の世界' : '深淵の世界'}：${S.other.done}${S.other.total ? ' / ' + S.other.total : ''} レッスン クリア</span>` : ''}</div>` : ''}</div>
        <div class="res"><span class="pill">🔥 ${streak()}日</span><span class="pill">🗡️ ${learnedWords()}語</span><span class="pill">⏱ ${Math.round((P.studySec || 0) / 60)}分</span><span class="pill gold-pill">💰 ${gold().coins}G</span></div>
        <button class="gear" id="gear" aria-label="設定">⚙️</button>
      </div>
      <div class="doom${m.behind ? ' warn' : ''}">⏳ 魔王の封印がとけるまで あと <b>${m.daysLeft}</b> 日 ｜ ${!m.left ? '<b>全レッスン攻略！</b>' : m.impossible ? '<b>ペースが足りない！</b>' : m.late ? `このペースだと <b>${m.finishDate}</b>（締切に 間に合わない！ 1日 ${Math.ceil(m.needPerDay)}レッスン 進めよう）` : m.paceKnown ? `このペースなら <b>${m.finishDate}</b> にクリア！` : `1日 1レッスンなら <b>${m.finishDate}</b> にクリア！`}</div>
      <div class="two">
        <section class="parch quest">
          <h2>📜 本日のクエスト</h2>
          <div class="q">${slots.length ? `「${esc(reg.name)}」の レッスン${first}${lastN > first ? `〜${lastN}` : ''}を 攻略せよ！` : '全レッスン 攻略ずみ！'}</div>
          <div class="qsteps">${qsHtml}</div>
          ${popWaiting ? `<div class="notice alarmbox">⚠ ${pop.remedial ? '修行の書が 待っている！ 修行を 終えて 再戦せよ' : 'ワードモンスターが 待ちかまえている！'}<br><small>撃退するまで、次の レッスンには 進めない</small></div>
            <button class="gbtn red" id="toPop">${pop.remedial ? '📖 修行の書を ひらく' : '🐉 たたかいに いく'}</button>` : ''}
          ${!m.cur && !F.passed ? '<button class="gbtn" id="toFinal">🏰 魔王城へ（最終試験）</button>' : ''}
          ${F.passed ? '<div class="notice">👑 最終試験 合格！ 王国を 救った！</div>' : ''}
          ${m.cur && !popWaiting ? `<button class="gbtn" id="go" ${m.canStart ? '' : 'disabled'}>${m.canStart ? (m.curStatus === 'doing' ? '▶ つづきから 冒険する' : `▶ レッスン${m.cur}へ 出発！`) : (allDoneToday ? '今日のクエスト 達成！' : 'また明日 冒険しよう')}</button>` : ''}
        </section>
        <div>
          <div class="village">${isAnother() ? '<span>🥀</span><span>🏚️</span><span>🪦</span><span>🏚️</span><span>🦇</span>' : '<span>🌳</span><span>🏠</span><span>⛪</span><span>🏡</span><span>🌲</span>'}</div>
          <div class="tiles">
            <button class="tile" id="toMap"><span class="ic">🗺️</span><span class="t">冒険マップ</span></button>
            <button class="tile" id="toBook"><span class="ic">📖</span><span class="t">取り戻した単語</span></button>
            <button class="tile" id="toGacha"><span class="ic">🎰</span><span class="t">ガチャ</span></button>
            <button class="tile guildtile" id="toMsg"><span class="ic">📜</span><span class="t">ギルドマスターからの通達</span>${unreadN() ? `<span class="badge">${unreadN()}</span>` : ''}</button>
            <button class="tile" id="toSet"><span class="ic">⚙️</span><span class="t">設定</span></button>
          </div>
          <div id="aiPrep"></div>
          ${owl(talk)}
          ${tryAny ? `<section class="parch trybox"><b>🧪 試作品用</b>（本番では出ません）
            <div class="row"><button class="btn" id="tryPop">🐉 抜き打ちテストを ためす</button>${F.passed ? '' : '<button class="btn" id="tryFinal">🏰 最終試験を ためす</button>'}</div></section>` : ''}
          ${API.pending() ? `<p class="pending">送信待ちの記録：${API.pending()}件（電波のよい場所で自動で送ります）</p>` : ''}
        </div>
      </div>`;
    const tw = $('#toWorld'); if (tw) tw.onclick = switchWorld;
    $('#gear').onclick = showSettings; $('#toSet').onclick = showSettings; $('#toMap').onclick = showMap; $('#toGacha').onclick = showGacha; $('#toBook').onclick = () => showWordbook();
    $('#toMsg').onclick = () => showLetters();
    if (unreadN() && !S.letterPopped) { S.letterPopped = true; letterPopup(); }
    const go = $('#go'); if (go) go.onclick = () => openLesson(m.cur);
    const tp = $('#toPop'); if (tp) tp.onclick = () => (pop.remedial ? remedialIntro(pop.remedial.words) : showPop(false));
    const tf = $('#toFinal'); if (tf) tf.onclick = showFinal;
    const yp = $('#tryPop'); if (yp) yp.onclick = () => showPop(true);
    const yf = $('#tryFinal'); if (yf) yf.onclick = showFinal;
    fillAiPrep($('#aiPrep'));
  }

  // ---------- 冒険マップ・進み具合 ----------
  function showMap() {
    stopAll(); setScene('map');
    const m = summary();
    const learned = learnedWords(), totalWords = S.list.length, rate = testRate();
    const pct = totalWords ? Math.round(learned / totalWords * 100) : 0;
    main().innerHTML = `
      <div class="lhead"><button class="back" id="toVillage">← 村へ</button><span class="ttl">冒険マップ</span><span class="cnt"></span></div>
      <div class="two map">
        <div class="mapframe"><h2>ことばの王国 全図</h2>${mapSvg(m.total, m.cur)}</div>
        <section class="panel statpanel">
          <div class="ring" style="background:conic-gradient(var(--gold) 0 ${pct}%, rgba(255,255,255,.12) ${pct}% 100%)"><div><b>${learned}</b>/ ${totalWords}語<br><span class="muted">取りもどした ことば</span></div></div>
          <div class="stats">
            <div class="st"><div class="k">攻略したレッスン</div><div class="v">${m.done} / ${m.total}</div></div>
            <div class="st"><div class="k">書きの試練 正答率</div><div class="v">${rate == null ? '―' : rate + '%'}</div></div>
            <div class="st"><div class="k">連続日数</div><div class="v">🔥 ${streak()}日</div></div>
            <div class="st"><div class="k">学習時間</div><div class="v">⏱ ${Math.round((m.P.studySec || 0) / 60)}分</div></div>
            <div class="st"><div class="k">撃退した モンスター</div><div class="v">🐉 ${popWins()}回</div></div>
            <div class="st"><div class="k">最終試験</div><div class="v">${m.P.final && m.P.final.passed ? '👑 合格' : `${(m.P.final && m.P.final.tries) || 0} / ${(m.P.final && m.P.final.max) || 5}回`}</div></div>
            <div class="st" style="grid-column:1/-1"><div class="k">締切まで</div><div class="v">⏳ あと ${m.daysLeft}日（残り ${m.left}レッスン）</div></div>
          </div>
        </section>
      </div>`;
    $('#toVillage').onclick = showHome;
    const cs = $('#castle'); if (cs) cs.addEventListener('click', () => {
      const F = m.P.final || {};
      if (F.passed) U.toast('魔王は もう たおした！');
      else if (!m.cur || (S.config && S.config.tryAnytime)) showFinal();
      else U.toast('すべての レッスンを 攻略すると、魔王城に 入れる');
    });
    main().querySelectorAll('[data-lesson]').forEach((g) => g.addEventListener('click', () => {
      const n = Number(g.dataset.lesson), s = lessonStatus(n);
      if (s === 'done') { if (confirm(`レッスン${n}に もう一度 挑戦しますか？\n（2ステップ以上 取り組むと ゴールドが もらえます。1日${(S.config && S.config.goldReplayMax) || 2}回まで）`)) openLesson(n); }
      else if (s === 'locked') U.toast('前の レッスンを 攻略すると 進めます');
      else if (m.canStart) openLesson(n);
      else U.toast('今日の クエストは ここまで。また明日！');
    }));
  }
  // 冒険マップの背景：地方ごとの景色（1段＝1つの地方。y：段の上、h：段の高さ、W：幅）
  const MAP_DEFS = `<defs>
    <linearGradient id="gVillage" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe8ff"/><stop offset=".45" stop-color="#d9f3c4"/><stop offset="1" stop-color="#8fd16a"/></linearGradient>
    <linearGradient id="gForest" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c8f6e"/><stop offset="1" stop-color="#1f5a35"/></linearGradient>
    <linearGradient id="gDesert" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd27a"/><stop offset=".5" stop-color="#f6c76b"/><stop offset="1" stop-color="#e0a24a"/></linearGradient>
    <linearGradient id="gIce" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe9ff"/><stop offset="1" stop-color="#9cc8e8"/></linearGradient>
    <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4bb8"/><stop offset="1" stop-color="#b59cf0"/></linearGradient>
    <linearGradient id="gDark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0a2e"/><stop offset="1" stop-color="#4a2266"/></linearGradient>
  </defs>`;
  function sceneSvg(k, y, h, W) {
    const b = y + h; // 段の下
    const tree = (x, yy, s, c1, c2) => `<g transform="translate(${x},${yy}) scale(${s})"><rect x="-4" y="-6" width="8" height="16" fill="#6b4a2a"/><polygon points="0,-58 -22,-18 22,-18" fill="${c1}"/><polygon points="0,-42 -26,-2 26,-2" fill="${c2}"/></g>`;
    const house = (x, yy, s, roof) => `<g transform="translate(${x},${yy}) scale(${s})"><rect x="-22" y="-26" width="44" height="26" fill="#fff3dc" stroke="#8a6234" stroke-width="2"/><polygon points="-28,-26 0,-48 28,-26" fill="${roof}" stroke="#7a3b1a" stroke-width="2"/><rect x="-6" y="-16" width="12" height="16" fill="#8a6234"/><rect x="10" y="-20" width="8" height="7" fill="#8fd3f4"/></g>`;
    const cloud = (x, yy, s, c) => `<g transform="translate(${x},${yy}) scale(${s})" fill="${c}"><ellipse cx="0" cy="0" rx="30" ry="12"/><ellipse cx="-16" cy="-6" rx="16" ry="12"/><ellipse cx="12" cy="-10" rx="18" ry="14"/></g>`;
    let g = '';
    if (k === 0) { // はじまりの村：草原・家・木・太陽
      g += `<rect x="0" y="${y}" width="${W}" height="${h}" fill="url(#gVillage)"/>`;
      g += `<circle cx="${W * 0.62}" cy="${y + 30}" r="18" fill="#ffd84d" opacity=".9"/>` + cloud(150, y + 30, 0.8, '#fff') + cloud(W * 0.42, y + 36, 0.6, '#fff');
      g += `<path d="M0,${b - 30} Q${W * 0.25},${b - 55} ${W * 0.5},${b - 32} T${W},${b - 36} L${W},${b} L0,${b} Z" fill="#7cc35a"/>`;
      g += house(40, b - 22, 0.9, '#d9534f') + house(735, b - 26, 0.8, '#3d7dd8') + house(390, b - 8, 0.6, '#e08a2c');
      g += tree(120, b - 14, 0.55, '#3e9a3e', '#4fb24f') + tree(660, b - 16, 0.5, '#3e9a3e', '#4fb24f');
      g += `<g stroke="#a0784a" stroke-width="3">${[0, 1, 2, 3].map((i) => `<line x1="${200 + i * 14}" y1="${b - 16}" x2="${200 + i * 14}" y2="${b - 2}"/>`).join('')}<line x1="196" y1="${b - 11}" x2="246" y2="${b - 11}"/></g>`;
    } else if (k === 1) { // 迷いの森：濃い森・きのこ・霧
      g += `<rect x="0" y="${y}" width="${W}" height="${h}" fill="url(#gForest)"/>`;
      for (let i = 0; i < 14; i++) { const x = 10 + i * 57, s = 0.55 + ((i * 37) % 5) * 0.08; g += tree(x, b - 4 - ((i * 13) % 3) * 6, s, '#174a2a', '#22653a'); }
      g += `<g><rect x="56" y="${b - 18}" width="6" height="12" fill="#f3e3c3"/><ellipse cx="59" cy="${b - 19}" rx="12" ry="7" fill="#e04848"/><circle cx="55" cy="${b - 21}" r="2" fill="#fff"/><circle cx="63" cy="${b - 20}" r="2" fill="#fff"/></g>`;
      g += `<g><rect x="702" y="${b - 16}" width="5" height="10" fill="#f3e3c3"/><ellipse cx="704" cy="${b - 17}" rx="10" ry="6" fill="#b37ad6"/></g>`;
      g += `<rect x="0" y="${y + h * 0.35}" width="${W}" height="22" fill="#e8f5ec" opacity=".18"/><rect x="0" y="${y + h * 0.6}" width="${W}" height="14" fill="#e8f5ec" opacity=".12"/>`;
    } else if (k === 2) { // 灼熱の砂漠：砂丘・サボテン・ピラミッド・太陽
      g += `<rect x="0" y="${y}" width="${W}" height="${h}" fill="url(#gDesert)"/>`;
      g += `<circle cx="80" cy="${y + 36}" r="24" fill="#ff8a3d" opacity=".85"/><circle cx="80" cy="${y + 36}" r="34" fill="#ff8a3d" opacity=".2"/>`;
      g += `<polygon points="${W - 150},${b - 18} ${W - 90},${b - 80} ${W - 30},${b - 18}" fill="#d49a45" stroke="#a8722b" stroke-width="2"/><polygon points="${W - 90},${b - 80} ${W - 30},${b - 18} ${W - 70},${b - 18}" fill="#b98036"/>`;
      g += `<path d="M0,${b - 20} Q${W * 0.2},${b - 48} ${W * 0.42},${b - 22} Q${W * 0.62},${b - 4} ${W * 0.8},${b - 30} Q${W * 0.92},${b - 44} ${W},${b - 26} L${W},${b} L0,${b} Z" fill="#e8b25d"/>`;
      const cactus = (x, yy, s) => `<g transform="translate(${x},${yy}) scale(${s})" fill="#4f9a4a" stroke="#2f6b2a" stroke-width="2"><rect x="-6" y="-46" width="12" height="46" rx="6"/><path d="M-6,-24 h-10 v-14 a5,5 0 0 1 10,0 z"/><path d="M6,-30 h10 v-12 a5,5 0 0 0 -10,0 z"/></g>`;
      g += cactus(180, b - 8, 0.8) + cactus(520, b - 4, 0.65);
    } else if (k === 3) { // 氷の山脈：雪山・雪の結晶
      g += `<rect x="0" y="${y}" width="${W}" height="${h}" fill="url(#gIce)"/>`;
      const mt = (x, w, hh, c) => `<polygon points="${x - w},${b} ${x},${b - hh} ${x + w},${b}" fill="${c}"/><polygon points="${x - w * 0.3},${b - hh * 0.7} ${x},${b - hh} ${x + w * 0.3},${b - hh * 0.7} ${x + w * 0.12},${b - hh * 0.62} ${x - w * 0.1},${b - hh * 0.66}" fill="#fff"/>`;
      g += mt(90, 120, 110, '#7aa6c9') + mt(300, 140, 130, '#6b97bd') + mt(520, 130, 120, '#7aa6c9') + mt(720, 110, 105, '#6b97bd');
      const flake = (x, yy) => `<g stroke="#fff" stroke-width="2" opacity=".85"><line x1="${x - 6}" y1="${yy}" x2="${x + 6}" y2="${yy}"/><line x1="${x - 3}" y1="${yy - 5}" x2="${x + 3}" y2="${yy + 5}"/><line x1="${x - 3}" y1="${yy + 5}" x2="${x + 3}" y2="${yy - 5}"/></g>`;
      [[60, 22], [210, 40], [420, 18], [610, 36], [740, 20], [330, 60]].forEach(([x, dy]) => { g += flake(x, y + dy); });
    } else { // 天空の塔：雲の上・塔・稲妻
      g += `<rect x="0" y="${y}" width="${W}" height="${h}" fill="url(#gSky)"/>`;
      g += cloud(90, b - 16, 1.4, '#efe6ff') + cloud(300, b - 10, 1.2, '#e4d8ff') + cloud(520, b - 14, 1.3, '#efe6ff') + cloud(720, b - 8, 1.2, '#e4d8ff');
      g += `<g transform="translate(${W - 70},${b - 30})" opacity=".55"><rect x="-14" y="-90" width="28" height="90" fill="#cbb8f0" stroke="#5a3d9a" stroke-width="2"/><polygon points="-20,-90 0,-118 20,-90" fill="#7a54d1" stroke="#4b2a8a" stroke-width="2"/><rect x="-5" y="-70" width="10" height="12" fill="#ffe36b"/><rect x="-5" y="-40" width="10" height="12" fill="#ffe36b"/></g>`;
      g += `<polygon points="70,${y + 10} 54,${y + 46} 66,${y + 46} 52,${y + 80} 84,${y + 36} 70,${y + 36} 82,${y + 10}" fill="#ffe36b" opacity=".9"/>`;
    }
    return g;
  }
  function mapSvg(total, cur) {
    const per = Math.min(6, total), rows = Math.ceil(total / per);
    const W = 772, top = 150, gapY = 150, H = top + (rows - 1) * gapY + 110, left = 90, right = 690;
    const pts = [];
    for (let i = 0; i < total; i++) {
      const r = Math.floor(i / per), c = i % per, cc = r % 2 === 0 ? c : per - 1 - c;
      const x = per === 1 ? (left + right) / 2 : left + (right - left) * cc / (per - 1);
      pts.push([x, H - 70 - r * gapY + (cc % 2 ? -12 : 12)]);
    }
    const last = pts[pts.length - 1];
    const castle = [last[0] > W / 2 ? last[0] - 10 : last[0] + 10, Math.max(70, last[1] - 95)];
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      if (y0 - y1 > 60) d += ` C${x0 + (x0 > W / 2 ? 80 : -80)},${y0} ${x1 + (x1 > W / 2 ? 80 : -80)},${y1} ${x1},${y1}`;
      else d += ` Q${(x0 + x1) / 2},${(y0 + y1) / 2 + 16} ${x1},${y1}`;
    }
    d += ` Q${last[0]},${(last[1] + castle[1]) / 2} ${castle[0]},${castle[1] + 20}`;
    // 背景：いちばん上は魔王城の暗い空、その下に地方ごとの景色（下から順に）
    const bandTop = (r) => H - 70 - r * gapY - 75;
    let g = MAP_DEFS + `<rect x="0" y="0" width="${W}" height="${bandTop(rows - 1)}" fill="url(#gDark)"/>`;
    g += [[60, 20], [200, 50], [420, 24], [600, 46], [720, 16], [330, 70]].filter(([, yy]) => yy < bandTop(rows - 1) - 6).map(([x, yy]) => `<circle cx="${x}" cy="${yy}" r="1.8" fill="#fff" opacity=".8"/>`).join('');
    for (let r = 0; r < rows; r++) g += sceneSvg(REGIONS.indexOf(region(r * per + 1)), bandTop(r), gapY, W);
    g += `<path d="${d}" fill="none" stroke="#fff8e6" stroke-width="16" stroke-dasharray="2 18" stroke-linecap="round" opacity=".55"/><path d="${d}" fill="none" stroke="#8a6234" stroke-width="12" stroke-dasharray="2 18" stroke-linecap="round" opacity=".85"/>`;
    for (let r = 0; r < rows; r++) {
      const reg = region(r * per + 1), y = H - 70 - r * gapY - 66;
      const lo = r * per + 1, hi = Math.min(total, (r + 1) * per);
      const label = `${reg.ic} ${reg.name}　${lo}〜${hi}`;
      g += `<g><rect x="${W / 2 - 150}" y="${y - 22}" width="300" height="36" rx="8" fill="rgba(255,248,230,.75)" stroke="#6b5232" stroke-width="2"/><text x="${W / 2}" y="${y + 4}" text-anchor="middle" font-size="20" fill="#3b2a14" class="region">${label}</text></g>`;
    }
    pts.forEach(([x, y], i) => {
      const n = i + 1, s = lessonStatus(n);
      g += `<g class="node" data-lesson="${n}" role="button">`;
      if (s === 'done') g += `<circle cx="${x}" cy="${y}" r="24" fill="#f7c948" stroke="#fff" stroke-width="4"/><text x="${x}" y="${y + 8}" text-anchor="middle" font-size="22" fill="#8a5a12">★</text>`;
      else if (n === cur) g += `<circle cx="${x}" cy="${y}" r="40" fill="#4aa3ff" class="pulse"/><circle cx="${x}" cy="${y}" r="28" fill="#2563eb" stroke="#fff" stroke-width="5"/><text x="${x}" y="${y + 9}" text-anchor="middle" font-size="24" fill="#fff">${n}</text><text x="${x}" y="${y - 40}" text-anchor="middle" font-size="44" class="hero-bob">🧝</text>`;
      else g += `<circle cx="${x}" cy="${y}" r="22" fill="#b8a58a" stroke="#fff8e6" stroke-width="3"/><text x="${x}" y="${y + 7}" text-anchor="middle" font-size="18" fill="#fff">${n}</text>`;
      g += '</g>';
    });
    g += `<g id="castle" class="node" role="button"><text x="${castle[0]}" y="${castle[1]}" text-anchor="middle" font-size="64">🏰</text><text x="${castle[0]}" y="${castle[1] + 30}" text-anchor="middle" font-size="15" fill="#ffe9a8" class="region">魔王城（最終試験）</text></g>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="mapsvg">${g}</svg>`;
  }

  // ---------- 設定 ----------
  // ---------- 手書きの調整：生徒の字を、その場で手本として覚える ----------
  function showHwTune(ch = 'e') {
    stopAll(); setScene('night');
    const ABC = 'abcdefghijklmnopqrstuvwxyz'.split(''), N = 3;
    main().innerHTML = `
      <div class="lhead"><button class="back" id="back">← 設定</button><span class="ttl">手書きの調整</span><span class="cnt"></span></div>
      <section class="parch hwt">
        <div class="hwt-pick" id="pick"></div>
        <p class="small center-t">読まれにくい 文字を えらぼう（数字は 覚えた回数）</p>
        <p class="hwt-say">下の 3つの マスに、<b class="hwt-ch">${ch}</b> を ふだんどおりに 書こう（1マスに 1文字）。<br><span class="small">赤い線（下から2本目）に のせて書く。書くと、いま どう読まれるかが マスの下に 出るよ。</span></p>
        <div id="boxes"></div>
        <div class="hwt-read" id="read"></div>
        ${TOOLS}
        <div class="row center-t"><button class="btn primary" id="learn" disabled>✅ この字を「${ch}」として 覚える</button></div>
        <div class="rpg" id="msg">各文字 3〜6回くらい 覚えさせると、読まれやすく なるぞ。覚えたあとに もう一度 書いて、✅ が出るか 確かめよう。<span class="tri">▼</span></div>
        <p class="small hwt-count" id="count"></p>
      </section>`;
    $('#back').onclick = showSettings;
    const pick = $('#pick');
    const counts = () => {
      pick.innerHTML = ABC.map((x) => `<button class="btn hwt-b${x === ch ? ' on' : ''}${HW.personalOf(x) ? ' got' : ''}" data-ch="${x}">${x}<small>${HW.personalOf(x) || '　'}</small></button>`).join('');
      pick.querySelectorAll('[data-ch]').forEach((b) => { b.onclick = () => showHwTune(b.dataset.ch); });
      const n = HW.personalOf(ch);
      $('#count').innerHTML = n ? `「${ch}」は ${n}回分 覚えています（最大10）。 <button class="btn small" id="forgetCh">「${ch}」の 手本を消す</button>` : `「${ch}」は まだ 覚えていません。`;
      if (n) $('#forgetCh').onclick = () => { if (confirm(`「${ch}」の 手本を 消しますか？`)) { HW.forget(ch); showHwTune(ch); } };
    };
    // マスごとに、いまの読み取り結果を出す
    const show = () => {
      const out = boxes.cells.map((c) => {
        if (!c.strokes.length) return '<span class="hwt-r"> </span>';
        const cands = HW.recognize(c.strokes), top = cands[0] ? cands[0].ch : '?';
        const ok = HW.looksLike(cands, ch);
        return `<span class="hwt-r ${ok ? 'ok' : 'ng'}">${ok ? '✅' : '❌'} ${esc(top)}</span>`;
      });
      $('#read').innerHTML = out.join('');
      $('#learn').disabled = !boxes.hasInk();
    };
    const boxes = new HW.Boxes($('#boxes'), { count: N, onChange: show });
    cleanups.push(() => boxes.destroy());
    bindTools(boxes);
    $('#learn').onclick = () => {
      let n = 0;
      boxes.cells.forEach((c) => {
        const st = HW.cleanStrokes(c.strokes);
        if (!st.length) return;
        const before = HW.recognize(c.strokes, { baseOnly: true }).slice(0, 3).map((x) => x.ch + Math.round(x.score * 100) / 100).join(' ');
        HW.learn(ch, HW.boxToUnits(st));
        // 先生が あとで 全員用の手本を 直せるように、線の形を 学習ログに送る
        API.record({ type: 'hwSample', word: ch, detail: { exp: ch, top: before, s: c.strokes.map((s2) => s2.filter((_, k) => k % 3 === 0 || k === s2.length - 1).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])) } });
        n++;
      });
      boxes.clear(); show(); counts();
      $('#msg').innerHTML = `<span class="ok">「${ch}」を ${n}つ 覚えたぞ！</span> もう一度 書いて、✅ が出るか ためしてみよう。<span class="tri">▼</span>`;
      API.flush();
    };
    counts(); show();
  }
  async function showSettings() {
    stopAll(); setScene('night');
    const cached = await Voice.modelReady();
    main().innerHTML = `
      <div class="lhead"><button class="back" id="home">← 村へ</button><span class="ttl">設定</span><span class="cnt"></span></div>
      <div class="two">
        <div>
          <section class="parch setting"><h2>📜 勇者の手引き</h2><p class="small">このアプリの 使いかたと、ゴールド・ガチャの しくみ</p><button class="btn" id="guide">▶ 見る</button></section>
          <section class="parch setting"><h2>アカウント</h2><p>${esc(S.email)}</p><button class="btn" id="logout">ログアウト</button></section>
          <section class="parch setting"><h2>アプリの版</h2><p>いまの版：<b id="ver">…</b></p><p class="small">古い版のままのときは、下の ボタンを おしてください（Wi-Fi で）。途中の レッスンは 消えません。</p><button class="btn" id="upd">✨ 最新の版にする</button> <button class="btn" id="updHelp">❓ アップデートの しかた</button></section>
          ${cached ? '<div id="aiPrep"><section class="parch setting"><h2>発音判定のAI</h2><p>✅ この端末に保存ずみ</p><p class="small">発音の判定で エラーが 出つづけるときは、AIを 入れ直すと なおることが あります（Wi-Fi で、約116MB）。</p><button class="btn" id="aiRe">🔁 AIを もう一度 ダウンロードする</button></section></div>' : '<div id="aiPrep"></div>'}
          <section class="parch setting"><h2>✍️ 手書きの調整</h2><p class="small">a〜z の どの文字でも、正しく読まれないときは、ここで あなたの字を 覚えさせよう。</p><p>この端末で覚えた、あなたの字の手本：${HW.personalCount()}文字分</p><button class="btn" id="hwtune">✍️ 手書きを調整する</button> <button class="btn" id="forget">学習データを 全部消す</button></section>
          ${S.config && (S.config.allowSkip || S.config.tryAnytime) ? '<section class="parch setting"><h2>試作品用</h2><p class="small">進み具合をすべて消して、レッスン1からやり直します。</p><button class="btn danger" id="reset">進み具合をリセット</button></section>' : ''}
        </div>
        <section class="parch setting small"><h2>このアプリについて</h2>
          <p>発音判定：HuBERT 音素認識モデル（ron-jo/hubert-base-phoneme-en-onnx・Apache-2.0）、ONNX Runtime Web（MIT）、CMU Pronouncing Dictionary（BSD）、Moby Hyphenator II（パブリックドメイン）。</p>
          <p>文字：DotGothic16、Mochiy Pop One、Zen Maru Gothic、Kaisei Decol（いずれも SIL Open Font License）。</p>
          <p>AIの判定は目安です。先生のお手本や辞書の音声も聞きましょう。手書きの読み取りも、丁寧に書かないと正しく読めないことがあります。</p>
          <p>録音した声は、この端末の中だけで処理し、どこにも送りません。</p></section>
      </div>`;
    $('#home').onclick = showHome;
    $('#logout').onclick = () => { API.logout(); showLogin(); };
    $('#guide').onclick = () => Guide.open(lastConfig());
    $('#upd').onclick = forceUpdate; $('#updHelp').onclick = () => Guide.open(lastConfig(), 'update');
    appVersion().then((v) => { const e = $('#ver'); if (e) e.textContent = v; });
    $('#forget').onclick = () => { if (confirm('手書きの学習データを消しますか？')) { HW.forget(); showSettings(); } };
    $('#hwtune').onclick = () => showHwTune();
    fillAiPrep($('#aiPrep'), showSettings);
    if ($('#aiRe')) $('#aiRe').onclick = async () => {
      if (!confirm('発音判定のAIを 消して、もう一度 ダウンロードしますか？\n（Wi-Fi で 行ってください。約116MB）')) return;
      $('#aiRe').disabled = true;
      try { await PronJudge.redo(); } catch { /* 消せなくても ダウンロードの画面へ */ }
      const el = $('#aiPrep'); if (!el) return;
      el.innerHTML = '';
      fillAiPrep(el, showSettings);
    };
    if ($('#reset')) $('#reset').onclick = async () => {
      if (!confirm('本当に進み具合をリセットしますか？（試作品用）')) return;
      showLoading('リセットしています…');
      try { const j = await API.call('reset'); if (j.ok) { S.progress = j.progress; clearState(); } showHome(); } catch (e) { showError(e.message); }
    };
  }

  // ---------- レッスンの状態（端末に保存して、途中から再開できるように） ----------
  const SKEY = 'app-lesson-state';
  // 抜き打ちの補習（修行の書）は、レッスンとは別の場所に保存する（やりかけのレッスンの続きを上書きしないように）
  const RKEY = 'app-remedial-state';
  const keyOf = (st) => (st && st.n === 'R' ? RKEY : SKEY);
  function loadState(key = SKEY) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
  function saveState(st) { try { st.c = S.course || ''; localStorage.setItem(keyOf(st), JSON.stringify(st)); } catch { /* なし */ } }
  function clearState(key = SKEY) { try { localStorage.removeItem(key); } catch { /* なし */ } }
  // 前の版で、補習の続きをレッスンの場所に入れていた端末：補習の場所に移す
  try { const old = loadState(SKEY); if (old && old.n === 'R') { localStorage.setItem(RKEY, JSON.stringify(old)); localStorage.removeItem(SKEY); } } catch { /* なし */ }

  // 学習時間（画面を見ている間だけ数える）
  let timeTimer = null, activeSince = 0, lessonNo = 0;
  function startClock(n) {
    lessonNo = n; activeSince = document.hidden ? 0 : Date.now();
    clearInterval(timeTimer);
    timeTimer = setInterval(() => { tickClock(); }, 60000);
  }
  function tickClock() {
    if (activeSince) { const sec = Math.round((Date.now() - activeSince) / 1000); if (sec > 0) API.record({ type: 'time', lesson: lessonNo, sec }); activeSince = document.hidden ? 0 : Date.now(); }
  }
  document.addEventListener('visibilitychange', () => {
    if (!timeTimer) return;
    if (document.hidden) tickClock(); else activeSince = Date.now();
  });
  let cleanups = [];
  // 画面が変わるたびに 1 ふえる番号。前の画面のボタン・判定の続きが、あとから勝手に進めないようにする
  let GEN = 0;
  function stopAll() {
    GEN++;
    if (timeTimer) { tickClock(); clearInterval(timeTimer); timeTimer = null; }
    cleanups.forEach((f) => { try { f(); } catch { /* なし */ } }); cleanups = [];
    try { speechSynthesis.cancel(); } catch { /* なし */ }
  }

  // ---------- 「両方」の生徒：元の世界（標準）⇄ 深淵の世界（発展） ----------
  async function switchWorld() {
    const to = S.courses.find((c) => c !== S.course);
    if (to === undefined) return;
    showLoading(to ? '🌑 深淵の世界へ わたっています…' : '🌅 元の世界へ もどっています…');
    let j;
    try { await API.flush(); j = await API.call('switchCourse', { to }); } catch (e) { return showError(e.message); }
    if (!j.ok) { U.toast(j.error); return showHome(); }
    // 途中のレッスンの記録（この端末）も、コースごとに しまっておく
    try {
      [SKEY, RKEY].forEach((K) => {
        const slot = (c) => K + ':' + (c || 'std');
        const cur = localStorage.getItem(K); if (cur) localStorage.setItem(slot(S.course), cur); else localStorage.removeItem(slot(S.course));
        const nx = localStorage.getItem(slot(j.course)); if (nx) localStorage.setItem(K, nx); else localStorage.removeItem(K);
      });
    } catch { /* なし */ }
    S.course = j.course || ''; S.courses = j.courses || S.courses; S.other = j.other || null; API.setCourse(S.course);
    try { if (S.course) localStorage.setItem('app-course', S.course); else localStorage.removeItem('app-course'); } catch { /* なし */ }
    applyTheme(); S.config = j.config; S.progress = j.progress;
    try { localStorage.setItem('app-config', JSON.stringify(j.config)); } catch { /* なし */ }
    Voice.configure(j.config);
    S.list = j.words; S.words = {}; j.words.forEach((w) => { S.words[w.word] = w; });
    showHome();
    U.toast(S.course ? '🌑 深淵の世界へ ようこそ…' : '🌅 元の世界に もどってきた！');
  }

  // ---------- レッスン ----------
  async function openLesson(n) {
    showLoading('レッスンを 準備しています…');
    let j;
    try { j = await API.call('startLesson', { n }); } catch (e) { return showError(e.message); }
    if (!j.ok) { S.progress = j.progress || S.progress; if (j.code === 'pop') return showPop(false); U.toast(j.error); return showHome(); }
    S.progress = j.progress;
    const L = j.lesson;
    const words = L.words.concat(L.review || []).filter((w) => S.words[w]);
    let st = loadState();
    if (!st || st.n !== n || (st.c !== undefined && st.c !== S.course) || (L.done && !st.replay)) {
      // この端末に続きの記録がないとき：サーバーに「終えたステップ」の記録があれば、その次のステップから（端末の記録が消えても、最初からにしない）
      const doneSteps = L.done ? 0 : Math.max(0, ...Object.keys(L.steps || {}).map(Number).filter((k) => k >= 1 && k <= 3));
      st = { n, step: doneSteps + 1 }; if (L.done) st.replay = String(Date.now()) + Math.random().toString(36).slice(2, 6); saveState(st);
    }
    startClock(n);
    runStep(L, words, st);
  }
  let CUR = null; // いまのレッスン（スキップ用）
  async function runStep(L, words, st) {
    stopAll(); startClock(L.n);
    CUR = { L, words, st };
    const steps = { 1: stepQuiz, 2: stepPron, 3: stepWrite, 4: stepTest };
    if (st.step > 4) return L.kind === 'remedial' ? remedialDone() : st.replay ? replayDone(L, words, st) : finishLesson(L, words, st);
    // ステップを終えるのは 1回だけ（前の画面の続きが もう一度「終えた」と言っても、次のステップを飛ばさない）
    const gen = GEN; let ended = false;
    await steps[st.step](L, words, st, async () => {
      if (ended || gen !== GEN) return;
      ended = true;
      API.record(Object.assign({ type: 'step', lesson: L.n, step: st.step }, st.replay ? { replay: st.replay } : {}));
      API.flush();
      st.step++; delete st.sub; delete st.q1; saveState(st);
      if (st.step <= 4) await stepBreak(st.step - 1);
      runStep(L, words, st);
    });
  }
  // レッスン中の上の帯（戻る・タイトル・4つのステップ・進み具合）
  function lessonHeader(L, step, i, n) {
    const reg = region(L.n);
    const ttl = L.kind === 'remedial' ? '📖 修行の書（抜き打ちの補習）' : `レッスン${L.n}　${esc(reg.name)}${CUR && CUR.st && CUR.st.replay ? '（もう一度）' : ''}`;
    const skip = S.config && S.config.allowSkip ? '<button class="back skipb" id="skipLesson">⏭ スキップ</button>' : '';
    return `<div class="lhead"><button class="back" id="back">← 村へ</button><span class="ttl">${ttl}</span>${skip}<span class="cnt">${n ? `${i} / ${n}` : ''}</span></div>
      <div class="gems">${STEP_NAMES.map(([ic, nm], k) => `<div class="gem ${k + 1 < step ? 'done' : k + 1 === step ? 'now' : ''}"><span class="g">${ic}</span>${k + 1}. ${nm}</div>`).join('')}</div>
      ${n ? `<div class="bar lprog"><div style="width:${Math.round(i / n * 100)}%"></div></div>` : ''}`;
  }
  function bindHeader() {
    const b = $('#back'); if (b) b.onclick = () => { if (confirm('村に戻りますか？')) { stopAll(); showHome(); } };
    const k = $('#skipLesson'); if (k) k.onclick = openSkip;
  }
  // 試作品用：ステップやレッスンを飛ばす（「設定」シートで「いいえ」にすると出ない）
  function openSkip() {
    if (!CUR || $('.skipdlg')) return;
    const { L, words, st } = CUR;
    const [ic, nm] = STEP_NAMES[st.step - 1];
    document.body.insertAdjacentHTML('beforeend', `<div class="skipdlg"><div class="parch">
      <h2>⏭ スキップ（試作品用）</h2>
      <button class="gbtn" id="skStep">${ic} このステップ「${nm}」だけ 飛ばす</button>
      <button class="gbtn" id="skLesson">🏁 レッスン${L.kind === 'remedial' ? '（修行の書）' : L.n}を まるごと 飛ばす</button>
      <button class="gbtn small-g" id="skNo">やめる</button></div></div>`);
    const close = () => { const d = $('.skipdlg'); if (d) d.remove(); };
    $('#skNo').onclick = close;
    $('#skStep').onclick = () => {
      close(); stopAll();
      API.record({ type: 'skip', lesson: L.n, step: st.step });
      st.step++; delete st.sub; delete st.q1; saveState(st);
      runStep(L, words, st);
    };
    $('#skLesson').onclick = () => {
      close(); stopAll();
      API.record({ type: 'skip', lesson: L.n, step: 'all' });
      st.step = 5; st.skipped = true; delete st.sub; delete st.q1; saveState(st);
      runStep(L, words, st);
    };
  }
  function stepBreak(done) {
    return new Promise((res) => {
      setScene('night');
      const [ic, nm] = STEP_NAMES[done - 1], [ic2, nm2] = STEP_NAMES[done];
      main().innerHTML = `<div class="celebrate step-clear"><p class="big">${ic}</p><h1>${esc(pick(CHEER.stepDone))}</h1>
        <p style="font-family:var(--pop);font-size:20px">「${nm}」を 修めた！ つぎは「${nm2}」${ic2}</p>
        <button class="gbtn" id="nx">つぎの ステップへ</button></div>`;
      $('#nx').onclick = res;
    });
  }

  // ===== ステップ1：呪文の書（穴うめ） =====
  // 例文の中に空らんの語が見つからないときは、例文のあとに空らんを出す（単語シートの入力ミスで止まらないように）
  const blankRe = (ex) => new RegExp(`\\b${String(ex.blank).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
  function blankHtml(ex) {
    if (ex.noEx) return `「${esc(ex.ja)}」に あたる ことばは？　<span class="blank">　　　　</span>`;
    if (!blankRe(ex).test(ex.en)) return esc(ex.en) + ' <span class="blank">　　　　</span>';
    const re = blankRe(ex);
    return esc(ex.en).replace(re, '<span class="blank">　　　　</span>');
  }
  function fullHtml(ex) {
    if (ex.noEx || !blankRe(ex).test(ex.en)) return `${ex.noEx ? '' : esc(ex.en) + ' → '}<b class="hl">${esc(ex.blank)}</b>`;
    return esc(ex.en).replace(blankRe(ex), `<b class="hl">${esc(ex.blank)}</b>`);
  }
  function chooseEx(w) {
    const exs = S.words[w].ex.filter((e) => e.blank && e.en);
    if (!exs.length) return { noEx: true, en: '', blank: w, ja: S.words[w].meaning }; // 例文がない単語は、意味から選ぶ問題にする
    const seen = (S.progress.stats[w] && S.progress.stats[w].seen) || 0;
    return exs[seen % exs.length];
  }
  function stepQuiz(L, words, st, next) {
    setScene('night');
    const reg = region(L.n), mon = Monsters.info(L.n, !!S.course); // レッスンごとのモンスター（monsters.js）
    const got = (st.q1 || []).filter((w) => words.includes(w)); // 途中から再開：正解ずみの単語は出さない
    let queue = shuffle(words.filter((w) => !got.includes(w))).map((w) => ({ w, ex: chooseEx(w), tries: 0 }));
    const total = words.length; let doneN = got.length, combo = 0;
    const show = () => {
      if (!queue.length) return next();
      const q = queue[0];
      // 選択肢：同じ品詞の単語を優先し、例文の形（過去形・複数形など）にそろえる
      const info = (w) => S.words[w] || { meaning: '', ex: [] };
      const choices = shuffle(Inflect.choices(q, Inflect.pickOthers(q, words, info, 3, Math.random, confusable(q.w)), info)); // 似た意味の単語は出さない（正解が2つにならないように）
      const rightText = choices.find((c) => c.w === q.w).text;
      const shown = rightText.toLowerCase() === q.w.toLowerCase() ? esc(q.w) : `${esc(rightText)}（${esc(q.w)}）`;
      const t0 = Date.now(); let hintUsed = 0, answered = false; // hintUsed：0＝なし、1＝穴あきの和訳、2＝穴のない和訳
      main().innerHTML = lessonHeader(L, 1, doneN, total) + `
        <div class="quiz">
          <div class="arena">
            <div class="enemy" id="enemy"><div class="nm${mon.boss ? ' boss' : ''}">${mon.boss ? '👑 ' : ''}${esc(mon.name)}</div>${Monsters.svg(L.n, !!S.course)}<div class="bar hp"><div style="width:${Math.round((total - doneN) / total * 100)}%"></div></div></div>
            <div class="dmg" id="dmg">-1</div>
            ${combo >= 2 ? `<div class="combo">${combo} コンボ！<small>正解で こうげき</small></div>` : ''}
            <div class="hero">🧝</div>
          </div>
          <div>
            <section class="parch scroll">
              <p class="lead">空らんに入る ことばを えらべ！</p>
              <p class="sentence">${blankHtml(q.ex)}</p>
              <div id="hint"><button class="hintbtn" id="hintBtn" disabled><span class="hring" id="hr"></span>💡 ヒントの巻物まで あと <span id="hs">10</span> 秒</button></div>
            </section>
            <div class="runes">${choices.map((c) => `<button class="choice" data-c="${esc(c.w)}">${esc(c.text)}</button>`).join('')}</div>
          </div>
        </div>
        <div class="rpg" id="fb">▶ ${mon.boss ? `${esc(reg.name)}の ボスが あらわれた！ ` : ''}正しい ことばを えらんで、${esc(mon.name)}に こうげきだ！<span class="tri">▼</span></div>`;
      bindHeader();
      // ヒントの巻物は2段階：解きはじめて10秒で ①穴あきの和訳、①を ひらいて10秒で ②穴のない和訳（全訳）
      const HINT_SEC = 10;
      let left = HINT_SEC, timer = null;
      const ring = () => { const hr = $('#hr'); if (hr) hr.style.background = `conic-gradient(var(--gold2) 0 ${(HINT_SEC - left) / HINT_SEC * 100}%, rgba(0,0,0,.15) 0)`; };
      // タイマーは、自分の問題のボタンだけを動かす（ほかの問題・画面のボタンを 早く押せるようにしない）
      const countdown = (label) => {
        clearInterval(timer); left = HINT_SEC; ring();
        const hb = $('#hintBtn'), from = Date.now(); let me = null;
        me = timer = setInterval(() => {
          if (!hb || !hb.isConnected || answered) { clearInterval(me); return; }
          left--; const hs = hb.querySelector('#hs'); if (hs) hs.textContent = left; ring();
          if (left <= 0 && Date.now() - from >= (HINT_SEC - 0.5) * 1000) { clearInterval(me); hb.disabled = false; hb.innerHTML = label; }
        }, 1000);
      };
      countdown('📜 ヒントの巻物を ひらく（和訳）');
      cleanups.push(() => clearInterval(timer));
      let hintAt = [];
      $('#hintBtn').onclick = () => {
        if (answered || hintUsed) return;
        hintUsed = 1; hintAt.push(Date.now() - t0);
        $('#hint').innerHTML = `<p class="ja">💡 ${esc(q.ex.ja)}</p><button class="hintbtn" id="hintBtn" disabled><span class="hring" id="hr"></span>💡 2つめの巻物まで あと <span id="hs">${HINT_SEC}</span> 秒</button>`;
        countdown('📜 2つめの巻物を ひらく（穴のない和訳）');
        $('#hintBtn').onclick = () => { if (answered || hintUsed !== 1) return; hintUsed = 2; hintAt.push(Date.now() - t0); $('#hint').innerHTML = `<p class="ja">💡 ${esc(q.ex.ja)}</p><p class="ja">📜 ${esc(fullJa(q.ex, q.w))}</p>`; };
      };
      main().querySelectorAll('.choice').forEach((b) => b.onclick = async () => {
        if (answered) return; answered = true; clearInterval(timer);
        const ok = b.dataset.c === q.w;
        API.record(Object.assign({ type: 'quiz', lesson: L.n, word: q.w, correct: ok, hint: hintUsed, ms: Date.now() - t0, try: q.tries + 1 }, hintAt.length ? { hintAt: hintAt.join(',') } : {}));
        main().querySelectorAll('.choice').forEach((x) => { x.disabled = true; if (x.dataset.c === q.w) x.classList.add('right'); const m = S.words[x.dataset.c] ? S.words[x.dataset.c].meaning : ''; if (m) x.insertAdjacentHTML('beforeend', `<small class="cm">${esc(m)}</small>`); }); // 答えたら、全部の選択肢に意味を出す
        main().querySelector('.runes').classList.add('answered');
        // 解答のときは、穴のない和訳（全訳）を出す。全訳がない単語は、（　　）に意味を入れて出す
        const ja = esc(fullJa(q.ex, q.w));
        if (ok) {
          combo++; doneN++; got.push(q.w); st.q1 = got; saveState(st);
          $('#enemy').classList.add('hit'); $('#dmg').classList.add('show');
          const hp = $('#enemy .hp div'); if (hp) hp.style.width = Math.round((total - doneN) / total * 100) + '%';
          $('#fb').innerHTML = `<span class="ok">⭕ ${esc(pick(CHEER.right))}</span>${combo >= 2 ? ` ${combo}コンボ！` : ''}<br><span style="font-family:var(--en)">${fullHtml(q.ex)}</span><br><span class="small">${ja}</span><span class="tri">▼</span>`;
          queue.shift();
          await nextButton($('#fb'));
        } else {
          combo = 0;
          b.classList.add('wrong');
          $('#fb').innerHTML = `<span class="ng">❌ ${esc(pick(CHEER.wrong))}</span> 正解は <b>${shown}</b>（${esc(S.words[q.w].meaning)}）<br><span style="font-family:var(--en)">${fullHtml(q.ex)}</span><br><span class="small">${ja}</span><br><span class="small">この問題は、あとで もう一度 出るぞ。</span><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px"><button class="btn small" id="ambig">🚩 えらんだ ことばも 正しいと思う</button><button class="btn" id="ok" disabled>3</button></div>`;
          // 別解がありそう：先生に知らせる（「選択肢の報告」シート）。この単語の問題では、その選択肢を もう出さない
          const picked = b.dataset.c;
          $('#ambig').onclick = () => {
            const ab = $('#ambig'); if (!ab || ab.disabled) return; ab.disabled = true; ab.textContent = '📮 先生に 知らせたぞ';
            (AMBIG[q.w] = AMBIG[q.w] || []).push(picked);
            API.record({ type: 'ambig', lesson: L.n, word: q.w, detail: { picked, en: q.ex.en || '', choices: choices.map((c) => c.w).join(',') } });
          };
          q.tries++; queue.push(queue.shift());
          const okb = $('#ok');
          for (let s = 3; s > 0; s--) { okb.textContent = String(s); await sleep(1000); }
          okb.disabled = false; okb.textContent = 'つぎへ ▶';
          await new Promise((r) => { okb.onclick = r; });
        }
        show();
      });
    };
    show();
  }

  // 発音の判定結果を、原因を調べるための短い記録にする（学習ログの「内容」に入る）
  function diag(r) {
    const d = r.decision || {};
    return { why: (d.reasons || []).map((x) => (x.type === 'pair' ? x.ph + '→' + x.heard : x.type)).join(',') || (r.silent ? 'silent' : ''), soft: (d.soft || []).map((x) => x.ph + '→' + x.heard).join(','),
      rate: d.rate, cons: d.cons, bad: d.badN, allow: d.allow, low: d.low, heard: d.heard, sec: r.res && r.res.seconds,
      score: r.assessment && r.assessment.score, codes: r.assessment && r.assessment.findings.map((f) => f.code).join(',') };
  }

  // ===== クリアしたレッスンに、もう一度取り組んだ =====
  async function replayDone(L, words, st) {
    showLoading('記録しています…');
    tickClock();
    const before = gold().coins;
    try { await API.flush(); const j = await API.call('init'); if (j.ok) S.progress = j.progress; } catch { /* 記録は あとで送る */ }
    clearState(); stopAll(); setScene('victory');
    const got = gold().coins - before;
    main().innerHTML = `<div class="celebrate"><h1>レッスン${L.n} もう一度 攻略！</h1><p class="big">🔁</p>
      <section class="parch"><div class="rw"><span class="ic">🗡️</span>${words.length}の ことばを 復習した</div>
      <div class="rw"><span class="ic">💰</span>${got > 0 ? `${got}G 手に入れた！` : 'ゴールドは もらえなかった（1日の回数を こえたか、記録を 送っている途中）'}（もっているゴールド：${gold().coins}G）</div></section>
      <button class="gbtn" id="home">🏘️ 村へ もどる</button></div>`;
    $('#home').onclick = showHome;
  }

  // ===== ガチャ =====
  // 例文の 穴のない和訳（全訳）。全訳がないときは、（　　）に意味を入れる
  function fullJa(ex, w) { return ex.full || String(ex.ja || '').replace('（　　）', `（${S.words[w] ? S.words[w].meaning : ''}）`); }

  // ---------- 取り戻した単語（終わったレッスンの単語・意味・例文・和訳の一覧。レッスンが終わるごとに増える） ----------
  // ---------- ギルドマスターからの通達（お知らせ。先生から生徒へ。生徒からは送れない） ----------
  const READ_KEY = 'notice-read';
  const readIds = () => { try { return JSON.parse(localStorage.getItem(READ_KEY) || '[]') || []; } catch { return []; } };
  const markRead = (ids) => { try { localStorage.setItem(READ_KEY, JSON.stringify([...new Set(readIds().concat(ids))].slice(-200))); } catch { /* なし */ } };
  const unreadN = () => { const r = readIds(); return (S.notices || []).filter((n) => !r.includes(n.id)).length; };
  // 本文：改行はそのまま、URL はリンクに
  const letterBody = (t) => esc(t).replace(/https?:\/\/[^\s<>"']+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`).replace(/\n/g, '<br>');
  const letterDate = (at) => { if (!at) return ''; const d = new Date(at); return `${d.getMonth() + 1}月${d.getDate()}日`; };
  // 掲示板に貼られた通達（羊皮紙・画びょう・封蝋）
  const letterHtml = (n, isNew, k = 0) => `<article class="decree${isNew ? ' new' : ''}" style="--tilt:${[-1.2, 0.9, -0.6, 1.3, -0.9][k % 5]}deg">
      <span class="pin"></span>${isNew ? '<span class="dc-new">新着</span>' : ''}
      <div class="dc-kind">― 通 達 ―</div>
      <h3 class="dc-t">${esc(n.title || 'ギルドマスターより')}</h3>
      <div class="dc-b">${letterBody(n.body)}</div>
      <div class="dc-f"><span class="dc-d">${n.at ? letterDate(n.at) + ' 発布' : ''}</span><span class="dc-sign">冒険者ギルド ギルドマスター</span><span class="seal">印</span></div>
    </article>`;
  function letterPopup() {
    const r = readIds(), list = (S.notices || []).filter((n) => !r.includes(n.id));
    if (!list.length) return;
    const ov = document.createElement('div'); ov.className = 'lt-ov';
    ov.innerHTML = `<div class="guild-pop"><div class="gp-crest">⚔️🛡️⚔️</div><h2>ギルドマスターから<br>通達が とどいた！</h2>
      <div class="gp-list">${list.slice(0, 5).map((n, k) => letterHtml(n, true, k)).join('')}</div>
      ${list.length > 5 ? `<p class="small center-t">ほか ${list.length - 5}件は ギルドの掲示板で 読めます。</p>` : ''}
      <button class="gbtn" id="ltClose">承知した！</button></div>`;
    document.body.appendChild(ov);
    ov.querySelector('#ltClose').onclick = () => { markRead(list.slice(0, 5).map((n) => n.id)); ov.remove(); const b = $('#toMsg .badge'); if (b) { const k = unreadN(); if (k) b.textContent = k; else b.remove(); } };
  }
  async function showLetters() {
    stopAll(); setScene('night');
    const draw = () => {
      const r = readIds(), list = S.notices || [];
      main().innerHTML = `
        <div class="lhead"><button class="back" id="home">← 村へ</button><span class="ttl">ギルドマスターからの通達</span><span class="cnt">${list.length}件</span></div>
        <section class="guild">
          <div class="guild-sign"><span class="gs-sw">⚔️</span><div><div class="gs-name">冒険者ギルド</div><div class="gs-sub">掲 示 板</div></div><span class="gs-sw">⚔️</span></div>
          <div class="board">${list.length ? list.map((n, k) => letterHtml(n, !r.includes(n.id), k)).join('') : '<p class="board-empty">いまは 通達は 出ていない。<br>冒険を つづけよ！</p>'}</div>
          <p class="guild-note">※ 通達に 返信は できません。こまったときは、学校で 先生に 相談しよう。</p>
        </section>`;
      $('#home').onclick = showHome;
      markRead(list.map((n) => n.id));
    };
    draw();
    try { const j = await API.call('notices', {}, { tries: 1 }); if (j.ok) { const was = JSON.stringify(S.notices); S.notices = j.notices || []; if (JSON.stringify(S.notices) !== was && $('.board')) draw(); } } catch { /* 電波がないときは、前に読みこんだ分だけ */ }
  }


  function showWordbook(open) {
    stopAll(); setScene('night');
    const done = Object.values(S.progress.lessons || {}).filter((L) => L.done && L.words && L.words.length).sort((a, b) => b.n - a.n);
    const total = done.reduce((s, L) => s + L.words.length, 0);
    const openN = open || (done[0] && done[0].n);
    const wordHtml = (w) => {
      const W = S.words[w]; if (!W) return '';
      const exs = (W.ex || []).filter((e) => e.en);
      return `<div class="wb-w" data-q="${esc((w + ' ' + W.meaning).toLowerCase())}">
        <div class="wb-h"><b>${esc(w)}</b><button class="btn small" data-say="${esc(w)}" aria-label="${esc(w)}を聞く">🔊</button><span class="wb-m">${esc(W.meaning)}</span></div>
        ${exs.map((e) => `<div class="wb-ex"><p class="en">${fullHtml(e)}<button class="say2" data-say="${esc(e.en)}" aria-label="例文を聞く">🔊</button></p><p class="ja">${esc(fullJa(e, w))}</p></div>`).join('')}
      </div>`;
    };
    main().innerHTML = `
      <div class="lhead"><button class="back" id="home">← 村へ</button><span class="ttl">📖 取り戻した単語</span><span class="cnt">${total}語</span></div>
      <section class="parch wbook">
        ${done.length ? `<input type="search" id="wbq" class="wb-q" placeholder="🔍 英単語・意味で さがす" autocomplete="off" autocapitalize="off" spellcheck="false">
          <p class="small muted" id="wbn"></p>
          ${done.map((L) => `<details class="wb-l" data-n="${L.n}" ${L.n === openN ? 'open' : ''}><summary>レッスン${L.n}　${esc(region(L.n).ic + ' ' + region(L.n).name)}<small>（${L.words.length}語）</small></summary>${L.words.map(wordHtml).join('')}</details>`).join('')}`
        : '<p class="center-t">まだ 取り戻した ことばは ない。<br>レッスンを 1つ クリアすると、ここに ことばが 集まっていくぞ！</p>'}
      </section>`;
    $('#home').onclick = showHome;
    main().querySelectorAll('[data-say]').forEach((b) => b.onclick = () => { Rec.audioCtx(); Voice.speak(b.dataset.say); });
    const q = $('#wbq');
    if (q) q.oninput = () => {
      const v = q.value.trim().toLowerCase(); let hit = 0;
      main().querySelectorAll('.wb-l').forEach((d) => {
        let n = 0; d.querySelectorAll('.wb-w').forEach((x) => { const ok = !v || x.dataset.q.includes(v); x.hidden = !ok; if (ok) n++; });
        d.hidden = v && !n; if (v) d.open = n > 0; hit += n;
      });
      $('#wbn').textContent = v ? `${hit}語 見つかった` : '';
    };
  }

  // アイテムの説明：撃退ラインは「設定」シートの値で出す（例：15問中10問 → 8問）
  function itemDesc(it) {
    const c = lastConfig(), n = c.popN || 15, pass = c.popPass || 10;
    return it.desc.replace('{POP}', `${n}問中${pass}問 → ${Math.max(1, pass - 2)}問`);
  }
  function showGacha() {
    stopAll(); setScene('night');
    const g = gold(), cost = g.cost || 110, can = g.coins >= cost;
    main().innerHTML = `
      <div class="lhead"><button class="back" id="home">← 村へ</button><span class="ttl">🎰 ガチャ</span><span class="cnt"></span></div>
      <div class="two">
        <section class="parch gacha">
          <div class="chest" id="chest">🎁</div>
          <p class="coins">💰 ${g.coins}G <span class="small">／ 1回 ${cost}G</span></p>
          <button class="gbtn" id="spin" ${can ? '' : 'disabled'}>🎰 ガチャを まわす（${cost}G）</button>
          ${can ? '' : `<p class="small">あと ${cost - g.coins}G たまると まわせる。レッスンを クリアしよう！</p>`}
          <div id="got"></div>
          <div class="earn small"><b>ゴールドの もらいかた</b><br>
            レッスンを クリア：+${(S.config && S.config.goldClear) || 10}G ／ クリアした レッスンに もう一度（2ステップ以上）：+${(S.config && S.config.goldReplay) || 5}G（1日${(S.config && S.config.goldReplayMax) || 2}回まで）<br>
            ログイン：+${(S.config && S.config.goldLogin) || 2}G（1日1回）／ 5日 続けて ログイン：+${(S.config && S.config.goldStreak) || 5}G</div>
        </section>
        <section class="parch">
          <h2 style="font-family:var(--title);margin:0 0 8px">🎒 もちもの</h2>
          ${Object.keys(ITEMS).map((k) => { const it = ITEMS[k]; return `<div class="itemrow"><span class="iic">${it.ic}</span><div><b>${it.name}</b> <span class="rare r-${it.rare}">${it.rare}・${it.rate}%</span> <span class="cnt2">× ${(g.items && g.items[k]) || 0}</span><div class="small">${itemDesc(it)}</div></div></div>`; }).join('')}
          <p class="small muted">アイテムは、抜き打ちテストの ドラゴンが あらわれたときに 使える。</p>
          <button class="btn small" id="guide">📜 勇者の手引きを 見る</button>
        </section>
      </div>`;
    $('#home').onclick = showHome;
    $('#guide').onclick = () => Guide.open(lastConfig());
    $('#spin').onclick = async () => {
      $('#spin').disabled = true; $('#chest').classList.add('shake'); $('#got').innerHTML = '';
      let j;
      try { j = await API.call('gacha'); } catch (e) { U.toast(e.message); $('#spin').disabled = false; $('#chest').classList.remove('shake'); return; }
      await sleep(1200);
      if (j.progress) S.progress = j.progress;
      if (!j.ok) { U.toast(j.error); return showGacha(); }
      const it = ITEMS[j.item];
      showGacha();
      $('#chest').textContent = it.ic; $('#chest').classList.add('pop', 'r-' + it.rare);
      $('#got').innerHTML = `<div class="gotbox r-${it.rare}"><span class="rare r-${it.rare}">${it.rare}</span> <b>${it.name}</b> を 手に入れた！<div class="small">${itemDesc(it)}</div></div>`;
    };
  }

  // ===== 判定用AIの準備（初回だけ） =====
  // ダウンロードの部品（レッスンの前・村・設定・開始前の画面で使う）。done：終わったら呼ぶ
  const DL_HTML = `<p>初回だけ、約116MBを ダウンロードします。<b>Wi-Fi（または データ使用量が 無制限の回線）</b>で 行ってください。</p>
    <p class="small">途中で 電波が 切れたり、画面を 閉じたりすると、最初から やり直しに なります。終わるまで この画面の ままに しておいてください。</p>
    <button class="gbtn" id="dl">ダウンロードする</button>
    <div class="bar xp" id="dlp" hidden style="margin-top:12px"><div style="width:0"></div></div><p class="small" id="dlm"></p>`;
  function bindDownload(done) {
    $('#dl').onclick = async () => {
      $('#dl').disabled = true; $('#dlp').hidden = false;
      try {
        const jw = await Voice.wordInfo('apple');
        await PronJudge.judge(new Float32Array(16000), jw, (p) => {
          if (p.phase === 'download') { $('#dlp div').style.width = Math.round(p.got / p.total * 100) + '%'; $('#dlm').textContent = `${Math.round(p.got / 1048576)} / ${Math.round(p.total / 1048576)}MB`; }
          else if (p.phase === 'prepare') $('#dlm').textContent = '準備中…';
        });
        done();
      } catch (e) { $('#dlm').textContent = e.message; $('#dl').disabled = false; }
    };
  }
  // 村・設定・開始前の画面に出す「発音AIの準備」（まだ端末にないときだけ）
  async function fillAiPrep(el, after) {
    if (!el || await Voice.modelReady() || !el.isConnected) return; // 調べている間に 画面が変わったときは 何もしない
    el.innerHTML = `<section class="parch aiprep"><h2>🎙️ 発音判定のAIを 準備しよう</h2>${DL_HTML}</section>`;
    bindDownload(() => { el.innerHTML = '<section class="parch aiprep"><h2>✅ 発音判定のAIを 準備できた！</h2><p>この端末に 保存したので、次からは すぐ 使えます。</p></section>'; if (after) after(); });
  }
  // 使える期間の前・あと（例：12/16より前、1/14のあと）
  function showClosed(msg) {
    setScene('night');
    main().innerHTML = `<div class="loading"><div class="parch" style="max-width:600px;margin:0 auto;font-family:var(--body)"><p style="font-size:44px;margin:0">🏰</p><p>${esc(msg)}</p>
      <button class="btn" id="retry">もう一度 ためす</button></div><div id="aiPrep" style="max-width:600px;margin:16px auto 0"></div></div>`;
    $('#retry').onclick = start;
    fillAiPrep($('#aiPrep'));
  }
  async function ensureModel(L, step) {
    if (await Voice.modelReady()) return true;
    return new Promise((resolve) => {
      setScene('night');
      main().innerHTML = lessonHeader(L, step) + `<section class="parch" style="text-align:center;max-width:640px;margin:20px auto">
        <p style="font-size:56px;margin:0">🎙️</p><h2 style="font-family:var(--title)">発音判定のAIを 準備します</h2>
        ${DL_HTML}</section>`;
      bindHeader();
      bindDownload(() => resolve(true));
    });
  }

  // マイクが使えないときは先に進めない
  function micBlocked(L, step, msg) {
    return new Promise((resolve) => {
      setScene('night');
      main().innerHTML = lessonHeader(L, step) + `<section class="parch" style="text-align:center;max-width:640px;margin:20px auto"><p style="font-size:56px;margin:0">🎤🚫</p>
        <h2 style="font-family:var(--title)">マイクを オンにしてください</h2><p>${esc(msg || '')}</p>
        <p class="small">このステップは、声を出さないと 先に進めません。iPadの「設定」→ このアプリ（またはChrome）→「マイク」をオンにしてから、下のボタンを押してください。</p>
        <button class="gbtn" id="again">もう一度ためす</button></section>`;
      bindHeader();
      $('#again').onclick = resolve;
    });
  }

  // ===== ステップ2：詠唱（発音） =====
  async function stepPron(L, words, st, next) {
    await ensureModel(L, 2);
    setScene('night');
    const list = words.slice(), gen = GEN;
    let i = st.sub || 0, page = 0;
    const showWord = async () => {
      if (gen !== GEN) return;
      const pg = ++page, alive = () => pg === page && gen === GEN; // この単語の画面が まだ出ているか
      if (i >= list.length) return next();
      st.sub = i; saveState(st);
      const w = list[i], info = await Voice.wordInfo(w);
      if (!alive()) return;
      let passes = 0, tries = 0, busy = false;
      const NEED = Math.max(1, Number((S.config && S.config.pronNeed) || 1)); // 合格に必要な回数（「設定」シートで変えられる）
      main().innerHTML = lessonHeader(L, 2, i, list.length) + `
        <div class="two">
          <section class="parch wordcard">
            <p class="small muted" style="font-weight:700">お手本を 聞いたあと、続けて 唱えよ（${NEED}回 合格で 次へ）</p>
            <p class="word">${esc(w)}</p>
            <p class="meaning">${esc(S.words[w].meaning)}</p>
            ${info && info.ipa ? `<p class="ipa">${esc(/^\//.test(info.ipa) ? info.ipa : `/${info.ipa}/`)}</p>` : ''}
            <div class="stars2" id="dots">${'<span>⭐</span>'.repeat(NEED)}</div>
            <button class="gbtn" id="say">🔊 聞いて 唱える</button>
            <button class="btn small" id="listen">🔊 お手本だけ 聞く</button>
            <div class="meter"><div id="lv"></div></div>
          </section>
          <div>
            <div class="rpg" id="msg">▶ 「聞いて 唱える」を 押すと、お手本のあとに 録音が 始まるぞ。<span class="tri">▼</span></div>
            <div class="parch" id="resWrap" hidden><div id="res"></div></div>
            <div id="skip" class="center-t"></div>
          </div>
        </div>`;
      bindHeader();
      const dots = () => { $('#dots').innerHTML = Array.from({ length: NEED }, (_, k) => k).map((k) => `<span class="${k < passes ? 'on' : ''}">⭐</span>`).join(''); };
      $('#listen').onclick = () => { Rec.audioCtx(); Voice.speak(w); };
      const showSkip = () => {
        if (!alive() || $('#skipBtn')) return;
        $('#skip').innerHTML = '<p class="small muted">3回 ためしても 合格できなかったら、先に 進んでよいぞ。</p><button class="btn" id="skipBtn">この単語は 次へ進む ▶</button>';
        $('#skipBtn').onclick = () => { if (!alive()) return; page++; API.record({ type: 'pron', lesson: L.n, word: w, tries, skipped: true }); i++; showWord(); };
      };
      $('#say').onclick = async () => {
        if (busy || !alive()) return; busy = true; Rec.audioCtx();
        const sayBtn = $('#say'); sayBtn.disabled = true;
        try {
          $('#msg').innerHTML = '🔊 お手本を 聞くのじゃ…';
          await Voice.speak(w);
          if (!alive()) return; // 判定の途中で 次の単語・次のステップへ進んだときは、ここで終わり
          $('#msg').innerHTML = '…マイクを 準備中…（まだ 言わないで）';
          const rec = await Voice.listen({ maxMs: 3500, onStart: () => { if (alive()) $('#msg').innerHTML = '<span class="go">🔴 どうぞ！ 今 唱えよ！</span>'; }, onLevel: (v) => { const el = alive() && $('#lv'); if (el) el.style.width = Math.round(v * 100) + '%'; } });
          if (!alive()) return;
          $('#lv').style.width = '0';
          $('#msg').innerHTML = '…判定中…';
          const r = await Voice.judge(rec.blob, w, 'strict');
          if (!alive()) return;
          tries++;
          $('#res').innerHTML = r.html; $('#resWrap').hidden = false;
          if (!r.pass && r.decision && r.decision.reasons) API.record({ type: 'pronTry', lesson: L.n, word: w, detail: diag(r) });
          if (r.pass) { passes++; $('#msg').innerHTML = `<span class="ok">⭕ 合格！</span> ちゃんと「<b>${esc(w)}</b>」に 聞こえたぞ。<span class="tri">▼</span>`; }
          else { const b = r.assessment && r.assessment.findings.find((f) => f.level === 'block'); $('#msg').innerHTML = `<span class="ng">おしい！</span><br>${(b && b.msg) || r.advice || 'もう一度 言ってみよう。'}<span class="tri">▼</span>`; }
          dots();
          if (passes >= NEED) {
            API.record({ type: 'pron', lesson: L.n, word: w, tries, pass: true });
            $('#say').disabled = true; busy = true;
            await nextButton($('#skip'), i + 1 < list.length ? 'つぎの 単語へ ▶' : 'つぎへ ▶');
            if (!alive()) return;
            busy = false; page++; i++; return showWord();
          }
          if (tries - passes >= 3) showSkip(); // 3回 言っても 合格できないときは、先に進める（もう一度 ためしてもよい）
        } catch (e) {
          if (!alive()) return;
          if (e && e.mic) { await micBlocked(L, 2, e.message); if (gen === GEN) { page++; showWord(); } return; }
          $('#msg').textContent = e.message;
          // 判定そのものが動かないとき（メモリ不足など）も、不合格と同じに数える。準備ができないときは、すぐ先に進める
          tries++; API.record({ type: 'pronTry', lesson: L.n, word: w, detail: { why: '判定エラー', err: String(e.raw || e.message).slice(0, 200) } });
          if (e.judgeError || tries - passes >= 3) showSkip();
        } finally { busy = false; const b = $('#say'); if (b) b.disabled = false; }
      };
    };
    showWord();
  }

  // 「つぎへ」ボタンを出して、押されるまで待つ（勝手に進まないように）
  function nextButton(el, label = 'つぎへ ▶') {
    return new Promise((res) => {
      const b = document.createElement('div'); b.className = 'nextrow';
      b.innerHTML = `<button class="gbtn small-g" id="nextBtn">${label}</button>`;
      el.appendChild(b);
      $('#nextBtn').onclick = () => { b.remove(); res(); };
      b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  // ===== ステップ3：刻印（書く練習：先に単語を言ってから書く × 4回） =====
  // 流れ：「単語を言う」ボタン → 録音 → 合格したら石版が使えるようになる → 書く → 「きざめた！」
  // 2回：1回目はお手本を見て書く、2回目はお手本なし（どちらもAIで文字の判定はしない）
  // 石版の道具（1画もどす・消しゴム・全部消す）
  const TOOLS = '<div class="row hw-tools"><button class="btn small" id="undo">↩︎ 1画もどす</button><button class="btn small" id="eraser">🩹 消しゴム</button><button class="btn small" id="clr">🧽 全部消す</button></div>';
  function bindTools(boxes) {
    const er = $('#eraser');
    const setEr = (on) => { boxes.setEraser(on); er.classList.toggle('on', on); er.textContent = on ? '✏️ ペンにもどす' : '🩹 消しゴム'; };
    $('#undo').onclick = () => boxes.undo();
    $('#clr').onclick = () => { boxes.clear(); setEr(false); };
    er.onclick = () => setEr(!boxes.erasing);
    return setEr;
  }
  async function stepWrite(L, words, st, next) {
    await ensureModel(L, 3);
    setScene('night');
    const list = words.slice(), gen = GEN;
    let i = st.sub || 0, page = 0;
    const REPS = 2;
    const showWord = (rep) => {
      if (gen !== GEN) return;
      const pg = ++page, alive = () => pg === page && gen === GEN; // この画面が まだ出ているか
      if (i >= list.length) return next();
      st.sub = i; saveState(st);
      const w = list[i], hidden = rep > 1;
      let busy = false, spoke = false, fails = 0;
      main().innerHTML = lessonHeader(L, 3, i, list.length) + `
        <section class="parch" style="text-align:center">
          <p class="small muted" style="font-weight:700">まず 単語を 声に出して 言い、そのあと 石版に 1文字ずつ きざめ（${rep} / ${REPS}回目）</p>
          <div class="reps">${Array.from({ length: REPS }, (_, k) => `<span class="${k < rep - 1 ? 'on' : k === rep - 1 ? 'cur' : ''}"></span>`).join('')}</div>
          <p class="meaning">${esc(S.words[w].meaning)}</p>
          ${hidden ? '<p class="word hiddenw">？？？</p><p class="small muted">お手本は 隠れている。思い出して 言って、きざめ！</p>' : `<p class="word model">${esc(w)}</p>`}
          <div class="wstep" id="sayStep">
            <span class="wnum">①</span>
            <button class="gbtn" id="say2">🎙️ 単語を 言う</button>
            <button class="btn small" id="hear">🔊 お手本</button>
            <div class="meter"><div id="lv"></div></div>
            <div id="sayskip"></div>
          </div>
          <div class="wstep locked" id="writeStep">
            <span class="wnum">②</span>
            <div id="boxes"></div>
            ${TOOLS}
            <button class="gbtn" id="done" disabled>✍️ きざめた！</button>
          </div>
          <div id="res"></div>
        </section>
        <div class="rpg" id="msg">▶ まず「単語を 言う」を 押して、単語を 声に出すのじゃ。${hidden ? '' : 'お手本を 見ながらで よいぞ。'}<span class="tri">▼</span></div>
        <div id="nextArea" class="center-t"></div>`;
      bindHeader();
      const fixed = {}; w.split('').forEach((ch, k) => { if (!/[a-z]/i.test(ch)) fixed[k] = ch; }); // 2語以上の表現：語と語の間・ハイフンなどは書かなくてよいマス
      const boxes = new HW.Boxes($('#boxes'), { count: w.length, fixed, disabled: true, onStroke: () => { $('#done').disabled = false; } });
      cleanups.push(() => boxes.destroy());
      const setEr = bindTools(boxes);
      $('#hear').onclick = () => { Rec.audioCtx(); Voice.speak(w); };
      const unlock = (msg, label) => {
        spoke = true; $('#sayskip').innerHTML = '';
        $('#sayStep').classList.add('done'); $('#say2').disabled = true; if (label) $('#say2').textContent = label;
        $('#writeStep').classList.remove('locked'); boxes.opt.disabled = false;
        $('#msg').innerHTML = msg + '<span class="tri">▼</span>';
        $('#writeStep').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
      const sayOn = () => { // 3回 言っても 聞き取ってもらえないときは、書くほうへ 進める（もう一度 言ってもよい）
        if (!alive() || $('#sayOn') || spoke) return;
        $('#sayskip').innerHTML = '<p class="small muted">3回 ためしても だめなら、先に 進んでよいぞ。</p><button class="btn small" id="sayOn">✍️ 書くほうへ 進む</button>';
        $('#sayOn').onclick = () => { if (spoke || !alive()) return; API.record({ type: 'write', lesson: L.n, word: w, rep, pronOk: false, pronSkip: true }); unlock('▶ 声は あとで また 練習しよう。石版に きざむのじゃ。'); };
      };
      // ① 単語を言う
      $('#say2').onclick = async () => {
        if (busy || spoke || !alive()) return; busy = true; Rec.audioCtx();
        $('#say2').disabled = true;
        try {
          $('#msg').innerHTML = '…マイクを 準備中…（まだ 言わないで）';
          const rec = await Voice.listen({ maxMs: 3500, onStart: () => { if (alive()) $('#msg').innerHTML = '<span class="go">🔴 どうぞ！ 今 言おう！</span>'; }, onLevel: (v) => { const el = alive() && $('#lv'); if (el) el.style.width = Math.round(v * 100) + '%'; } });
          if (!alive()) return; // 判定の途中で 画面が変わったときは、ここで終わり
          $('#lv').style.width = '0';
          $('#msg').innerHTML = '…判定中…';
          const pr = await Voice.judge(rec.blob, w, 'loose');
          if (!alive()) return;
          if (!pr.pass) {
            API.record({ type: 'pronTry', lesson: L.n, word: w, detail: Object.assign(diag(pr), { step: 'write' }) });
            $('#msg').innerHTML = `<span class="ng">${pr.silent ? '声が 聞こえなかったぞ。' : '単語が 聞き取れなかったぞ。'}</span><br>お手本を 聞いて、もう一度 言ってみよう。<span class="tri">▼</span>`;
            API.record({ type: 'write', lesson: L.n, word: w, rep, pronOk: false });
            $('#say2').disabled = false; busy = false;
            // 3回 言っても 聞き取ってもらえないときは、書くほうへ 進める（もう一度 言ってもよい）
            if (++fails >= 3) sayOn();
            return;
          }
          unlock(`<span class="ok">⭕ 聞こえたぞ！</span> つぎは 石版に きざむのじゃ。`, '⭕ 言えた！');
        } catch (e) {
          if (!alive()) return;
          if (e && e.mic) { await micBlocked(L, 3, e.message); if (gen === GEN) showWord(rep); return; }
          $('#msg').textContent = e.message; $('#say2').disabled = false;
          // 判定そのものが動かないとき（メモリ不足など）も、だめだった1回に数える。準備ができないときは、すぐ書くほうへ進める
          API.record({ type: 'pronTry', lesson: L.n, word: w, detail: { why: '判定エラー', err: String(e.raw || e.message).slice(0, 200), step: 'write' } });
          if (++fails >= 3 || e.judgeError) sayOn();
        } finally { busy = false; }
      };
      // ② 書いて「きざめた！」
      $('#done').onclick = async () => {
        if (!spoke || !alive() || !boxes.hasInk()) return;
        $('#done').disabled = true; boxes.opt.disabled = true;
        setEr(false);
        if (!hidden) {
          // 1回目：文字の判定はしない（お手本を見て書いた字なので、本人の手本として覚える）
          const learned = boxes.learnFrom(w);
          $('#msg').innerHTML = '<span class="ok">⭕ OK！</span> きざめたぞ。<span class="tri">▼</span>';
          API.record({ type: 'write', lesson: L.n, word: w, rep, pronOk: true, letterOk: null, learned });
        } else {
          // 2回目：AIでは判定せず、正解を見せて、自分で確かめる
          $('#msg').innerHTML = `正しく 書けたかな？ 正解は <b class="enw">${esc(w)}</b> じゃ。自分の 石版と くらべてみよう。<span class="tri">▼</span>`;
          const again = await new Promise((res) => {
            $('#nextArea').innerHTML = '<div class="nextrow"><button class="btn" id="redo">🧽 書き直す</button><button class="gbtn" id="okw">⭕ 正しく 書けた！</button></div>';
            $('#redo').onclick = () => res(true); $('#okw').onclick = () => res(false);
            $('#okw').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          });
          if (!alive()) return;
          $('#nextArea').innerHTML = '';
          API.record({ type: 'write', lesson: L.n, word: w, rep, pronOk: true, letterOk: null, self: again ? 'redo' : 'ok' });
          if (again) {
            boxes.clear(); boxes.opt.disabled = false; $('#done').disabled = true;
            $('#msg').innerHTML = '▶ もう一度 きざむのじゃ（声は もう 合格しているぞ）。<span class="tri">▼</span>';
            return;
          }
          $('#msg').innerHTML = '<span class="ok">⭕ よし！</span> 見ないで きざめたな！<span class="tri">▼</span>';
        }
        await nextButton($('#nextArea'), rep < REPS ? 'つぎへ ▶' : (i + 1 < list.length ? 'つぎの 単語へ ▶' : 'つぎへ ▶'));
        if (!alive()) return;
        if (rep < REPS) showWord(rep + 1); else { i++; showWord(1); }
      };
    };
    showWord(1);
  }

  // ===== 書きのテストの共通部分（レッスンの試練・抜き打ちテスト・最終試験） =====
  // opt：{ words, top(i, n, results)：上に出すHTML, lead(i, n)：説明, footer(results)：下の吹き出し,
  //        reveal：'answer'（正解を見せる）/'mark'（○×だけ）, record(word, ok, read, timeout, left), onHit(ok), done(results) }
  // 試練・抜き打ち・最終試験の 答え方（手書き／タイピング）。端末に おぼえておく。ステップ3（刻印）は いつも手書き
  const inputMode = () => { try { return localStorage.getItem('app-input-mode') === 'type' ? 'type' : 'hw'; } catch { return 'hw'; } };
  const setInputMode = (m) => { try { localStorage.setItem('app-input-mode', m); } catch { /* なし */ } };
  function writingTest(opt) {
    const maxLen = Math.max(...opt.words.map((w) => w.length));
    const boxCount = Math.min(22, maxLen + 2); // 文字数が分からないよう、マスは多めに（2語以上の表現は、語と語の間を1マス空けて書く）
    const results = (opt.saved || []).filter((r) => opt.words.includes(r.w)).slice(0, opt.words.length); // 途中から再開
    let qi = results.length;
    const ask = () => {
      if (qi >= opt.words.length) return opt.done(results);
      const w = opt.words[qi], limit = 15 + 3 * w.length;
      const given = givenOf(w); // 似た意味で 同じ最初の文字の 別の単語がある単語は、2文字目も見せる
      let left = limit, done = false, wentAway = false, picking = false, typing = false, ttimer = null, triedRead = false;
      main().innerHTML = opt.top(qi, opt.words.length, results) + `
        <section class="parch" style="text-align:center">
          <p class="small muted" style="font-weight:700">${opt.lead(qi, opt.words.length)}</p>
          <p class="meaning big">${esc(S.words[w].meaning)}</p>
          <div class="fuse">⏳<span class="line"><div id="tb"></div></span><span id="sec">のこり ${limit}秒</span></div>
          <div class="imode" id="imode"><button data-m="hw">✍️ 手書き</button><button data-m="type">⌨️ タイピング</button></div>
          <div id="boxes"></div>
          ${TOOLS}
          ${given.length > 1 ? '<p class="small muted">💡 似た意味の 別の単語と まぎれないよう、2文字目も きざんである</p>' : ''}
          <p class="small muted" id="hwnote">使わない マスは 空けておこう。${/ /.test(w) ? '2語以上の ことばは、語と語の 間を 1マス 空けよう。' : ''}${/[-']/.test(w) ? '記号（ハイフンなど）は きざんである。' : ''}</p>
          <button class="gbtn" id="ans">⚔️ きざむ（答える）</button>
          <div id="pick"></div>
        </section>
        <div class="rpg" id="res">${opt.footer(results)}<span class="tri">▼</span></div>`;
      bindHeader();
      const tfixed = given.length > 1 ? { 1: given[1] } : {};
      w.split('').forEach((ch, k) => { if (k > 0 && ch !== ' ' && !/[a-z]/i.test(ch)) tfixed[k] = ch; }); // ハイフン・アポストロフィは きざんである
      const boxes = new HW.Boxes($('#boxes'), { count: boxCount, prefilled: w[0], fixed: tfixed });
      const away = () => { if (document.hidden && !done && !leaveOk()) wentAway = true; };
      document.addEventListener('visibilitychange', away);
      let timer = null;
      const startHw = () => {
        clearInterval(timer);
        timer = setInterval(() => {
          if (picking) return; // 選んでいる間は、時間を止める
          left -= 0.25;
          const tb = $('#tb'); if (tb) { tb.style.width = Math.max(0, left / limit * 100) + '%'; tb.className = left < 5 ? 'low' : ''; }
          const sc = $('#sec'); if (sc) sc.textContent = `のこり ${Math.max(0, Math.ceil(left))}秒`;
          if (left <= 0) { if (!wentAway && (boxes.hasInk() || triedRead)) startTyping('timeout'); else finish(true); }
        }, 250);
      };
      cleanups.push(() => { clearInterval(timer); clearInterval(ttimer); document.removeEventListener('keydown', onKey); boxes.destroy(); document.removeEventListener('visibilitychange', away); });
      // 時間いっぱい使っても答えられなかった（字を書いたのに 正しく読み取ってもらえなかった）とき：アプリの中のキーボードで打ちこんで答える
      // iPad の予測変換・自動修正・スペルチェックが働かないよう、ふつうの入力欄は使わない（文字ボタン か 外付けキーボードの1文字ずつ）
      // kind：'choice'＝生徒がタイピングを選んだ（時間は 手書きの のこり時間と 10＋2×文字数秒の 短いほう）／'timeout'＝手書きで時間切れ（あらためて 10＋2×文字数秒）
      let typed = '', onKey = () => {}, typeKind = '';
      const startTyping = (kind) => {
        if (typing || done) return;
        typing = true; typeKind = kind; clearInterval(timer); boxes.opt.disabled = true; setEr(false);
        $('#ans').style.display = 'none'; $('.hw-tools').style.display = 'none';
        if (kind === 'timeout') $('#imode').style.display = 'none'; else { $('#boxes').style.display = 'none'; $('#hwnote').style.display = 'none'; markMode('type'); }
        typed = given;
        const limitT = kind === 'timeout' ? 10 + 2 * w.length : Math.min(left, 10 + 2 * w.length); let tleft = limitT;
        { const sc = $('#sec'); if (sc) sc.textContent = `のこり ${Math.ceil(tleft)}秒`; const tb = $('#tb'); if (tb) { tb.style.width = '100%'; tb.className = ''; } }
        const KR = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
        $('#pick').innerHTML = `<p class="pickq">${kind === 'timeout' ? '⌨️ 時間切れ！ 字が うまく 読み取られなかったなら、打ちこんで 答えよう' : '⌨️ 打ちこんで 答えよう'}</p>
          <p class="small muted">のこり <b id="tsec">${Math.ceil(limitT)}</b>秒 ｜ ${given.length > 1 ? '最初の2文字' : '最初の文字'}は 入っている</p>
          <div class="typed" id="typed"></div>
          <div class="kbd">${KR.map((r, k) => `<div class="kr">${k === 2 ? '<button class="key shift" data-c="SHIFT" aria-label="大文字">⇧</button>' : ''}${r.split('').map((c) => `<button class="key" data-c="${c}">${c}</button>`).join('')}${k === 2 ? '<button class="key" data-c="-">-</button>' : ''}</div>`).join('')}
            <div class="kr"><button class="key wide" data-c=" ">空白</button><button class="key wide" data-c="BS">⌫ 1文字 消す</button><button class="gbtn" id="tok">⚔️ 答える</button></div></div>`;
        // ⇧：押すと大文字（もう一度 押すと小文字にもどる）。ハイフン・空白も打てる（正解かどうかは、文字だけで比べる）
        let upper = false;
        const setUpper = (on) => { upper = on; $('#pick').querySelectorAll('.key').forEach((b) => { const c = b.dataset.c; if (/^[a-z]$/.test(c)) b.textContent = on ? c.toUpperCase() : c; }); const sh = $('#pick .shift'); if (sh) sh.classList.toggle('on', on); };
        const show = () => { $('#typed').innerHTML = `<span>${esc(typed)}</span><span class="caret"></span>`; };
        const press = (c) => {
          if (done) return;
          if (c === 'SHIFT') return setUpper(!upper);
          if (c === 'BS') { if (typed.length > given.length) typed = typed.slice(0, -1); } else if (typed.length < 30) typed += /^[a-z]$/.test(c) && upper ? c.toUpperCase() : c;
          show();
        };
        $('#pick').querySelectorAll('.key').forEach((b) => { b.onclick = () => press(b.dataset.c); });
        // 外付けキーボード：大文字（Shift）・ハイフン・空白もそのまま
        onKey = (e) => { if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return; if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); if (typed.length < 30 && !done) { typed += e.key; show(); } } else if (e.key === '-' || e.key === ' ') { e.preventDefault(); press(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); press('BS'); } else if (e.key === 'Enter') { e.preventDefault(); $('#tok').click(); } };
        document.addEventListener('keydown', onKey);
        $('#tok').onclick = () => { if (HW.letters(typed).length > HW.letters(given).length) finish(false, typed.trim(), [], true); };
        show();
        ttimer = setInterval(() => {
          tleft -= 0.25; const el = $('#tsec'); if (el) el.textContent = Math.max(0, Math.ceil(tleft)); const sc = $('#sec'); if (sc) sc.textContent = `のこり ${Math.max(0, Math.ceil(tleft))}秒`;
          const tb = $('#tb'); if (tb) { tb.style.width = Math.max(0, tleft / limitT * 100) + '%'; tb.className = tleft < 5 ? 'low' : ''; }
          if (tleft <= 0) finish(true, null, [], true);
        }, 250);
        if (kind === 'timeout') $('#pick').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        // タイピングから手書きに もどす（のこり時間は そのまま）
        backToHw = () => {
          typing = false; clearInterval(ttimer); document.removeEventListener('keydown', onKey); onKey = () => {};
          left = tleft; $('#pick').innerHTML = ''; $('#boxes').style.display = ''; $('#hwnote').style.display = ''; $('.hw-tools').style.display = ''; $('#ans').style.display = '';
          boxes.opt.disabled = false; markMode('hw'); startHw();
        };
      };
      let backToHw = () => {};
      // 手書き／タイピングの切りかえ（選んだほうを おぼえて、次の問題からも そのまま）
      const markMode = (m) => $('#imode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
      $('#imode').querySelectorAll('button').forEach((b) => { b.onclick = () => {
        if (done || picking || typeKind === 'timeout') return;
        const m = b.dataset.m; setInputMode(m);
        if (m === 'type' && !typing) startTyping('choice'); else if (m === 'hw' && typing) backToHw();
      }; });
      const setEr = bindTools(boxes);
      if (inputMode() === 'type') startTyping('choice'); else { markMode('hw'); startHw(); }
      // chosen：生徒が選んだ読み取り結果（時間切れ・書いていないときは null）
      const finish = async (timeout, chosen = null, cands = [], byType = false) => {
        if (done) return; done = true; clearInterval(timer); clearInterval(ttimer); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', away);
        boxes.opt.disabled = true; $('#pick').innerHTML = '';
        const text = byType ? (chosen == null ? typed : chosen) : chosen == null ? boxes.read().text : chosen;
        const ok = !timeout && !wentAway && chosen != null && HW.letters(chosen) === HW.letters(w); // 空白・記号のちがいは見ない
        // 正しく書いたつもりなのに、正解が選択肢に出なかったとき（手本の調整用の記録）
        if (!byType && !timeout && !wentAway && boxes.hasInk() && !cands.some((c) => HW.letters(c.text) === HW.letters(w))) API.record({ type: 'hwMiss', word: w, detail: { test: true, cands: cands.map((c) => c.text).join(','), misses: boxes.misses(w) } });
        results.push({ w, word: w, ok });
        if (opt.save) opt.save(results);
        opt.record(w, ok, text, !!timeout, wentAway, byType);
        if (opt.onHit) opt.onHit(ok, results);
        $('#ans').disabled = true;
        const why = timeout ? '（時間切れ）' : wentAway && byType ? '（画面を はなれたため 不正解）' : wentAway ? '（テスト中に 画面を はなれたため 不正解）' : '';
        $('#res').innerHTML = opt.reveal === 'mark'
          ? (ok ? '<span class="fb ok">⭕ 正解！</span>' : `<span class="fb ng">❌ 不正解</span>${why}`)
          : (ok ? `<span class="fb ok">⭕ 正解！</span> <b style="font-family:var(--en)">${esc(w)}</b>`
            : `<span class="fb ng">❌ 正解は <b style="font-family:var(--en)">${esc(w)}</b></span>${why || `<br><span class="small">あなたの 答え：「${esc(text || '（空）')}」</span>`}`);
        await nextButton($('#res'), qi + 1 < opt.words.length ? 'つぎの 問題へ ▶' : 'けっかを 見る ▶');
        qi++; ask();
      };
      // 「きざむ」：読み取った候補を4つ出して、自分が書いた単語を選ぶ
      $('#ans').onclick = () => {
        if (done || picking) return;
        if (!boxes.hasInk()) return finish(false, '', []);
        setEr(false);
        const cands = boxes.candidates(w, 4);
        picking = true; boxes.opt.disabled = true; $('#ans').style.display = 'none';
        $('#pick').innerHTML = `<p class="pickq">✍️ あなたが 書いた 単語は どれ？</p>
          <div class="picks">${cands.map((c, k) => `<button class="gbtn pickw" data-k="${k}">${esc(c.text)}</button>`).join('')}</div>
          <button class="btn small" id="rewrite">🧽 どれでもない（書き直す）</button>`;
        $('#pick').querySelectorAll('.pickw').forEach((b) => { b.onclick = () => finish(false, cands[+b.dataset.k].text, cands); });
        $('#rewrite').onclick = () => {
          picking = false; triedRead = true; boxes.opt.disabled = false; $('#ans').style.display = ''; $('#pick').innerHTML = '';
          API.record({ type: 'hwRewrite', word: w, detail: { cands: cands.map((c) => c.text).join(','), misses: boxes.misses(w) } });
        };
        $('#pick').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
    };
    ask();
  }

  // ===== ステップ4：試練（書きのテスト） =====
  function stepTest(L, words, st, next) {
    setScene('night');
    // st.test = { round, list, wrong, unlockAt }
    if (!st.test) { st.test = { round: 1, list: shuffle(words) }; saveState(st); }
    const T = st.test;
    if (T.unlockAt) return waitRetest(L, words, st, next); // 待ち時間中・待ち終わり（再開したとき）は、まず待ち画面を出す
    writingTest({
      words: T.list,
      top: (i, n) => lessonHeader(L, 4, i, n),
      lead: (i, n) => (T.round === 1 ? `試練 ${i + 1} / ${n} ｜ 意味に合う ことばを 石版に きざめ（最初の文字は きざんである）` : `再試練（${T.round - 1}回目） ${i + 1} / ${n} ｜ まちがえた ことばだけ。<b>全問 正解</b>で 突破！`),
      footer: (r) => `▶ ここまで ${r.filter((x) => x.ok).length} / ${r.length} 正解。${T.round === 1 ? '合格は 7割以上じゃ。' : '再試練の 合格は <b>全問 正解</b>じゃ（7割では 突破できぬ）。'}<br><span class="small">${awayNote()}</span>`,
      saved: T.res,
      save: (r) => { T.res = r.map((x) => ({ w: x.w, word: x.word, ok: x.ok })); saveState(st); },
      reveal: 'answer',
      record: (w, ok, read, timeout, left, typed) => API.record(Object.assign({ type: 'test', lesson: L.n, word: w, correct: ok, read, timeout, left, round: T.round }, typed ? { typed: true } : {})),
      done: (results) => grade(results),
    });
    const grade = (results) => {
      const right = results.filter((r) => r.ok).length, n = results.length;
      const wrong = results.filter((r) => !r.ok).map((r) => r.w);
      const pass = T.round === 1 ? right / n >= 0.7 : wrong.length === 0;
      API.flush();
      if (pass) { st.testScore = T.round === 1 ? `${right}/${n}` : (st.testScore || `${right}/${n}`); st.testRounds = T.round; delete st.test; saveState(st); return next(); }
      delete T.res; T.round++; T.list = shuffle(wrong.length ? wrong : T.list); T.unlockAt = Date.now() + 5 * 60000; T.last = `${right}/${n}`;
      if (T.round === 2) st.testScore = `${right}/${n}`;
      saveState(st);
      waitRetest(L, words, st, next);
    };
  }
  function waitRetest(L, words, st, next) {
    setScene('night');
    const T = st.test;
    const tick = () => {
      const ms = T.unlockAt - Date.now();
      const el = $('#cd');
      if (ms <= 0) { clearInterval(t); if (el) { el.textContent = '再試練 できるぞ！'; $('#rt').disabled = false; } return; }
      if (el) el.textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
    };
    main().innerHTML = lessonHeader(L, 4) + `
      <div class="two">
        <section class="parch" style="text-align:center">
          <p style="font-size:48px;margin:0">📖</p><h2 style="font-family:var(--title)">おしい！ ${esc(T.last || '')}</h2>
          <p>まちがえた ことば <b>${T.list.length}語</b>だけで、<b>5分後</b>に 再試練じゃ。</p>
          <p><b>再試練の 合格は 全問 正解</b>（7割では 突破できぬ）。1つでも まちがえたら、その ことばだけで また 再試練じゃ。</p>
          <p class="countdown" id="cd"></p>
          <button class="gbtn" id="rt" disabled>⚔️ 再試練を はじめる</button>
        </section>
        <section class="parch">
          <p class="small muted" style="font-weight:700;text-align:center">待っている間に、声に出して、紙に書いて 覚えよう</p>
          <div class="review">${T.list.map((w) => `<div class="rv"><b>${esc(w)}</b><span>${esc(S.words[w].meaning)}</span><button class="btn small" data-say="${esc(w)}">🔊</button></div>`).join('')}</div>
        </section>
      </div>`;
    bindHeader();
    main().querySelectorAll('[data-say]').forEach((b) => b.onclick = () => { Rec.audioCtx(); Voice.speak(b.dataset.say); });
    const t = setInterval(tick, 500); tick();
    cleanups.push(() => clearInterval(t));
    $('#rt').onclick = () => { delete T.unlockAt; saveState(st); stepTest(L, words, st, next); };
  }


  // =====================================================================
  // 抜き打ちテスト（ワードモンスター）
  // =====================================================================
  async function showPop(force) {
    stopAll(); showLoading('…なにかの けはいが する…');
    let j;
    try { j = await API.call('popStart', { force: !!force }); } catch (e) { return showError(e.message); }
    if (!j.ok) { U.toast(j.error); return showHome(); }
    S.progress = j.progress;
    if (j.remedial) return remedialIntro(j.remedial.words);
    popWarning(j.quiz, j.restarted);
  }
  function popWarning(quiz, restarted) {
    stopAll(); setScene('alarm');
    main().innerHTML = `<div class="alarm" id="alarm">
      <div class="stripe s1"></div><div class="stripe s2"></div>
      <div class="warn"><div class="w">⚠ WARNING ⚠</div><div class="s">ワードモンスターの けはい…！</div></div>
      <div class="silh">🐉</div></div>`;
    let gone = false;
    const go = () => { if (gone) return; gone = true; popBoss(quiz, restarted, false); };
    $('#alarm').onclick = go;
    const t = setTimeout(go, 2600); cleanups.push(() => clearTimeout(t));
  }
  // items：使えるアイテムの数（抜き打ちテストのときだけ）。戻り値：{ escape：にげる, use：{ weaken, sword } }
  function bossIntro({ emoji, name, lines, startLabel, note, again, items, pass }) {
    return new Promise((res) => {
      stopAll(); setScene('boss');
      const has = (k) => items && items[k] > 0;
      const pick = items && (has('weaken') || has('sword')) ? `<div class="itempick"><b>🎒 アイテムを 使う？</b>
          ${['weaken', 'sword'].filter(has).map((k) => `<label class="ipick"><input type="checkbox" data-item="${k}"> ${ITEMS[k].ic} ${ITEMS[k].name}（のこり ${items[k]}）<span class="small">${k === 'weaken' ? `撃退ラインが 2問 下がる（${pass}問 → ${Math.max(1, pass - 2)}問）` : '1問 正解が 2問分の ダメージ'}</span></label>`).join('')}</div>` : '';
      main().innerHTML = `<div class="boss-in">
        <div class="aura"><span>${emoji}</span></div>
        <div class="bossname">${esc(name)} が あらわれた！</div>
        ${again ? `<p class="notice">${again}</p>` : ''}
        <div class="rpg">${lines}<span class="tri">▼</span></div>
        ${pick}
        <div class="cmd"><button class="gbtn" id="fight">${startLabel}</button>${has('wings') ? `<button class="btn" id="escape">🪶 隼の翼で にげる<small>（のこり ${items.wings}）</small></button>` : '<div class="flee">🏃 にげる<small>にげられない！</small></div>'}</div>
        <p class="small center-t" style="color:#e8d0ff">${note}</p></div>`;
      $('#fight').onclick = () => { const use = {}; main().querySelectorAll('[data-item]').forEach((c) => { if (c.checked) use[c.dataset.item] = true; }); res({ use }); };
      const es = $('#escape'); if (es) es.onclick = () => { if (confirm('隼の翼を 使って にげますか？（1つ なくなります）')) res({ escape: true }); };
    });
  }
  async function popBoss(quiz, restarted, rematch) {
    const n = quiz.words.length, resume = !!quiz.begun && leaveOk(), doneN = resume ? loadBattle(quiz.id).length : 0;
    const choice = await bossIntro({
      emoji: '🐉', name: rematch ? '忘却のドラゴン（再戦）' : '忘却のドラゴン',
      lines: `これまでに 取りもどした ことばで たたかえ！<br>⚔️ 出題：${n}問 ／ 🛡️ 撃退ライン：${quiz.pass}問 正解`,
      startLabel: resume ? '⚔️ 続きから たたかう' : '⚔️ たたかう',
      note: leaveOk() ? 'たたかいの 途中で やめても、次は 続きから たたかえるぞ。' : 'たたかいを 始めたら、途中で やめても 次は 問題が 入れかわって 最初から やり直しじゃ。',
      again: resume ? `前回の 続きから たたかう！（${doneN + 1}問目から）` : restarted ? '前回 途中で にげたので、問題が 入れかわった！' : '',
      items: resume ? null : gold().items, pass: quiz.pass,
    });
    if (choice.escape) {
      showLoading('隼の翼で にげている…');
      try { const j = await API.call('popEscape', { id: quiz.id }); if (j.progress) S.progress = j.progress; U.toast(j.ok ? '🪶 隼の翼で にげきった！' : j.error); if (!j.ok) return popBoss(quiz, restarted, rematch); }
      catch (e) { U.toast(e.message); return popBoss(quiz, restarted, rematch); }
      return showHome();
    }
    try {
      const jb = await API.call('popBegin', { id: quiz.id, items: choice.use || {} });
      if (jb.ok) { quiz.pass = jb.pass; quiz.items = jb.items || {}; if (jb.progress) S.progress = jb.progress; }
    } catch { /* 記録できなくても、たたかいは始める */ }
    if (quiz.items && (quiz.items.weaken || quiz.items.sword)) U.toast([quiz.items.weaken ? '🔮 弱体化の魔法！ 撃退ラインが ' + quiz.pass + '問に' : '', quiz.items.sword ? '🗡️ 覇者の剣！ ダメージ 2倍' : ''].filter(Boolean).join(' ／ '));
    battle({
      quiz, emoji: '🐉', name: '忘却のドラゴン', reveal: 'answer', type: 'popAns',
      done: (results) => submitPop(quiz, results),
    });
  }
  // 戦闘画面（抜き打ち・最終試験で共通）
  function battle({ quiz, emoji, name, reveal, type, done }) {
    setScene('boss');
    const n = quiz.words.length, need = quiz.pass, mul = quiz.items && quiz.items.sword ? 2 : 1;
    writingTest({
      words: quiz.words,
      top: (i, _n, r) => {
        const right = r.filter((x) => x.ok).length * mul;
        const hp = Math.max(0, (need - right) / need * 100);
        return `<div class="bossmini" id="bossmini"><div class="nm">${esc(name)}</div><span class="be">${emoji}</span><div class="hit" id="hit">HIT!</div>
            <div class="bar hp"><div style="width:${hp}%"></div></div></div>
          <div class="score">${quiz.words.map((_, k) => `<span class="${k < r.length ? (r[k].ok ? 'o' : 'x') : k === i ? 'now' : 'e'}">${k + 1}</span>`).join('')}</div>`;
      },
      lead: (i, nn) => `第 ${i + 1} 問 / ${nn} ─ ${esc(name)}の 弱点を つけ！（最初の文字は きざんである）`,
      footer: (r) => { const raw = r.filter((x) => x.ok).length, right = raw * mul; return `▶ ${raw} / ${r.length} 正解${mul > 1 ? `（🗡️ 覇者の剣で ${right}問分）` : ''}。撃退まで あと <b>${Math.max(0, need - right)}</b>問分 じゃ！<br><span class="small">${awayNote()}</span>`; },
      saved: loadBattle(quiz.id),
      save: (r) => saveBattle(quiz.id, r),
      reveal,
      record: (w, ok, read, timeout, left, typed) => API.record(Object.assign({ type, word: w, correct: ok, read, timeout, left }, typed ? { typed: true } : {})),
      onHit: (ok) => { const b = $('#bossmini'); if (b && ok) b.classList.add('hitnow'); },
      done: (r) => { saveBattle(null); done(r); },
    });
  }
  // 抜き打ち・最終試験の 途中の答え（端末に保存して、続きから）
  const BKEY = 'app-battle';
  function loadBattle(id) { try { const b = JSON.parse(localStorage.getItem(BKEY) || 'null'); return b && b.id === id && leaveOk() ? b.res : []; } catch { return []; } }
  function saveBattle(id, res) { try { if (id) localStorage.setItem(BKEY, JSON.stringify({ id, res: res.map((x) => ({ w: x.w, word: x.word, ok: x.ok })) })); else localStorage.removeItem(BKEY); } catch { /* なし */ } }
  async function submitResults(action, payload) {
    for (;;) {
      showLoading('けっかを 記録しています…');
      try { await API.flush(); const j = await API.call(action, payload); return j; }
      catch (e) {
        await new Promise((res) => {
          main().innerHTML = `<div class="loading"><div class="parch" style="max-width:560px;margin:0 auto;font-family:var(--body)"><p>${esc(e.message)}</p><p class="small">けっかは まだ 送れていません。電波のよい場所で、もう一度 送ってください。</p><button class="gbtn" id="resend">もう一度 送る</button></div></div>`;
          $('#resend').onclick = res;
        });
      }
    }
  }
  async function submitPop(quiz, results) {
    const j = await submitResults('popSubmit', { id: quiz.id, results: results.map((r) => ({ word: r.word, ok: r.ok })) });
    if (!j.ok) { U.toast(j.error); S.progress = j.progress || S.progress; return showHome(); }
    S.progress = j.progress;
    if (j.pass) return victory({ title: '撃退成功！', icon: '🎁', rows: [
      ['🐉', `忘却のドラゴンを 撃退した（${j.raw != null && j.raw !== j.right ? `${j.raw}問 正解 → 覇者の剣で ${j.right}問分` : `${j.right} / ${j.n} 正解`}）`],
      ['🛡️', `これまでに 撃退した回数：${popWins()}回`],
      ['🗡️', '取りもどした ことばは しっかり 身についている！'],
    ], talk: 'ドラゴンは 逃げていった…。でも また 別の モンスターが 来るかもしれん。ゆだんするでないぞ！' });
    stopAll(); setScene('boss');
    main().innerHTML = `<div class="celebrate">
      <h1 style="color:#d9d4ff;text-shadow:0 6px 0 #2a2060,0 0 24px #8a7aff">押し返された…</h1>
      <p class="big" style="filter:drop-shadow(0 0 30px rgba(200,120,255,.8))">🐉</p>
      <p style="font-family:var(--pop);font-size:22px">正解 ${j.raw != null && j.raw !== j.right ? `${j.raw}問（覇者の剣で ${j.right}問分）` : `${j.right} / ${j.n}`}（撃退ライン ${quiz.pass}）</p>
      <section class="parch"><h2 style="font-family:var(--title);text-align:center">📖 修行して 再戦せよ！</h2>
        <div class="rw"><span class="ic">📝</span>まちがえた ${j.wrong.length}語で、レッスンの 4ステップを もう一度</div>
        <div class="rw"><span class="ic">🔁</span>修行が 終わったら、ドラゴンと 再戦（問題は 一部 入れかわる）</div>
        <div class="rw"><span class="ic">🔒</span>撃退するまで、次の レッスンには 進めない</div>
        <div class="review" style="margin-top:10px">${j.wrong.map((w) => `<div class="rv"><b>${esc(w)}</b><span>${esc(S.words[w] ? S.words[w].meaning : '')}</span><span></span></div>`).join('')}</div></section>
      ${owl('まちがえた ことばこそ、強くなる チャンスじゃ。さあ、修行の書を ひらくのじゃ！')}
      <button class="gbtn" id="rem">📖 修行を はじめる</button></div>`;
    $('#rem').onclick = () => openRemedial(j.wrong);
  }
  function popWins() { return ((S.progress.pop && S.progress.pop.history) || []).filter((h) => h.pass).length; }
  function remedialIntro(words) {
    const st = loadState(RKEY);
    if (st && st.n === 'R' && st.step > 1) return openRemedial(words); // 途中から再開
    stopAll(); setScene('night');
    main().innerHTML = `<div class="celebrate"><p class="big">📖</p><h1 style="font-size:44px">修行の書</h1>
      <section class="parch"><p>抜き打ちテストで まちがえた <b>${words.length}語</b>で、レッスンの 4ステップを やり直すのじゃ。終わったら、ドラゴンと 再戦！</p>
      <div class="review">${words.map((w) => `<div class="rv"><b>${esc(w)}</b><span>${esc(S.words[w] ? S.words[w].meaning : '')}</span><span></span></div>`).join('')}</div></section>
      <button class="gbtn" id="rem">📖 修行を はじめる</button>
      <button class="btn" id="later">村へ もどる</button></div>`;
    $('#rem').onclick = () => openRemedial(words);
    $('#later').onclick = showHome;
  }
  function openRemedial(words) {
    const L = { n: 0, kind: 'remedial', words: words.filter((w) => S.words[w]), review: [] };
    let st = loadState(RKEY);
    if (!st || st.n !== 'R') { st = { n: 'R', step: 1 }; saveState(st); }
    startClock(0);
    runStep(L, L.words, st);
  }
  async function remedialDone() {
    clearState(RKEY); stopAll();
    showLoading('ドラゴンが もどってきた…');
    let j;
    try { j = await API.call('popRemedialDone'); } catch (e) { return showError(e.message); }
    if (!j.ok) { U.toast(j.error); return showHome(); }
    S.progress = j.progress;
    popBoss(j.quiz, false, true);
  }

  // =====================================================================
  // 最終試験（忘却の魔王）
  // =====================================================================
  async function showFinal() {
    stopAll(); showLoading('魔王城の 門が ひらく…');
    let j;
    try { j = await API.call('finalStart'); } catch (e) { return showError(e.message); }
    if (j.progress) S.progress = j.progress;
    if (!j.ok) {
      if (j.code === 'final-wait' || j.code === 'final-max') return finalWait(j);
      U.toast(j.error); return showHome();
    }
    const ex = j.exam, F = S.progress.final;
    await bossIntro({
      emoji: '👿', name: '忘却の魔王',
      lines: `王国の すべての ことばで たたかえ！<br>⚔️ 出題：${ex.words.length}問（全部の単語から） ／ 🛡️ 合格：${ex.pass}問 正解<br>🔁 挑戦：${ex.attempt}回目（最大 ${F.max}回）`,
      startLabel: '⚔️ 最終決戦に いどむ',
      note: leaveOk() ? '途中で やめても、次は 続きから 受けられる。答えは 試験が 終わるまで 明かされない。' : '試験を 始めたら、途中で やめると 不合格（1回分）に なるぞ。答えは 試験が 終わるまで 明かされない。',
      again: ex.begun && leaveOk() ? `前回の 続きから（${loadBattle(ex.id).length + 1}問目から）` : '',
    });
    API.call('finalBegin', { id: ex.id }).catch(() => {});
    battle({ quiz: ex, emoji: '👿', name: '忘却の魔王', reveal: 'mark', type: 'finalAns', done: (r) => submitFinal(ex, r) });
  }
  async function submitFinal(ex, results) {
    const j = await submitResults('finalSubmit', { id: ex.id, results: results.map((r) => ({ word: r.word, ok: r.ok })) });
    if (!j.ok) { U.toast(j.error); S.progress = j.progress || S.progress; return showHome(); }
    S.progress = j.progress;
    if (j.pass) return victory({ title: '王国を 救った！', icon: '👑', rows: [
      ['👿', `忘却の魔王を たおした（${j.right} / ${j.n} 正解）`],
      ['🗡️', `取りもどした ことば：${S.list.length}語 すべて`],
      ['🏅', '冬休みクエスト クリア！'],
    ], talk: 'ホッホー！ ついに やりとげたな。きみこそ ことばの王国の 英雄じゃ！ 2周目で さらに みがきを かけるのも よいぞ。' });
    finalWait({ code: j.left > 0 ? 'final-wait' : 'final-max', waitMs: S.progress.final.waitMs, justFailed: { right: j.right, n: j.n, pass: ex.pass, missed: results.filter((r) => !r.ok).map((r) => r.word) } });
  }
  function finalWait(info) {
    stopAll(); setScene('boss');
    const F = S.progress.final, left = Math.max(0, F.max - F.tries);
    const until = F.lastFailAt + F.waitMs;
    const jf = info.justFailed;
    main().innerHTML = `<div class="celebrate">
      <h1 style="color:#d9d4ff;text-shadow:0 6px 0 #2a2060,0 0 24px #8a7aff;font-size:clamp(40px,7vw,64px)">${info.code === 'final-max' ? '力つきた…' : '魔王に はね返された…'}</h1>
      <p class="big" style="filter:drop-shadow(0 0 30px rgba(200,120,255,.8))">👿</p>
      ${jf ? `<p style="font-family:var(--pop);font-size:22px">正解 ${jf.right} / ${jf.n}（合格 ${jf.pass}）</p>` : ''}
      <section class="parch">
        ${info.code === 'final-max'
          ? `<h2 style="font-family:var(--title);text-align:center">挑戦できる回数（${F.max}回）を 使い切った</h2><p>冬休み明けに、<b>居残りで 再挑戦</b>じゃ。それまでに、まちがえた ことばを 復習しておこう。</p>`
          : `<h2 style="font-family:var(--title);text-align:center">修行して 再挑戦せよ！</h2>
             <p class="countdown" id="cd"></p>
             <p class="center-t">のこりの 挑戦：<b>${left}回</b>（最大 ${F.max}回）。次は、まちがえた ことばは また出て、正解した ことばは 入れかわる。</p>`}
        ${jf && jf.missed.length ? `<p class="small muted" style="font-weight:700;margin-top:10px">まちがえた ことばの 意味（答えは 自分で 単語帳を 調べよう）</p>
          <div class="review">${jf.missed.map((w) => `<div class="rv"><span>${esc(S.words[w] ? S.words[w].meaning : '')}</span><b>${esc(w[0])}……</b><span></span></div>`).join('')}</div>` : ''}
      </section>
      ${info.code === 'final-max' ? '' : '<button class="gbtn" id="again" disabled>⚔️ 再挑戦する</button>'}
      <button class="btn" id="later">村へ もどる</button></div>`;
    $('#later').onclick = showHome;
    if (info.code !== 'final-max') {
      const tick = () => {
        const ms = until - Date.now(), el = $('#cd');
        if (ms <= 0) { clearInterval(t); if (el) el.textContent = '再挑戦 できるぞ！'; const a = $('#again'); if (a) a.disabled = false; return; }
        if (el) el.textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
      };
      const t = setInterval(tick, 500); tick(); cleanups.push(() => clearInterval(t));
      $('#again').onclick = showFinal;
    }
  }
  // 勝利の画面（抜き打ち撃退・最終試験合格）
  function victory({ title, icon, rows, talk }) {
    stopAll(); setScene('victory');
    document.body.insertAdjacentHTML('beforeend', '<div class="rays"></div>');
    main().innerHTML = `<div class="celebrate"><h1>${esc(title)}</h1><p class="big">${icon}</p>
      <section class="parch"><h2 style="font-family:var(--title);text-align:center;margin-bottom:6px">✨ 戦利品 ✨</h2>
      ${rows.map(([ic, t]) => `<div class="rw"><span class="ic">${ic}</span>${t}</div>`).join('')}</section>
      ${owl(talk)}
      <button class="gbtn" id="home">🏘️ 村へ もどる</button></div>`;
    $('#home').onclick = showHome;
  }

  // ---------- レッスン完了 ----------
  async function finishLesson(L, words, st) {
    showLoading('記録しています…');
    tickClock();
    await API.flush();
    let j;
    try { j = await API.call('finishLesson', { n: L.n, summary: { test: st.testScore || '', rounds: st.testRounds || 1, words: words.length, skipped: !!st.skipped } }); }
    catch (e) { return showError(e.message); }
    if (j.ok) S.progress = j.progress;
    clearState(); stopAll();
    setScene('victory');
    document.body.insertAdjacentHTML('beforeend', '<div class="rays"></div>');
    main().innerHTML = `<div class="celebrate">
      <h1>レッスン${L.n} 攻略！</h1>
      <p class="big">🎁</p>
      <section class="parch">
        <h2 style="font-family:var(--title);text-align:center;margin-bottom:6px">✨ 戦利品 ✨</h2>
        <div class="rw"><span class="ic">🗡️</span>${words.length}の ことばを 取りもどした（合計 ${learnedWords()}語）</div>
        <div class="rw"><span class="ic">⚔️</span>書きの試練：${st.skipped && !st.testScore ? 'スキップ' : esc(st.testScore || '')}${st.testRounds > 1 ? `（再試練 ${st.testRounds - 1}回で 突破）` : ''}</div>
        <div class="rw"><span class="ic">🔥</span>連続 ${streak()}日 冒険中</div>
        ${j && j.gold ? `<div class="rw"><span class="ic">💰</span>${j.gold}G 手に入れた！（もっているゴールド：${gold().coins}G）</div>` : ''}
      </section>
      <button class="gbtn" id="home">🏘️ 村へ もどる</button></div>`;
    $('#home').onclick = showHome;
  }

  return { start, onProgress };
})();
window.App = App;
document.addEventListener('DOMContentLoaded', () => App.start());
