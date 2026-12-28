// 英単語アプリ（試作品）と動作確認アプリのサーバー側
// スプレッドシートの「拡張機能 → Apps Script」に貼り付けて使います。
//
// しくみ：
//  ・ログイン用（学校内の全員がアクセスできるデプロイ）
//      学校のアカウントで開くと、その人専用の「通行証」を作り、アプリ（GitHub Pages）に戻す
//  ・受け取り用（全員がアクセスできるデプロイ）
//      アプリから届いた記録を、通行証を確かめてからシートに書き込む
//  通行証は、このスクリプトだけが知っている秘密の鍵で署名するので、生徒が書きかえると無効になる
//
// シート：
//  ・単語   … 英単語・意味・例文（アプリにはログインした人にだけ渡す。GitHub には置かない）
//  ・設定   … 使える人、1日のレッスン上限など
//  ・進捗   … 1人1行。進み具合と単語ごとの記録（JSON）
//  ・学習ログ … 1回の学習ごとの記録（サーバーの時刻付き）

// ▼ アプリを置いた場所（GitHub Pages のURLの先頭）。ここ以外には通行証を渡さない
const ALLOWED_RETURN = 'https://pigfoot533.github.io/vocab-check/';

const TOKEN_DAYS = 60; // 通行証の有効日数
const TZ = 'Asia/Tokyo';

// ---------- ログイン用 ----------
function doGet(e) {
  const email = Session.getActiveUser().getEmail();
  const ret = (e && e.parameter && e.parameter.return) || '';
  const t = HtmlService.createTemplateFromFile('login');
  const allowed = !!email && isAllowed_(email);
  const period = allowed ? periodOpen_(email) : { open: true };
  t.email = email;
  t.ok = allowed && period.open && ret.indexOf(ALLOWED_RETURN) === 0;
  t.reason = !email ? '学校のGoogleアカウントでログインしてから開いてください。'
    : !allowed ? 'このアカウントは、まだこのアプリを使えません。'
    : !period.open ? period.message
    : ret.indexOf(ALLOWED_RETURN) !== 0 ? 'アプリからこのページを開いてください（戻り先が登録されていません）。' : '';
  t.backUrl = t.ok ? ret.split('#')[0] + '#token=' + encodeURIComponent(makeToken_(email)) : '';
  return t.evaluate()
    .setTitle('ログイン')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---------- 受け取り用 ----------
function doPost(e) {
  const t0 = Date.now();
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: '形式が正しくありません' }); }
  const who = verifyToken_(body.token);
  if (!who) return json_({ ok: false, error: '通行証が無効です。もう一度ログインしてください', code: 'auth' });
  if (!isAllowed_(who)) return json_({ ok: false, error: 'このアカウントは、まだこのアプリを使えません', code: 'auth' });
  const period = periodOpen_(who);
  if (!period.open) return json_({ ok: false, error: period.message, code: 'closed' });
  const now = new Date();
  const serverTime = Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm:ss');
  const d = body.data || {};
  try {
    switch (body.action) {
      // --- 動作確認アプリ用 ---
      case 'whoami':
      case 'ping':
        return json_({ ok: true, email: who, serverTime: serverTime, ms: Date.now() - t0 });
      case 'log':
        appendRow_('ログ', ['受信時刻', 'メール', '内容'], [now, who, JSON.stringify(d)]);
        return json_({ ok: true, serverTime: serverTime, ms: Date.now() - t0 });
      case 'result': {
        const r = d.results || {};
        const keys = Object.keys(r);
        appendRow_('結果', ['受信時刻', 'メール', '開き方', '端末'].concat(keys),
          [now, who, d.mode || '', d.ua || ''].concat(keys.map(function (k) { return r[k]; })));
        return json_({ ok: true, serverTime: serverTime, ms: Date.now() - t0 });
      }
      // --- 英単語アプリ（試作品）用 ---
      case 'init':
        return json_(withProgress_(who, function (p) {
          const bonus = loginBonus_(p, who);
          return { ok: true, email: who, name: displayName_(who), course: p.course || '', courses: coursesOf_(who), other: coursesOf_(who).length > 1 ? otherSummary_(p, true) : null, serverTime: serverTime, today: today_(), words: loadWords_(), progress: publicProgress_(p), config: publicConfig_(), loginBonus: bonus, notices: noticesFor_(who) };
        }, true));
      case 'switchCourse': // 「両方」の生徒：標準 ⇄ 発展
        return json_(withProgress_(who, function (p) { const r = switchCourse_(p, who, d.to); if (r.ok) r.other = otherSummary_(p, true); return r; }, true));
      case 'notices': // ギルドマスターからの通達（お知らせ。読むだけ。生徒からは送れない）
        return json_({ ok: true, notices: noticesFor_(who) });
      case 'startLesson':
        return json_(withProgress_(who, function (p) { return startLesson_(p, who, Number(d.n)); }, true));
      case 'events':
        return json_(withProgress_(who, function (p) { return applyEvents_(p, who, d.events || []); }, true));
      case 'finishLesson':
        return json_(withProgress_(who, function (p) { return finishLesson_(p, who, Number(d.n), d.summary || {}); }, true));
      case 'popStart':
        return json_(withProgress_(who, function (p) { return popStart_(p, who, !!d.force); }, true));
      case 'popBegin':
        return json_(withProgress_(who, function (p) { return popBegin_(p, who, d.id, d.items || {}); }, true));
      case 'popEscape':
        return json_(withProgress_(who, function (p) { return popEscape_(p, who, d.id); }, true));
      case 'gacha':
        return json_(withProgress_(who, function (p) { return gacha_(p, who); }, true));
      case 'finalBegin':
        return json_(withProgress_(who, function (p) { const f = finalState_(p); if (f.pending && f.pending.id === d.id) f.pending.begun = Date.now(); return { ok: true }; }, true));
      case 'popSubmit':
        return json_(withProgress_(who, function (p) { return popSubmit_(p, who, d.id, d.results || []); }, true));
      case 'popRemedialDone':
        return json_(withProgress_(who, function (p) { return popRemedialDone_(p, who); }, true));
      case 'finalStart':
        return json_(withProgress_(who, function (p) { return finalStart_(p, who); }, true));
      case 'finalSubmit':
        return json_(withProgress_(who, function (p) { return finalSubmit_(p, who, d.id, d.results || []); }, true));
      case 'reset':
        if (!config_().allowSkip && !config_().tryAnytime) { suspect_(who, 'リセットの操作', '本番では出ない「進み具合のリセット」が送られてきた'); return json_({ ok: false, error: 'いまは リセットできません' }); }
        return json_(withProgress_(who, function (p) {
          Object.keys(p).forEach(function (k) { delete p[k]; });
          Object.assign(p, newProgress_());
          logRows_(who, [{ type: 'reset' }]);
          return { ok: true, progress: publicProgress_(p) };
        }, true));
      default:
        suspect_(who, '不明な操作', 'アプリにない操作「' + String(body.action).slice(0, 40) + '」が送られてきた');
        return json_({ ok: false, error: '不明な操作です' });
    }
  } catch (err) {
    const msg = String(err && err.message || err);
    // 混んでいてロックを待ちきれなかったとき：アプリが少し待って、自動でもう一度送る
    if (/lock|ロック|混んで/i.test(msg)) return json_({ ok: false, code: 'busy', error: 'いま 通信が 混んでいます。少し待って、もう一度 ためしてください' });
    return json_({ ok: false, error: msg });
  }
}

// ---------- 英単語アプリ：レッスン ----------
function newProgress_() {
  return { v: 1, lessons: {}, days: {}, stats: {}, studySec: 0, createdAt: Date.now() };
}

function publicProgress_(p) {
  const cfg = config_();
  return {
    lessons: p.lessons, stats: p.stats, studySec: p.studySec || 0,
    todayCount: (p.days || {})[today_()] || 0,
    dailyLimit: cfg.dailyLimit, lessonCount: lessonCount_(cfg),
    days: p.days,
    pop: publicPop_(p), final: publicFinal_(p),
    gold: (function () { const g = goldState_(p); return { coins: g.coins, items: g.items, streak: g.streak, cost: cfg.gachaCost }; })()
  };
}

function publicConfig_() {
  const cfg = config_();
  return {
    dailyLimit: cfg.dailyLimit, lessonCount: lessonCount_(cfg), reviewMin: cfg.reviewMin, reviewMax: cfg.reviewMax,
    appName: cfg.appName, subtitle: cfg.subtitle, tryAnytime: cfg.tryAnytime, allowSkip: cfg.allowSkip, leaveOk: cfg.leaveOk,
    goldClear: cfg.goldClear, goldReplay: cfg.goldReplay, goldReplayMax: cfg.goldReplayMax, goldLogin: cfg.goldLogin, goldStreak: cfg.goldStreak, gachaCost: cfg.gachaCost,
    popN: cfg.popN, popPass: cfg.popPass, popMaxGap: cfg.popMaxGap, finalN: cfg.finalN, finalPass: cfg.finalPass, finalWaitMin: cfg.finalWaitMin, finalMax: cfg.finalMax,
    pronBad: cfg.pronBad, pronRatio: cfg.pronRatio, pronPairs: cfg.pronPairs, pronPairLimit: cfg.pronPairLimit, pronInsert: cfg.pronInsert, pronNeed: cfg.pronNeed, pronMatch: cfg.pronMatch, pronLowSignal: cfg.pronLowSignal
  };
}

// レッスン数。発展コース（名簿にコースのある生徒）は、単語が少なければレッスン数を減らす
// （1レッスンが「発展コースの1レッスンの最低語数」より少なくならないように。例：100語・最低10語 → 10レッスン）
function lessonCount_(cfg) {
  const n = loadWords_().filter(function (w) { return !w.lesson; }).length; // O列でレッスンを決めた単語は、レッスン数の計算に入れない
  let t = cfg.lessonCount > 0 ? cfg.lessonCount : Math.max(1, Math.ceil(n / cfg.newPerLesson));
  if (CUR_COURSE) t = Math.min(t, Math.max(1, Math.floor(n / Math.max(1, cfg.courseMinPer))));
  return Math.max(1, Math.min(t, n));
}

// レッスン n を始める（新しいレッスンは1日の上限を数える。始めたレッスンの続きは数えない）
function startLesson_(p, who, n) {
  const cfg = config_();
  const total = lessonCount_(cfg);
  if (!(n >= 1 && n <= total)) { suspect_(who, 'ないレッスン', 'ないレッスン（' + String(n).slice(0, 20) + '）を始めようとした'); return { ok: false, error: 'そのレッスンはありません' }; }
  // 抜き打ちテスト：やり残し・補習中・今回出す場合は、レッスンの前にテストへ
  const pop = popState_(p);
  if (pop.pending || pop.remedial) return { ok: false, code: 'pop', error: '抜き打ちテストが 待っている！', progress: publicProgress_(p) };
  if (popDue_(p)) { popCreate_(p, who, false); return { ok: false, code: 'pop', error: 'ワードモンスターが あらわれた！', progress: publicProgress_(p) }; }
  const L = p.lessons[n];
  if (L) return { ok: true, lesson: L, progress: publicProgress_(p), resumed: true };
  for (let i = 1; i < n; i++) {
    if (!p.lessons[i] || !p.lessons[i].done) { suspect_(who, 'レッスンの飛ばし', 'レッスン' + i + 'が終わっていないのに、レッスン' + n + 'を始めようとした（ふつうの画面からはできない操作）'); return { ok: false, error: 'まだ前のレッスンが終わっていません' }; }
  }
  const day = today_();
  const used = (p.days[day] || 0);
  if (used >= cfg.dailyLimit) {
    return { ok: false, code: 'limit', error: '今日はもう' + cfg.dailyLimit + 'レッスン始めました。続きは明日！' };
  }
  const fresh = freshWords_(who, n, cfg, total);
  const review = pickReview_(p, n, fresh, cfg);
  const lesson = { n: n, words: fresh, review: review, startedAt: Date.now(), startedDay: day, done: false, steps: {}, watch: 1 }; // watch：完了のときに記録を確かめる（見張りを入れる前に始めたレッスンは確かめない）
  p.lessons[n] = lesson;
  p.days[day] = used + 1;
  logRows_(who, [{ type: 'startLesson', lesson: n, detail: { words: fresh.length, review: review } }]);
  return { ok: true, lesson: lesson, progress: publicProgress_(p) };
}

// その生徒のレッスン n の新しい単語（コースの単語シートから）
function freshWords_(who, n, cfg, total) {
  const all = loadWords_();
  const words = all.filter(function (w) { return !w.lesson; }).map(function (w) { return w.word; });
  // 単語の順番：「リスト順」なら全員が単語シートの順番どおり、「ランダム」なら生徒ごとにばらばら
  const order = cfg.order === 'ランダム' ? seededShuffle_(words, hash_(who + '|order')) : words;
  return lessonWords_(all, order, total, n, cfg.pinKeep);
}

// 単語をレッスン数で均等に分ける（752語・30レッスンなら、25語のレッスン28個と、26語のレッスン2個。多い分は後ろのレッスンに）
function lessonSlice_(order, total, n) {
  const base = Math.floor(order.length / total), extra = order.length % total;
  const startOf = function (k) { return (k - 1) * base + Math.max(0, k - 1 - (total - extra)); };
  return order.slice(startOf(n), startOf(n + 1));
}

// レッスン n の新しい単語
// O列（レッスン）に番号のある単語は、そのレッスンに足す。そのレッスンの元の単語は、前から「単語を足したレッスンに残す元の単語の数」だけ残し、
// 残りは次のレッスンから1語ずつ回す（例：レッスン8に24語を足し、元の27語のうち6語を残す → 21語をレッスン9〜29に1語ずつ）
function lessonWords_(all, order, total, n, keep) {
  const pinOf = function (k) { return all.filter(function (w) { return w.lesson === k; }).map(function (w) { return w.word; }); };
  const pins = pinOf(n);
  let own = lessonSlice_(order, total, n);
  if (pins.length) own = own.slice(0, keep);
  const moved = [];
  for (let k = 1; k < n; k++) {
    if (!pinOf(k).length) continue;
    lessonSlice_(order, total, k).slice(keep).forEach(function (w, i) { if (Math.min(total, k + 1 + i) === n) moved.push(w); });
  }
  return own.concat(moved, pins);
}

// 前のレッスンの単語から、苦手なものほど選ばれやすくして復習の単語を選ぶ
function pickReview_(p, n, fresh, cfg) {
  const pool = [];
  Object.keys(p.lessons).forEach(function (k) {
    if (Number(k) < n) p.lessons[k].words.forEach(function (w) { if (fresh.indexOf(w) < 0 && pool.indexOf(w) < 0) pool.push(w); });
  });
  if (!pool.length) return [];
  const want = Math.min(pool.length, Math.max(cfg.reviewMin, Math.min(cfg.reviewMax, Math.round(pool.length * 0.15))));
  const weighted = pool.map(function (w) { return { w: w, s: weakness_(p.stats[w]) }; });
  const out = [];
  while (out.length < want && weighted.length) {
    const sum = weighted.reduce(function (a, x) { return a + x.s; }, 0);
    let r = Math.random() * sum, i = 0;
    for (; i < weighted.length - 1; i++) { r -= weighted[i].s; if (r <= 0) break; }
    out.push(weighted[i].w);
    weighted.splice(i, 1);
  }
  return out;
}

// 苦手さの点数（大きいほど復習に出やすい）
function weakness_(s) {
  s = s || {};
  return 1 + 2 * (s.qWrong || 0) + 3 * (s.tWrong || 0) + 0.5 * Math.max(0, (s.pronTries || 0) - 2) + 4 * (s.pronSkip || 0) + 1 * (s.wWrong || 0)
    - 0.5 * Math.min(6, s.tRight || 0);
}

// アプリから届いた学習の記録をまとめて反映する
function applyEvents_(p, who, events) {
  const rows = [], odd = [], ambig = [];
  if (events.length > 500) odd.push('1回に ' + events.length + '件の記録（ふつうは200件まで）');
  const allowSkip = config_().allowSkip;
  // 送り直された記録（返事が届かなかったときにアプリが同じ記録をもう一度送る）は数えない：端末ごとに、受け取った最後の時刻をおぼえる
  p.evAt = p.evAt || {};
  const seenAt = {};
  events.slice(0, 500).forEach(function (ev) {
    if (!ev || typeof ev !== 'object') { odd.push('形のおかしい記録'); return; }
    const dev = typeof ev.dev === 'string' ? ev.dev.slice(0, 12) : '', at = Number(ev.at) || 0;
    if (dev && at) {
      if (at <= (p.evAt[dev] || 0)) return; // もう受け取った記録
      seenAt[dev] = Math.max(seenAt[dev] || 0, at);
    }
    // 「両方」の生徒：切りかえる前のコースの記録（あとから届いた分）は、学習ログに残すだけで、いまのコースの進み具合には入れない
    if (typeof ev.c === 'string' && ev.c !== (p.course || '')) { rows.push(ev); return; }
    const w = ev.word;
    if (EVENT_TYPES.indexOf(ev.type) < 0) odd.push('アプリにない種類の記録「' + String(ev.type).slice(0, 30) + '」');
    if (ev.type === 'skip' && !allowSkip) odd.push('本番では出ない「スキップ」の記録（レッスン' + ev.lesson + '）');
    if (Number(ev.lesson) > 0 && !p.lessons[ev.lesson] && ev.type !== 'time') odd.push('始めていないレッスン' + String(ev.lesson).slice(0, 10) + 'の記録');
    noteEvidence_(p, ev);
    botEvent_(p, ev);
    const s = w ? (p.stats[w] = p.stats[w] || {}) : null;
    switch (ev.type) {
      case 'quiz': if (s) { s.seen = (s.seen || 0) + 1; if (!ev.correct) s.qWrong = (s.qWrong || 0) + 1; if (ev.hint) s.hint = (s.hint || 0) + 1; } break;
      case 'pron': if (s) { s.pronTries = (s.pronTries || 0) + (ev.tries || 0); if (ev.skipped) s.pronSkip = (s.pronSkip || 0) + 1; } break;
      case 'write': if (s && ev.letterOk === false) s.wWrong = (s.wWrong || 0) + 1; break;
      case 'test': case 'popAns': case 'finalAns': if (s) { if (ev.correct) s.tRight = (s.tRight || 0) + 1; else s.tWrong = (s.tWrong || 0) + 1; } break;
      case 'step':
        if (ev.replay) replayStep_(p, who, ev); // クリアしたレッスンにもう一度取り組んでいる
        else if (p.lessons[ev.lesson]) p.lessons[ev.lesson].steps[ev.step] = Date.now();
        break;
      case 'time': p.studySec = (p.studySec || 0) + Math.max(0, Math.min(600, Number(ev.sec) || 0)); break;
      case 'ambig': if (ambig.length < 20) ambig.push(ev); break;
    }
    rows.push(ev);
  });
  Object.keys(seenAt).forEach(function (d) { p.evAt[d] = Math.max(p.evAt[d] || 0, seenAt[d]); });
  // 端末の記録は新しい5台分だけ残す
  const devs = Object.keys(p.evAt).sort(function (a, b) { return p.evAt[b] - p.evAt[a]; });
  devs.slice(5).forEach(function (d) { delete p.evAt[d]; });
  logRows_(who, rows);
  if (ambig.length) try { ambigReport_(who, p, ambig); } catch (e) { /* 報告の失敗で、記録は止めない */ }
  if (odd.length) suspect_(who, 'おかしな記録', odd.filter(function (x, i) { return odd.indexOf(x) === i; }).slice(0, 10).join('\n'));
  return { ok: true, progress: publicProgress_(p) };
}

function finishLesson_(p, who, n, summary) {
  const L = p.lessons[n];
  if (!L) return { ok: false, error: 'そのレッスンは始まっていません' };
  if (summary && summary.skipped) {
    if (!config_().allowSkip) { suspect_(who, 'レッスンのスキップ', 'レッスン' + n + 'を「スキップした」として終わらせようとした（本番では出ない操作）'); return { ok: false, error: 'いまは レッスンを スキップできません' }; }
    // 試作品用：スキップしたレッスンは、今日の上限に数えない
    if (!L.done && L.startedDay === today_() && p.days[L.startedDay] > 0) p.days[L.startedDay]--;
    L.skipped = true;
  }
  if (!L.done && !L.skipped && L.watch) checkLesson_(p, who, n, L);
  if (!L.done && !L.skipped && L.watch) { const bw = botReasons_(L.bot); if (bw.length) { L.flag = (L.flag || []).concat(bw); suspect_(who, 'レッスン' + n + 'の進め方（自動で進めた疑い）', bw.join('\n')); } }
  delete L.bot; // 数えた記録は、完了したら消す（進捗のセルを大きくしない）
  let gold = 0;
  if (!L.done) { L.done = true; L.doneAt = Date.now(); L.doneDay = today_(); if (!L.skipped) gold = addGold_(p, who, config_().goldClear, 'clear', { lesson: n }); }
  L.summary = summary;
  logRows_(who, [{ type: 'finishLesson', lesson: n, detail: summary }]);
  return { ok: true, gold: gold, progress: publicProgress_(p) };
}


// ---------- ゴールド・ガチャ・アイテム ----------
// アイテム：weaken＝弱体化の魔法（抜き打ちテストの合格点 -2）、sword＝覇者の剣（1問正解が2問分）、wings＝隼の翼（抜き打ちテストから1回にげる）
const ITEMS = { weaken: '弱体化の魔法', sword: '覇者の剣', wings: '隼の翼' };
const GACHA = [['weaken', 60], ['sword', 30], ['wings', 10]]; // 確率（％）
function goldState_(p) {
  const g = (p.gold = p.gold || {});
  g.coins = g.coins || 0; g.items = g.items || { weaken: 0, sword: 0, wings: 0 };
  g.lastLogin = g.lastLogin || ''; g.streak = g.streak || 0; g.log = g.log || [];
  return g;
}
function addGold_(p, who, amount, why, extra) {
  if (!amount) return 0;
  const g = goldState_(p);
  g.coins += amount;
  g.log.push({ at: Date.now(), day: today_(), amount: amount, why: why });
  if (g.log.length > 200) g.log = g.log.slice(-200);
  logRows_(who, [{ type: 'gold', detail: Object.assign({ amount: amount, why: why, coins: g.coins }, extra || {}) }]);
  return amount;
}
// ログイン（その日はじめて開いたとき）：毎日 +2G、5日続くごとに +5G
function loginBonus_(p, who) {
  const g = goldState_(p), cfg = config_(), day = today_();
  if (g.lastLogin === day) return null;
  g.streak = g.lastLogin && daysBetween_(g.lastLogin, day) === 1 ? g.streak + 1 : 1;
  g.lastLogin = day;
  const base = addGold_(p, who, cfg.goldLogin, 'login', { streak: g.streak });
  const bonus = g.streak % 5 === 0 ? addGold_(p, who, cfg.goldStreak, 'streak', { streak: g.streak }) : 0;
  return { gold: base + bonus, streak: g.streak, streakBonus: bonus };
}
// クリアしたレッスンにもう一度取り組む：1回の取り組み（rid）で2ステップ以上終えたら +5G（1日2回まで）
function replayStep_(p, who, ev) {
  const g = goldState_(p), cfg = config_(), day = today_();
  const L = p.lessons[ev.lesson];
  if (!L || !L.done) return;
  const r = g.replay && g.replay.rid === ev.replay ? g.replay : (g.replay = { rid: String(ev.replay), n: ev.lesson, steps: [], paid: false });
  if (r.steps.indexOf(ev.step) < 0) r.steps.push(ev.step);
  if (r.paid || r.steps.length < 2) return;
  if (g.replayDay !== day) { g.replayDay = day; g.replayCount = 0; }
  if (g.replayCount >= cfg.goldReplayMax) { r.paid = true; return; }
  g.replayCount++; r.paid = true;
  addGold_(p, who, cfg.goldReplay, 'replay', { lesson: ev.lesson });
}
function gacha_(p, who) {
  const g = goldState_(p), cfg = config_();
  if (g.coins < cfg.gachaCost) return { ok: false, error: 'ゴールドが たりない！（あと ' + (cfg.gachaCost - g.coins) + 'G）', progress: publicProgress_(p) };
  g.coins -= cfg.gachaCost;
  let r = Math.random() * 100, item = GACHA[GACHA.length - 1][0];
  for (let i = 0; i < GACHA.length; i++) { r -= GACHA[i][1]; if (r < 0) { item = GACHA[i][0]; break; } }
  g.items[item] = (g.items[item] || 0) + 1;
  g.log.push({ at: Date.now(), day: today_(), amount: -cfg.gachaCost, why: 'gacha', item: item });
  logRows_(who, [{ type: 'gacha', detail: { item: item, name: ITEMS[item], coins: g.coins } }]);
  return { ok: true, item: item, name: ITEMS[item], progress: publicProgress_(p) };
}

// ---------- 冒険者名（名簿シートの名字） ----------
// 「名簿」シート：A列 メール、B列 名字（C列以降は自由：クラス・番号など）。名簿にない人はメールアドレスの前半
function displayName_(email) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  if (sh && sh.getLastRow() >= 2) {
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim().toLowerCase() === String(email).toLowerCase() && String(rows[i][1]).trim()) return String(rows[i][1]).trim();
    }
  }
  return String(email).split('@')[0];
}

// ---------- 抜き打ちテスト ----------
// 決まり：レッスンを始めるときにランダムで出る。前回から「抜き打ちテストの最短間隔（日）」（ふつう3日。生徒には知らせない）たつまでは出さない。
// 「抜き打ちテストの最大間隔（日）」（ふつう5日）たったら必ず出す
// 不合格なら、まちがえた単語でレッスンの4ステップ（補習）→ もう一度テスト。合格するまで次のレッスンに進めない
function popState_(p) { return (p.pop = p.pop || { history: [], lastDay: '', pending: null, remedial: null, round: 0 }); }
function publicPop_(p) {
  const q = popState_(p);
  return { pending: q.pending, remedial: q.remedial, lastDay: q.lastDay, history: q.history.slice(-10) };
}
function daysBetween_(a, b) { return Math.round((new Date(b + 'T00:00:00+09:00') - new Date(a + 'T00:00:00+09:00')) / 86400000); }
function doneWords_(p) {
  const set = {};
  Object.keys(p.lessons).forEach(function (k) { const L = p.lessons[k]; if (L.done) L.words.concat(L.review || []).forEach(function (w) { set[w] = 1; }); });
  return Object.keys(set);
}
function popDue_(p) {
  const q = popState_(p), day = today_();
  const done = Object.keys(p.lessons).filter(function (k) { return p.lessons[k].done; });
  if (!done.length || q.lastDay === day) return false;
  const firstDone = done.map(function (k) { return p.lessons[k].doneDay; }).filter(String).sort()[0] || day;
  const since = daysBetween_(q.lastDay || firstDone, day);
  const c = config_();
  if (since >= c.popMaxGap) return true; // 最大間隔（ふつう5日）たったら必ず
  if (since < Math.min(c.popMinGap, c.popMaxGap)) return false; // 最短間隔（ふつう3日）たつまでは出さない
  return Math.random() < 0.35;           // それまではときどき
}
function weightedPick_(p, pool, n) {
  const items = pool.map(function (w) { return { w: w, s: Math.max(0.3, weakness_(p.stats[w])) }; });
  const out = [];
  while (out.length < n && items.length) {
    const sum = items.reduce(function (a, x) { return a + x.s; }, 0);
    let r = Math.random() * sum, i = 0;
    for (; i < items.length - 1; i++) { r -= items[i].s; if (r <= 0) break; }
    out.push(items[i].w); items.splice(i, 1);
  }
  return out;
}
function popCreate_(p, who, forced, keep) {
  const cfg = config_(), q = popState_(p);
  let pool = doneWords_(p);
  if (pool.length < cfg.popN && cfg.tryAnytime) pool = loadWords_().map(function (w) { return w.word; }); // 試作品：範囲が足りなければ全部の単語から
  keep = keep || [];
  const rest = pool.filter(function (w) { return keep.indexOf(w) < 0; });
  const words = keep.slice(0, cfg.popN).concat(weightedPick_(p, rest, Math.max(0, cfg.popN - keep.length)));
  q.round = (keep.length ? q.round : 0) + 1;
  q.pending = { id: Utilities.getUuid(), words: words, round: q.round, forced: !!forced, createdAt: Date.now(), pass: Math.ceil(words.length * cfg.popPass / cfg.popN) };
  logRows_(who, [{ type: 'popCreate', detail: { words: words.length, round: q.round, forced: !!forced } }]);
  return q.pending;
}
function popStart_(p, who, force) {
  const q = popState_(p);
  if (q.remedial) return { ok: true, remedial: q.remedial, progress: publicProgress_(p) };
  if (q.pending && q.pending.begun && config_().leaveOk) return { ok: true, quiz: q.pending, resumed: true, progress: publicProgress_(p) }; // 途中でやめた → 続きから
  if (q.pending && q.pending.begun) { // 途中でやめた → 問題を入れかえて、最初から
    logRows_(who, [{ type: 'popAbandoned', detail: { round: q.pending.round } }]);
    const keep = q.round > 1 && q.lastKeep ? q.lastKeep : [];
    q.round = Math.max(0, q.round - 1);
    return { ok: true, quiz: popCreate_(p, who, q.pending.forced, keep), restarted: true, progress: publicProgress_(p) };
  }
  if (q.pending) return { ok: true, quiz: q.pending, progress: publicProgress_(p) };
  if (!(force && config_().tryAnytime)) return { ok: false, error: 'いまは 抜き打ちテストは ありません' };
  return { ok: true, quiz: popCreate_(p, who, true), progress: publicProgress_(p) };
}
// たたかいを始める。使うアイテム（weaken・sword）を、持っている分だけ使う（1回のたたかいで、それぞれ1つまで）
function popBegin_(p, who, id, want) {
  const q = popState_(p), g = goldState_(p);
  if (!q.pending || q.pending.id !== id) return { ok: false, error: 'このテストは もう終わっています' };
  if (!q.pending.begun) {
    q.pending.begun = Date.now();
    const used = {};
    ['weaken', 'sword'].forEach(function (k) { if (want[k] && g.items[k] > 0) { g.items[k]--; used[k] = true; } else if (want[k]) suspect_(who, '持っていないアイテム', '持っていない「' + ITEMS[k] + '」を使おうとした'); });
    q.pending.items = used;
    if (used.weaken) q.pending.pass = Math.max(1, q.pending.pass - 2); // 弱体化の魔法：合格点 -2（15問なら 10→8）
    if (used.weaken || used.sword) logRows_(who, [{ type: 'itemUse', detail: { items: Object.keys(used), round: q.pending.round } }]);
  }
  return { ok: true, pass: q.pending.pass, items: q.pending.items || {}, progress: publicProgress_(p) };
}
// 隼の翼：たたかいを始める前なら、1回だけにげられる（今日はもう抜き打ちテストは出ない）
function popEscape_(p, who, id) {
  const q = popState_(p), g = goldState_(p);
  if (!q.pending || q.pending.id !== id) return { ok: false, error: 'にげる相手が いない', progress: publicProgress_(p) };
  if (q.pending.begun) return { ok: false, error: 'たたかいの 途中では にげられない！', progress: publicProgress_(p) };
  if (!(g.items.wings > 0)) { suspect_(who, '持っていないアイテム', '持っていない「隼の翼」でにげようとした'); return { ok: false, error: '隼の翼を 持っていない', progress: publicProgress_(p) }; }
  g.items.wings--;
  q.history.push({ day: today_(), at: Date.now(), escaped: true, round: q.pending.round });
  q.lastDay = today_();
  logRows_(who, [{ type: 'itemUse', detail: { items: ['wings'], round: q.pending.round } }]);
  q.pending = null; q.round = 0; q.lastKeep = null;
  return { ok: true, progress: publicProgress_(p) };
}
function popSubmit_(p, who, id, results) {
  const q = popState_(p);
  if (!q.pending || q.pending.id !== id) return { ok: false, error: 'このテストは もう終わっています', progress: publicProgress_(p) };
  results = checkResults_(who, '抜き打ちテスト', q.pending, results);
  const raw = results.filter(function (r) { return r.ok; }).length;
  const items = q.pending.items || {};
  const right = items.sword ? Math.min(results.length, raw * 2) : raw; // 覇者の剣：1問正解が2問分
  const wrong = results.filter(function (r) { return !r.ok; }).map(function (r) { return r.word; });
  const pass = right >= q.pending.pass;
  q.history.push({ day: today_(), at: Date.now(), right: right, raw: raw, n: results.length, pass: pass, round: q.pending.round, items: Object.keys(items) });
  q.lastDay = today_();
  logRows_(who, [{ type: 'popResult', detail: { right: right, raw: raw, n: results.length, pass: pass, round: q.pending.round, wrong: wrong, items: Object.keys(items) } }]);
  q.pending = null;
  q.remedial = pass ? null : { words: wrong, round: q.round, createdAt: Date.now() };
  if (pass) { q.round = 0; q.lastKeep = null; }
  return { ok: true, pass: pass, right: right, raw: raw, n: results.length, wrong: wrong, items: items, progress: publicProgress_(p) };
}
function popRemedialDone_(p, who) {
  const q = popState_(p);
  if (!q.remedial) return { ok: false, error: '補習は ありません', progress: publicProgress_(p) };
  const keep = q.remedial.words;
  q.remedial = null; q.lastKeep = keep;
  logRows_(who, [{ type: 'popRemedialDone', detail: { words: keep.length } }]);
  return { ok: true, quiz: popCreate_(p, who, false, keep), progress: publicProgress_(p) };
}

// ---------- 最終試験 ----------
// 全部の単語から出題。不合格なら決められた分だけ待って再挑戦（まちがえた単語は残し、正解した単語は入れかえる）。回数に上限あり
function finalState_(p) { return (p.final = p.final || { attempts: [], pending: null, passed: false, lastFailAt: 0, lastWrong: [], lastWords: [] }); }
function publicFinal_(p) {
  const f = finalState_(p), cfg = config_();
  return { pending: f.pending, passed: f.passed, tries: f.attempts.length, max: cfg.finalMax, lastFailAt: f.lastFailAt, waitMs: cfg.finalWaitMin * 60000, attempts: f.attempts.slice(-5) };
}
function finalStart_(p, who) {
  const f = finalState_(p), cfg = config_();
  const total = lessonCount_(cfg);
  const allDone = Object.keys(p.lessons).filter(function (k) { return p.lessons[k].done; }).length >= total;
  if (!allDone && !cfg.tryAnytime) return { ok: false, code: 'final-locked', error: 'すべての レッスンを 攻略すると 挑戦できます' };
  if (f.passed) return { ok: false, code: 'final-passed', error: '最終試験は もう合格しています', progress: publicProgress_(p) };
  if (f.pending && f.pending.begun && !cfg.leaveOk) { // 途中でやめた → 不合格1回として数える（途中でやめてもよいときは、続きから）
    f.attempts.push({ at: Date.now(), day: today_(), right: 0, n: f.pending.words.length, pass: false, abandoned: true });
    f.lastWords = f.pending.words; f.lastWrong = f.pending.words.slice(0, Math.ceil(f.pending.words.length / 2));
    f.lastFailAt = f.pending.begun; f.pending = null;
    logRows_(who, [{ type: 'finalAbandoned', detail: { attempt: f.attempts.length } }]);
  }
  if (f.pending) return { ok: true, exam: f.pending, progress: publicProgress_(p) };
  if (f.attempts.length >= cfg.finalMax) return { ok: false, code: 'final-max', error: '挑戦できる回数（' + cfg.finalMax + '回）を 使い切りました。冬休み明けに 居残りで 再挑戦です。', progress: publicProgress_(p) };
  const wait = f.lastFailAt + cfg.finalWaitMin * 60000 - Date.now();
  if (wait > 0) return { ok: false, code: 'final-wait', waitMs: wait, error: 'あと ' + Math.ceil(wait / 60000) + '分で 再挑戦できます', progress: publicProgress_(p) };
  const all = loadWords_().map(function (w) { return w.word; });
  const keep = f.lastWrong.slice(0, cfg.finalN);
  const fresh = all.filter(function (w) { return keep.indexOf(w) < 0 && f.lastWords.indexOf(w) < 0; });
  let words = keep.concat(weightedPick_(p, fresh, cfg.finalN - keep.length));
  if (words.length < cfg.finalN) words = words.concat(weightedPick_(p, all.filter(function (w) { return words.indexOf(w) < 0; }), cfg.finalN - words.length));
  const n = words.length;
  f.pending = { id: Utilities.getUuid(), words: words, attempt: f.attempts.length + 1, createdAt: Date.now(), pass: Math.ceil(n * cfg.finalPass / cfg.finalN) };
  logRows_(who, [{ type: 'finalCreate', detail: { words: n, attempt: f.pending.attempt, kept: keep.length } }]);
  return { ok: true, exam: f.pending, progress: publicProgress_(p) };
}
function finalSubmit_(p, who, id, results) {
  const f = finalState_(p), cfg = config_();
  if (!f.pending || f.pending.id !== id) return { ok: false, error: 'この試験は もう終わっています', progress: publicProgress_(p) };
  results = checkResults_(who, '最終試験', f.pending, results);
  const right = results.filter(function (r) { return r.ok; }).length;
  const wrong = results.filter(function (r) { return !r.ok; }).map(function (r) { return r.word; });
  const pass = right >= f.pending.pass;
  f.attempts.push({ at: Date.now(), day: today_(), right: right, n: results.length, pass: pass });
  f.lastWords = f.pending.words; f.lastWrong = wrong;
  if (pass) { f.passed = true; f.passedAt = Date.now(); } else f.lastFailAt = Date.now();
  logRows_(who, [{ type: 'finalResult', detail: { right: right, n: results.length, pass: pass, attempt: f.pending.attempt, wrong: wrong } }]);
  f.pending = null;
  return { ok: true, pass: pass, right: right, n: results.length, wrongMeanings: wrong.length, left: Math.max(0, cfg.finalMax - f.attempts.length), progress: publicProgress_(p) };
}

// ---------- データの読み書き ----------
// 1人の生徒の記録を読み書きする。ロックは「生徒ごと」なので、ほかの生徒を待たせない
// （前は全員で1つのロックを使っていたため、クラス全員が同時に開くと「ロックのタイムアウト」になった）
function withProgress_(who, fn, write) {
  return userLock_(who, function () {
    const sh = sheet_('進捗', ['メール', '進捗(JSON)', '更新時刻', '完了レッスン数', '学習時間(分)']);
    let row = progressRow_(sh, who, false);
    let p = newProgress_();
    if (row >= 2) { const txt = readProgressJson_(sh, row); try { p = JSON.parse(txt) || p; } catch (e) { if (String(txt).trim()) throw new Error('進み具合の記録が読めません。先生に知らせてください'); /* 空なら新しく */ } }
    // コース：名簿のコースが変わっていたら、新しいコースのレッスン1から（前のコースの記録は prev に残す）
    // 「両方」の生徒は、2つのコースのうち いま選んでいるほう（p.course）。もう一方の記録は p.other にしまってある
    const list = coursesOf_(who);
    const course = list.indexOf(p.course || '') >= 0 ? (p.course || '') : list[0];
    CUR_COURSE = course;
    if ((p.course || '') !== course && p.other && (p.other.course || '') === course) {
      const from = p.course || '';
      swapCourse_(p, course); // しまってあったコースの記録に戻す（先生が名簿を「両方」から書きかえたときなど）
      logRows_(who, [{ type: 'courseChange', detail: { from: from || '標準', to: course || '標準', restored: true } }]);
      write = true;
    } else if ((p.course || '') !== course) {
      const started = Object.keys(p.lessons || {}).length || (p.pop && (p.pop.history || []).length) || (p.final && p.final.tries);
      if (started) {
        const old = JSON.parse(JSON.stringify(p)); delete old.prev;
        const prev = (p.prev || []).concat([{ course: p.course || '', savedAt: Date.now(), data: old }]);
        p = newProgress_(); p.prev = prev; p.gold = old.gold; // ゴールドとアイテムは引きつぐ
        logRows_(who, [{ type: 'courseChange', detail: { from: old.course || '標準', to: course || '標準' } }]);
      }
      p.course = course;
      write = true;
    }
    const res = fn(p);
    if (write) {
      try { recheckLessons_(p, who); } catch (e) { /* 見張りの失敗で、生徒の操作は止めない */ }
      const done = Object.keys(p.lessons || {}).filter(function (k) { return p.lessons[k].done; }).length;
      const r = rosterInfo_(who); // G〜I列：名簿のクラス・番号・名前（見やすくするため）
      const both = coursesOf_(who).length > 1, o = otherSummary_(p, false);
      const vals = [[who, JSON.stringify(p), new Date(), done, Math.round((p.studySec || 0) / 60), (p.course || '標準') + (both ? '（両方）' : ''), r.cls, r.no, r.name,
        o ? (o.course || '標準') + '：' + o.done + 'レッスン完了' : '']];
      if (row < 2) row = progressRow_(sh, who, true);
      vals[0][1] = writeProgressJson_(sh, row, p);
      sh.getRange(row, 1, 1, 10).setValues(vals);
    }
    return res;
  });
}
// 進捗(JSON) は1つのセルに5万字までしか入らない。B列に入りきらない分は、L列から右に4万5千字ずつ分けて入れる（読むときにつなげる）
const PJ_CHUNK = 45000, PJ_COL = 12, PJ_MAX = 12; // L列〜W列（合わせて約58万字まで）
function readProgressJson_(sh, row) {
  const first = String(sh.getRange(row, 2).getValue() || '');
  if (sh.getMaxColumns() < PJ_COL) return first;
  const n = Math.min(PJ_MAX, sh.getMaxColumns() - PJ_COL + 1);
  return first + sh.getRange(row, PJ_COL, 1, n).getValues()[0].map(String).join('');
}
// 続きの列に書いて、B列に入れる分を返す
function writeProgressJson_(sh, row, p) {
  compactProgress_(p);
  const s = JSON.stringify(p), parts = [];
  for (let i = 0; i < s.length; i += PJ_CHUNK) parts.push(s.slice(i, i + PJ_CHUNK));
  if (parts.length > PJ_MAX + 1) throw new Error('進み具合の記録が大きすぎます（' + s.length + '字）');
  const rest = parts.slice(1);
  if (rest.length || sh.getMaxColumns() >= PJ_COL) {
    if (sh.getMaxColumns() < PJ_COL + PJ_MAX - 1) sh.insertColumnsAfter(sh.getMaxColumns(), PJ_COL + PJ_MAX - 1 - sh.getMaxColumns());
    const cells = []; for (let k = 0; k < PJ_MAX; k++) cells.push(rest[k] || '');
    sh.getRange(row, PJ_COL, 1, PJ_MAX).setValues([cells]);
    if (rest.length && String(sh.getRange(1, PJ_COL).getValue()) !== '進捗(JSON)の続き') sh.getRange(1, PJ_COL).setValue('進捗(JSON)の続き');
  }
  return parts[0] || '';
}
// 終わったレッスンの「確かめるための記録」（どの単語をやったか）は、確かめ終わったら消す
function compactProgress_(p) {
  [p, p.other].forEach(function (q) {
    if (!q || !q.lessons) return;
    Object.keys(q.lessons).forEach(function (k) { const L = q.lessons[k]; if (L && L.done && !L.recheck) { delete L.ev; delete L.bot; } });
  });
}
// 生徒ごとのロック：全体のロックは「印をつける一瞬」だけ使い、あとは生徒ごとの印（キャッシュ）で順番を守る
function userLock_(who, fn) {
  const cache = CacheService.getScriptCache(), key = 'lk:' + who, token = Utilities.getUuid();
  const until = Date.now() + 25000;
  for (;;) {
    const sl = LockService.getScriptLock(); sl.waitLock(20000);
    let got = false;
    try { if (!cache.get(key)) { cache.put(key, token, 30); got = true; } } finally { sl.releaseLock(); }
    if (got) break;
    if (Date.now() > until) throw new Error('混んでいます');
    Utilities.sleep(250);
  }
  try { return fn(); } finally { try { if (cache.get(key) === token) cache.remove(key); } catch (e) { /* 30秒で自然に消える */ } }
}
// 「進捗」シートで、その生徒の行（覚えておいて、毎回さがさない）。create：なければ行を足す
function progressRow_(sh, who, create) {
  const cache = CacheService.getScriptCache(), key = 'row:' + who;
  const c = Number(cache.get(key));
  if (c >= 2 && c <= sh.getLastRow() && sh.getRange(c, 1).getValue() === who) return c;
  const find = function () { const n = sh.getLastRow(); return n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(function (r) { return r[0]; }).indexOf(who) + 2 : 1; };
  let row = find();
  if (row < 2 && create) { // 新しい生徒の行は、全体のロックの中で足す（2人が同じ行に書かないように）
    const sl = LockService.getScriptLock(); sl.waitLock(20000);
    try {
      row = find();
      if (row < 2) { sh.appendRow([who]); row = find(); progressHeader_(sh); }
    } finally { sl.releaseLock(); }
  }
  if (row >= 2) cache.put(key, String(row), 21600);
  return row;
}

function logRows_(who, events) {
  if (!events.length) return;
  const sh = sheet_('学習ログ', ['受信時刻', 'メール', '端末の時刻', '種類', 'レッスン', '単語', '内容']);
  const now = new Date();
  const rows = events.map(function (ev) {
    const detail = Object.assign({}, ev); ['type', 'lesson', 'word', 'at'].forEach(function (k) { delete detail[k]; });
    return [now, who, ev.at ? new Date(ev.at) : '', ev.type || '', ev.lesson || '', ev.word || '', JSON.stringify(ev.detail || detail)];
  });
  const sl = LockService.getScriptLock(); sl.waitLock(20000); // 行の位置を決めて書く一瞬だけ、全体のロック
  try { sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows); } finally { sl.releaseLock(); }
}

// ---------- コース（生徒ごとの単語リスト） ----------
// 「名簿」シートの「コース」列（1行目に「コース」と書いた列）に名前を書くと、その生徒は「単語_コース名」シートの単語を使う
// 例：コース列に「発展」→「単語_発展」シート。空欄の生徒は「単語」シート（標準）
let CUR_COURSE = ''; // いま処理している生徒のコース（1回の通信で1人なので、ここに覚えておく）
function courseOf_(email) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  if (!sh || sh.getLastRow() < 2) return '';
  const lastCol = sh.getLastColumn ? Math.max(1, sh.getLastColumn()) : 8;
  const head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  const col = head.indexOf('コース');
  if (col < 0) return '';
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, col + 1).getValues();
  const e = String(email).toLowerCase();
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]).trim().toLowerCase() === e) return String(rows[i][col]).trim();
  return '';
}
// 「両方」：標準と発展の両方を進める（アプリの村の画面で切りかえる）。発展のコース名は「両方:発展2」のように書ける。
// 書いていなければ、「単語_○○」シートが1つだけならそのコース、なければ「発展」
function coursesOf_(email) {
  const raw = String(courseOf_(email) || '').normalize('NFKC').trim();
  const m = raw.match(/^両方\s*(?:[:(]\s*([^)]*?)\s*\)?)?$/);
  if (!m) return [raw];
  let adv = (m[1] || '').trim();
  if (!adv) {
    const names = SpreadsheetApp.getActiveSpreadsheet().getSheets().map(function (x) { return x.getName(); }).filter(function (n) { return /^単語_./.test(n); });
    adv = names.length === 1 ? names[0].slice(3) : '発展';
  }
  return ['', adv];
}
// コースごとの記録：lessons・stats・pop・final など。ゴールド・アイテム・1日のレッスン数・学習時間などは2つのコースで共通
const SHARED_KEYS = ['v', 'createdAt', 'gold', 'days', 'evAt', 'studySec', 'prev', 'other'];
function swapCourse_(p, to) {
  const cur = {};
  Object.keys(p).forEach(function (k) { if (SHARED_KEYS.indexOf(k) < 0) { cur[k] = p[k]; delete p[k]; } });
  const next = p.other && (p.other.course || '') === to ? p.other.data : { lessons: {}, stats: {} };
  Object.keys(next).forEach(function (k) { p[k] = next[k]; });
  p.lessons = p.lessons || {}; p.stats = p.stats || {};
  p.course = to;
  p.other = { course: cur.course || '', data: cur };
}
// 村の画面の「深淵の世界へ」「元の世界へ」
function switchCourse_(p, who, to) {
  const list = coursesOf_(who);
  to = String(to || '');
  if (list.length < 2 || list.indexOf(to) < 0) return { ok: false, error: 'このコースには 切りかえられません' };
  if ((p.course || '') !== to) {
    const from = p.course || '';
    swapCourse_(p, to);
    logRows_(who, [{ type: 'courseSwitch', detail: { from: from || '標準', to: to || '標準' } }]);
  }
  CUR_COURSE = to;
  return { ok: true, course: to, courses: list, words: loadWords_(), progress: publicProgress_(p), config: publicConfig_() };
}
// しまってあるほうのコースの進み具合（完了レッスン数・レッスン数）
function otherSummary_(p, withTotal) {
  if (!p.other) return null;
  const o = p.other.data || {}, done = Object.keys(o.lessons || {}).filter(function (k) { return o.lessons[k].done; }).length;
  let total = 0;
  if (withTotal) { const keep = CUR_COURSE; try { CUR_COURSE = p.other.course || ''; total = lessonCount_(config_()); } catch (e) { /* シートがない */ } finally { CUR_COURSE = keep; } }
  return { course: p.other.course || '', done: done, total: total };
}
function courseSheetName_(course) { return course ? '単語_' + course : '単語'; }

const WORDS_CACHE = {};
function loadWords_(course) {
  const c = course === undefined ? CUR_COURSE : course;
  if (WORDS_CACHE[c]) return WORDS_CACHE[c];
  const name = courseSheetName_(c);
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) throw new Error('「' + name + '」シートがありません（名簿のコース：' + (c || '標準') + '）');
  // 列：A 英単語、B 意味、C〜K 例文・空欄・和訳（3組）、L〜N 全訳1〜3（なくてもよい：解答のときに出す、穴のない和訳）
  // O レッスン（なくてもよい）：番号を書くと、その単語はそのレッスンに入る（例：8 → レッスン8に追加）。空欄なら、順番どおりに均等に分ける
  // P 選択肢に出さない単語（なくてもよい）：その単語が正解の4択で、ほかの選択肢に出さない単語（カンマ区切り。例文によって別解になる単語など）
  const cols = Math.max(11, Math.min(16, sh.getLastColumn ? sh.getLastColumn() : 16));
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, cols).getValues();
  WORDS_CACHE[c] = vals.filter(function (r) { return String(r[0]).trim(); }).map(function (r) {
    const ex = [];
    for (let i = 0; i < 3; i++) {
      const en = String(r[2 + i * 3] || '').trim();
      if (en) ex.push({ en: en, blank: String(r[3 + i * 3] || '').trim(), ja: String(r[4 + i * 3] || '').trim(), full: String(r[11 + i] || '').trim() });
    }
    const L = Math.floor(Number(r[14]) || 0);
    const o = { word: String(r[0]).trim(), meaning: String(r[1]).trim(), ex: ex };
    if (L > 0) o.lesson = L;
    const av = String(r[15] || '').split(/[,、，\s]+/).map(function (x) { return x.trim(); }).filter(String);
    if (av.length) o.avoid = av;
    return o;
  });
  return WORDS_CACHE[c];
}

// 「設定」シート（A列：項目、B列：値）
function config_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('設定');
  const m = {};
  if (sh && sh.getLastRow() >= 1) sh.getRange(1, 1, sh.getLastRow(), 2).getValues().forEach(function (r) { m[String(r[0]).trim()] = r[1]; });
  const num = function (k, def) { const v = Number(m[k]); return isFinite(v) && m[k] !== '' && m[k] != null ? v : def; };
  const bool = function (k, def) { const v = m[k]; if (v === '' || v == null) return def; return v === true || /^(true|はい|yes|1|○|on)$/i.test(String(v).trim()); };
  return {
    users: String(m['使える人'] || '').split(/[,\s、]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(String),
    dailyLimit: num('1日のレッスン上限', 3),
    lessonCount: num('レッスン数（0なら自動）', 0),
    newPerLesson: num('1レッスンの新しい単語の数', 17),
    courseMinPer: num('発展コースの1レッスンの最低語数', 10),
    goldClear: num('ゴールド：レッスンをクリア', 10),
    goldReplay: num('ゴールド：クリアしたレッスンにもう一度取り組む（2ステップ以上）', 5),
    goldReplayMax: num('ゴールド：もう一度取り組むでもらえる1日の回数', 2),
    goldLogin: num('ゴールド：ログイン（1日1回）', 2),
    goldStreak: num('ゴールド：連続ログインのボーナス（5日ごと）', 5),
    gachaCost: num('ガチャ1回のゴールド', 110),
    reviewMin: num('復習の単語の数（最小）', 3),
    reviewMax: num('復習の単語の数（最大）', 8),
    appName: String(m['アプリの名前'] || '単語の冒険').trim(),
    subtitle: String(m['サブタイトル'] || '〜 忘却の魔王から ことばの王国を救え 〜').trim(),
    tryAnytime: bool('抜き打ち・最終試験をいつでも受けられる（試作品用）', true),
    allowSkip: bool('レッスンをスキップできる（試作品用）', true),
    leaveOk: bool('途中でやめてもよい', true), // はい：テストの途中で画面を離れても不正解にしない・抜き打ちと最終試験は続きから
    order: String(m['単語の順番'] || 'リスト順').trim(),
    period: String(m['使える期間'] || '').trim(),
    always: String(m['いつでも使える人'] || '').normalize('NFKC').split(/[,\s、]+/).map(function (s) { return s.trim().toLowerCase().replace(/^([^@-]+)-0*(\d+)$/, function (_, c, n) { return normClass_(c) + '-' + Number(n); }); }).filter(String),
    popN: num('抜き打ちテストの問題数', 15),
    popPass: num('抜き打ちテストの合格点', 10),
    popMaxGap: Math.max(1, num('抜き打ちテストの最大間隔（日）', 5)),
    popMinGap: Math.max(1, num('抜き打ちテストの最短間隔（日）', 3)), // 生徒側には送らない
    pinKeep: Math.max(0, num('単語を足したレッスンに残す元の単語の数', 6)),
    alertTo: String(m['要確認の通知先'] || '').trim(),
    finalN: num('最終試験の問題数', 30),
    finalPass: num('最終試験の合格点', 22),
    finalWaitMin: num('最終試験の再挑戦まで（分）', 10),
    finalMax: num('最終試験の回数の上限', 5),
    pronBad: num('発音：はっきり違う音とみなす点（小さいほど甘い）', -7),
    pronRatio: num('発音：はっきり違う音の割合の上限（0〜1）', 0.4),
    pronMatch: num('発音：聞き取れた音と正しい音の一致率の下限（0〜1）', 0.5),
    pronLowSignal: bool('発音：AIがほとんど聞き取れないときは不合格', true),
    pronPairs: bool('発音：rとl・bとvを見分ける', true),
    pronPairLimit: num('発音：rとl・bとvの厳しさ（小さいほど甘い）', -3.5),
    pronInsert: bool('発音：余分な母音を不合格にする', false),
    pronNeed: num('発音：合格に必要な回数', 1)
  };
}

// 使えるか：「設定」シートの「使える人」に、次のどれかを書く（カンマ区切りで組み合わせてよい）
//  ・メールアドレス（その人だけ）　例：taro@aikogakuen.net
//  ・@ で始まるドメイン（そのドメインの全員）　例：@aikogakuen.net
//  ・名簿（「名簿」シートのA列にメールがある人全員）
function isAllowed_(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return false;
  return config_().users.some(function (u) {
    if (u === e) return true;
    if (u.charAt(0) === '@') return e.slice(-u.length) === u;
    if (u === '名簿') return inRoster_(e);
    return false;
  });
}
// 使える期間：「設定」シートの「使える期間」に、日付（2026-12-16）や期間（2026-12-16〜2027-01-14）をカンマで区切って書く
// 空なら、いつでも使える。「いつでも使える人」（先生など）は、期間に関係なく使える
function periodOpen_(email) {
  const cfg = config_();
  if (!cfg.period) return { open: true };
  const e = String(email || '').toLowerCase();
  if (cfg.always.some(function (u) { return u === e || (u.charAt(0) === '@' && e.slice(-u.length) === u); })) return { open: true };
  if (cfg.always.some(function (u) { return /^[^@\s]+-\d+$/.test(u); })) { // 「クラス-番号」（例：a-5）：名簿のC列（クラス）・D列（番号）で照らし合わせる
    const cn = rosterClassNo_(e);
    if (cn && cfg.always.indexOf(cn) >= 0) return { open: true };
  }
  const today = today_(), ranges = [];
  cfg.period.split(/[,、\n]+/).forEach(function (part) {
    const d = part.match(/\d{4}[-\/]\d{1,2}[-\/]\d{1,2}/g);
    if (!d) return;
    const norm = function (x) { const a = x.split(/[-\/]/); return a[0] + '-' + ('0' + a[1]).slice(-2) + '-' + ('0' + a[2]).slice(-2); };
    ranges.push([norm(d[0]), norm(d[d.length - 1])]);
  });
  if (!ranges.length) return { open: true };
  if (ranges.some(function (r) { return today >= r[0] && today <= r[1]; })) return { open: true };
  const next = ranges.map(function (r) { return r[0]; }).filter(function (d) { return d > today; }).sort()[0];
  const md = function (d) { return Number(d.slice(5, 7)) + '月' + Number(d.slice(8, 10)) + '日'; };
  return { open: false, message: next ? 'このアプリは ' + md(next) + ' から 使えます。それまで 待っていてね。' : 'このアプリを 使える期間は 終わりました。' };
}

// 名簿から「クラス-番号」（例：a-5）を作る。クラスは小文字・全角を半角に・「組」などを取る
function normClass_(c) { return String(c).normalize('NFKC').trim().toLowerCase().replace(/[組年\s]/g, ''); }
function rosterClassNo_(email) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  if (!sh || sh.getLastRow() < 2) return '';
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === email) {
      const c = normClass_(rows[i][2]), n = Number(String(rows[i][3]).normalize('NFKC'));
      return c && n ? c + '-' + n : '';
    }
  }
  return '';
}

function inRoster_(email) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  if (!sh || sh.getLastRow() < 2) return false;
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().some(function (r) { return String(r[0]).trim().toLowerCase() === email; });
}

function sheet_(name, header) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(header); sh.setFrozenRows(1); }
  return sh;
}

function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

function hash_(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

function seededShuffle_(arr, seed) {
  const a = arr.slice();
  let x = seed || 1;
  const rnd = function () { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

// ---------- 部品 ----------
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function appendRow_(name, header, row) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(name, header);
    sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }
}

function secret_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SECRET', s); }
  return s;
}

function b64_(bytesOrString) {
  return Utilities.base64EncodeWebSafe(bytesOrString).replace(/=+$/, '');
}

function sign_(payload) {
  return b64_(Utilities.computeHmacSha256Signature(payload, secret_()));
}

function makeToken_(email) {
  const payload = email + '|' + Date.now();
  return b64_(Utilities.newBlob(payload).getBytes()) + '.' + sign_(payload);
}

function verifyToken_(token) {
  if (!token || token.indexOf('.') < 0) return null;
  const parts = token.split('.');
  let payload;
  try {
    const pad = parts[0] + '==='.slice((parts[0].length + 3) % 4);
    payload = Utilities.newBlob(Utilities.base64DecodeWebSafe(pad)).getDataAsString();
  } catch (e) { return null; }
  if (sign_(payload) !== parts[1]) return null;
  const p = payload.split('|');
  if (Date.now() - Number(p[1]) > TOKEN_DAYS * 86400000) return null;
  return p[0];
}

// ===== 本番用 =====
// 本番の設定にする（スプレッドシートのエディタで1回だけ実行）。発音の甘さなど、試作品で調整した値はそのまま残す
function setupProduction() {
  setup();
  const set = {
    '使える人': '名簿, ' + Session.getEffectiveUser().getEmail(),
    '1日のレッスン上限': 5,
    'レッスン数（0なら自動）': 30,
    '復習の単語の数（最小）': 0,
    '復習の単語の数（最大）': 0,
    '抜き打ち・最終試験をいつでも受けられる（試作品用）': 'いいえ',
    'レッスンをスキップできる（試作品用）': 'いいえ',
    '単語の順番': 'リスト順',
    '使える期間': '2026-12-16〜2027-01-14',
    'ガチャ1回のゴールド': 110,
    '抜き打ちテストの合格点': 10,
  };
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('設定');
  const vals = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  vals.forEach(function (r, i) { const k = String(r[0]).trim(); if (Object.prototype.hasOwnProperty.call(set, k)) sh.getRange(i + 1, 2).setValue(set[k]); });
  const roster = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  if (roster && String(roster.getRange(1, 5).getValue()).trim() === '') roster.getRange(1, 5).setValue('コース'); // 空欄＝標準、「発展」＝「単語_発展」シート
  Logger.log('本番の設定にしました。「設定」シートを確認してください');
}
// 「進捗」シートの F〜I列の見出し
function progressHeader_(sh) {
  if (String(sh.getRange(1, 10).getValue()) !== 'ほかのコース') sh.getRange(1, 6, 1, 5).setValues([['コース', 'クラス', '番号', '名前', 'ほかのコース']]);
}
// 名簿のクラス・番号・名前（名簿にない人は空欄）
function rosterInfo_(email) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  const e = String(email).trim().toLowerCase();
  if (sh && sh.getLastRow() >= 2) {
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim().toLowerCase() === e) return { name: String(rows[i][1]).trim(), cls: String(rows[i][2]).trim(), no: rows[i][3] === '' ? '' : rows[i][3] };
    }
  }
  return { name: '', cls: '', no: '' };
}
// ---------- 想定外の動きの見張り ----------
// アプリの画面からはできない操作・ありえない速さ・記録の足りないレッスン完了などを見つけたら、「要確認」シートに書き、先生にメールで知らせる
// あくまで「疑い」。電波が切れて記録の一部が届かなかったときなどにも出ることがあるので、本人に話を聞いて確かめる
const EVENT_TYPES = ['ambig', 'quiz', 'pron', 'pronTry', 'write', 'test', 'popAns', 'finalAns', 'step', 'time', 'skip', 'hwMiss', 'hwRewrite', 'hwSample'];
// レッスン中の記録から、どの単語を どのステップで やったかを覚える（レッスン完了のときに確かめる）
function noteEvidence_(p, ev) {
  const L = p.lessons[ev.lesson];
  if (!L || (L.done && !L.recheck) || ev.replay || !ev.word) return;
  const k = ev.type === 'quiz' ? (ev.correct ? 'quiz' : '') : (['pron', 'write', 'test'].indexOf(ev.type) >= 0 ? ev.type : '');
  if (!k) return;
  const e = (L.ev = L.ev || {}); const a = (e[k] = e[k] || []);
  if (a.indexOf(ev.word) < 0 && a.length < 200) a.push(String(ev.word).slice(0, 60));
}
const AMBIG_HEAD = ['時刻', 'クラス', '番号', '名前', 'コース', 'レッスン', '正解', '生徒が選んだ', '例文', '選択肢', '先生のメモ', 'メール'];
// メニュー「選択肢の報告を 学習ログから 集める」：Code.gs を貼りかえる前に届いた報告（学習ログの「ambig」）も、「選択肢の報告」シートに入れる（もう入っている報告は入れない）
function collectAmbigReports() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), log = ss.getSheetByName('学習ログ');
  const sh = sheet_('選択肢の報告', AMBIG_HEAD);
  if (String(sh.getRange(1, 12).getValue()) !== 'メール') sh.getRange(1, 1, 1, AMBIG_HEAD.length).setValues([AMBIG_HEAD]);
  const key = function (mail, word, picked, en) { return [String(mail).toLowerCase(), word, picked, en].join('\t'); };
  const have = {};
  if (sh.getLastRow() >= 2) sh.getRange(2, 1, sh.getLastRow() - 1, AMBIG_HEAD.length).getValues().forEach(function (r) { have[key(r[11], r[6], r[7], r[8])] = 1; });
  const roster = {}, rs = ss.getSheetByName('名簿');
  if (rs && rs.getLastRow() >= 2) rs.getRange(2, 1, rs.getLastRow() - 1, 4).getValues().forEach(function (r) { roster[String(r[0]).trim().toLowerCase()] = { name: String(r[1]).trim(), cls: String(r[2]).trim(), no: r[3] }; });
  const out = [], CH = 20000, n = log ? log.getLastRow() - 1 : 0;
  for (let start = 2; start < n + 2; start += CH) {
    log.getRange(start, 1, Math.min(CH, n + 2 - start), 7).getValues().forEach(function (r) {
      if (r[3] !== 'ambig') return;
      let d = {}; try { d = JSON.parse(r[6]) || {}; } catch (e) { return; }
      const mail = String(r[1]).trim().toLowerCase(), word = String(r[5]), picked = String(d.picked || ''), en = String(d.en || '').slice(0, 300);
      const k = key(mail, word, picked, en); if (have[k]) return; have[k] = 1;
      const info = roster[mail] || { name: '', cls: '', no: '' };
      out.push([r[2] || r[0], info.cls, info.no, info.name, d.c || '', r[4], word, picked, en, String(d.choices || ''), '', mail]);
    });
  }
  if (out.length) sh.getRange(sh.getLastRow() + 1, 1, out.length, AMBIG_HEAD.length).setValues(out);
  try { SpreadsheetApp.getUi().alert('学習ログから ' + out.length + '件の報告を「選択肢の報告」シートに入れました'); } catch (e) { /* なし */ }
  return out.length;
}
// 生徒が「えらんだ ことばも 正しいと思う」と知らせた4択：「選択肢の報告」シートに書く（メールは送らない）
// 先生が見て、本当に別解なら、単語シートのP列「選択肢に出さない単語」に書く（正解の単語の行に、出さない単語を）
function ambigReport_(who, p, list) {
  const info = rosterInfo_(who);
  const sh = sheet_('選択肢の報告', AMBIG_HEAD);
  const now = new Date();
  const rows = list.map(function (ev) {
    const d = ev.detail || {};
    return [now, info.cls, info.no, info.name, p.course || '標準', ev.lesson || '', String(ev.word || '').slice(0, 60), String(d.picked || '').slice(0, 60), String(d.en || '').slice(0, 300), String(d.choices || '').slice(0, 200), '', who];
  });
  const sl = LockService.getScriptLock(); sl.waitLock(20000);
  try { sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows); } finally { sl.releaseLock(); }
}
// レッスン完了のときに確かめる。速すぎる完了は、すぐ知らせる。
// 記録が足りないだけのときは、すぐには知らせない（電波や通信の順番で、完了より あとに届く記録がある）。
// あとから届いた記録で足りれば、知らせない。完了から30分たっても足りなければ、「要確認」に書いてメールで知らせる
const RECHECK_MIN = 30;
function lessonGaps_(L) {
  const words = L.words || [], need = Math.ceil(words.length * 0.8), e = L.ev || {}, why = [];
  const has = function (k) { return (e[k] || []).filter(function (w) { return words.indexOf(w) >= 0; }).length; };
  [['quiz', '呪文の書（穴うめ）で正解'], ['pron', '詠唱（発音）'], ['write', '刻印（書く練習）'], ['test', '試練（書きのテスト）']].forEach(function (x) {
    const c = has(x[0]); if (c < need) why.push(x[1] + 'の記録が ' + c + '/' + words.length + '語分しかない');
  });
  const steps = [1, 2, 3, 4].filter(function (k) { return !(L.steps || {})[k]; });
  if (steps.length) why.push('ステップ' + steps.join('・') + 'を終えた記録がない');
  return why;
}
function checkLesson_(p, who, n, L) {
  const words = L.words || [];
  const sec = Math.round((Date.now() - (L.startedAt || Date.now())) / 1000), minSec = words.length * 8;
  const gaps = lessonGaps_(L);
  if (sec < minSec) {
    const why = ['始めてから ' + sec + '秒で完了（' + words.length + '語なら ふつうは10分以上）'].concat(gaps);
    L.flag = why; suspect_(who, 'レッスン' + n + 'の完了', why.join('\n'));
  } else if (gaps.length) {
    L.recheck = Date.now(); // あとで確かめ直す（recheckLessons_）
  }
}
// 確かめ直し待ちのレッスン：記録が足りたら何もしない。30分たっても足りなければ知らせる
function recheckLessons_(p, who) {
  Object.keys(p.lessons || {}).forEach(function (k) {
    const L = p.lessons[k];
    if (!L || !L.recheck) return;
    const gaps = lessonGaps_(L);
    if (!gaps.length) { delete L.recheck; return; }
    if (Date.now() - L.recheck < RECHECK_MIN * 60000) return;
    delete L.recheck;
    L.flag = gaps;
    suspect_(who, 'レッスン' + k + 'の完了', gaps.join('\n') + '\n（完了から' + RECHECK_MIN + '分たっても、記録が届いていない）');
  });
}
// ---------- 自動で進めた疑い（道具で画面を押させる・記録を作って送る） ----------
// レッスン中の記録の「形」と「速さ」を数えておき、完了のときに確かめる。メニューの「自動で進めた疑いを さがす」でも、学習ログ全体から同じ基準で探す
//  ① アプリでは作られない形の発音の記録（聞こえた音は「M EY JH ER」のような音の並びだけ。単語そのものや、r/l の取りちがえなのに指摘が空、は出ない）
//  ② 呪文の書で 0.25秒未満の答えが5問以上（例文を読んで選ぶのは無理な速さ）
//  ③ 答えた時間・ヒントを開いた時間が「ちょうど○秒」（±0.01秒）にそろう：人なら50回に1回くらい。15回以上のうち6回以上・2割以上
//  ④ 1つのステップの記録が、単語の数に比べて速すぎる（端末の時刻で、最初の記録から最後の記録まで）
//     刻印（書く練習）1語8秒・詠唱（発音）1語2秒・試練（書きのテスト）1語2.5秒 より速い
const BOT_RULE = { fastMs: 250, fastN: 5, roundTol: 10, roundMinN: 15, roundN: 6, roundRate: 0.2, sec: { write: 8, pron: 2, test: 2.5 } };
// 1件の記録を数える。d：記録の中身（pronTry は detail、それ以外は記録そのもの）、at：端末の時刻（ミリ秒）
function botNote_(b, type, word, at, d) {
  d = d || {};
  if (type === 'quiz') {
    const ms = Number(d.ms);
    if (ms >= 0 && ms < BOT_RULE.fastMs) b.fast = (b.fast || 0) + 1;
    const ts = [ms].concat(String(d.hintAt || '').split(',').map(Number));
    ts.forEach(function (t) {
      if (!(t >= 1000)) return;
      b.tN = (b.tN || 0) + 1;
      const r = t % 1000; if (r <= BOT_RULE.roundTol || r >= 1000 - BOT_RULE.roundTol) b.tR = (b.tR || 0) + 1;
    });
  } else if (type === 'pronTry') {
    const heard = d.heard, why = String(d.why || ''), codes = d.codes;
    let bad = '';
    if (typeof heard === 'string' && heard && !/^[A-Z]{1,2}( [A-Z]{1,2})*$/.test(heard)) bad = '聞こえた音が「' + heard.slice(0, 20) + '」';
    else if (/[A-Z]+→[A-Z]+/.test(why) && typeof codes === 'string' && !/RL|BV/.test(codes)) bad = '取りちがえ「' + why.slice(0, 20) + '」なのに指摘が空';
    if (bad) { b.forged = (b.forged || 0) + 1; if (!b.ex) b.ex = String(word || '').slice(0, 30) + '：' + bad; }
  }
  if (at > 0 && (type === 'write' || type === 'pron' || type === 'test')) {
    const s = (b.span = b.span || {}), x = (s[type] = s[type] || { a: at, z: at, w: [] });
    x.a = Math.min(x.a, at); x.z = Math.max(x.z, at);
    if (word && x.w.indexOf(word) < 0 && x.w.length < 100) x.w.push(String(word).slice(0, 40));
  }
}
function botReasons_(b) {
  const why = []; b = b || {};
  if (b.forged) why.push('アプリでは作られない形の発音の記録が ' + b.forged + '件（' + b.ex + '）');
  if ((b.fast || 0) >= BOT_RULE.fastN) why.push('呪文の書で 0.25秒未満の答えが ' + b.fast + '問');
  if ((b.tN || 0) >= BOT_RULE.roundMinN && (b.tR || 0) >= BOT_RULE.roundN && b.tR / b.tN >= BOT_RULE.roundRate)
    why.push('答えた時間が「ちょうど○秒」にそろったものが ' + b.tR + '/' + b.tN + '回（人なら50回に1回くらい）');
  const name = { write: '刻印（書く練習）', pron: '詠唱（発音）', test: '試練（書きのテスト）' };
  ['pron', 'write', 'test'].forEach(function (k) {
    const x = b.span && b.span[k]; if (!x || x.w.length < 10) return;
    const sec = Math.round((x.z - x.a) / 1000), min = Math.round((x.w.length - 1) * BOT_RULE.sec[k]);
    if (sec < min) why.push(name[k] + ' ' + x.w.length + '語の記録が ' + sec + '秒の間に（ふつうは' + min + '秒以上）');
  });
  return why;
}
// レッスン中の記録を数える（applyEvents_ から）
function botEvent_(p, ev) {
  const L = p.lessons[ev.lesson];
  if (!L || L.done || !L.watch || ev.replay) return;
  if (['quiz', 'pronTry', 'pron', 'write', 'test'].indexOf(ev.type) < 0) return;
  botNote_((L.bot = L.bot || {}), ev.type, ev.word, Number(ev.at) || 0, ev.type === 'pronTry' ? ev.detail : ev);
}
// メニュー「自動で進めた疑いを さがす」：学習ログ全体から、生徒・レッスンごとに同じ基準で探して「自動の疑い」シートに書く（メールは送らない）
const BOT_HEAD = ['クラス', '番号', '名前', 'メール', 'レッスン', '最後の記録（端末の時刻）', 'くわしく'];
function scanBotLog() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const roster = {};
  const rs = ss.getSheetByName('名簿');
  if (rs && rs.getLastRow() >= 2) rs.getRange(2, 1, rs.getLastRow() - 1, 4).getValues().forEach(function (r) { roster[String(r[0]).trim().toLowerCase()] = { name: String(r[1]).trim(), cls: String(r[2]).trim(), no: r[3] }; });
  const log = ss.getSheetByName('学習ログ');
  const groups = {}, CH = 20000, n = log ? log.getLastRow() - 1 : 0;
  for (let start = 2; start < n + 2; start += CH) {
    log.getRange(start, 1, Math.min(CH, n + 2 - start), 7).getValues().forEach(function (r) {
      const type = r[3]; if (['quiz', 'pronTry', 'pron', 'write', 'test'].indexOf(type) < 0) return;
      let d = {}; try { d = JSON.parse(r[6]) || {}; } catch (e) { return; }
      if (d.replay) return; // クリアしたレッスンのやり直しは入れない
      const mail = String(r[1]).trim().toLowerCase(), key = mail + '\t' + (d.c || '') + '\t' + r[4];
      const g = groups[key] = groups[key] || { mail: mail, lesson: r[4], c: d.c || '', b: {}, last: 0 };
      const at = r[2] instanceof Date ? r[2].getTime() : (r[2] ? new Date(r[2]).getTime() : 0) || 0;
      if (at > g.last) g.last = at;
      botNote_(g.b, type, r[5], at, d);
    });
  }
  const out = [];
  Object.keys(groups).forEach(function (k) {
    const g = groups[k], why = botReasons_(g.b); if (!why.length) return;
    const info = roster[g.mail] || { name: '', cls: '', no: '' };
    out.push([info.cls, info.no, info.name, g.mail, g.c ? g.c + '：' + g.lesson : g.lesson, g.last ? new Date(g.last) : '', why.join('\n')]);
  });
  out.sort(function (a, b) { return String(a[0]).localeCompare(String(b[0])) || (Number(a[1]) || 0) - (Number(b[1]) || 0) || String(a[3]).localeCompare(String(b[3])) || (Number(a[4]) || 0) - (Number(b[4]) || 0); });
  let sh = ss.getSheetByName('自動の疑い');
  if (!sh) sh = ss.insertSheet('自動の疑い');
  const last = sh.getLastRow();
  if (last >= 1) sh.getRange(1, 1, last, BOT_HEAD.length).clearContent();
  const people = out.map(function (r) { return r[3]; }).filter(function (m, i, a) { return a.indexOf(m) === i; }).length;
  sh.getRange(1, 1).setValue('自動で進めた疑い：' + people + '人・' + out.length + 'レッスン（' + Utilities.formatDate(new Date(), TZ, 'M/d HH:mm') + ' 時点。あくまで疑い。本人に話を聞いて確かめる）');
  sh.getRange(3, 1, 1, BOT_HEAD.length).setValues([BOT_HEAD]);
  if (out.length) sh.getRange(4, 1, out.length, BOT_HEAD.length).setValues(out);
  return out.length;
}
// テストの結果：出題した単語だけを、1回ずつ数える（ほかの単語・2回目は数えない。足りない単語は不正解）
function checkResults_(who, name, pending, results) {
  const words = pending.words || [], seen = {}, why = [];
  results = Array.isArray(results) ? results : [];
  const out = [];
  results.forEach(function (r) {
    const w = r && String(r.word);
    if (words.indexOf(w) < 0) { why.push('出題していない単語「' + String(w).slice(0, 30) + '」の答え'); return; }
    if (seen[w]) { why.push('同じ単語「' + w + '」の答えが2回'); return; }
    seen[w] = 1; out.push({ word: w, ok: r.ok === true });
  });
  words.forEach(function (w) { if (!seen[w]) out.push({ word: w, ok: false }); });
  if (results.length !== words.length) why.push(words.length + '問なのに、答えが ' + results.length + '問分');
  if (!pending.begun) why.push('テストを始めた記録がないのに、結果だけが届いた');
  else { const sec = Math.round((Date.now() - pending.begun) / 1000); if (sec < words.length * 3) why.push(words.length + '問を ' + sec + '秒で終えた（1問3秒未満）'); }
  const uniq = why.filter(function (x, i) { return why.indexOf(x) === i; });
  if (uniq.length) suspect_(who, name + 'の結果', uniq.slice(0, 10).join('\n'));
  return out;
}
function suspect_(who, kind, detail) {
  try {
    const info = rosterInfo_(who);
    if (!info.name) return; // 名簿にない人（先生など）は見張らない
    const now = new Date();
    const sh = sheet_('要確認', ['時刻', 'クラス', '番号', '名前', 'メール', '種類', 'くわしく', '確認ずみ']);
    const sl = LockService.getScriptLock(); sl.waitLock(20000);
    try { sh.appendRow([now, info.cls, info.no, info.name, who, kind, detail, '']); } finally { sl.releaseLock(); }
    logRows_(who, [{ type: 'suspect', detail: { kind: kind, detail: detail } }]);
    alertMail_(who, info, kind, detail, now);
  } catch (e) { /* 見張りの失敗で、生徒の操作は止めない */ }
}
function alertMail_(who, info, kind, detail, now) {
  const to = config_().alertTo || Session.getEffectiveUser().getEmail();
  if (!to || /^(なし|no|off)$/i.test(to)) return;
  const cache = CacheService.getScriptCache(), key = 'alert:' + who + ':' + kind, day = 'alertN:' + today_();
  if (cache.get(key)) return; // 同じ生徒・同じ種類は 6時間に1回まで
  const sent = Number(cache.get(day) || 0);
  if (sent >= 40) return; // 1日40通まで（あとは「要確認」シートだけ）
  cache.put(key, '1', 21600); cache.put(day, String(sent + 1), 21600);
  const who2 = (info.cls ? info.cls + ' ' : '') + (info.no !== '' ? info.no + '番 ' : '') + info.name;
  MailApp.sendEmail(to, '【単語の冒険】要確認：' + who2 + '（' + kind + '）',
    '単語の冒険で、ふだんの使い方では起こらない動きがありました。\n\n' +
    '生徒：' + who2 + '（' + who + '）\n時刻：' + Utilities.formatDate(now, TZ, 'M/d HH:mm') + '\n種類：' + kind + '\n\n' + detail + '\n\n' +
    '※ 電波が切れて記録の一部が届かなかったときなどにも出ることがあります。本人に話を聞いて確かめてください。\n' +
    '※ スプレッドシートの「要確認」シートに一覧があります。「学習ログ」シートをこのメールアドレスで絞りこむと、前後の動きが見られます。\n' +
    '※ 同じ生徒・同じ種類のメールは6時間に1通までです（シートにはすべて書きます）。');
}
// メールを送れるようにする（Code.gs を貼り替えたら、デプロイの前に1回だけ実行して、許可する）
function testAlert() {
  const to = config_().alertTo || Session.getEffectiveUser().getEmail();
  MailApp.sendEmail(to, '【単語の冒険】要確認メールのテスト', '想定外の動きがあったときは、このアドレスに知らせます。');
  sheet_('要確認', ['時刻', 'クラス', '番号', '名前', 'メール', '種類', 'くわしく', '確認ずみ']);
  Logger.log(to + ' にテストのメールを送りました');
}

// ---------- ギルドマスターからの通達（お知らせ。先生から生徒へ） ----------
// 「お知らせ」シート：A 日付（この日時から出す。空欄ならすぐ）、B 宛先、C タイトル、D 本文、E 出す（「いいえ」で隠す）
// 宛先：空欄か「全員」→ 全員。ほかは カンマで区切って組み合わせる：クラス（例：A組・1-3）、クラス-番号（例：a-5）、メールアドレス、コース名（例：アドバンスド）
// 生徒は読むだけ（返信はできない）
function makeNoticeSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName('お知らせ')) { Logger.log('「お知らせ」シートは もうあります'); return; }
  const sh = ss.insertSheet('お知らせ');
  sh.getRange(1, 1, 1, 5).setValues([['日付（この日時から出す）', '宛先（空欄＝全員）', 'タイトル', '本文', '出す（はい／いいえ）']]).setFontWeight('bold');
  sh.appendRow([new Date(), '全員', '冬休みの 冒険、はじまり！', '毎日 少しずつ 進めよう。\nアプリで 覚えた 単語は、ノートにも 書いて 練習しよう。', 'はい']);
  sh.setFrozenRows(1); sh.setColumnWidth(1, 150); sh.setColumnWidth(2, 140); sh.setColumnWidth(3, 220); sh.setColumnWidth(4, 480);
  sh.getRange('D:D').setWrap(true);
  Logger.log('「お知らせ」シートを作りました。2行目は見本です（いらなければ消すか、E列を「いいえ」に）');
}
function noticesFor_(who) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('お知らせ');
  if (!sh || sh.getLastRow() < 2) return [];
  const e = String(who || '').toLowerCase(), info = rosterInfo_(e), cls = normClass_(info.cls), cn = rosterClassNo_(e);
  const courses = coursesOf_(e).filter(String);
  const now = new Date();
  const hit = function (to) {
    const t = String(to || '').normalize('NFKC').trim();
    if (!t || t === '全員') return true;
    return t.split(/[,、\n]+/).some(function (x) {
      x = x.trim(); const lx = x.toLowerCase();
      if (!x) return false;
      if (lx === e) return true;
      if (lx.charAt(0) === '@' && e.slice(-lx.length) === lx) return true;
      if (courses.indexOf(x) >= 0) return true;
      if (cls && normClass_(x) === cls) return true;
      const m = lx.match(/^([^@-]+)-0*(\d+)$/);
      if (m && cn && normClass_(m[1]) + '-' + Number(m[2]) === cn) return true;
      return false;
    });
  };
  const out = [];
  sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(function (r) {
    const title = String(r[2] || '').trim(), body = String(r[3] || '').trim();
    if (!title && !body) return;
    if (/^(いいえ|no|false|×|0)$/i.test(String(r[4]).trim()) || r[4] === false) return;
    const d = r[0] instanceof Date ? r[0] : (r[0] ? new Date(r[0]) : null);
    if (d && !isNaN(d) && d > now) return; // 予約：その日時になってから出す
    if (!hit(r[1])) return;
    const at = d && !isNaN(d) ? d.getTime() : 0;
    out.push({ id: String(hash_(title + '|' + body + '|' + at)), at: at, title: title, body: body });
  });
  return out.sort(function (a, b) { return b.at - a.at; }).slice(0, 30);
}

// 「進捗（クラス順）」シートを作る（1回だけ手動で実行）。名簿の全員を、クラスごとに出席番号順で並べ、「進捗」シートの数字を式で引いてくる
// 式なので、生徒が進めると自動で更新される。まだ始めていない生徒は 0 で出る。「進捗」シートそのものは並べかえない（アプリが書きこむ場所のため）
function makeClassView() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('進捗（クラス順）') || ss.insertSheet('進捗（クラス順）');
  sh.clear();
  sh.getRange(1, 1, 1, 8).setValues([['クラス', '番号', '名前', 'コース', '完了レッスン数', '学習時間(分)', '最後に使った時刻', 'ほかのコース']]).setFontWeight('bold');
  sh.getRange(2, 1).setFormula(classViewFormula_());
  sh.setFrozenRows(1);
  sh.getRange('G:G').setNumberFormat('m/d hh:mm');
  Logger.log('「進捗（クラス順）」シートを作りました');
}
// ---------- 完了扱い（アプリが使えない生徒が、ロイロノートなどで課題を出したとき） ----------
// 「完了扱い」シートに生徒とレッスンを書いて、メニュー「単語の冒険」→「完了扱いを反映」（またはエディタで applyOfflineDone を実行）
//  ・A列 メール、または B列 クラス・C列 番号（名簿で探す）。D列 完了扱いにするレッスン（例：1-7、8,9,10、12）
//  ・アプリでクリアしたのと同じ扱い（次のレッスンに進める・クリアのゴールド）。1日のレッスン上限には数えない
//  ・F列に結果を書く。何度実行しても、同じレッスンを2回は数えない
const OFFLINE_HEAD = ['メール', 'クラス', '番号', '完了扱いにするレッスン（例：1-7）', 'メモ', '反映の結果（自動）'];
function makeOfflineSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('完了扱い');
  if (!sh) { sh = ss.insertSheet('完了扱い'); sh.appendRow(OFFLINE_HEAD); sh.setFrozenRows(1); }
  Logger.log('「完了扱い」シートがあります。生徒とレッスンを書いて、applyOfflineDone を実行してください');
  return sh;
}
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('単語の冒険')
      .addItem('完了扱いを反映', 'applyOfflineDone')
      .addItem('「完了扱い」シートを作る', 'makeOfflineSheet')
      .addItem('進捗（クラス順）を作り直す', 'makeClassView')
      .addItem('発音ログを表示（「発音ログ」シートのB1の単語）', 'showPronLog')
      .addItem('自動で進めた疑いを さがす（学習ログ全体から）', 'scanBotLog')
      .addItem('単語リストを作る（コースごと・レッスンごと）', 'makeWordLists')
      .addItem('選択肢の報告を 学習ログから 集める', 'collectAmbigReports')
      .addSeparator()
      .addItem('GitHubの見張りを始める（1時間ごと）', 'startGitHubWatch')
      .addItem('GitHubの見張り：いまの公開中のアプリを正しいとして覚える', 'trustGitHubNow')
      .addItem('GitHubの見張りを止める', 'stopGitHubWatch')
      .addToUi();
  } catch (e) { /* メニューを出せないとき（エディタから実行など）は何もしない */ }
}
// ---------- 単語リスト（コースごと・レッスンごと） ----------
// メニュー「単語リストを作る」：「単語」シートと「単語_○○」シートから、アプリと同じ分け方で、レッスンごとの単語を「単語リスト_標準」「単語リスト_○○」シートに書く
// （「単語の順番」が「ランダム」のときは生徒ごとにちがうので、シートの順番どおりの例として書く。復習の単語は生徒ごとに選ぶので入らない）
const WORDLIST_REGIONS = ['はじまりの村', '迷いの森', '灼熱の砂漠', '氷の山脈', '天空の塔'];
function makeWordLists() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const courses = [''].concat(ss.getSheets().map(function (x) { return x.getName(); }).filter(function (n) { return /^単語_./.test(n); }).map(function (n) { return n.slice(3); }));
  const keep = CUR_COURSE, made = [];
  try {
    courses.forEach(function (c) {
      CUR_COURSE = c;
      const cfg = config_(), total = lessonCount_(cfg), all = loadWords_(c);
      const meaning = {}; all.forEach(function (w) { meaning[w.word] = w.meaning; });
      const order = all.filter(function (w) { return !w.lesson; }).map(function (w) { return w.word; });
      const rows = [];
      for (let n = 1; n <= total; n++) {
        const reg = WORDLIST_REGIONS[Math.min(WORDLIST_REGIONS.length - 1, Math.floor((n - 1) / 6))];
        lessonWords_(all, order, total, n, cfg.pinKeep).forEach(function (w, i) { rows.push([n, reg, i + 1, w, meaning[w] || '']); });
      }
      const name = '単語リスト_' + (c || '標準');
      let sh = ss.getSheetByName(name); if (!sh) sh = ss.insertSheet(name);
      const last = sh.getLastRow(); if (last >= 1) sh.getRange(1, 1, last, 5).clearContent();
      sh.getRange(1, 1).setValue((c || '標準') + 'コース：' + order.length + '語＋レッスン指定' + (all.length - order.length) + '語／' + total + 'レッスン（' + Utilities.formatDate(new Date(), TZ, 'M/d HH:mm') + ' 時点' + (cfg.order === 'ランダム' ? '。単語の順番が「ランダム」なので、生徒ごとに入れかわる' : '') + '。復習の単語は入らない）');
      sh.getRange(3, 1, 1, 5).setValues([['レッスン', '地方', '番号', '英単語', '意味']]);
      if (rows.length) sh.getRange(4, 1, rows.length, 5).setValues(rows);
      made.push(name + '（' + total + 'レッスン・' + rows.length + '語）');
    });
  } finally { CUR_COURSE = keep; }
  try { SpreadsheetApp.getUi().alert('作りました：\n' + made.join('\n')); } catch (e) { Logger.log(made.join('\n')); }
  return made;
}
// ---------- 発音ログ（特定の単語の発音判定を見る） ----------
// 「発音ログ」シートの B1 に単語（カンマで複数可）、D1 にクラス（空欄なら全員）を書いて、メニュー「発音ログを表示」
// 学習ログから、その単語の発音の記録を集める：
//   不合格 … 判定で落ちた1回ごと（pronTry）。ステップ2「発音」と、ステップ3「書く練習」の声出し
//   合格・スキップ … ステップ2でその単語を終えたとき（pron）。「試した回数」はそれまでに言った回数
const PRON_HEAD = ['受信時刻', 'クラス', '番号', '名前', 'メール', 'レッスン', 'ステップ', '結果', '試した回数', '落ちた理由', '聞こえた音', '一致率', '子音の一致', '声の長さ(秒)', 'スコア', '指摘', '注意（合格に影響しない）', '単語'];
function makePronLogSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('発音ログ');
  if (!sh) {
    sh = ss.insertSheet('発音ログ');
    sh.getRange(1, 1, 1, 5).setValues([['単語 →', '', 'クラス →', '', '← 書いたら、メニュー「単語の冒険」→「発音ログを表示」（単語はカンマで複数。クラスは空欄なら全員）']]);
    sh.setFrozenRows(4);
  }
  return sh;
}
// 落ちた理由を読みやすく：word＝単語に聞こえない、silent＝声が聞こえない、R→L＝r を l と聞きまちがえる位置、insert＝余分な母音
function pronWhy_(why) {
  return String(why || '').split(',').filter(String).map(function (x) {
    return x === 'word' ? '単語に聞こえない' : x === 'silent' ? '声が聞こえない' : x === 'insert' ? '余分な母音' : /→/.test(x) ? x + '（音のとりちがえ）' : x;
  }).join('、');
}
function showPronLog() {
  const sh = makePronLogSheet();
  const words = String(sh.getRange(1, 2).getValue()).split(/[,、\s]+/).map(function (w) { return w.trim().toLowerCase(); }).filter(String);
  const cls = normClass_(sh.getRange(1, 4).getValue());
  const last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, PRON_HEAD.length).clearContent();
  if (!words.length) { sh.getRange(2, 1).setValue('B1 に単語を書いてください'); return 0; }
  // 名簿（メール → クラス・番号・名前）
  const roster = {};
  const rs = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  if (rs && rs.getLastRow() >= 2) rs.getRange(2, 1, rs.getLastRow() - 1, 4).getValues().forEach(function (r) { roster[String(r[0]).trim().toLowerCase()] = { name: String(r[1]).trim(), cls: String(r[2]).trim(), no: r[3] }; });
  const log = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('学習ログ');
  const out = [], students = {}, CH = 20000;
  const n = log ? log.getLastRow() - 1 : 0;
  for (let start = 2; start < n + 2; start += CH) { // 大きなシートは少しずつ読む
    const rows = log.getRange(start, 1, Math.min(CH, n + 2 - start), 7).getValues();
    rows.forEach(function (r) {
      const type = r[3]; if (type !== 'pronTry' && type !== 'pron') return;
      const w = String(r[5]).toLowerCase(); if (words.indexOf(w) < 0) return;
      const mail = String(r[1]).trim().toLowerCase(), info = roster[mail] || { name: '', cls: '', no: '' };
      if (cls && normClass_(info.cls) !== cls) return;
      let d = {}; try { d = JSON.parse(r[6]) || {}; } catch (e) { /* なし */ }
      if (d.replay) return; // クリアしたレッスンのやり直しは入れない
      const st = students[mail] = students[mail] || { pass: 0, skip: 0, fail: 0, tries: 0 };
      let result, tries = '', step = d.step === 'write' ? '3 書く練習' : '2 発音';
      if (type === 'pron') { result = d.skipped ? 'スキップ' : '合格'; tries = d.tries || ''; if (d.skipped) st.skip++; else { st.pass++; st.tries += Number(d.tries) || 0; } }
      else { result = '不合格'; st.fail++; }
      const pct = function (x) { return typeof x === 'number' ? Math.round(x * 100) + '%' : ''; };
      out.push([r[0], info.cls, info.no, info.name, mail, r[4], step, result, tries, pronWhy_(d.why), d.heard || '', pct(d.rate), pct(d.cons), d.sec || '', d.score === undefined ? '' : d.score, d.codes || '', d.soft || '', w]);
    });
  }
  // クラス・番号・時刻の順
  out.sort(function (a, b) { return String(a[1]).localeCompare(String(b[1])) || (Number(a[2]) || 0) - (Number(b[2]) || 0) || String(a[4]).localeCompare(String(b[4])) || (new Date(a[0]) - new Date(b[0])); });
  const ms = Object.keys(students), passed = ms.filter(function (m) { return students[m].pass; });
  const skipped = ms.filter(function (m) { return students[m].skip && !students[m].pass; }).length;
  const fails = ms.reduce(function (a, m) { return a + students[m].fail; }, 0);
  const avg = passed.length ? Math.round(passed.reduce(function (a, m) { return a + students[m].tries; }, 0) / passed.length * 10) / 10 : '-';
  sh.getRange(2, 1).setValue('「' + words.join(', ') + '」' + (cls ? '（' + sh.getRange(1, 4).getValue() + '）' : '') + '：' + ms.length + '人／合格 ' + passed.length + '人（平均 ' + avg + '回 言って合格）／合格せずスキップ ' + skipped + '人／不合格の判定 ' + fails + '回（' + Utilities.formatDate(new Date(), TZ, 'M/d HH:mm') + ' 時点）');
  sh.getRange(4, 1, 1, PRON_HEAD.length).setValues([PRON_HEAD]);
  if (out.length) sh.getRange(5, 1, out.length, PRON_HEAD.length).setValues(out);
  return out.length;
}

// 「1-7」「8,9,10」「12」「１〜３」→ [1..7] など
function parseLessons_(spec) {
  const out = [];
  String(spec).normalize('NFKC').replace(/[〜~ー－]/g, '-').split(/[,、\s]+/).forEach(function (part) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) return;
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    for (let k = Math.min(a, b); k <= Math.max(a, b) && out.length < 200; k++) if (out.indexOf(k) < 0) out.push(k);
  });
  return out.sort(function (x, y) { return x - y; });
}
function rosterEmailByClassNo_(cls, no) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  if (!sh || sh.getLastRow() < 2) return '';
  const c = normClass_(cls), n = Number(String(no).normalize('NFKC'));
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (normClass_(rows[i][2]) === c && Number(String(rows[i][3]).normalize('NFKC')) === n) return String(rows[i][0]).trim().toLowerCase();
  }
  return '';
}
function rosterHas_(email) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('名簿');
  if (!sh || sh.getLastRow() < 2) return false;
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().some(function (r) { return String(r[0]).trim().toLowerCase() === email; });
}
function applyOfflineDone() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('完了扱い') || makeOfflineSheet();
  const last = sh.getLastRow();
  if (last < 2) { Logger.log('「完了扱い」シートに生徒が書かれていません'); return 0; }
  const rows = sh.getRange(2, 1, last - 1, 6).getValues();
  const stamp = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'M/d HH:mm');
  let changed = 0;
  rows.forEach(function (r, i) {
    let msg;
    try {
      const email = String(r[0]).trim().toLowerCase() || (r[1] !== '' && r[2] !== '' ? rosterEmailByClassNo_(r[1], r[2]) : '');
      const list = parseLessons_(r[3]);
      if (!email) msg = '×生徒が見つかりません（メール、またはクラスと番号を名簿と同じに）';
      else if (!rosterHas_(email)) msg = '×このメールは名簿にありません';
      else if (!list.length) msg = '×レッスンの書き方がちがいます（例：1-7）';
      else msg = withProgress_(email, function (p) { return markOfflineDone_(p, email, list); }, true);
    } catch (e) { msg = '×' + String(e && e.message || e); }
    sh.getRange(i + 2, 6).setValue(msg + '（' + stamp + '）');
    if (/新しく [1-9]/.test(msg)) changed++;
  });
  Logger.log('完了扱いを反映しました：' + changed + '人');
  return changed;
}
// レッスンを完了扱いにする（すでに終わっているレッスンは、そのまま）。結果を1行の文で返す
function markOfflineDone_(p, who, list) {
  const cfg = config_(), total = lessonCount_(cfg), added = [];
  list.forEach(function (n) {
    if (n < 1 || n > total) return;
    let L = p.lessons[n];
    if (L && L.done) return;
    if (!L) L = p.lessons[n] = { n: n, words: freshWords_(who, n, cfg, total), review: [], startedAt: Date.now(), startedDay: today_(), done: false, steps: {} };
    L.done = true; L.offline = 1; L.doneAt = Date.now(); L.doneDay = today_();
    addGold_(p, who, cfg.goldClear, 'offline', { lesson: n });
    added.push(n);
  });
  if (added.length) logRows_(who, [{ type: 'offlineDone', detail: { lessons: added } }]);
  const done = Object.keys(p.lessons).filter(function (k) { return p.lessons[k].done; }).map(Number);
  let gap = 0; for (let k = 1; k <= Math.max.apply(null, done.concat([0])); k++) if (done.indexOf(k) < 0) { gap = k; break; }
  const out = list.filter(function (n) { return n > total; });
  return '○完了 ' + done.length + 'レッスン（新しく ' + added.length + '）' +
    (out.length ? '／レッスン' + out.join(',') + 'はありません（全' + total + 'レッスン）' : '') +
    (gap ? '／注意：レッスン' + gap + 'が終わっていないので、アプリではその先に進めません' : '');
}

function classViewFormula_() {
  const em = 'TRIM(\'名簿\'!A2:A)';
  const look = function (col, def) { return 'IFNA(VLOOKUP(' + em + ',\'進捗\'!A:J,' + col + ',FALSE),' + def + ')'; };
  return '=ARRAYFORMULA(IFERROR(SORT(FILTER({\'名簿\'!C2:C,\'名簿\'!D2:D,\'名簿\'!B2:B,\'名簿\'!E2:E,' + look(4, 0) + ',' + look(5, 0) + ',' + look(3, '""') + ',' + look(10, '""') + '},' + em + '<>""),1,TRUE,2,TRUE),"名簿に生徒がいません"))';
}
// 「進捗」シートの全員に、名簿のクラス・番号・名前を入れる（すでにある行の分。1回だけ手動で実行。名簿を直したときも実行してよい）
// これからは、生徒が使うたびに自動で入る
function fillProgressNames() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('進捗'), rs = ss.getSheetByName('名簿');
  if (!sh || sh.getLastRow() < 2) { Logger.log('進捗シートに生徒がいません'); return; }
  progressHeader_(sh);
  const map = {};
  if (rs && rs.getLastRow() >= 2) rs.getRange(2, 1, rs.getLastRow() - 1, 4).getValues().forEach(function (r) { map[String(r[0]).trim().toLowerCase()] = [String(r[2]).trim(), r[3], String(r[1]).trim()]; });
  const emails = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  sh.getRange(2, 7, emails.length, 3).setValues(emails.map(function (r) { return map[String(r[0]).trim().toLowerCase()] || ['', '', '']; }));
  Logger.log(emails.length + '人に 名前を 入れました');
}
// 生徒の記録（進み具合・学習ログ）を全部消す。12/16のテストのあと、本番の前に1回だけ実行する
// 名簿・単語・設定は消さない
function clearAllRecords() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ['進捗', '学習ログ', 'ログ', '結果'].forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (sh && sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  });
  Logger.log('生徒の記録を消しました（名簿・単語・設定はそのまま）');
}

// 最初に一度だけ手動で実行すると、権限の確認・秘密の鍵・「設定」シートの作成が済む
function setup() {
  secret_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('設定') || ss.insertSheet('設定');
  const me = Session.getEffectiveUser().getEmail();
  const rows = [
    ['使える人', me, 'メールアドレス／@ドメイン（例：@aikogakuen.net でそのドメインの全員）／名簿（名簿シートの人全員）。カンマ（,）で区切って組み合わせてよい'],
    ['1日のレッスン上限', 3, '試すときは一時的に増やしてよい'],
    ['レッスン数（0なら自動）', 0, '0なら「単語の数 ÷ 1レッスンの新しい単語の数」'],
    ['1レッスンの新しい単語の数', 17, ''],
    ['復習の単語の数（最小）', 3, ''],
    ['復習の単語の数（最大）', 8, ''],
    ['アプリの名前', '単語の冒険', 'ログイン画面などに表示する名前'],
    ['サブタイトル', '〜 忘却の魔王から ことばの王国を救え 〜', 'ログイン画面の名前の下に表示'],
    ['抜き打ち・最終試験をいつでも受けられる（試作品用）', 'はい', '本番では必ず「いいえ」にする'],
    ['レッスンをスキップできる（試作品用）', 'はい', '本番では必ず「いいえ」にする。スキップしたレッスンは1日の上限に数えない'],
    ['発展コースの1レッスンの最低語数', 10, '発展コース（名簿にコースのある生徒）で単語が少ないときは、1レッスンがこの語数以上になるようにレッスン数を減らす（例：100語→10レッスン）'],
    ['ゴールド：レッスンをクリア', 10, '初めてクリアしたときだけ'],
    ['ゴールド：クリアしたレッスンにもう一度取り組む（2ステップ以上）', 5, '1回の取り組みで2ステップ以上終えたとき'],
    ['ゴールド：もう一度取り組むでもらえる1日の回数', 2, 'これ以上は、取り組んでもゴールドはもらえない（ためすぎ防止）'],
    ['ゴールド：ログイン（1日1回）', 2, 'その日に初めてアプリを開いたとき'],
    ['ゴールド：連続ログインのボーナス（5日ごと）', 5, '5日・10日・15日…続けてログインしたとき'],
    ['ガチャ1回のゴールド', 110, '12/16〜1/14（30日）に毎日ログインすると最大90G。ログインだけではガチャを引けないように決めた値'],
    ['単語の順番', 'リスト順', '「リスト順」：全員が単語シートの順番どおり。「ランダム」：生徒ごとにばらばら'],
    ['使える期間', '', '空ならいつでも。例：2026-12-16〜2027-01-14、または 2026-12-16, 2026-12-21〜2027-01-14（日付や期間をカンマで区切る）'],
    ['いつでも使える人', me, '期間外でも使える人（先生など）。メールアドレス、@ドメイン、または「クラス-番号」（例：a-5。名簿のC列・D列で照らし合わせる）をカンマで区切る'],
    ['抜き打ちテストの問題数', 15, ''],
    ['抜き打ちテストの合格点', 10, ''],
    ['要確認の通知先', '', '想定外の動きがあったときに知らせるメールアドレス（カンマで複数）。空欄ならこのスプレッドシートの持ち主。「なし」でメールを送らない（「要確認」シートには書く）'],
    ['単語を足したレッスンに残す元の単語の数', 6, '単語シートのO列でレッスンに単語を足したとき、そのレッスンの元の単語のうち、前から何語を残すか。残りは次のレッスンから1語ずつ回す'],
    ['抜き打ちテストの最大間隔（日）', 5, '前回の抜き打ちテストから、この日数たったら必ず出す（それまでは、レッスンを始めるときにときどき出る）'],
    ['抜き打ちテストの最短間隔（日）', 3, '前回の抜き打ちテストから、この日数たつまでは出さない（生徒には知らせていない決まり）'],
    ['最終試験の問題数', 30, ''],
    ['最終試験の合格点', 22, ''],
    ['最終試験の再挑戦まで（分）', 10, ''],
    ['最終試験の回数の上限', 5, ''],
    ['発音：はっきり違う音とみなす点（小さいほど甘い）', -7, '例：-8にすると甘く、-6にすると厳しく'],
    ['発音：はっきり違う音の割合の上限（0〜1）', 0.4, '0.4なら、単語の音の4割まで違っても合格'],
    ['発音：聞き取れた音と正しい音の一致率の下限（0〜1）', 0.5, 'AIが聞き取った音と正しい音が、この割合以上そろえば合格。上げると厳しく'],
    ['発音：AIがほとんど聞き取れないときは不合格', 'はい', 'ぼそぼそ言ったり、別のことばを言ったりしたとき'],
    ['発音：rとl・bとvを見分ける', 'はい', '「いいえ」にすると見分けない'],
    ['発音：rとl・bとvの厳しさ（小さいほど甘い）', -3.5, ''],
    ['発音：余分な母音を不合格にする', 'いいえ', '「はい」にすると、「ク」のような余分な母音で不合格'],
    ['発音：合格に必要な回数', 1, '1単語につき、この回数だけ合格したら次の単語へ']
  ];
  const have = sh.getLastRow() ? sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(function (r) { return String(r[0]).trim(); }) : [];
  rows.forEach(function (r) { if (have.indexOf(r[0]) < 0) sh.appendRow(r); }); // まだない項目だけ追加（今の値は変えない）
  sh.setColumnWidth(1, 300); sh.setColumnWidth(2, 300); sh.setColumnWidth(3, 380);
  if (!ss.getSheetByName('名簿')) {
    const r = ss.insertSheet('名簿');
    r.getRange(1, 1, 2, 5).setValues([['メール', '名字（アプリに表示）', 'クラス', '番号', 'コース'], [me, '', '', '', '']]);
    r.setFrozenRows(1); r.setColumnWidth(1, 300); r.setColumnWidth(2, 180);
  }
  Logger.log('準備ができました');
}


// ---------- GitHub の見張り（アプリのコードが、知らないうちに書きかえられていないか） ----------
// 1時間ごとに、次の2つを確かめて、おかしなところがあればメールで知らせる（「GitHubの見張り」シートにも書く）。
//  ① GitHub の main に新しい変更（コミット）が入ったか。入ったら一覧をメールで知らせる。
//     Claude Code で行った変更には、メッセージに「Claude-Session:」が入る。入っていない変更は「要注意」として目立たせる
//     （先生ご自身が GitHub の画面で直接変えたときも「要注意」になります）。
//     前に見た変更が一覧から消えたとき（履歴の書きかえ＝強制プッシュの可能性）も知らせる。
//  ② 公開中のアプリ（GitHub Pages）：
//     ・config.js の GAS の URL（ログイン用・受け取り用）が、覚えたものと同じか（ちがう＝生徒のログインを別の場所へ向けられた可能性）
//     ・index.html などに、知らない外部のサイトの読みこみが入っていないか
// 始めかた：メニュー「単語の冒険」→「GitHubの見張りを始める（1時間ごと）」（初回は、外部への接続などの許可を求められます）。
const GH = {
  owner: 'pigfoot533', repo: 'vocab-check', branch: 'main',
  site: 'https://pigfoot533.github.io/vocab-check/app/',
  files: ['index.html', 'config.js', 'sw.js', 'js/app.js', 'js/api.js', 'js/pronjudge.js', 'js/pron-worker.js', 'js/model-cache.js', 'js/voice.js'],
  // アプリが ふだん使う外部のサイト（これ以外が出てきたら知らせる）
  hosts: ['script.google.com', 'huggingface.co', 'gemini.google.com', 'pigfoot533.github.io', 'www.w3.org'],
};
const GH_HEAD = ['見た時刻', '種類', '要注意', 'くわしく', 'リンク'];
function startGitHubWatch() {
  stopGitHubWatch();
  ScriptApp.newTrigger('watchGitHub').timeBased().everyHours(1).create();
  const r = watchGitHub(true);
  const msg = 'GitHubの見張りを始めました（1時間ごと）。\n' + r.note;
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}
function stopGitHubWatch() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'watchGitHub') ScriptApp.deleteTrigger(t); });
}
// いまの公開中のアプリ（config.js の URL・外部サイト）を正しいとして覚えなおす（先生が自分で URL を変えたあとなど）
function trustGitHubNow() {
  const props = PropertiesService.getScriptProperties();
  ['gh_config', 'gh_hosts'].forEach(function (k) { props.setProperty(k, ''); });
  const r = watchGitHub(true);
  try { SpreadsheetApp.getUi().alert('いまの公開中のアプリを覚えました。\n' + r.note); } catch (e) { Logger.log(r.note); }
}
function ghFetch_(url) {
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'Cache-Control': 'no-cache' } });
  return { code: res.getResponseCode(), text: res.getContentText('UTF-8') };
}
function ghDecode_(s) {
  return String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}
// コミットの一覧（新しい順）：[{ sha, title, author, at, msg, url }]
function ghCommits_(atom) {
  const out = [];
  const re = /<entry>([\s\S]*?)<\/entry>/g; let m;
  while ((m = re.exec(atom))) {
    const e = m[1], g = function (r) { const x = e.match(r); return x ? x[1].trim() : ''; };
    const sha = g(/Commit\/([0-9a-f]{7,40})<\/id>/);
    if (!sha) continue;
    const msg = ghDecode_(ghDecode_(g(/<content[^>]*>([\s\S]*?)<\/content>/))).replace(/<[^>]+>/g, '').trim();
    out.push({ sha: sha, title: ghDecode_(g(/<title>([\s\S]*?)<\/title>/)), author: ghDecode_(g(/<name>([\s\S]*?)<\/name>/)), at: g(/<updated>([\s\S]*?)<\/updated>/), msg: msg, url: 'https://github.com/' + GH.owner + '/' + GH.repo + '/commit/' + sha });
  }
  return out;
}
// 見張り本体（時間のトリガーから呼ばれる）。first：始めたとき（いまの状態を覚えるだけで、変更のメールは送らない）
function watchGitHub(first) {
  first = first === true;
  const props = PropertiesService.getScriptProperties();
  const found = []; // [種類, 要注意, くわしく, リンク]
  const notes = [];
  // ① コミット
  const feed = ghFetch_('https://github.com/' + GH.owner + '/' + GH.repo + '/commits/' + GH.branch + '.atom');
  if (feed.code !== 200) found.push(['GitHubを見られない', '要注意', 'コミットの一覧を読めませんでした（' + feed.code + '）。リポジトリが消された・名前が変わった・非公開にされた可能性があります。GitHub が一時的に混んでいるだけのこともあります。', 'https://github.com/' + GH.owner + '/' + GH.repo]);
  else {
    const list = ghCommits_(feed.text), last = props.getProperty('gh_last') || '';
    if (list.length) {
      if (!last || first) notes.push('いまの最新の変更：' + list[0].title + '（' + list[0].sha.slice(0, 7) + '）');
      else if (list[0].sha !== last) {
        let k = -1; for (let i = 0; i < list.length; i++) if (list[i].sha === last) { k = i; break; }
        const fresh = k < 0 ? list : list.slice(0, k);
        if (k < 0) found.push(['履歴の書きかえ？', '要注意', '前に見た変更（' + last.slice(0, 7) + '）が、いまの一覧にありません。履歴を書きかえる強制プッシュか、一度に20件以上の変更があった可能性があります。', 'https://github.com/' + GH.owner + '/' + GH.repo + '/commits/' + GH.branch]);
        fresh.slice().reverse().forEach(function (c) {
          const ok = /Claude-Session:\s*https:\/\/claude\.ai\/code\//.test(c.msg);
          found.push(['新しい変更', ok ? '' : '要注意', Utilities.formatDate(new Date(c.at), TZ, 'M/d HH:mm') + '　' + c.title + '　（書いた人：' + c.author + '）' + (ok ? '' : '\n　→ Claude Code の変更の印（Claude-Session）がありません。先生ご自身の変更でなければ、すぐ確かめてください。'), c.url]);
        });
      }
      props.setProperty('gh_last', list[0].sha);
    }
  }
  // ② 公開中のアプリ
  const site = {};
  GH.files.forEach(function (f) { try { site[f] = ghFetch_(GH.site + f); } catch (e) { site[f] = { code: 0, text: '' }; } });
  const cfg = site['config.js'];
  if (!cfg || cfg.code !== 200) found.push(['公開中のアプリを見られない', '要注意', 'config.js を読めませんでした（' + (cfg ? cfg.code : 0) + '）。GitHub Pages が止められた可能性があります。', GH.site]);
  else {
    const urls = (cfg.text.match(/GAS_(?:LOGIN|API)_URL\s*:\s*['"][^'"]*['"]/g) || []).join('\n');
    const known = props.getProperty('gh_config');
    if (!known) { props.setProperty('gh_config', urls); notes.push('config.js の GAS の URL を覚えました：\n' + urls); }
    else if (known !== urls) found.push(['ログイン先の書きかえ', '要注意', 'config.js の GAS の URL が変わりました。生徒のログインや記録が、別の場所へ送られる可能性があります。\n前：\n' + known + '\nいま：\n' + urls + '\n（先生がデプロイを作り直して URL を変えたのなら、メニュー「いまの公開中のアプリを正しいとして覚える」を押してください）', GH.site + 'config.js']);
  }
  const hosts = {};
  GH.files.forEach(function (f) {
    const t = site[f] && site[f].code === 200 ? site[f].text : '';
    (t.match(/https?:\/\/[a-zA-Z0-9.-]+/g) || []).forEach(function (u) { const h = u.replace(/^https?:\/\//, '').toLowerCase(); if (GH.hosts.indexOf(h) < 0) hosts[h] = (hosts[h] || []).concat(f); });
  });
  // 覚えている外部サイト（まだ覚えていなければ、いまのものを覚えるだけ）
  let knownH = null; try { knownH = JSON.parse(props.getProperty('gh_hosts') || 'null'); } catch (e) { knownH = null; }
  if (!Array.isArray(knownH)) { props.setProperty('gh_hosts', JSON.stringify(Object.keys(hosts).sort())); knownH = Object.keys(hosts); }
  const newer = Object.keys(hosts).filter(function (h) { return knownH.indexOf(h) < 0; });
  if (newer.length) {
    found.push(['知らない外部サイト', '要注意', '公開中のアプリに、ふだん使わない外部のサイトが入りました：\n' + newer.map(function (h) { return '　' + h + '（' + hosts[h].join('、') + '）'; }).join('\n') + '\n生徒の情報を外へ送るしかけの可能性があります。心当たりがなければ、すぐ確かめてください。（先生が頼んだ変更なら、メニュー「いまの公開中のアプリを正しいとして覚える」を押してください）', GH.site]);
    props.setProperty('gh_hosts', JSON.stringify(knownH.concat(newer).sort())); // 同じことで何度も知らせない
  }
  // 書く・知らせる
  const now = new Date();
  const sh = sheet_('GitHubの見張り', GH_HEAD);
  if (first) sh.appendRow([now, '見張りを始めた', '', notes.join('\n'), 'https://github.com/' + GH.owner + '/' + GH.repo]);
  found.forEach(function (f) { sh.appendRow([now, f[0], f[1], f[2], f[3]]); });
  if (found.length) {
    const bad = found.filter(function (f) { return f[1]; }).length;
    const to = config_().alertTo || Session.getEffectiveUser().getEmail();
    if (to && !/^(なし|no|off)$/i.test(to)) MailApp.sendEmail(to,
      '【単語の冒険】GitHub' + (bad ? '：要注意 ' + bad + '件' : 'に変更がありました（' + found.length + '件）'),
      'アプリのコードが入っている GitHub（' + GH.owner + '/' + GH.repo + '）と、公開中のアプリを見張っています。\n\n' +
      found.map(function (f) { return (f[1] ? '⚠️【要注意】' : '・') + f[0] + '\n' + f[2] + '\n' + f[3]; }).join('\n\n') +
      '\n\n※ 心当たりのない変更があったら：GitHub にログインして、パスワードの変更・2段階認証の確認・「Settings → Security log」で身に覚えのない操作がないかを見てください。' +
      '\n※ 一覧は、スプレッドシートの「GitHubの見張り」シートにあります。');
  }
  return { found: found, note: notes.join('\n') + (found.length ? '\n見つかったこと：' + found.length + '件（メールを送りました）' : '\nおかしなところは ありませんでした。') };
}
